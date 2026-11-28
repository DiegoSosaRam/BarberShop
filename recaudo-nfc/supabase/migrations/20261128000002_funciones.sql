-- =====================================================================
-- Migración 2: lógica de negocio
--
-- Toda operación que mueve dinero pasa por una función SECURITY DEFINER que:
--   1. bloquea la fila de la cuenta (FOR UPDATE) -> no hay carreras entre
--      un cobro y una recarga simultáneos;
--   2. es idempotente (idempotency_key / clave de rastreo) -> reintentos del
--      validador o del webhook bancario no duplican cargos ni abonos;
--   3. escribe el movimiento en el libro mayor y actualiza el saldo en la
--      misma transacción.
-- =====================================================================

-- ---------- Helpers de rol ----------
create function rol_actual() returns rol_usuario
language sql stable security definer set search_path = public as $$
  select rol from perfiles where id = auth.uid()
$$;

create function es_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(rol_actual() = 'admin', false)
$$;

create function es_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(rol_actual() in ('admin', 'operador'), false)
$$;

create function mi_cuenta_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from cuentas where perfil_id = auth.uid()
$$;

-- ---------- Alta automática: auth.users -> perfiles -> cuentas ----------
create function generar_referencia_spei() returns char(7)
language plpgsql volatile set search_path = public as $$
declare
  ref char(7);
begin
  loop
    ref := lpad((floor(random() * 10000000))::int::text, 7, '0');
    exit when not exists (select 1 from cuentas where referencia_spei = ref);
  end loop;
  return ref;
end $$;

create function crear_perfil_y_cuenta() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into perfiles (id, nombre, telefono)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'nombre', split_part(new.email, '@', 1), 'Pasajero'),
    new.raw_user_meta_data ->> 'telefono'
  );
  insert into cuentas (perfil_id, referencia_spei)
  values (new.id, generar_referencia_spei());
  return new;
end $$;

create trigger al_crear_usuario
  after insert on auth.users
  for each row execute function crear_perfil_y_cuenta();

-- ---------- Tarifa aplicable ----------
create function tarifa_para(p_perfil_id uuid, p_ruta_id uuid) returns bigint
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select t.monto_centavos
       from tarifas t
       join perfiles p on p.id = p_perfil_id
      where t.ruta_id = p_ruta_id
        and t.tipo_tarifa = p.tipo_tarifa
        -- descuento vencido => tarifa general
        and (p.tipo_tarifa = 'general' or p.tarifa_vigente_hasta >= current_date)),
    (select tarifa_base_centavos from rutas where id = p_ruta_id)
  )
$$;

-- ---------- Cobro de pasaje (lo llama el validador vía Edge Function) ----------
-- p_offline = true: el tap ocurrió sin conexión y el pasajero YA subió. Se cobra
-- aunque deje saldo negativo; la deuda se recupera en la próxima recarga.
create function cobrar_pasaje(
  p_uid             text,
  p_validador_id    uuid,
  p_idempotency_key text,
  p_ocurrido_en     timestamptz default now(),
  p_offline         boolean default false
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_mov      movimientos;
  v_tarjeta  tarjetas;
  v_cuenta   cuentas;
  v_ruta_id  uuid;
  v_monto    bigint;
  v_saldo    bigint;
begin
  -- Idempotencia: el validador reintenta con la misma llave si no recibió respuesta.
  select * into v_mov from movimientos where idempotency_key = p_idempotency_key;
  if found then
    return jsonb_build_object('resultado', 'aprobado', 'duplicado', true,
      'monto_centavos', -v_mov.monto_centavos, 'saldo_centavos', v_mov.saldo_resultante);
  end if;

  select u.ruta_id into v_ruta_id
    from validadores v join unidades u on u.id = v.unidad_id
   where v.id = p_validador_id and v.activo and u.activa;
  if v_ruta_id is null then
    return jsonb_build_object('resultado', 'validador_no_asignado');
  end if;

  select * into v_tarjeta from tarjetas where uid = upper(p_uid);
  if not found or v_tarjeta.cuenta_id is null then
    return jsonb_build_object('resultado', 'tarjeta_no_registrada');
  end if;
  if v_tarjeta.estado <> 'activa' and not p_offline then
    return jsonb_build_object('resultado', 'tarjeta_' || v_tarjeta.estado);
  end if;

  select * into v_cuenta from cuentas where id = v_tarjeta.cuenta_id for update;
  v_monto := tarifa_para(v_cuenta.perfil_id, v_ruta_id);

  if not p_offline and v_cuenta.saldo_centavos < v_monto then
    return jsonb_build_object('resultado', 'saldo_insuficiente',
      'monto_centavos', v_monto, 'saldo_centavos', v_cuenta.saldo_centavos);
  end if;

  v_saldo := v_cuenta.saldo_centavos - v_monto;

  update cuentas set saldo_centavos = v_saldo, actualizado_en = now() where id = v_cuenta.id;
  update tarjetas set ultimo_uso = greatest(coalesce(ultimo_uso, p_ocurrido_en), p_ocurrido_en)
   where id = v_tarjeta.id;

  insert into movimientos (cuenta_id, tarjeta_id, tipo, monto_centavos, saldo_resultante,
                           validador_id, ruta_id, offline, idempotency_key, ocurrido_en)
  values (v_cuenta.id, v_tarjeta.id, 'cobro', -v_monto, v_saldo,
          p_validador_id, v_ruta_id, p_offline, p_idempotency_key, p_ocurrido_en);

  return jsonb_build_object('resultado', 'aprobado', 'duplicado', false,
    'monto_centavos', v_monto, 'saldo_centavos', v_saldo);
end $$;

-- ---------- Recarga por transferencia (lo llama el webhook SPEI) ----------
create function acreditar_recarga(
  p_proveedor      text,
  p_clave_rastreo  text,
  p_referencia     text,
  p_monto_centavos bigint,
  p_ordenante      text default null,
  p_recibida_en    timestamptz default now(),
  p_payload        jsonb default null,
  p_clabe          text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_recarga recargas;
  v_cuenta  cuentas;
  v_saldo   bigint;
begin
  select * into v_recarga from recargas
   where proveedor = p_proveedor and clave_rastreo = p_clave_rastreo;
  if found then
    return jsonb_build_object('resultado', v_recarga.estado, 'duplicado', true, 'recarga_id', v_recarga.id);
  end if;

  if p_monto_centavos is null or p_monto_centavos <= 0 then
    raise exception 'monto inválido: %', p_monto_centavos;
  end if;

  -- Primero por CLABE de destino (asignada al usuario); si no, por referencia numérica.
  select * into v_cuenta from cuentas
   where (p_clabe is not null and clabe = p_clabe)
      or (p_referencia is not null and referencia_spei = p_referencia)
   order by (clabe is not distinct from p_clabe) desc
   limit 1
   for update;

  if not found then
    -- Dinero recibido sin referencia válida: NO se pierde, queda para revisión manual.
    insert into recargas (cuenta_id, monto_centavos, estado, proveedor, clave_rastreo,
                          referencia, ordenante, recibida_en, payload, motivo_rechazo)
    values (null, p_monto_centavos, 'en_revision', p_proveedor, p_clave_rastreo,
            p_referencia, p_ordenante, p_recibida_en, p_payload, 'referencia no encontrada')
    returning * into v_recarga;
    return jsonb_build_object('resultado', 'en_revision', 'duplicado', false, 'recarga_id', v_recarga.id);
  end if;

  insert into recargas (cuenta_id, monto_centavos, estado, proveedor, clave_rastreo,
                        referencia, ordenante, recibida_en, payload)
  values (v_cuenta.id, p_monto_centavos, 'acreditada', p_proveedor, p_clave_rastreo,
          p_referencia, p_ordenante, p_recibida_en, p_payload)
  returning * into v_recarga;

  v_saldo := v_cuenta.saldo_centavos + p_monto_centavos;
  update cuentas set saldo_centavos = v_saldo, actualizado_en = now() where id = v_cuenta.id;

  insert into movimientos (cuenta_id, tipo, monto_centavos, saldo_resultante,
                           recarga_id, idempotency_key, ocurrido_en)
  values (v_cuenta.id, 'recarga', p_monto_centavos, v_saldo,
          v_recarga.id, 'recarga:' || p_proveedor || ':' || p_clave_rastreo, p_recibida_en);

  return jsonb_build_object('resultado', 'acreditada', 'duplicado', false,
    'recarga_id', v_recarga.id, 'saldo_centavos', v_saldo);
end $$;

-- ---------- Acciones del pasajero (app móvil) ----------
create function vincular_tarjeta(p_uid text, p_codigo text, p_alias text default null)
returns tarjetas
language plpgsql security definer set search_path = public as $$
declare
  v_tarjeta tarjetas;
  v_cuenta  uuid := mi_cuenta_id();
begin
  if v_cuenta is null then
    raise exception 'sin sesión' using errcode = '28000';
  end if;

  select * into v_tarjeta from tarjetas where uid = upper(p_uid) for update;
  if not found
     or v_tarjeta.codigo_vinculacion_hash is distinct from encode(extensions.digest(p_codigo, 'sha256'), 'hex') then
    -- Mismo mensaje para "no existe" y "código incorrecto": no revelar qué UIDs existen.
    raise exception 'tarjeta o código inválido' using errcode = 'P0001';
  end if;
  if v_tarjeta.cuenta_id is not null and v_tarjeta.cuenta_id <> v_cuenta then
    raise exception 'la tarjeta ya está vinculada a otra cuenta' using errcode = 'P0002';
  end if;
  if v_tarjeta.estado in ('perdida', 'baja') then
    raise exception 'tarjeta dada de baja' using errcode = 'P0003';
  end if;

  update tarjetas set cuenta_id = v_cuenta, alias = coalesce(p_alias, alias)
   where id = v_tarjeta.id
  returning * into v_tarjeta;
  return v_tarjeta;
end $$;

-- El pasajero puede bloquear/reportar su tarjeta; solo staff puede reactivarla.
create function cambiar_estado_tarjeta(p_tarjeta_id uuid, p_estado estado_tarjeta)
returns tarjetas
language plpgsql security definer set search_path = public as $$
declare
  v_tarjeta tarjetas;
begin
  select * into v_tarjeta from tarjetas where id = p_tarjeta_id for update;
  if not found then
    raise exception 'tarjeta no encontrada';
  end if;

  if not es_staff() then
    if v_tarjeta.cuenta_id is distinct from mi_cuenta_id() then
      raise exception 'sin permiso' using errcode = '42501';
    end if;
    if p_estado not in ('bloqueada', 'perdida') then
      raise exception 'solo un operador puede reactivar o dar de baja una tarjeta' using errcode = '42501';
    end if;
  end if;

  update tarjetas set estado = p_estado where id = p_tarjeta_id returning * into v_tarjeta;
  return v_tarjeta;
end $$;

-- ---------- Acciones de administración ----------
create function ajustar_saldo(p_cuenta_id uuid, p_monto_centavos bigint, p_nota text)
returns movimientos
language plpgsql security definer set search_path = public as $$
declare
  v_saldo bigint;
  v_mov   movimientos;
begin
  if not es_admin() then
    raise exception 'solo administradores' using errcode = '42501';
  end if;
  if coalesce(trim(p_nota), '') = '' then
    raise exception 'todo ajuste requiere una nota';
  end if;

  update cuentas set saldo_centavos = saldo_centavos + p_monto_centavos, actualizado_en = now()
   where id = p_cuenta_id
  returning saldo_centavos into v_saldo;
  if not found then
    raise exception 'cuenta no encontrada';
  end if;

  insert into movimientos (cuenta_id, tipo, monto_centavos, saldo_resultante,
                           idempotency_key, ocurrido_en, nota)
  values (p_cuenta_id, 'ajuste', p_monto_centavos, v_saldo,
          'ajuste:' || gen_random_uuid(), now(), p_nota || ' · por ' || auth.uid())
  returning * into v_mov;
  return v_mov;
end $$;

-- Emisión de tarjetas: el operador registra el UID y el código impreso.
create function emitir_tarjeta(p_uid text, p_codigo text, p_tecnologia tecnologia_nfc default 'desfire_ev3')
returns tarjetas
language plpgsql security definer set search_path = public as $$
declare
  v_tarjeta tarjetas;
begin
  if not es_staff() then
    raise exception 'solo staff' using errcode = '42501';
  end if;
  insert into tarjetas (uid, codigo_vinculacion_hash, tecnologia)
  values (upper(p_uid), encode(extensions.digest(p_codigo, 'sha256'), 'hex'), p_tecnologia)
  returning * into v_tarjeta;
  return v_tarjeta;
end $$;

-- ---------- Vistas ----------
-- Lista que descargan los validadores para decidir OFFLINE: UIDs que deben rechazarse.
create view lista_negra_validadores with (security_invoker = true) as
select t.uid,
       case when t.estado <> 'activa' then t.estado::text else 'saldo_insuficiente' end as motivo
  from tarjetas t
  left join cuentas c on c.id = t.cuenta_id
 where t.estado <> 'activa'
    or t.cuenta_id is null
    or c.saldo_centavos < (select coalesce(min(tarifa_base_centavos), 0) from rutas where activa);

-- Indicadores del día para el panel.
create view resumen_hoy with (security_invoker = true) as
select
  coalesce(sum(-monto_centavos) filter (where tipo = 'cobro'), 0)   as recaudo_centavos,
  count(*)                    filter (where tipo = 'cobro')          as viajes,
  coalesce(sum(monto_centavos) filter (where tipo = 'recarga'), 0)  as recargas_centavos,
  count(*)                    filter (where tipo = 'recarga')        as num_recargas,
  count(*)                    filter (where offline)                 as viajes_offline
from movimientos
where ocurrido_en >= date_trunc('day', now() at time zone 'America/Mexico_City') at time zone 'America/Mexico_City';

-- Conciliación: debe devolver 0 filas. Si no, hay un bug o una manipulación directa.
create view descuadres with (security_invoker = true) as
select c.id as cuenta_id, c.saldo_centavos, coalesce(sum(m.monto_centavos), 0) as suma_movimientos
  from cuentas c
  left join movimientos m on m.cuenta_id = c.id
 group by c.id
having c.saldo_centavos <> coalesce(sum(m.monto_centavos), 0);

-- Series para las gráficas del panel (día en curso, hora de CDMX).
create view recaudo_por_hora_hoy with (security_invoker = true) as
select extract(hour from ocurrido_en at time zone 'America/Mexico_City')::int as hora,
       sum(-monto_centavos) as recaudo_centavos,
       count(*)             as viajes
  from movimientos
 where tipo = 'cobro'
   and ocurrido_en >= date_trunc('day', now() at time zone 'America/Mexico_City') at time zone 'America/Mexico_City'
 group by 1;

create view recaudo_por_ruta_hoy with (security_invoker = true) as
select r.id as ruta_id, r.clave, r.nombre,
       coalesce(sum(-m.monto_centavos), 0) as recaudo_centavos,
       count(m.id)                         as viajes
  from rutas r
  left join movimientos m
    on m.ruta_id = r.id and m.tipo = 'cobro'
   and m.ocurrido_en >= date_trunc('day', now() at time zone 'America/Mexico_City') at time zone 'America/Mexico_City'
 group by r.id;

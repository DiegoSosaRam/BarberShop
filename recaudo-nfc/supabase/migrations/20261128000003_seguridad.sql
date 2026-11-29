-- =====================================================================
-- Migración 3: permisos y Row Level Security
--
-- Regla general: los clientes (app y panel) solo LEEN tablas. Toda escritura
-- que toca dinero o tarjetas pasa por funciones de la migración 2.
-- =====================================================================

alter table perfiles    enable row level security;
alter table cuentas     enable row level security;
alter table tarjetas    enable row level security;
alter table rutas       enable row level security;
alter table tarifas     enable row level security;
alter table unidades    enable row level security;
alter table validadores enable row level security;
alter table recargas    enable row level security;
alter table movimientos enable row level security;

-- ---------- Lectura ----------
create policy perfiles_lectura on perfiles for select to authenticated
  using (id = auth.uid() or es_staff());

create policy cuentas_lectura on cuentas for select to authenticated
  using (perfil_id = auth.uid() or es_staff());

create policy tarjetas_lectura on tarjetas for select to authenticated
  using (cuenta_id = mi_cuenta_id() or es_staff());

create policy recargas_lectura on recargas for select to authenticated
  using (cuenta_id = mi_cuenta_id() or es_staff());

create policy movimientos_lectura on movimientos for select to authenticated
  using (cuenta_id = mi_cuenta_id() or es_staff());

-- Catálogo público para usuarios con sesión (la app muestra rutas y tarifas).
create policy rutas_lectura    on rutas    for select to authenticated using (true);
create policy tarifas_lectura  on tarifas  for select to authenticated using (true);
create policy unidades_lectura on unidades for select to authenticated using (es_staff());
create policy validadores_lectura on validadores for select to authenticated using (es_staff());

-- ---------- Escritura directa (solo catálogos, solo admin) ----------
create policy perfiles_editar_propio on perfiles for update to authenticated
  using (id = auth.uid() or es_admin()) with check (id = auth.uid() or es_admin());

create policy rutas_admin       on rutas       for all to authenticated using (es_admin()) with check (es_admin());
create policy tarifas_admin     on tarifas     for all to authenticated using (es_admin()) with check (es_admin());
create policy unidades_admin    on unidades    for all to authenticated using (es_admin()) with check (es_admin());
create policy validadores_admin on validadores for all to authenticated using (es_admin()) with check (es_admin());

-- ---------- Privilegios de columna / tabla ----------
revoke all on all tables in schema public from anon;
revoke insert, update, delete on perfiles, cuentas, tarjetas, recargas, movimientos from authenticated;

-- El pasajero solo puede cambiar su nombre y teléfono; rol y tarifa los cambia un admin vía RPC.
grant update (nombre, telefono) on perfiles to authenticated;

-- El hash del API key de los validadores no sale nunca hacia el cliente.
revoke select on validadores from authenticated;
grant select (id, serie, unidad_id, activo, ultimo_heartbeat, version_firmware) on validadores to authenticated;
grant insert, update, delete on rutas, tarifas, unidades, validadores to authenticated;

-- ---------- Funciones ----------
-- Supabase concede EXECUTE a anon y authenticated por defecto: se revoca todo y se
-- vuelve a otorgar explícitamente.
revoke execute on all functions in schema public from public, anon, authenticated;

grant execute on function
  rol_actual(), es_admin(), es_staff(), mi_cuenta_id(),
  tarifa_para(uuid, uuid),
  vincular_tarjeta(text, text, text),
  cambiar_estado_tarjeta(uuid, estado_tarjeta),
  ajustar_saldo(uuid, bigint, text, text),
  emitir_tarjeta(text, text, tecnologia_nfc)
to authenticated;

-- Cobro y recarga SOLO desde Edge Functions con service_role (validador autenticado
-- por API key / webhook firmado). Nunca desde el navegador ni la app del pasajero.
grant execute on function
  cobrar_pasaje(text, uuid, text, timestamptz, boolean),
  acreditar_recarga(text, text, text, bigint, text, timestamptz, jsonb, text)
to service_role;

-- Cambio de rol / tarifa preferencial (admin).
create function asignar_rol_y_tarifa(
  p_perfil_id uuid, p_rol rol_usuario, p_tipo_tarifa tipo_tarifa, p_vigente_hasta date default null
) returns perfiles
language plpgsql security definer set search_path = public as $$
declare
  v perfiles;
begin
  if not es_admin() then
    raise exception 'solo administradores' using errcode = '42501';
  end if;
  update perfiles
     set rol = p_rol, tipo_tarifa = p_tipo_tarifa, tarifa_vigente_hasta = p_vigente_hasta
   where id = p_perfil_id
  returning * into v;
  return v;
end $$;
revoke execute on function asignar_rol_y_tarifa(uuid, rol_usuario, tipo_tarifa, date) from public, anon, authenticated;
grant execute on function asignar_rol_y_tarifa(uuid, rol_usuario, tipo_tarifa, date) to authenticated;

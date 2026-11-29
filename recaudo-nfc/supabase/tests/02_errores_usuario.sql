-- Pruebas de ERRORES DE USUARIO: lo que la gente real hace mal (pasajeros,
-- operadores y equipos en campo). Corre después de 01_pruebas.sql.
\set ON_ERROR_STOP on
\set QUIET on

insert into auth.users (id, email, raw_user_meta_data) values
  ('bbbbbbbb-0000-0000-0000-000000000001', 'carla@ejemplo.mx', '{}'),            -- se registró sin nombre
  ('bbbbbbbb-0000-0000-0000-000000000002', 'dario@ejemplo.mx', '{"nombre":"Darío"}'),
  ('bbbbbbbb-0000-0000-0000-000000000009', 'ops@ejemplo.mx',   '{"nombre":"Operadora"}');
update perfiles set rol = 'admin' where id = 'bbbbbbbb-0000-0000-0000-000000000009';

do $$ begin
  assert (select nombre from perfiles where id = 'bbbbbbbb-0000-0000-0000-000000000001') = 'carla',
    'registro sin nombre debe tomar el prefijo del correo';
  raise notice 'OK  registro sin nombre';
end $$;

-- =====================================================================
-- OPERADOR emitiendo tarjetas
-- =====================================================================
set role authenticated;
set request.jwt.claim.sub = 'bbbbbbbb-0000-0000-0000-000000000009';

do $$ begin
  -- Copió el UID con separadores y en minúsculas desde la app del lector.
  perform emitir_tarjeta('04:d1:e2:f3:a4:b5:c6', ' abc123 ');
  assert exists (select 1 from tarjetas where uid = '04D1E2F3A4B5C6'), 'UID con separadores debe normalizarse';
  raise notice 'OK  emitir: UID con ":" y minúsculas se normaliza';

  begin
    perform emitir_tarjeta('04D1E2F3A4B5C6', 'ZZZ999');
    assert false, 'UID duplicado debió fallar';
  exception when sqlstate 'P0010' then null; end;
  raise notice 'OK  emitir: UID duplicado da error claro';

  begin
    perform emitir_tarjeta('hola', 'ZZZ999');
    assert false, 'UID basura debió fallar';
  exception when sqlstate 'P0011' then null; end;
  begin
    perform emitir_tarjeta('04E1E2E3E4E5E6', '12');
    assert false, 'código corto debió fallar';
  exception when sqlstate 'P0011' then null; end;
  raise notice 'OK  emitir: UID inválido o código corto dan error claro';

  perform emitir_tarjeta('04E1E2E3E4E5E6', 'QWE789');
  perform emitir_tarjeta('04F1F2F3F4F5F6', 'RTY456');
end $$;

-- =====================================================================
-- PASAJERO vinculando tarjeta
-- =====================================================================
-- El atacante conoce el ID de una tarjeta ajena (lo obtuvo por fuera de la app).
reset role;
\o /dev/null
select set_config('prueba.tarjeta_ajena', (select id::text from tarjetas where uid = '04A23B1C5D6E80'), false);
\o
set role authenticated;
set request.jwt.claim.sub = 'bbbbbbbb-0000-0000-0000-000000000002';

do $$ begin
  -- El operador capturó 'abc123'; el pasajero escribe ' ABC123 ' (mayúsculas y espacio).
  perform vincular_tarjeta('04D1E2F3A4B5C6', ' ABC123 ');
  raise notice 'OK  vincular: código insensible a mayúsculas/espacios';

  -- Vincula dos veces la misma tarjeta (no recuerda si ya lo hizo).
  perform vincular_tarjeta('04D1E2F3A4B5C6', 'abc123');
  assert (select count(*) from tarjetas) = 1;
  raise notice 'OK  vincular: repetir la vinculación propia no falla ni duplica';

  -- Reporta como perdida una tarjeta que no es suya (UID que vio en otro lado).
  begin
    perform cambiar_estado_tarjeta(current_setting('prueba.tarjeta_ajena')::uuid, 'perdida');
    assert false, 'no puede reportar tarjeta ajena';
  exception when insufficient_privilege then null; end;
  raise notice 'OK  reportar: no puede tocar tarjetas ajenas';
end $$;

-- Fuerza bruta del código impreso: alguien leyó el UID y prueba códigos.
do $$
declare i int;
begin
  for i in 1..5 loop
    assert vincular_tarjeta('04E1E2E3E4E5E6', 'AAA00' || i)->>'resultado' = 'codigo_invalido';
  end loop;
  begin
    perform vincular_tarjeta('04E1E2E3E4E5E6', 'QWE789');   -- el código correcto
    assert false, 'tras 5 intentos fallidos debe bloquearse temporalmente';
  exception when sqlstate 'P0004' then null; end;
  raise notice 'OK  vincular: 5 intentos fallidos bloquean una hora';
end $$;

-- =====================================================================
-- VALIDADOR en campo
-- =====================================================================
reset role;
update tarjetas set cuenta_id = (select id from cuentas where perfil_id = 'bbbbbbbb-0000-0000-0000-000000000002')
 where uid = '04F1F2F3F4F5F6';
set role service_role;

do $$
declare
  v_val uuid := '33333333-0000-0000-0000-000000000002';
  v_ref text := (select referencia_spei from cuentas where perfil_id = 'bbbbbbbb-0000-0000-0000-000000000002');
  r jsonb;
begin
  perform acreditar_recarga('stp', 'DARIO-1', v_ref, 5000);

  -- Doble tap: el pasajero pasa la tarjeta dos veces seguidas por no ver la luz.
  r := cobrar_pasaje('04D1E2F3A4B5C6', v_val, 'd-1', now());
  assert r->>'resultado' = 'aprobado', r::text;
  r := cobrar_pasaje('04D1E2F3A4B5C6', v_val, 'd-2', now() + interval '4 seconds');
  assert r->>'resultado' = 'tap_repetido', 'doble tap no debe cobrar dos veces: ' || r::text;
  assert (select saldo_centavos from cuentas where perfil_id = 'bbbbbbbb-0000-0000-0000-000000000002') = 3900;
  raise notice 'OK  doble tap en el mismo validador no cobra dos veces';

  -- Pero sí puede pagar el pasaje de un acompañante con OTRA tarjeta de su cuenta.
  r := cobrar_pasaje('04F1F2F3F4F5F6', v_val, 'd-3', now() + interval '5 seconds');
  assert r->>'resultado' = 'aprobado', 'segunda tarjeta de la misma cuenta sí cobra: ' || r::text;
  raise notice 'OK  acompañante con otra tarjeta sí se cobra';

  -- Reloj del validador adelantado dos días (batería del RTC muerta).
  -- (otro camión, para no confundirlo con el doble tap de arriba)
  r := cobrar_pasaje('04D1E2F3A4B5C6', '33333333-0000-0000-0000-000000000001', 'd-4', now() + interval '2 days', true);
  assert r->>'resultado' = 'aprobado', r::text;
  assert (select ocurrido_en from movimientos where idempotency_key = 'd-4') <= now() + interval '5 minutes',
    'una hora futura del validador no debe guardarse tal cual';
  raise notice 'OK  hora futura del validador se corrige a la del servidor';
end $$;

-- Tarjeta reportada perdida, tap con red.
reset role;
update tarjetas set estado = 'perdida' where uid = '04F1F2F3F4F5F6';
set role service_role;
do $$
declare r jsonb;
begin
  r := cobrar_pasaje('04F1F2F3F4F5F6', '33333333-0000-0000-0000-000000000002', 'd-5', now() + interval '3 minutes');
  assert r->>'resultado' = 'tarjeta_perdida', r::text;
  assert not exists (select 1 from movimientos where idempotency_key = 'd-5');
  raise notice 'OK  tarjeta perdida se rechaza sin cobrar';
end $$;

-- Deuda offline + recarga: la deuda se descuenta sola.
do $$
declare
  v_ref text := (select referencia_spei from cuentas where perfil_id = 'bbbbbbbb-0000-0000-0000-000000000002');
  s0 bigint;
begin
  perform cobrar_pasaje('04D1E2F3A4B5C6', '33333333-0000-0000-0000-000000000001', 'off-' || g, now() - interval '3 hours' + g * interval '1 minute', true)
    from generate_series(1, 4) g;
  s0 := (select saldo_centavos from cuentas where perfil_id = 'bbbbbbbb-0000-0000-0000-000000000002');
  assert s0 < 0, 'debe haber deuda: ' || s0;
  perform acreditar_recarga('stp', 'DARIO-2', v_ref, 10000);
  assert (select saldo_centavos from cuentas where perfil_id = 'bbbbbbbb-0000-0000-0000-000000000002') = s0 + 10000;
  raise notice 'OK  la deuda offline se descuenta de la siguiente recarga';
end $$;

-- El proveedor reenvía la misma clave de rastreo con OTRO monto (error del proveedor).
do $$
declare
  v_ref text := (select referencia_spei from cuentas where perfil_id = 'bbbbbbbb-0000-0000-0000-000000000002');
  s0 bigint := (select saldo_centavos from cuentas where perfil_id = 'bbbbbbbb-0000-0000-0000-000000000002');
  r jsonb;
begin
  r := acreditar_recarga('stp', 'DARIO-2', v_ref, 99999);
  assert (r->>'duplicado')::boolean;
  assert (select saldo_centavos from cuentas where perfil_id = 'bbbbbbbb-0000-0000-0000-000000000002') = s0;
  raise notice 'OK  clave de rastreo repetida con otro monto no altera el saldo';
end $$;

-- =====================================================================
-- ADMIN ajustando saldos
-- =====================================================================
reset role;
set role authenticated;
set request.jwt.claim.sub = 'bbbbbbbb-0000-0000-0000-000000000009';

do $$
declare
  v_cta uuid := (select id from cuentas where perfil_id = 'bbbbbbbb-0000-0000-0000-000000000002');
  s0 bigint := (select saldo_centavos from cuentas where id = v_cta);
begin
  -- Doble clic en "Registrar ajuste": misma clave => un solo movimiento.
  perform ajustar_saldo(v_cta, 1100, 'Cobro duplicado por validador', 'ajuste-ui-1');
  perform ajustar_saldo(v_cta, 1100, 'Cobro duplicado por validador', 'ajuste-ui-1');
  assert (select saldo_centavos from cuentas where id = v_cta) = s0 + 1100, 'doble clic no debe duplicar el ajuste';
  raise notice 'OK  ajuste: doble clic no duplica';

  -- Teclea 1100000 en vez de 11.00 (o le sobran ceros).
  begin
    perform ajustar_saldo(v_cta, 110000000, 'dedazo', 'ajuste-ui-2');
    assert false, 'monto absurdo debió rechazarse';
  exception when sqlstate 'P0020' then null; end;
  raise notice 'OK  ajuste: monto fuera de rango se rechaza';

  begin
    perform ajustar_saldo(v_cta, 0, 'nada', 'ajuste-ui-3');
    assert false, 'ajuste de 0 no tiene sentido';
  exception when sqlstate 'P0020' then null; end;

  begin
    perform ajustar_saldo(v_cta, -499999, 'quitar de más', 'ajuste-ui-4');  -- dentro del tope, pero mayor al saldo
    assert false, 'ajuste que deja saldo negativo debió rechazarse';
  exception when sqlstate 'P0021' then null; end;

  begin
    perform ajustar_saldo(v_cta, 500, '   ', 'ajuste-ui-5');
    assert false, 'nota en blanco';
  exception when sqlstate 'P0022' then null; end;
  raise notice 'OK  ajuste: monto 0, saldo negativo y nota vacía se rechazan';
end $$;

reset role;
do $$ begin
  assert (select count(*) from descuadres) = 0, 'tras todos los errores, el libro debe seguir cuadrado';
  raise notice 'OK  el libro sigue cuadrado después de todos los errores';
end $$;

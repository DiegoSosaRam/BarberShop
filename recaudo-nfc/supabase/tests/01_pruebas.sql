-- Pruebas de la lógica de dinero y permisos. Corre con tests/correr.sh
\set ON_ERROR_STOP on
\set QUIET on

-- Usuarios
insert into auth.users (id, email, raw_user_meta_data) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'ana@ejemplo.mx',  '{"nombre":"Ana López"}'),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'beto@ejemplo.mx', '{"nombre":"Beto Ruiz"}'),
  ('aaaaaaaa-0000-0000-0000-000000000003', 'admin@ejemplo.mx','{"nombre":"Admin"}');
update perfiles set rol = 'admin' where id = 'aaaaaaaa-0000-0000-0000-000000000003';

do $$ begin
  assert (select count(*) from cuentas) = 3, 'cada usuario debe tener cuenta';
  assert (select nombre from perfiles where id = 'aaaaaaaa-0000-0000-0000-000000000001') = 'Ana López';
  raise notice 'OK  alta automática de perfil y cuenta';
end $$;

-- ===== Como Ana (pasajera) =====
set role authenticated;
set request.jwt.claim.sub = 'aaaaaaaa-0000-0000-0000-000000000001';

do $$ begin
  assert vincular_tarjeta('04A23B1C5D6E80', '000000')->>'resultado' = 'codigo_invalido',
    'código incorrecto debió rechazarse';
  perform vincular_tarjeta('04a23b1c5d6e80', '5D6E80', 'Mi tarjeta');
  assert (select count(*) from tarjetas) = 1, 'Ana solo ve su tarjeta';
  raise notice 'OK  vinculación con código impreso (UID en minúsculas normalizado)';
end $$;

do $$ begin
  begin
    perform cobrar_pasaje('04A23B1C5D6E80', '33333333-0000-0000-0000-000000000001', 'x');
    assert false, 'un pasajero no puede cobrar';
  exception when insufficient_privilege then null; end;
  begin
    update cuentas set saldo_centavos = 999999;
    assert false, 'un pasajero no puede tocar su saldo';
  exception when insufficient_privilege then null; end;
  begin
    update perfiles set rol = 'admin' where id = auth.uid();
    assert false, 'un pasajero no puede auto-promoverse';
  exception when insufficient_privilege then null; end;
  begin
    perform cambiar_estado_tarjeta((select id from tarjetas limit 1), 'activa');
    assert false, 'pasajero no reactiva';
  exception when insufficient_privilege then null; end;
  raise notice 'OK  pasajero no puede cobrar, editar saldo, cambiar rol ni reactivar';
end $$;

-- ===== Webhook SPEI (service_role) =====
reset role;
set role service_role;

do $$
declare
  v_ref text := (select referencia_spei from cuentas where perfil_id = 'aaaaaaaa-0000-0000-0000-000000000001');
  r jsonb;
begin
  r := acreditar_recarga('stp', 'RASTREO001', v_ref, 5000, 'ANA LOPEZ');
  assert r->>'resultado' = 'acreditada', r::text;
  r := acreditar_recarga('stp', 'RASTREO001', v_ref, 5000, 'ANA LOPEZ');
  assert (r->>'duplicado')::boolean, 'webhook repetido no debe duplicar';
  assert (select saldo_centavos from cuentas where referencia_spei = v_ref) = 5000;
  r := acreditar_recarga('stp', 'RASTREO002', '0000000', 10000, 'DESCONOCIDO');
  assert r->>'resultado' = 'en_revision', r::text;
  raise notice 'OK  recarga SPEI idempotente; referencia inválida queda en revisión';
end $$;

-- ===== Validador (service_role) =====
do $$
declare
  r jsonb;
  v_val uuid := '33333333-0000-0000-0000-000000000001';
begin
  r := cobrar_pasaje('04A23B1C5D6E80', v_val, 'tap-1', now() - interval '50 minutes');
  assert r->>'resultado' = 'aprobado' and (r->>'saldo_centavos')::int = 3900, r::text;
  r := cobrar_pasaje('04A23B1C5D6E80', v_val, 'tap-1', now() - interval '50 minutes');
  assert (r->>'duplicado')::boolean and (r->>'saldo_centavos')::int = 3900, r::text;
  perform cobrar_pasaje('04A23B1C5D6E80', v_val, 'tap-2', now() - interval '40 minutes');
  perform cobrar_pasaje('04A23B1C5D6E80', v_val, 'tap-3', now() - interval '30 minutes');
  perform cobrar_pasaje('04A23B1C5D6E80', v_val, 'tap-4', now() - interval '20 minutes'); -- quedan 600
  r := cobrar_pasaje('04A23B1C5D6E80', v_val, 'tap-4b', now() - interval '10 minutes');  -- 600 < 1100
  assert r->>'resultado' = 'saldo_insuficiente', r::text;
  r := cobrar_pasaje('04A23B1C5D6E80', v_val, 'tap-5-offline', now() - interval '1 hour', true);
  assert r->>'resultado' = 'aprobado' and (r->>'saldo_centavos')::int = -500, r::text;
  r := cobrar_pasaje('04B77C2A9F1180', v_val, 'tap-6');
  assert r->>'resultado' = 'tarjeta_no_registrada', r::text;
  r := cobrar_pasaje('04A23B1C5D6E80', '33333333-0000-0000-0000-0000000000ff', 'tap-7');
  assert r->>'resultado' = 'validador_no_asignado', r::text;
  raise notice 'OK  cobro idempotente, saldo insuficiente online, deuda offline';
end $$;

reset role;
do $$ begin
  assert exists (select 1 from lista_negra_validadores where uid = '04A23B1C5D6E80'),
    'tarjeta con saldo negativo debe estar en lista negra';
  raise notice 'OK  lista negra para validadores offline';
end $$;

-- Tarifa estudiante: vigente vs vencida
update perfiles set tipo_tarifa = 'estudiante', tarifa_vigente_hasta = current_date + 30
 where id = 'aaaaaaaa-0000-0000-0000-000000000001';
do $$ begin
  assert tarifa_para('aaaaaaaa-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000001') = 550;
  update perfiles set tarifa_vigente_hasta = current_date - 1 where id = 'aaaaaaaa-0000-0000-0000-000000000001';
  assert tarifa_para('aaaaaaaa-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000001') = 1100;
  raise notice 'OK  tarifa preferencial solo si está vigente';
end $$;

-- ===== Beto no ve nada de Ana =====
set role authenticated;
set request.jwt.claim.sub = 'aaaaaaaa-0000-0000-0000-000000000002';
do $$ begin
  assert (select count(*) from movimientos) = 0, 'Beto no debe ver movimientos ajenos';
  assert (select count(*) from cuentas) = 1, 'Beto solo ve su cuenta';
  assert (select count(*) from tarjetas) = 0;
  begin
    perform vincular_tarjeta('04A23B1C5D6E80', '5D6E80');
    assert false, 'no puede robar tarjeta ajena';
  exception when sqlstate 'P0002' then null; end;
  raise notice 'OK  aislamiento entre pasajeros (RLS)';
end $$;

-- ===== Admin =====
set request.jwt.claim.sub = 'aaaaaaaa-0000-0000-0000-000000000003';
do $$ begin
  assert (select count(*) from movimientos) >= 5, 'admin ve todo';
  perform ajustar_saldo(
    (select id from cuentas where perfil_id = 'aaaaaaaa-0000-0000-0000-000000000001'), 500, 'Cortesía por falla de validador');
  assert (select saldo_centavos from cuentas where perfil_id = 'aaaaaaaa-0000-0000-0000-000000000001') = 0;
  raise notice 'OK  admin ve todo y ajusta saldo con nota';
end $$;

reset role;
do $$ begin
  begin
    delete from movimientos;
    assert false, 'libro mayor debe ser inmutable';
  exception when raise_exception then null; end;
  assert (select count(*) from descuadres) = 0, 'saldo de cuentas = suma de movimientos';
  raise notice 'OK  libro mayor inmutable y cuadrado';
end $$;

do $$ begin
  assert (select sum(viajes) from recaudo_por_ruta_hoy) >= 1;
  assert (select count(*) from recaudo_por_hora_hoy) >= 1;
  raise notice 'OK  vistas del panel';
end $$;

-- Datos de ejemplo para desarrollo local (supabase db reset los carga).
insert into rutas (id, clave, nombre, tarifa_base_centavos) values
  ('11111111-0000-0000-0000-000000000001', 'R-01', 'Centro – Tlaquepaque', 1100),
  ('11111111-0000-0000-0000-000000000002', 'R-02', 'Mercado – Universidad', 1100),
  ('11111111-0000-0000-0000-000000000003', 'R-03', 'Periférico Norte', 1300);

insert into tarifas (ruta_id, tipo_tarifa, monto_centavos)
select id, t.tipo::tipo_tarifa, t.monto from rutas,
  (values ('estudiante', 550), ('adulto_mayor', 0), ('discapacidad', 0)) as t(tipo, monto);

insert into unidades (id, economico, placa, ruta_id) values
  ('22222222-0000-0000-0000-000000000001', '0142', 'JAL-123-A', '11111111-0000-0000-0000-000000000001'),
  ('22222222-0000-0000-0000-000000000002', '0217', 'JAL-456-B', '11111111-0000-0000-0000-000000000002'),
  ('22222222-0000-0000-0000-000000000003', '0388', 'JAL-789-C', '11111111-0000-0000-0000-000000000003');

-- API key de desarrollo: "dev-validador-0142" (en producción se generan aleatorios).
insert into validadores (id, serie, unidad_id, api_key_hash, version_firmware) values
  ('33333333-0000-0000-0000-000000000001', 'VAL-0142', '22222222-0000-0000-0000-000000000001',
   encode(extensions.digest('dev-validador-0142', 'sha256'), 'hex'), '0.1.0'),
  ('33333333-0000-0000-0000-000000000002', 'VAL-0217', '22222222-0000-0000-0000-000000000002',
   encode(extensions.digest('dev-validador-0217', 'sha256'), 'hex'), '0.1.0');

-- Tarjetas pre-emitidas (código impreso = últimos 6 del UID en desarrollo).
insert into tarjetas (uid, codigo_vinculacion_hash, tecnologia) values
  ('04A23B1C5D6E80', encode(extensions.digest('5D6E80', 'sha256'), 'hex'), 'desfire_ev3'),
  ('04B77C2A9F1180', encode(extensions.digest('9F1180', 'sha256'), 'hex'), 'desfire_ev3'),
  ('04C01D3E4A2280', encode(extensions.digest('4A2280', 'sha256'), 'hex'), 'desfire_ev3');

-- =====================================================================
-- Pasaje · Sistema de recaudo NFC
-- Migración 1: esquema base
--
-- Modelo "account-based": el saldo vive en la nube (tabla cuentas) y la
-- tarjeta NFC es solo un identificador. Montos SIEMPRE en centavos (bigint),
-- nunca en numeric/float, para evitar errores de redondeo.
-- =====================================================================

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

-- ---------- Tipos ----------
create type rol_usuario      as enum ('pasajero', 'operador', 'admin');
create type tipo_tarifa      as enum ('general', 'estudiante', 'adulto_mayor', 'discapacidad');
create type estado_tarjeta   as enum ('activa', 'bloqueada', 'perdida', 'baja');
create type tecnologia_nfc   as enum ('desfire_ev3', 'desfire_ev2', 'ultralight_c', 'mifare_classic', 'otra');
create type tipo_movimiento  as enum ('recarga', 'cobro', 'ajuste', 'reverso');
create type estado_recarga   as enum ('acreditada', 'rechazada', 'en_revision');

-- ---------- Personas y cuentas ----------
create table perfiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  nombre        text not null,
  telefono      text,
  rol           rol_usuario not null default 'pasajero',
  tipo_tarifa   tipo_tarifa not null default 'general',
  -- Fecha hasta la que es válido el descuento (credencial de estudiante, INAPAM, etc.)
  tarifa_vigente_hasta date,
  creado_en     timestamptz not null default now()
);

create table cuentas (
  id               uuid primary key default gen_random_uuid(),
  perfil_id        uuid not null unique references perfiles (id) on delete restrict,
  -- Puede quedar negativo SOLO por cobros offline que se concilian tarde (el viaje
  -- ya ocurrió). La deuda se descuenta en la siguiente recarga. Los cobros online
  -- nunca dejan saldo negativo: eso lo valida cobrar_pasaje().
  saldo_centavos   bigint not null default 0,
  -- Referencia numérica SPEI (7 dígitos) con la que el banco/proveedor identifica la recarga.
  referencia_spei  char(7) not null unique,
  -- CLABE única por usuario (STP/Openpay la asignan). Si existe, es el método preferido:
  -- el usuario no tiene que acordarse de capturar la referencia en su app bancaria.
  clabe            char(18) unique check (clabe ~ '^[0-9]{18}$'),
  creado_en        timestamptz not null default now(),
  actualizado_en   timestamptz not null default now()
);

create table tarjetas (
  id           uuid primary key default gen_random_uuid(),
  -- UID en hexadecimal mayúsculas, sin separadores (ej. 04A23B1C5D6E80)
  uid          text not null unique check (uid ~ '^[0-9A-F]{8,20}$'),
  cuenta_id    uuid references cuentas (id) on delete set null,
  alias        text,
  -- Código impreso en el reverso de la tarjeta (hash SHA-256). Demuestra posesión
  -- física al vincularla desde la app; leer el UID por NFC no basta.
  codigo_vinculacion_hash text,
  estado       estado_tarjeta not null default 'activa',
  tecnologia   tecnologia_nfc not null default 'desfire_ev3',
  emitida_en   timestamptz not null default now(),
  ultimo_uso   timestamptz
);
create index tarjetas_cuenta_idx on tarjetas (cuenta_id);

-- ---------- Operación de transporte ----------
create table rutas (
  id                    uuid primary key default gen_random_uuid(),
  clave                 text not null unique,
  nombre                text not null,
  tarifa_base_centavos  bigint not null check (tarifa_base_centavos > 0),
  activa                boolean not null default true
);

-- Tarifa diferenciada por ruta y tipo de pasajero. Si no hay fila, aplica tarifa_base.
create table tarifas (
  ruta_id        uuid not null references rutas (id) on delete cascade,
  tipo_tarifa    tipo_tarifa not null,
  monto_centavos bigint not null check (monto_centavos >= 0),
  primary key (ruta_id, tipo_tarifa)
);

create table unidades (
  id          uuid primary key default gen_random_uuid(),
  economico   text not null unique,   -- número económico pintado en el camión
  placa       text,
  ruta_id     uuid references rutas (id) on delete set null,
  activa      boolean not null default true
);

create table validadores (
  id                uuid primary key default gen_random_uuid(),
  serie             text not null unique,
  unidad_id         uuid references unidades (id) on delete set null,
  -- Hash SHA-256 del API key del equipo. El key en claro nunca se guarda.
  api_key_hash      text not null,
  activo            boolean not null default true,
  ultimo_heartbeat  timestamptz,
  version_firmware  text
);

-- ---------- Dinero ----------
create table recargas (
  id              uuid primary key default gen_random_uuid(),
  cuenta_id       uuid references cuentas (id),
  monto_centavos  bigint not null check (monto_centavos > 0),
  estado          estado_recarga not null,
  proveedor       text not null,                 -- 'stp', 'openpay', 'manual', ...
  clave_rastreo   text not null,                 -- clave de rastreo SPEI: llave de idempotencia
  referencia      text,
  ordenante       text,
  motivo_rechazo  text,
  recibida_en     timestamptz not null default now(),
  payload         jsonb,
  unique (proveedor, clave_rastreo)
);
create index recargas_cuenta_idx on recargas (cuenta_id, recibida_en desc);

-- Libro mayor: append-only. El saldo de cuentas debe ser igual a la suma de movimientos.
create table movimientos (
  id                bigint generated always as identity primary key,
  cuenta_id         uuid not null references cuentas (id),
  tarjeta_id        uuid references tarjetas (id),
  tipo              tipo_movimiento not null,
  monto_centavos    bigint not null,            -- positivo = abono, negativo = cargo
  saldo_resultante  bigint not null,
  validador_id      uuid references validadores (id),
  ruta_id           uuid references rutas (id),
  recarga_id        uuid references recargas (id),
  offline           boolean not null default false,
  idempotency_key   text not null unique,
  ocurrido_en       timestamptz not null,       -- hora del tap/depósito
  registrado_en     timestamptz not null default now(),
  nota              text
);
create index movimientos_cuenta_idx on movimientos (cuenta_id, ocurrido_en desc);
create index movimientos_fecha_idx  on movimientos (ocurrido_en desc);
create index movimientos_tarjeta_idx on movimientos (tarjeta_id, ocurrido_en desc);  -- detección de doble tap

-- El libro mayor no se edita ni se borra: los errores se corrigen con 'reverso' o 'ajuste'.
create function bloquear_cambios_movimientos() returns trigger
language plpgsql as $$
begin
  raise exception 'movimientos es append-only; usa un reverso o ajuste';
end $$;

create trigger movimientos_inmutables
  before update or delete on movimientos
  for each row execute function bloquear_cambios_movimientos();

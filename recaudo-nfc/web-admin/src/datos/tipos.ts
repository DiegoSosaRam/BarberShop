export type Rol = "pasajero" | "operador" | "admin";
export type TipoTarifa = "general" | "estudiante" | "adulto_mayor" | "discapacidad";
export type EstadoTarjeta = "activa" | "bloqueada" | "perdida" | "baja";
export type TipoMovimiento = "recarga" | "cobro" | "ajuste" | "reverso";
export type EstadoRecarga = "acreditada" | "rechazada" | "en_revision";

export interface Resumen {
  recaudo_centavos: number;
  viajes: number;
  recargas_centavos: number;
  num_recargas: number;
  viajes_offline: number;
}

export interface PuntoHora { hora: number; recaudo_centavos: number; viajes: number }
export interface PuntoRuta { ruta_id: string; clave: string; nombre: string; recaudo_centavos: number; viajes: number }

export interface Pasajero {
  id: string;
  nombre: string;
  telefono: string | null;
  rol: Rol;
  tipo_tarifa: TipoTarifa;
  tarifa_vigente_hasta: string | null;
  cuenta_id: string;
  saldo_centavos: number;
  referencia_spei: string;
  clabe: string | null;
  num_tarjetas: number;
}

export interface Tarjeta {
  id: string;
  uid: string;
  alias: string | null;
  estado: EstadoTarjeta;
  tecnologia: string;
  emitida_en: string;
  ultimo_uso: string | null;
  titular: string | null;
  saldo_centavos: number | null;
}

export interface Recarga {
  id: string;
  monto_centavos: number;
  estado: EstadoRecarga;
  proveedor: string;
  clave_rastreo: string;
  referencia: string | null;
  ordenante: string | null;
  recibida_en: string;
  titular: string | null;
  motivo_rechazo: string | null;
}

export interface Movimiento {
  id: number;
  tipo: TipoMovimiento;
  monto_centavos: number;
  saldo_resultante: number;
  ocurrido_en: string;
  offline: boolean;
  titular: string | null;
  ruta: string | null;
  unidad: string | null;
  nota: string | null;
}

export interface Ruta {
  id: string;
  clave: string;
  nombre: string;
  tarifa_base_centavos: number;
  activa: boolean;
  tarifas: { tipo_tarifa: TipoTarifa; monto_centavos: number }[];
}

export interface Unidad { id: string; economico: string; placa: string | null; ruta: string | null; activa: boolean }

export interface Validador {
  id: string;
  serie: string;
  unidad: string | null;
  activo: boolean;
  ultimo_heartbeat: string | null;
  version_firmware: string | null;
}

export interface Datos {
  modo: "demo" | "supabase";
  resumen(): Promise<Resumen>;
  recaudoPorHora(): Promise<PuntoHora[]>;
  recaudoPorRuta(): Promise<PuntoRuta[]>;
  pasajeros(): Promise<Pasajero[]>;
  tarjetas(): Promise<Tarjeta[]>;
  recargas(): Promise<Recarga[]>;
  movimientos(): Promise<Movimiento[]>;
  rutas(): Promise<Ruta[]>;
  unidades(): Promise<Unidad[]>;
  validadores(): Promise<Validador[]>;
  cambiarEstadoTarjeta(id: string, estado: EstadoTarjeta): Promise<void>;
  emitirTarjeta(uid: string, codigo: string): Promise<void>;
  /** `clave` identifica el envío del formulario: reenviarlo no duplica el ajuste. */
  ajustarSaldo(cuentaId: string, montoCentavos: number, nota: string, clave: string): Promise<void>;
}

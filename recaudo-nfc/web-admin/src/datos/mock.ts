// Datos de demostración en memoria. Se usan cuando no hay VITE_SUPABASE_URL,
// para poder revisar el diseño y los flujos sin backend.
import { normalizarUid } from "./entrada";
import type {
  Datos, EstadoTarjeta, Movimiento, Pasajero, PuntoHora, Recarga, Ruta, Tarjeta, Unidad, Validador,
} from "./tipos";

// PRNG determinista: la demo se ve igual en cada recarga de página.
let semilla = 42;
const azar = () => ((semilla = (semilla * 16807) % 2147483647) - 1) / 2147483646;
const elegir = <T,>(xs: T[]) => xs[Math.floor(azar() * xs.length)];
const uid = () => "04" + Array.from({ length: 6 }, () => Math.floor(azar() * 256).toString(16).padStart(2, "0")).join("").toUpperCase();
const id = () => crypto.randomUUID();

const nombres = ["María Guadalupe", "José Luis", "Ana Sofía", "Juan Carlos", "Fernanda", "Miguel Ángel", "Ximena",
  "Luis Fernando", "Daniela", "Alejandro", "Citlali", "Jorge", "Itzel", "Ricardo", "Valeria", "Emiliano",
  "Regina", "Santiago", "Paola", "Héctor", "Yareli", "Rodrigo", "Andrea", "Tonatiuh"];
const apellidos = ["Hernández", "García", "Martínez", "López", "González", "Pérez", "Rodríguez", "Sánchez",
  "Ramírez", "Cruz", "Flores", "Gómez", "Morales", "Vázquez", "Jiménez", "Reyes", "Mendoza", "Ruiz"];

const rutas: Ruta[] = [
  { id: "r1", clave: "R-01", nombre: "Centro – Tlaquepaque", tarifa_base_centavos: 1100, activa: true, tarifas: [] },
  { id: "r2", clave: "R-02", nombre: "Mercado – Universidad", tarifa_base_centavos: 1100, activa: true, tarifas: [] },
  { id: "r3", clave: "R-03", nombre: "Periférico Norte", tarifa_base_centavos: 1300, activa: true, tarifas: [] },
  { id: "r4", clave: "R-04", nombre: "Santa Tere – Zapopan", tarifa_base_centavos: 1100, activa: true, tarifas: [] },
];
for (const r of rutas) {
  r.tarifas = [
    { tipo_tarifa: "estudiante", monto_centavos: Math.round(r.tarifa_base_centavos / 2) },
    { tipo_tarifa: "adulto_mayor", monto_centavos: 0 },
    { tipo_tarifa: "discapacidad", monto_centavos: 0 },
  ];
}

const unidades: Unidad[] = Array.from({ length: 12 }, (_, i) => ({
  id: id(),
  economico: String(100 + i * 23).padStart(4, "0"),
  placa: `JAL-${100 + i * 7}-${String.fromCharCode(65 + (i % 26))}`,
  ruta: rutas[i % rutas.length].clave,
  activa: i !== 9,
}));

const ahora = Date.now();
const validadores: Validador[] = unidades.map((u, i) => ({
  id: id(),
  serie: `VAL-${u.economico}`,
  unidad: u.economico,
  activo: u.activa,
  ultimo_heartbeat: i === 4 ? new Date(ahora - 47 * 60000).toISOString()
    : i === 9 ? new Date(ahora - 3 * 86400000).toISOString()
    : new Date(ahora - Math.floor(azar() * 4) * 60000).toISOString(),
  version_firmware: i % 5 === 0 ? "0.9.2" : "1.0.1",
}));

const tiposTarifa = ["general", "general", "general", "general", "estudiante", "estudiante", "adulto_mayor", "discapacidad"] as const;

const pasajeros: Pasajero[] = Array.from({ length: 36 }, () => {
  const nombre = `${elegir(nombres)} ${elegir(apellidos)} ${elegir(apellidos)}`;
  const tt = elegir([...tiposTarifa]);
  return {
    id: id(),
    nombre,
    telefono: `33 ${Math.floor(1000 + azar() * 8999)} ${Math.floor(1000 + azar() * 8999)}`,
    rol: "pasajero",
    tipo_tarifa: tt,
    tarifa_vigente_hasta: tt === "general" ? null : "2027-07-31",
    cuenta_id: id(),
    saldo_centavos: Math.floor(azar() * 40) * 550 - (azar() < 0.06 ? 1650 : 0),
    referencia_spei: String(Math.floor(azar() * 9999999)).padStart(7, "0"),
    clabe: azar() < 0.7 ? "646180" + String(Math.floor(azar() * 1e12)).padStart(12, "0") : null,
    num_tarjetas: 1,
  };
});

const tecnologias = ["desfire_ev3", "desfire_ev3", "desfire_ev3", "ultralight_c"];
const tarjetas: Tarjeta[] = pasajeros.map((p, i) => ({
  id: id(),
  uid: uid(),
  alias: i % 4 === 0 ? "Tarjeta principal" : null,
  estado: (i === 3 ? "bloqueada" : i === 11 ? "perdida" : "activa") as EstadoTarjeta,
  tecnologia: elegir(tecnologias),
  emitida_en: new Date(ahora - Math.floor(azar() * 200) * 86400000).toISOString(),
  ultimo_uso: new Date(ahora - Math.floor(azar() * 3000) * 60000).toISOString(),
  titular: p.nombre,
  saldo_centavos: p.saldo_centavos,
}));
for (let i = 0; i < 6; i++) {
  tarjetas.push({
    id: id(), uid: uid(), alias: null, estado: "activa", tecnologia: "desfire_ev3",
    emitida_en: new Date(ahora - Math.floor(azar() * 10) * 86400000).toISOString(),
    ultimo_uso: null, titular: null, saldo_centavos: null,
  });
}

// Curva de demanda típica: picos 7–8 h y 18–19 h.
const demanda = [0, 0, 0, 0, 0, 12, 48, 96, 88, 54, 40, 38, 42, 46, 50, 52, 60, 78, 92, 80, 52, 30, 14, 4];
const horaActual = new Date().getHours();
const porHora: PuntoHora[] = demanda
  .map((d, hora) => {
    const viajes = hora > horaActual ? 0 : Math.round(d * 9 * (0.85 + azar() * 0.3));
    return { hora, viajes, recaudo_centavos: viajes * 1040 };
  })
  .filter((p) => p.hora >= 5 && p.hora <= 23);

const bancos = ["BBVA", "Santander", "Banorte", "Nu", "Mercado Pago", "HSBC", "Spin by OXXO"];
const recargas: Recarga[] = Array.from({ length: 28 }, (_, i) => {
  const p = elegir(pasajeros);
  const revision = i === 2 || i === 9;
  return {
    id: id(),
    monto_centavos: elegir([5000, 10000, 10000, 20000, 15000, 30000, 50000]),
    estado: revision ? "en_revision" : "acreditada",
    proveedor: "stp",
    clave_rastreo: `${elegir(bancos).slice(0, 4).toUpperCase().replace(/\s/g, "")}${String(Math.floor(azar() * 1e10)).padStart(10, "0")}`,
    referencia: revision ? "1234567" : p.referencia_spei,
    ordenante: revision ? `${elegir(nombres)} ${elegir(apellidos)}`.toUpperCase() : p.nombre.toUpperCase(),
    recibida_en: new Date(ahora - i * 37 * 60000 - Math.floor(azar() * 30) * 60000).toISOString(),
    titular: revision ? null : p.nombre,
    motivo_rechazo: revision ? "referencia no encontrada" : null,
  };
});

let movId = 90000;
const movimientos: Movimiento[] = [];
for (let i = 0; i < 80; i++) {
  const p = elegir(pasajeros);
  const esRecarga = azar() < 0.12;
  const ruta = elegir(rutas);
  const monto = esRecarga ? elegir([5000, 10000, 20000]) : -(p.tipo_tarifa === "estudiante" ? ruta.tarifa_base_centavos / 2 : p.tipo_tarifa === "general" ? ruta.tarifa_base_centavos : 0);
  movimientos.push({
    id: movId--,
    tipo: esRecarga ? "recarga" : "cobro",
    monto_centavos: monto,
    saldo_resultante: Math.max(-1100, p.saldo_centavos + Math.floor(azar() * 5000)),
    ocurrido_en: new Date(ahora - i * 4 * 60000 - Math.floor(azar() * 3) * 60000).toISOString(),
    offline: !esRecarga && azar() < 0.08,
    titular: p.nombre,
    ruta: esRecarga ? null : ruta.clave,
    unidad: esRecarga ? null : elegir(unidades).economico,
    nota: null,
  });
}

const clavesAjuste = new Set<string>();

const espera = <T,>(v: T) => new Promise<T>((r) => setTimeout(() => r(structuredClone(v)), 120));

export const datosDemo: Datos = {
  modo: "demo",
  resumen: () => {
    const viajes = porHora.reduce((s, p) => s + p.viajes, 0);
    const hoy = recargas.filter((r) => Date.now() - new Date(r.recibida_en).getTime() < 86400000 && r.estado === "acreditada");
    return espera({
      recaudo_centavos: porHora.reduce((s, p) => s + p.recaudo_centavos, 0),
      viajes,
      recargas_centavos: hoy.reduce((s, r) => s + r.monto_centavos, 0),
      num_recargas: hoy.length,
      viajes_offline: Math.round(viajes * 0.031),
    });
  },
  recaudoPorHora: () => espera(porHora),
  recaudoPorRuta: () => {
    const total = porHora.reduce((s, p) => s + p.viajes, 0);
    const pesos = [0.34, 0.27, 0.22, 0.17];
    return espera(rutas.map((r, i) => {
      const viajes = Math.round(total * pesos[i]);
      return { ruta_id: r.id, clave: r.clave, nombre: r.nombre, viajes, recaudo_centavos: viajes * r.tarifa_base_centavos * 0.94 };
    }));
  },
  pasajeros: () => espera(pasajeros),
  tarjetas: () => espera(tarjetas),
  recargas: () => espera(recargas),
  movimientos: () => espera(movimientos),
  rutas: () => espera(rutas),
  unidades: () => espera(unidades),
  validadores: () => espera(validadores),
  async cambiarEstadoTarjeta(tid, estado) {
    const t = tarjetas.find((x) => x.id === tid);
    if (t) t.estado = estado;
  },
  // Mismas reglas y mensajes que emitir_tarjeta() en SQL.
  async emitirTarjeta(u, codigo) {
    await new Promise((r) => setTimeout(r, 300));
    const limpio = normalizarUid(u);
    if (!/^[0-9A-F]{8,20}$/.test(limpio)) throw new Error("UID inválido: deben ser de 8 a 20 caracteres hexadecimales (0-9, A-F).");
    if (codigo.replace(/\s/g, "").length < 6) throw new Error("El código impreso debe tener al menos 6 caracteres.");
    if (tarjetas.some((t) => t.uid === limpio)) throw new Error(`La tarjeta ${limpio} ya está registrada.`);
    tarjetas.unshift({
      id: id(), uid: limpio, alias: null, estado: "activa", tecnologia: "desfire_ev3",
      emitida_en: new Date().toISOString(), ultimo_uso: null, titular: null, saldo_centavos: null,
    });
  },
  // Mismas reglas y mensajes que ajustar_saldo() en SQL.
  async ajustarSaldo(cuentaId, monto, nota, clave) {
    await new Promise((r) => setTimeout(r, 300));
    if (clavesAjuste.has(clave)) return;
    if (!monto || Math.abs(monto) > 500000) throw new Error("El monto debe ser distinto de cero y no mayor a $5,000.00 por ajuste.");
    if (!nota.trim()) throw new Error("Todo ajuste requiere un motivo.");
    const p = pasajeros.find((x) => x.cuenta_id === cuentaId);
    if (!p) throw new Error("Cuenta no encontrada");
    if (monto < 0 && p.saldo_centavos + monto < 0) throw new Error("El ajuste dejaría el saldo en negativo.");
    clavesAjuste.add(clave);
    p.saldo_centavos += monto;
    movimientos.unshift({
      id: ++movId + 100000, tipo: "ajuste", monto_centavos: monto, saldo_resultante: p.saldo_centavos,
      ocurrido_en: new Date().toISOString(), offline: false, titular: p.nombre, ruta: null, unidad: null, nota,
    });
  },
};

import "react-native-url-polyfill/auto";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const anon = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

/** null => modo demostración (sin backend), útil para revisar UI. */
export const supabase = url && anon
  ? createClient(url, anon, {
      auth: { storage: AsyncStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
    })
  : null;

export interface Cuenta {
  id: string;
  saldo_centavos: number;
  referencia_spei: string;
  clabe: string | null;
}
export interface Tarjeta { id: string; uid: string; alias: string | null; estado: string; ultimo_uso: string | null }
export interface Movimiento {
  id: number;
  tipo: "recarga" | "cobro" | "ajuste" | "reverso";
  monto_centavos: number;
  ocurrido_en: string;
  offline: boolean;
  ruta: string | null;
}

function ok<T>(r: { data: T | null; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message);
  return r.data as T;
}

// ---------- Demo ----------
const demo = {
  cuenta: { id: "demo", saldo_centavos: 8750, referencia_spei: "4827193", clabe: "646180157000482719" } as Cuenta,
  tarjetas: [{ id: "t1", uid: "04A23B1C5D6E80", alias: "Mi tarjeta", estado: "activa", ultimo_uso: new Date(Date.now() - 3600e3).toISOString() }] as Tarjeta[],
  movimientos: [
    { id: 6, tipo: "cobro", monto_centavos: -1100, ocurrido_en: new Date(Date.now() - 3600e3).toISOString(), offline: false, ruta: "R-01" },
    { id: 5, tipo: "cobro", monto_centavos: -1100, ocurrido_en: new Date(Date.now() - 9 * 3600e3).toISOString(), offline: true, ruta: "R-02" },
    { id: 4, tipo: "recarga", monto_centavos: 10000, ocurrido_en: new Date(Date.now() - 26 * 3600e3).toISOString(), offline: false, ruta: null },
    { id: 3, tipo: "cobro", monto_centavos: -1100, ocurrido_en: new Date(Date.now() - 30 * 3600e3).toISOString(), offline: false, ruta: "R-01" },
    { id: 2, tipo: "cobro", monto_centavos: -1300, ocurrido_en: new Date(Date.now() - 50 * 3600e3).toISOString(), offline: false, ruta: "R-03" },
  ] as Movimiento[],
};

// ---------- API ----------
export async function miCuenta(): Promise<Cuenta> {
  if (!supabase) return demo.cuenta;
  return ok(await supabase.from("cuentas").select("id, saldo_centavos, referencia_spei, clabe").single());
}

export async function misTarjetas(): Promise<Tarjeta[]> {
  if (!supabase) return demo.tarjetas;
  return ok(await supabase.from("tarjetas").select("id, uid, alias, estado, ultimo_uso").order("emitida_en"));
}

export async function misMovimientos(): Promise<Movimiento[]> {
  if (!supabase) return demo.movimientos;
  const filas = ok(await supabase
    .from("movimientos")
    .select("id, tipo, monto_centavos, ocurrido_en, offline, rutas(clave)")
    .order("ocurrido_en", { ascending: false })
    .limit(100)) as any[];
  return filas.map((m) => ({ ...m, ruta: (Array.isArray(m.rutas) ? m.rutas[0] : m.rutas)?.clave ?? null }));
}

export async function vincularTarjeta(uid: string, codigo: string, alias?: string) {
  if (!supabase) {
    demo.tarjetas.push({ id: String(Date.now()), uid, alias: alias ?? null, estado: "activa", ultimo_uso: null });
    return;
  }
  ok(await supabase.rpc("vincular_tarjeta", { p_uid: uid, p_codigo: codigo.trim().toUpperCase(), p_alias: alias ?? null }));
}

export async function reportarTarjeta(id: string) {
  if (!supabase) {
    const t = demo.tarjetas.find((x) => x.id === id);
    if (t) t.estado = "perdida";
    return;
  }
  ok(await supabase.rpc("cambiar_estado_tarjeta", { p_tarjeta_id: id, p_estado: "perdida" }));
}

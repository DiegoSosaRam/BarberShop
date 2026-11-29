import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Datos } from "./tipos";

// Supabase devuelve relaciones embebidas como objeto o arreglo según la FK; normalizamos.
const uno = <T,>(x: T | T[] | null | undefined): T | null => (Array.isArray(x) ? x[0] ?? null : x ?? null);

function verificar<T>(r: { data: T | null; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message);
  return r.data as T;
}

export function crearDatosSupabase(url: string, anonKey: string): { datos: Datos; cliente: SupabaseClient } {
  const sb = createClient(url, anonKey);

  const datos: Datos = {
    modo: "supabase",

    async resumen() {
      return verificar(await sb.from("resumen_hoy").select("*").single());
    },
    async recaudoPorHora() {
      return verificar(await sb.from("recaudo_por_hora_hoy").select("*").order("hora"));
    },
    async recaudoPorRuta() {
      return verificar(await sb.from("recaudo_por_ruta_hoy").select("*").order("recaudo_centavos", { ascending: false }));
    },

    async pasajeros() {
      const filas = verificar(await sb
        .from("perfiles")
        .select("id, nombre, telefono, rol, tipo_tarifa, tarifa_vigente_hasta, cuentas(id, saldo_centavos, referencia_spei, clabe, tarjetas(count))")
        .order("nombre"));
      return (filas as any[]).map((p) => {
        const c = uno(p.cuentas) as any;
        return {
          ...p,
          cuenta_id: c?.id,
          saldo_centavos: c?.saldo_centavos ?? 0,
          referencia_spei: c?.referencia_spei ?? "",
          clabe: c?.clabe ?? null,
          num_tarjetas: uno(c?.tarjetas as any)?.count ?? 0,
        };
      });
    },

    async tarjetas() {
      const filas = verificar(await sb
        .from("tarjetas")
        .select("id, uid, alias, estado, tecnologia, emitida_en, ultimo_uso, cuentas(saldo_centavos, perfiles(nombre))")
        .order("emitida_en", { ascending: false })
        .limit(500));
      return (filas as any[]).map((t) => {
        const c = uno(t.cuentas) as any;
        return { ...t, titular: uno(c?.perfiles as any)?.nombre ?? null, saldo_centavos: c?.saldo_centavos ?? null };
      });
    },

    async recargas() {
      const filas = verificar(await sb
        .from("recargas")
        .select("*, cuentas(perfiles(nombre))")
        .order("recibida_en", { ascending: false })
        .limit(300));
      return (filas as any[]).map((r) => ({ ...r, titular: uno(uno(r.cuentas as any)?.perfiles as any)?.nombre ?? null }));
    },

    async movimientos() {
      const filas = verificar(await sb
        .from("movimientos")
        .select("id, tipo, monto_centavos, saldo_resultante, ocurrido_en, offline, nota, cuentas(perfiles(nombre)), rutas(clave), validadores(unidades(economico))")
        .order("ocurrido_en", { ascending: false })
        .limit(300));
      return (filas as any[]).map((m) => ({
        ...m,
        titular: uno(uno(m.cuentas as any)?.perfiles as any)?.nombre ?? null,
        ruta: uno(m.rutas as any)?.clave ?? null,
        unidad: uno(uno(m.validadores as any)?.unidades as any)?.economico ?? null,
      }));
    },

    async rutas() {
      return verificar(await sb.from("rutas").select("*, tarifas(tipo_tarifa, monto_centavos)").order("clave")) as any;
    },
    async unidades() {
      const filas = verificar(await sb.from("unidades").select("id, economico, placa, activa, rutas(clave)").order("economico"));
      return (filas as any[]).map((u) => ({ ...u, ruta: uno(u.rutas as any)?.clave ?? null }));
    },
    async validadores() {
      const filas = verificar(await sb
        .from("validadores")
        .select("id, serie, activo, ultimo_heartbeat, version_firmware, unidades(economico)")
        .order("serie"));
      return (filas as any[]).map((v) => ({ ...v, unidad: uno(v.unidades as any)?.economico ?? null }));
    },

    async cambiarEstadoTarjeta(id, estado) {
      verificar(await sb.rpc("cambiar_estado_tarjeta", { p_tarjeta_id: id, p_estado: estado }));
    },
    async emitirTarjeta(uid, codigo) {
      // La normalización y validación del UID la hace emitir_tarjeta() en SQL.
      verificar(await sb.rpc("emitir_tarjeta", { p_uid: uid, p_codigo: codigo }));
    },
    async ajustarSaldo(cuentaId, monto, nota, clave) {
      verificar(await sb.rpc("ajustar_saldo", { p_cuenta_id: cuentaId, p_monto_centavos: monto, p_nota: nota, p_clave: clave }));
    },
  };

  return { datos, cliente: sb };
}

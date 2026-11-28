// API para los validadores a bordo.
//
//   GET  /validador/sync  -> lista negra + tarifa de su ruta + hora del servidor
//   POST /validador/taps  -> lote de taps { taps: [{ uid, id, ocurrido_en, offline }] }
//
// Autenticación: headers x-validador-serie y authorization: Bearer <api_key>.
// El API key se compara contra su hash SHA-256 (validadores.api_key_hash).
//
// Flujo esperado del equipo:
//   - Con red: manda cada tap al momento (offline=false) y respeta la respuesta.
//   - Sin red: decide con la lista negra local, guarda el tap en cola y lo manda
//     después con offline=true. El servidor lo cobra aunque deje saldo negativo.
//   - Cada tap lleva un id único generado en el equipo (UUID) => reintentos seguros.
import { adminClient, igualSeguro, json, sha256Hex } from "../_shared/util.ts";

type Tap = { uid: string; id: string; ocurrido_en?: string; offline?: boolean };
const MAX_LOTE = 500;

Deno.serve(async (req) => {
  const url = new URL(req.url);
  const accion = url.pathname.split("/").pop();
  const db = adminClient();

  const serie = req.headers.get("x-validador-serie") ?? "";
  const apiKey = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: val } = await db
    .from("validadores")
    .select("id, api_key_hash, activo, unidad_id, unidades(ruta_id, economico)")
    .eq("serie", serie)
    .maybeSingle();
  if (!val || !val.activo || !igualSeguro(val.api_key_hash, await sha256Hex(apiKey))) {
    return json({ error: "validador no autorizado" }, 401);
  }

  await db.from("validadores").update({ ultimo_heartbeat: new Date().toISOString() }).eq("id", val.id);

  if (req.method === "GET" && accion === "sync") {
    // Sin tipos generados, supabase-js tipa el embed como arreglo aunque sea many-to-one.
    const u = val.unidades as unknown as { ruta_id: string } | { ruta_id: string }[] | null;
    const rutaId = Array.isArray(u) ? u[0]?.ruta_id : u?.ruta_id;
    const [negra, ruta] = await Promise.all([
      db.from("lista_negra_validadores").select("uid, motivo"),
      rutaId
        ? db.from("rutas").select("clave, nombre, tarifa_base_centavos").eq("id", rutaId).single()
        : Promise.resolve({ data: null }),
    ]);
    return json({
      hora_servidor: new Date().toISOString(),
      ruta: ruta.data,
      lista_negra: negra.data ?? [],
    });
  }

  if (req.method === "POST" && accion === "taps") {
    const { taps } = (await req.json()) as { taps: Tap[] };
    if (!Array.isArray(taps) || taps.length === 0 || taps.length > MAX_LOTE) {
      return json({ error: `se esperan entre 1 y ${MAX_LOTE} taps` }, 400);
    }
    const resultados = [];
    // Secuencial a propósito: los taps de una misma tarjeta deben aplicarse en orden.
    for (const t of taps) {
      const { data, error } = await db.rpc("cobrar_pasaje", {
        p_uid: t.uid,
        p_validador_id: val.id,
        p_idempotency_key: `tap:${serie}:${t.id}`,
        p_ocurrido_en: t.ocurrido_en ?? new Date().toISOString(),
        p_offline: t.offline ?? false,
      });
      resultados.push(error ? { id: t.id, resultado: "error", detalle: error.message } : { id: t.id, ...data });
    }
    return json({ resultados });
  }

  return json({ error: "ruta no encontrada" }, 404);
});

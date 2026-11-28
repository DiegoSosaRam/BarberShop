// Webhook de abonos SPEI.
//
// El proveedor (STP, Openpay, Conekta, banco directo...) llama a esta URL cada vez
// que entra una transferencia a la CLABE concentradora o a una CLABE asignada a un
// usuario. Aquí se normaliza el payload y se llama a acreditar_recarga(), que es
// idempotente por clave de rastreo: si el proveedor reintenta, no se duplica saldo.
//
// Seguridad: cada proveedor autentica distinto (STP usa allowlist de IPs + firma
// de su lado; otros usan HMAC). Aquí se implementa HMAC-SHA256 del cuerpo con
// SPEI_WEBHOOK_SECRET en el header x-firma. AJUSTAR al proveedor elegido.
import { adminClient, hmacSha256Hex, igualSeguro, json, pesosACentavos } from "../_shared/util.ts";

type AbonoNormalizado = {
  claveRastreo: string;
  montoCentavos: number;
  clabeBeneficiario: string | null;
  referencia: string | null;
  ordenante: string | null;
  fecha: string | null;
};

/** Formato tipo STP (campos de su notificación de abono). */
function normalizarStp(p: Record<string, unknown>): AbonoNormalizado {
  return {
    claveRastreo: String(p.claveRastreo ?? ""),
    montoCentavos: pesosACentavos(p.monto as string),
    clabeBeneficiario: (p.cuentaBeneficiario as string) ?? null,
    referencia: p.referenciaNumerica != null ? String(p.referenciaNumerica).padStart(7, "0") : null,
    ordenante: (p.nombreOrdenante as string) ?? null,
    fecha: null,
  };
}

const PROVEEDOR = Deno.env.get("SPEI_PROVEEDOR") ?? "stp";
const SECRETO = Deno.env.get("SPEI_WEBHOOK_SECRET") ?? "";

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "método no permitido" }, 405);

  const cuerpo = await req.text();
  if (!SECRETO) return json({ error: "webhook sin configurar" }, 500);
  const firma = req.headers.get("x-firma") ?? "";
  if (!igualSeguro(firma, await hmacSha256Hex(SECRETO, cuerpo))) {
    return json({ error: "firma inválida" }, 401);
  }

  let abono: AbonoNormalizado;
  try {
    abono = normalizarStp(JSON.parse(cuerpo));
    if (!abono.claveRastreo) throw new Error("sin clave de rastreo");
  } catch (e) {
    // 400: el proveedor no debe reintentar un payload malformado.
    return json({ error: (e as Error).message }, 400);
  }

  const { data, error } = await adminClient().rpc("acreditar_recarga", {
    p_proveedor: PROVEEDOR,
    p_clave_rastreo: abono.claveRastreo,
    p_referencia: abono.referencia,
    p_monto_centavos: abono.montoCentavos,
    p_ordenante: abono.ordenante,
    p_recibida_en: abono.fecha ?? new Date().toISOString(),
    p_payload: JSON.parse(cuerpo),
    p_clabe: abono.clabeBeneficiario,
  });

  // 500 => el proveedor reintenta; es seguro porque la función es idempotente.
  if (error) return json({ error: error.message }, 500);
  return json({ mensaje: "recibido", ...data });
});

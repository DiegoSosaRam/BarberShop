// Interpretación tolerante de lo que la gente escribe en formularios.

/**
 * "50" "50.5" "50,50" "$1,100.00" "1.100,00" "-20" -> centavos.
 * Devuelve null si no se puede interpretar sin adivinar.
 */
export function pesosACentavos(texto: string): number | null {
  let s = texto.trim().replace(/[$\s]/g, "").replace(/mxn/i, "");
  if (!s) return null;
  const negativo = s.startsWith("-");
  s = s.replace(/^[-+]/, "");
  const coma = s.lastIndexOf(","), punto = s.lastIndexOf(".");
  if (coma >= 0 && punto >= 0) {
    // El último separador es el decimal: "1,100.50" o "1.100,50".
    s = coma > punto ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  } else if (coma >= 0) {
    // Solo comas: "50,5" es decimal; "1,100" es miles.
    s = /^\d{1,3}(,\d{3})+$/.test(s) ? s.replace(/,/g, "") : s.replace(",", ".");
  } else if (/^\d{1,3}(\.\d{3})+$/.test(s) && s.split(".").length > 2) {
    s = s.replace(/\./g, ""); // "1.100.000"
  }
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const [ent, dec = ""] = s.split(".");
  const c = Number(ent) * 100 + Number(dec.padEnd(2, "0"));
  return negativo ? -c : c;
}

/** Para búsquedas: "María" encuentra "maria", "MARIA" y "María". */
export const sinAcentos = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/** Igual que normalizar_uid() en SQL: solo quita separadores. */
export const normalizarUid = (s: string) => s.replace(/[\s:-]/g, "").toUpperCase();

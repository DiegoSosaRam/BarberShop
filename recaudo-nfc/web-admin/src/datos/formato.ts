const mxn = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });
const entero = new Intl.NumberFormat("es-MX");
const fechaHora = new Intl.DateTimeFormat("es-MX", {
  day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "America/Mexico_City",
});

export const pesos = (centavos: number) => mxn.format(centavos / 100);
export const numero = (n: number) => entero.format(n);
export const fecha = (iso: string | null) => (iso ? fechaHora.format(new Date(iso)) : "—");

export function haceCuanto(iso: string | null): string {
  if (!iso) return "nunca";
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 1) return "ahora";
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `hace ${h} h`;
  return `hace ${Math.round(h / 24)} d`;
}

export const etiquetaTarifa: Record<string, string> = {
  general: "General",
  estudiante: "Estudiante",
  adulto_mayor: "Adulto mayor",
  discapacidad: "Discapacidad",
};

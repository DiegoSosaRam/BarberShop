import type { EstadoRecarga, EstadoTarjeta } from "../datos/tipos";

const tarjeta: Record<EstadoTarjeta, [string, string]> = {
  activa: ["chip-bien", "Activa"],
  bloqueada: ["chip-aviso", "Bloqueada"],
  perdida: ["chip-mal", "Reportada perdida"],
  baja: ["chip-neutro", "Baja"],
};
const recarga: Record<EstadoRecarga, [string, string]> = {
  acreditada: ["chip-bien", "Acreditada"],
  en_revision: ["chip-aviso", "En revisión"],
  rechazada: ["chip-mal", "Rechazada"],
};

export const ChipTarjeta = ({ estado }: { estado: EstadoTarjeta }) => (
  <span className={`chip ${tarjeta[estado][0]}`}>{tarjeta[estado][1]}</span>
);
export const ChipRecarga = ({ estado }: { estado: EstadoRecarga }) => (
  <span className={`chip ${recarga[estado][0]}`}>{recarga[estado][1]}</span>
);

/** Estado de conexión de un validador según su último latido. */
export function ChipConexion({ ultimo, activo }: { ultimo: string | null; activo: boolean }) {
  if (!activo) return <span className="chip chip-neutro">Fuera de servicio</span>;
  const min = ultimo ? (Date.now() - new Date(ultimo).getTime()) / 60000 : Infinity;
  if (min <= 10) return <span className="chip chip-bien">En línea</span>;
  if (min <= 120) return <span className="chip chip-aviso">Sin señal</span>;
  return <span className="chip chip-mal">Desconectado</span>;
}

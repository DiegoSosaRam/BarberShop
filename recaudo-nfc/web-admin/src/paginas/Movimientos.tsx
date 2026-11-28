import { useState } from "react";
import { useCarga } from "../datos";
import { fecha, pesos } from "../datos/formato";
import type { TipoMovimiento } from "../datos/tipos";
import { Cargando } from "../componentes/Layout";

const tipos: Record<TipoMovimiento, [string, string]> = {
  cobro: ["chip-neutro", "Cobro"],
  recarga: ["chip-bien", "Recarga"],
  ajuste: ["chip-info", "Ajuste"],
  reverso: ["chip-aviso", "Reverso"],
};

export function Movimientos() {
  const { datos: movs, error } = useCarga((d) => d.movimientos());
  const [tipo, setTipo] = useState<"todos" | TipoMovimiento>("todos");
  const lista = (movs ?? []).filter((m) => tipo === "todos" || m.tipo === tipo);

  return (
    <>
      <div className="encabezado">
        <div>
          <h1>Libro de movimientos</h1>
          <p>Registro inmutable: los errores se corrigen con ajustes o reversos, nunca editando.</p>
        </div>
      </div>
      <section className="tarjeta">
        <div className="barra-filtros">
          <div className="segmentado" role="group" aria-label="Tipo">
            {(["todos", "cobro", "recarga", "ajuste"] as const).map((t) => (
              <button key={t} aria-pressed={tipo === t} onClick={() => setTipo(t)}>
                {t === "todos" ? "Todos" : tipos[t][1]}
              </button>
            ))}
          </div>
        </div>
        {!movs ? <Cargando error={error} /> : (
          <div className="tabla-envoltura">
            <table>
              <thead>
                <tr><th>#</th><th>Fecha</th><th>Tipo</th><th>Pasajero</th><th>Ruta · unidad</th><th className="der">Monto</th><th className="der">Saldo después</th></tr>
              </thead>
              <tbody>
                {lista.map((m) => (
                  <tr key={m.id}>
                    <td className="mono tenue">{m.id}</td>
                    <td className="sec">{fecha(m.ocurrido_en)}</td>
                    <td>
                      <span className={`chip ${tipos[m.tipo][0]}`}>{tipos[m.tipo][1]}</span>
                      {m.offline && <span className="chip chip-aviso" style={{ marginLeft: 6 }}>Offline</span>}
                    </td>
                    <td>{m.titular}{m.nota && <div className="tenue" style={{ fontSize: 13 }}>{m.nota}</div>}</td>
                    <td className="sec">{m.ruta ? `${m.ruta} · ${m.unidad}` : "—"}</td>
                    <td className="der num" style={{ fontWeight: 600, color: m.monto_centavos > 0 ? "var(--maguey)" : undefined }}>
                      {m.monto_centavos === 0 ? <span className="tenue">Exento</span> : `${m.monto_centavos > 0 ? "+" : ""}${pesos(m.monto_centavos)}`}
                    </td>
                    <td className="der num sec">{pesos(m.saldo_resultante)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

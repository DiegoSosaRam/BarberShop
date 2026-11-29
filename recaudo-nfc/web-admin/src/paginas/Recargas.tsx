import { useState } from "react";
import { useCarga } from "../datos";
import { fecha, pesos } from "../datos/formato";
import { ChipRecarga } from "../componentes/Estado";
import { Cargando } from "../componentes/Layout";

export function Recargas() {
  const { datos: recargas, error } = useCarga((d) => d.recargas());
  const [solo, setSolo] = useState(false);
  const lista = (recargas ?? []).filter((r) => !solo || r.estado === "en_revision");
  const pendientes = (recargas ?? []).filter((r) => r.estado === "en_revision").length;

  return (
    <>
      <div className="encabezado">
        <div>
          <h1>Recargas SPEI</h1>
          <p>Transferencias recibidas vía webhook del proveedor · idempotentes por clave de rastreo</p>
        </div>
      </div>
      <section className="tarjeta">
        <div className="barra-filtros">
          <div className="segmentado" role="group" aria-label="Filtro">
            <button aria-pressed={!solo} onClick={() => setSolo(false)}>Todas</button>
            <button aria-pressed={solo} onClick={() => setSolo(true)}>En revisión ({pendientes})</button>
          </div>
        </div>
        {!recargas ? <Cargando error={error} /> : (
          <div className="tabla-envoltura">
            <table>
              <thead>
                <tr><th>Recibida</th><th>Clave de rastreo</th><th>Ordenante</th><th>Acreditada a</th><th>Estado</th><th className="der">Monto</th></tr>
              </thead>
              <tbody>
                {lista.map((r) => (
                  <tr key={r.id}>
                    <td className="sec">{fecha(r.recibida_en)}</td>
                    <td className="mono">{r.clave_rastreo}</td>
                    <td>{r.ordenante}</td>
                    <td>{r.titular ?? <span className="tenue">ref. {r.referencia} · {r.motivo_rechazo}</span>}</td>
                    <td><ChipRecarga estado={r.estado} /></td>
                    <td className="der num" style={{ fontWeight: 600 }}>{pesos(r.monto_centavos)}</td>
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

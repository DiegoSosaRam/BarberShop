import { useMemo, useState, type FormEvent } from "react";
import { useCarga, useDatos } from "../datos";
import { etiquetaTarifa, pesos } from "../datos/formato";
import { pesosACentavos, sinAcentos } from "../datos/entrada";
import type { Pasajero } from "../datos/tipos";
import { Cargando } from "../componentes/Layout";
import { Modal } from "../componentes/Modal";

export function Pasajeros() {
  const { datos: lista, error, recargar } = useCarga((d) => d.pasajeros());
  const [q, setQ] = useState("");
  const [tarifa, setTarifa] = useState("todas");
  const [ajuste, setAjuste] = useState<Pasajero | null>(null);

  const visibles = useMemo(() => (lista ?? []).filter((p) =>
    (tarifa === "todas" || p.tipo_tarifa === tarifa) &&
    (!q.trim() || sinAcentos(p.nombre).includes(sinAcentos(q.trim())) || p.referencia_spei.includes(q.trim()) || (p.clabe ?? "").includes(q.replace(/\s/g, ""))),
  ), [lista, q, tarifa]);

  const deudores = (lista ?? []).filter((p) => p.saldo_centavos < 0).length;

  return (
    <>
      <div className="encabezado">
        <div>
          <h1>Pasajeros</h1>
          <p>{lista?.length ?? "…"} cuentas · {deudores} con saldo negativo por viajes offline</p>
        </div>
      </div>
      <section className="tarjeta">
        <div className="barra-filtros">
          <input type="search" placeholder="Nombre, referencia o CLABE" value={q} onChange={(e) => setQ(e.target.value)} />
          <select value={tarifa} onChange={(e) => setTarifa(e.target.value)} aria-label="Tipo de tarifa">
            <option value="todas">Todas las tarifas</option>
            {Object.entries(etiquetaTarifa).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
          </select>
        </div>
        {!lista ? <Cargando error={error} /> : (
          <div className="tabla-envoltura">
            <table>
              <thead>
                <tr><th>Nombre</th><th>Tarifa</th><th>Ref. SPEI</th><th>CLABE asignada</th><th className="der">Saldo</th><th /></tr>
              </thead>
              <tbody>
                {visibles.map((p) => (
                  <tr key={p.id}>
                    <td><strong style={{ fontWeight: 600 }}>{p.nombre}</strong><div className="tenue" style={{ fontSize: 13 }}>{p.telefono}</div></td>
                    <td>
                      <span className={`chip ${p.tipo_tarifa === "general" ? "chip-neutro" : "chip-info"}`}>{etiquetaTarifa[p.tipo_tarifa]}</span>
                      {p.tarifa_vigente_hasta && <div className="tenue" style={{ fontSize: 12, marginTop: 2 }}>vigente a {p.tarifa_vigente_hasta}</div>}
                    </td>
                    <td className="mono">{p.referencia_spei}</td>
                    <td className="mono">{p.clabe ?? <span className="tenue">—</span>}</td>
                    <td className="der num" style={{ fontWeight: 600, color: p.saldo_centavos < 0 ? "var(--grana)" : undefined }}>
                      {pesos(p.saldo_centavos)}
                    </td>
                    <td className="der"><button className="btn btn-chico" onClick={() => setAjuste(p)}>Ajustar saldo</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {ajuste && <AjustarSaldo p={ajuste} onCerrar={() => setAjuste(null)} onListo={() => { setAjuste(null); recargar(); }} />}
    </>
  );
}

function AjustarSaldo({ p, onCerrar, onListo }: { p: Pasajero; onCerrar: () => void; onListo: () => void }) {
  const d = useDatos();
  const [monto, setMonto] = useState("");
  const [nota, setNota] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  // Una clave por apertura del formulario: doble clic o reintento = mismo ajuste.
  const [clave] = useState(() => crypto.randomUUID());

  const centavos = pesosACentavos(monto);
  const saldoNuevo = centavos == null ? null : p.saldo_centavos + centavos;

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (enviando) return;
    if (centavos == null || centavos === 0) return setError("Escribe un monto válido, por ejemplo 50 o -11.00");
    if (!nota.trim()) return setError("Escribe el motivo del ajuste.");
    setError(null);
    setEnviando(true);
    try {
      await d.ajustarSaldo(p.cuenta_id, centavos, nota.trim(), clave);
      onListo();
    } catch (err) {
      setError((err as Error).message);
      setEnviando(false);
    }
  }

  return (
    <Modal titulo={`Ajustar saldo · ${p.nombre}`} onCerrar={onCerrar}>
      <form onSubmit={enviar} noValidate>
        <p className="sec">Saldo actual: <strong className="num">{pesos(p.saldo_centavos)}</strong></p>
        <label className="campo">Monto en pesos (negativo para descontar)
          <input inputMode="decimal" value={monto} onChange={(e) => setMonto(e.target.value)} placeholder="50.00 o -11.00" autoFocus />
        </label>
        {monto.trim() && (
          <p className="num" style={{ fontSize: 14, color: centavos == null || (saldoNuevo ?? 0) < 0 ? "var(--grana)" : "var(--tinta-2)" }}>
            {centavos == null ? "No entiendo ese monto."
              : <>{centavos >= 0 ? "Se sumarán" : "Se descontarán"} <strong>{pesos(Math.abs(centavos))}</strong> · saldo nuevo {pesos(saldoNuevo!)}</>}
          </p>
        )}
        <label className="campo">Motivo (queda en el libro de movimientos)
          <textarea rows={3} value={nota} onChange={(e) => setNota(e.target.value)} />
        </label>
        {error && <p role="alert" style={{ color: "var(--grana)", fontSize: 14 }}>{error}</p>}
        <div className="modal-acciones">
          <button type="button" className="btn" onClick={onCerrar}>Cancelar</button>
          <button className="btn btn-primario" disabled={enviando}>{enviando ? "Registrando…" : "Registrar ajuste"}</button>
        </div>
      </form>
    </Modal>
  );
}

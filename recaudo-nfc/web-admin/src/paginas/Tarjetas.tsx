import { useMemo, useState, type FormEvent } from "react";
import { useCarga, useDatos } from "../datos";
import { fecha, haceCuanto, pesos } from "../datos/formato";
import { normalizarUid, sinAcentos } from "../datos/entrada";
import type { EstadoTarjeta } from "../datos/tipos";
import { ChipTarjeta } from "../componentes/Estado";
import { IcoMas } from "../componentes/Iconos";
import { Cargando } from "../componentes/Layout";
import { Modal } from "../componentes/Modal";

const filtros: { v: "todas" | EstadoTarjeta | "sin_titular"; t: string }[] = [
  { v: "todas", t: "Todas" },
  { v: "activa", t: "Activas" },
  { v: "bloqueada", t: "Bloqueadas" },
  { v: "perdida", t: "Perdidas" },
  { v: "sin_titular", t: "Sin vincular" },
];

const tecnologia: Record<string, string> = {
  desfire_ev3: "DESFire EV3", desfire_ev2: "DESFire EV2", ultralight_c: "Ultralight C",
  mifare_classic: "MIFARE Classic ⚠", otra: "Otra",
};

export function Tarjetas() {
  const d = useDatos();
  const { datos: tarjetas, error, recargar } = useCarga((d) => d.tarjetas());
  const [q, setQ] = useState("");
  const [filtro, setFiltro] = useState<(typeof filtros)[number]["v"]>("todas");
  const [emitir, setEmitir] = useState(false);

  const visibles = useMemo(() => (tarjetas ?? []).filter((t) => {
    if (filtro === "sin_titular" ? t.titular : filtro !== "todas" && t.estado !== filtro) return false;
    const s = q.trim();
    return !s || t.uid.includes(normalizarUid(s)) || sinAcentos(t.titular ?? "").includes(sinAcentos(s));
  }), [tarjetas, q, filtro]);

  async function cambiar(id: string, estado: EstadoTarjeta, anterior: EstadoTarjeta, uid: string) {
    // Reactivar una tarjeta reportada perdida es la acción más riesgosa de esta pantalla.
    if (anterior === "perdida" && !window.confirm(
      `La tarjeta ${uid} fue reportada como PERDIDA por su titular.\n\n¿Confirmaste con el titular que la recuperó? Si no, quien la encontró podrá usar su saldo.`,
    )) return;
    await d.cambiarEstadoTarjeta(id, estado);
    recargar();
  }

  return (
    <>
      <div className="encabezado">
        <div>
          <h1>Tarjetas</h1>
          <p>{tarjetas ? `${tarjetas.length} emitidas` : "…"} · el saldo vive en la cuenta, no en el chip</p>
        </div>
        <button className="btn btn-primario" onClick={() => setEmitir(true)}><IcoMas /> Emitir tarjeta</button>
      </div>

      <section className="tarjeta">
        <div className="barra-filtros">
          <input type="search" placeholder="Buscar por UID o titular" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="segmentado" role="group" aria-label="Filtrar por estado">
            {filtros.map((f) => (
              <button key={f.v} aria-pressed={filtro === f.v} onClick={() => setFiltro(f.v)}>{f.t}</button>
            ))}
          </div>
        </div>
        {!tarjetas ? <Cargando error={error} /> : (
          <div className="tabla-envoltura">
            <table>
              <thead>
                <tr><th>UID</th><th>Titular</th><th>Estado</th><th>Chip</th><th className="der">Saldo cuenta</th><th>Último uso</th><th /></tr>
              </thead>
              <tbody>
                {visibles.map((t) => (
                  <tr key={t.id}>
                    <td className="mono">{t.uid}</td>
                    <td>{t.titular ?? <span className="tenue">Sin vincular · emitida {fecha(t.emitida_en)}</span>}</td>
                    <td><ChipTarjeta estado={t.estado} /></td>
                    <td className="sec" style={{ whiteSpace: "nowrap" }}>{tecnologia[t.tecnologia] ?? t.tecnologia}</td>
                    <td className="der num" style={{ color: (t.saldo_centavos ?? 0) < 0 ? "var(--grana)" : undefined }}>
                      {t.saldo_centavos == null ? "—" : pesos(t.saldo_centavos)}
                    </td>
                    <td className="sec">{haceCuanto(t.ultimo_uso)}</td>
                    <td className="der">
                      {t.estado === "activa"
                        ? <button className="btn btn-chico btn-peligro" onClick={() => cambiar(t.id, "bloqueada", t.estado, t.uid)}>Bloquear</button>
                        : t.estado !== "baja" && <button className="btn btn-chico" onClick={() => cambiar(t.id, "activa", t.estado, t.uid)}>Reactivar</button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {visibles.length === 0 && <div className="vacio">Sin resultados.</div>}
          </div>
        )}
      </section>

      {emitir && <EmitirTarjeta onCerrar={() => setEmitir(false)} onListo={() => { setEmitir(false); recargar(); }} />}
    </>
  );
}

function EmitirTarjeta({ onCerrar, onListo }: { onCerrar: () => void; onListo: () => void }) {
  const d = useDatos();
  const [uid, setUid] = useState("");
  const [codigo, setCodigo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const limpio = normalizarUid(uid);
  const uidValido = /^[0-9A-F]{8,20}$/.test(limpio);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (enviando) return;
    setError(null);
    setEnviando(true);
    try {
      await d.emitirTarjeta(uid, codigo);
      onListo();
    } catch (err) {
      setError((err as Error).message);
      setEnviando(false);
    }
  }

  return (
    <Modal titulo="Emitir tarjeta" onCerrar={onCerrar}>
      <form onSubmit={enviar} noValidate>
        <label className="campo">UID del chip
          <input className="mono" value={uid} onChange={(e) => setUid(e.target.value)} placeholder="04:A2:3B:1C:5D:6E:80" autoFocus />
        </label>
        {uid.trim() && (
          <p className="mono" style={{ fontSize: 13, color: uidValido ? "var(--tinta-2)" : "var(--grana)" }}>
            {uidValido ? `Se registrará como ${limpio}` : "Solo 0-9 y A-F, de 8 a 20 caracteres (¿una O en lugar de 0?)"}
          </p>
        )}
        <label className="campo">Código impreso en el reverso
          <input className="mono" value={codigo} onChange={(e) => setCodigo(e.target.value)} placeholder="6 caracteres" />
        </label>
        <p className="tenue" style={{ fontSize: 13 }}>
          El pasajero usará este código para vincular la tarjeta en la app. Mayúsculas y espacios no importan. Solo se guarda su hash.
        </p>
        {error && <p role="alert" style={{ color: "var(--grana)", fontSize: 14 }}>{error}</p>}
        <div className="modal-acciones">
          <button type="button" className="btn" onClick={onCerrar}>Cancelar</button>
          <button className="btn btn-primario" disabled={enviando}>{enviando ? "Emitiendo…" : "Emitir"}</button>
        </div>
      </form>
    </Modal>
  );
}

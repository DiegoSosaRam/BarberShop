import { Link } from "react-router-dom";
import { useCarga } from "../datos";
import { haceCuanto, numero, pesos } from "../datos/formato";
import { BarrasRutas, GraficaHoras } from "../componentes/Graficas";
import { ChipConexion } from "../componentes/Estado";
import { IcoAviso } from "../componentes/Iconos";
import { Cargando } from "../componentes/Layout";

// TODO: leer de configuración cuando exista la tabla de versiones de firmware.
const FIRMWARE_ACTUAL = "1.0.1";

export function Panel() {
  const { datos: todo, error } = useCarga(async (d) => {
    const [resumen, horas, rutas, validadores, recargas] = await Promise.all([
      d.resumen(), d.recaudoPorHora(), d.recaudoPorRuta(), d.validadores(), d.recargas(),
    ]);
    return { resumen, horas, rutas, validadores, recargas };
  });
  if (!todo) return <Cargando error={error} />;
  const { resumen, horas, rutas, validadores, recargas } = todo;

  const enRevision = recargas.filter((r) => r.estado === "en_revision");
  const enLinea = validadores.filter((v) => v.activo && v.ultimo_heartbeat && Date.now() - new Date(v.ultimo_heartbeat).getTime() < 600000).length;
  const activos = validadores.filter((v) => v.activo).length;
  const fechaLarga = new Intl.DateTimeFormat("es-MX", { weekday: "long", day: "numeric", month: "long", timeZone: "America/Mexico_City" }).format(new Date());
  const hoy = fechaLarga.charAt(0).toUpperCase() + fechaLarga.slice(1);

  return (
    <>
      <div className="encabezado">
        <div>
          <h1>Buen día</h1>
          <p>{hoy} · operación en curso</p>
        </div>
      </div>

      {enRevision.length > 0 && (
        <div className="aviso" role="status">
          <IcoAviso />
          <span>
            <strong>{enRevision.length} transferencias</strong> por {pesos(enRevision.reduce((s, r) => s + r.monto_centavos, 0))} llegaron
            sin referencia válida y esperan asignación manual.
          </span>
          <Link to="/recargas" className="btn btn-chico" style={{ marginLeft: "auto" }}>Revisar</Link>
        </div>
      )}

      <div className="rejilla rejilla-4" style={{ marginBottom: 16 }}>
        <div className="tarjeta kpi">
          <div className="kpi-etiqueta">Recaudo de hoy</div>
          <div className="kpi-valor">{pesos(resumen.recaudo_centavos)}</div>
          <div className="kpi-nota">{numero(resumen.viajes)} viajes cobrados</div>
        </div>
        <div className="tarjeta kpi" style={{ ["--acento" as string]: "var(--anil)" }}>
          <div className="kpi-etiqueta">Recargas SPEI</div>
          <div className="kpi-valor">{pesos(resumen.recargas_centavos)}</div>
          <div className="kpi-nota">{numero(resumen.num_recargas)} transferencias acreditadas</div>
        </div>
        <div className="tarjeta kpi" style={{ ["--acento" as string]: "var(--ocre)" }}>
          <div className="kpi-etiqueta">Cobros offline</div>
          <div className="kpi-valor">{numero(resumen.viajes_offline)}</div>
          <div className="kpi-nota">
            {resumen.viajes ? ((resumen.viajes_offline / resumen.viajes) * 100).toFixed(1) : "0"}% conciliados después
          </div>
        </div>
        <div className="tarjeta kpi" style={{ ["--acento" as string]: "var(--maguey)" }}>
          <div className="kpi-etiqueta">Validadores en línea</div>
          <div className="kpi-valor">{enLinea}<span className="tenue" style={{ fontSize: 20 }}> / {activos}</span></div>
          <div className="kpi-nota">latido en los últimos 10 min</div>
        </div>
      </div>

      <div className="rejilla rejilla-2-1" style={{ marginBottom: 16 }}>
        <section className="tarjeta">
          <div className="tarjeta-titulo">
            <h2>Recaudo por hora</h2>
            <span className="tenue" style={{ fontSize: 13 }}>MXN · hoy</span>
          </div>
          <div className="tarjeta-cuerpo"><GraficaHoras puntos={horas} /></div>
        </section>
        <section className="tarjeta">
          <div className="tarjeta-titulo"><h2>Por ruta</h2></div>
          <div className="tarjeta-cuerpo" style={{ paddingTop: 8 }}><BarrasRutas puntos={rutas} /></div>
        </section>
      </div>

      <section className="tarjeta">
        <div className="tarjeta-titulo">
          <h2>Validadores que requieren atención</h2>
          <Link to="/flota" className="sec" style={{ fontSize: 14 }}>Ver flota</Link>
        </div>
        <div className="tabla-envoltura" style={{ marginTop: 8 }}>
          <table>
            <thead><tr><th>Equipo</th><th>Unidad</th><th>Estado</th><th>Último latido</th><th>Firmware</th></tr></thead>
            <tbody>
              {validadores
                .filter((v) => !v.ultimo_heartbeat || Date.now() - new Date(v.ultimo_heartbeat).getTime() > 600000 || v.version_firmware !== FIRMWARE_ACTUAL)
                .map((v) => (
                  <tr key={v.id}>
                    <td className="mono">{v.serie}</td>
                    <td>{v.unidad ?? "—"}</td>
                    <td><ChipConexion ultimo={v.ultimo_heartbeat} activo={v.activo} /></td>
                    <td className="sec">{haceCuanto(v.ultimo_heartbeat)}</td>
                    <td>
                      <span className="mono">{v.version_firmware}</span>
                      {v.version_firmware !== FIRMWARE_ACTUAL && <span className="chip chip-aviso" style={{ marginLeft: 8 }}>Actualizar</span>}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

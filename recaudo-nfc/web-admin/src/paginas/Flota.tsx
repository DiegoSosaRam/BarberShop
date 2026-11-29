import { useCarga } from "../datos";
import { etiquetaTarifa, haceCuanto, pesos } from "../datos/formato";
import { ChipConexion } from "../componentes/Estado";
import { Cargando } from "../componentes/Layout";

export function Flota() {
  const { datos, error } = useCarga(async (d) => {
    const [rutas, unidades, validadores] = await Promise.all([d.rutas(), d.unidades(), d.validadores()]);
    return { rutas, unidades, validadores };
  });
  if (!datos) return <Cargando error={error} />;
  const { rutas, unidades, validadores } = datos;

  return (
    <>
      <div className="encabezado">
        <div>
          <h1>Rutas y flota</h1>
          <p>{rutas.length} rutas · {unidades.length} unidades · {validadores.length} validadores</p>
        </div>
      </div>

      <section className="tarjeta" style={{ marginBottom: 16 }}>
        <div className="tarjeta-titulo"><h2>Tarifas por ruta</h2></div>
        <div className="tabla-envoltura" style={{ marginTop: 8 }}>
          <table>
            <thead>
              <tr>
                <th>Ruta</th>
                <th className="der">General</th>
                {(["estudiante", "adulto_mayor", "discapacidad"] as const).map((t) => <th key={t} className="der">{etiquetaTarifa[t]}</th>)}
              </tr>
            </thead>
            <tbody>
              {rutas.map((r) => (
                <tr key={r.id}>
                  <td><strong>{r.clave}</strong> <span className="sec">{r.nombre}</span></td>
                  <td className="der num">{pesos(r.tarifa_base_centavos)}</td>
                  {(["estudiante", "adulto_mayor", "discapacidad"] as const).map((t) => {
                    const m = r.tarifas.find((x) => x.tipo_tarifa === t)?.monto_centavos;
                    return <td key={t} className="der num sec">{m == null ? "—" : m === 0 ? "Gratuito" : pesos(m)}</td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="rejilla rejilla-2">
        <section className="tarjeta">
          <div className="tarjeta-titulo"><h2>Unidades</h2></div>
          <div className="tabla-envoltura" style={{ marginTop: 8 }}>
            <table>
              <thead><tr><th>Económico</th><th>Placa</th><th>Ruta</th><th>Estado</th></tr></thead>
              <tbody>
                {unidades.map((u) => (
                  <tr key={u.id}>
                    <td className="mono">{u.economico}</td>
                    <td className="mono sec">{u.placa}</td>
                    <td>{u.ruta ?? "—"}</td>
                    <td>{u.activa ? <span className="chip chip-bien">En servicio</span> : <span className="chip chip-neutro">En taller</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        <section className="tarjeta">
          <div className="tarjeta-titulo"><h2>Validadores</h2></div>
          <div className="tabla-envoltura" style={{ marginTop: 8 }}>
            <table>
              <thead><tr><th>Serie</th><th>Unidad</th><th>Conexión</th><th>Latido</th></tr></thead>
              <tbody>
                {validadores.map((v) => (
                  <tr key={v.id}>
                    <td className="mono">{v.serie}</td>
                    <td>{v.unidad ?? "—"}</td>
                    <td><ChipConexion ultimo={v.ultimo_heartbeat} activo={v.activo} /></td>
                    <td className="sec">{haceCuanto(v.ultimo_heartbeat)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </>
  );
}

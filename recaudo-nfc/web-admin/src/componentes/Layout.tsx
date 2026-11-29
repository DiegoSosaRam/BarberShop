import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { Greca, Isotipo } from "./Greca";
import { IcoBanco, IcoCamion, IcoLibro, IcoLuna, IcoMenu, IcoPanel, IcoPersonas, IcoTarjeta } from "./Iconos";
import { useDatos } from "../datos";

const secciones = [
  { a: "/", t: "Panel", I: IcoPanel },
  { a: "/tarjetas", t: "Tarjetas", I: IcoTarjeta },
  { a: "/pasajeros", t: "Pasajeros", I: IcoPersonas },
  { a: "/recargas", t: "Recargas SPEI", I: IcoBanco },
  { a: "/movimientos", t: "Libro de movimientos", I: IcoLibro },
  { a: "/flota", t: "Rutas y flota", I: IcoCamion },
];

function leerTema(): string | null {
  try { return localStorage.getItem("tema"); } catch { return null; }
}

export function Layout({ usuario, onSalir }: { usuario: string; onSalir: () => void }) {
  const d = useDatos();
  const [menu, setMenu] = useState(false);
  const [tema, setTema] = useState<string | null>(leerTema);
  const loc = useLocation();

  useEffect(() => setMenu(false), [loc.pathname]);
  useEffect(() => {
    if (tema) document.documentElement.dataset.tema = tema;
    else delete document.documentElement.dataset.tema;
    try { if (tema) localStorage.setItem("tema", tema); else localStorage.removeItem("tema"); } catch { /* sin storage */ }
  }, [tema]);

  const oscuroAhora = () =>
    tema ? tema === "oscuro" : window.matchMedia("(prefers-color-scheme: dark)").matches;

  return (
    <div className="app" data-menu={menu ? "abierto" : "cerrado"}>
      <aside className="lateral">
        <div className="marca">
          <Isotipo />
          <div>
            <div className="marca-nombre">Pasaje</div>
            <div className="marca-sub">Recaudo NFC</div>
          </div>
        </div>
        <Greca />
        <nav className="nav">
          {secciones.map(({ a, t, I }) => (
            <NavLink key={a} to={a} end={a === "/"}>
              <I /> {t}
            </NavLink>
          ))}
        </nav>
        <div className="lateral-pie">
          {d.modo === "demo" && <span className="chip chip-info" style={{ alignSelf: "flex-start" }}>Datos de demostración</span>}
          <span className="sec">{usuario}</span>
          <div style={{ display: "flex", gap: 8 }}>
            <button className="btn btn-chico" onClick={() => setTema(oscuroAhora() ? "claro" : "oscuro")}>
              <IcoLuna width={15} height={15} /> Tema
            </button>
            <button className="btn btn-chico" onClick={onSalir}>Salir</button>
          </div>
        </div>
      </aside>
      <main className="principal">
        <button className="btn boton-menu" onClick={() => setMenu(true)} aria-label="Abrir menú">
          <IcoMenu /> Menú
        </button>
        <Outlet />
      </main>
    </div>
  );
}

export function Cargando({ error }: { error?: string }) {
  return <div className="vacio">{error ? `No se pudo cargar: ${error}` : "Cargando…"}</div>;
}

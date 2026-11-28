import { useEffect, useState } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { clienteSupabase, ContextoDatos, datos } from "./datos";
import { Layout } from "./componentes/Layout";
import { Login } from "./paginas/Login";
import { Panel } from "./paginas/Panel";
import { Tarjetas } from "./paginas/Tarjetas";
import { Pasajeros } from "./paginas/Pasajeros";
import { Recargas } from "./paginas/Recargas";
import { Movimientos } from "./paginas/Movimientos";
import { Flota } from "./paginas/Flota";

export default function App() {
  const [usuario, setUsuario] = useState<string | null>(null);
  const [listo, setListo] = useState(!clienteSupabase);

  useEffect(() => {
    if (!clienteSupabase) return;
    clienteSupabase.auth.getSession().then(async ({ data }) => {
      if (data.session && (await esStaff())) setUsuario(data.session.user.email ?? "");
      setListo(true);
    });
  }, []);

  async function entrar(correo: string, clave: string) {
    if (!clienteSupabase) return setUsuario(correo);
    const { error } = await clienteSupabase.auth.signInWithPassword({ email: correo, password: clave });
    if (error) throw new Error("Correo o contraseña incorrectos");
    if (!(await esStaff())) {
      await clienteSupabase.auth.signOut();
      throw new Error("Tu cuenta no tiene acceso al panel");
    }
    setUsuario(correo);
  }

  async function salir() {
    await clienteSupabase?.auth.signOut();
    setUsuario(null);
  }

  if (!listo) return null;
  if (!usuario) return <Login onEntrar={entrar} modoDemo={!clienteSupabase} />;

  return (
    <ContextoDatos.Provider value={datos}>
      <BrowserRouter>
        <Routes>
          <Route element={<Layout usuario={usuario} onSalir={salir} />}>
            <Route index element={<Panel />} />
            <Route path="tarjetas" element={<Tarjetas />} />
            <Route path="pasajeros" element={<Pasajeros />} />
            <Route path="recargas" element={<Recargas />} />
            <Route path="movimientos" element={<Movimientos />} />
            <Route path="flota" element={<Flota />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </ContextoDatos.Provider>
  );
}

async function esStaff() {
  const { data } = await clienteSupabase!.rpc("es_staff");
  return data === true;
}

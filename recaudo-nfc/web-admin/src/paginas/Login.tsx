import { useState, type FormEvent } from "react";
import { Greca, Isotipo } from "../componentes/Greca";

export function Login({ onEntrar, modoDemo }: { onEntrar: (correo: string, clave: string) => Promise<void>; modoDemo: boolean }) {
  const [correo, setCorreo] = useState(modoDemo ? "admin@pasaje.mx" : "");
  const [clave, setClave] = useState(modoDemo ? "demo" : "");
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setEnviando(true);
    try {
      await onEntrar(correo, clave);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="login">
      <div className="login-arte">
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <Isotipo size={36} />
          <span className="marca-nombre">Pasaje</span>
        </div>
        <div>
          <h1>Cada viaje, cuadrado al centavo.</h1>
          <p>Recaudo con tarjeta NFC, recargas por transferencia SPEI y un libro de movimientos que no se puede maquillar.</p>
        </div>
        <Greca />
      </div>
      <div className="login-form">
        <form onSubmit={enviar}>
          <div>
            <h2>Panel de operación</h2>
            <p className="sec" style={{ marginTop: 4 }}>Acceso para administradores y operadores.</p>
          </div>
          <label className="campo">Correo
            <input type="email" value={correo} onChange={(e) => setCorreo(e.target.value)} required autoComplete="username" />
          </label>
          <label className="campo">Contraseña
            <input type="password" value={clave} onChange={(e) => setClave(e.target.value)} required autoComplete="current-password" />
          </label>
          {error && <p style={{ color: "var(--grana)", fontSize: 14 }}>{error}</p>}
          <button className="btn btn-primario" style={{ justifyContent: "center", padding: "10px 14px" }} disabled={enviando}>
            {enviando ? "Entrando…" : "Entrar"}
          </button>
          {modoDemo && <p className="tenue" style={{ fontSize: 13 }}>Modo demostración: sin Supabase configurado, cualquier credencial entra.</p>}
        </form>
      </div>
    </div>
  );
}

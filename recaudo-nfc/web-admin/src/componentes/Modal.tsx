import { useEffect, type ReactNode } from "react";

export function Modal({ titulo, onCerrar, children }: { titulo: string; onCerrar: () => void; children: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onCerrar();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onCerrar]);
  return (
    <div className="velo" onMouseDown={(e) => e.target === e.currentTarget && onCerrar()}>
      <div className="tarjeta modal tarjeta-cuerpo" role="dialog" aria-modal="true" aria-label={titulo}>
        <h2 style={{ marginBottom: 16 }}>{titulo}</h2>
        {children}
      </div>
    </div>
  );
}

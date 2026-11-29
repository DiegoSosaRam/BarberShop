import { useState } from "react";
import type { PuntoHora, PuntoRuta } from "../datos/tipos";
import { numero, pesos } from "../datos/formato";

/** Barras verticales: recaudo por hora. Una sola serie => sin leyenda, el título la nombra. */
export function GraficaHoras({ puntos }: { puntos: PuntoHora[] }) {
  const [activa, setActiva] = useState<number | null>(null);
  const W = 640, H = 220, izq = 44, abajo = 24, arriba = 8;
  const max = Math.max(1, ...puntos.map((p) => p.recaudo_centavos));
  const paso = niceStep(max / 100);
  const tope = Math.ceil(max / 100 / paso) * paso;
  const ancho = (W - izq) / puntos.length;
  const barra = Math.max(4, ancho - 4); // 2px de separación por lado
  const y = (c: number) => arriba + (H - arriba - abajo) * (1 - c / 100 / tope);
  const p = activa != null ? puntos[activa] : null;

  return (
    <div className="grafica" onMouseLeave={() => setActiva(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Recaudo por hora del día">
        {Array.from({ length: 5 }, (_, i) => {
          const v = (tope / 4) * i;
          const yy = y(v * 100);
          return (
            <g key={i}>
              <line className="guia" x1={izq} x2={W} y1={yy} y2={yy} />
              <text className="eje" x={izq - 8} y={yy + 4} textAnchor="end">{v >= 1000 ? `${v / 1000}k` : v}</text>
            </g>
          );
        })}
        {puntos.map((pt, i) => {
          const x = izq + i * ancho + (ancho - barra) / 2;
          const yy = y(pt.recaudo_centavos);
          const alto = H - abajo - yy;
          return (
            <g key={pt.hora} className={activa === i ? "activa" : ""}>
              {alto > 0 && <path className="barra" d={barraRedondeada(x, yy, barra, alto, 4)} />}
              <rect className="barra-zona" x={izq + i * ancho} y={arriba} width={ancho} height={H - arriba - abajo}
                onMouseEnter={() => setActiva(i)} />
              {pt.hora % 3 === 0 && (
                <text className="eje" x={x + barra / 2} y={H - 6} textAnchor="middle">{pt.hora}h</text>
              )}
            </g>
          );
        })}
      </svg>
      {p && (
        <div className="tooltip" style={{
          left: `${((izq + activa! * ancho + ancho / 2) / W) * 100}%`,
          top: `${(y(p.recaudo_centavos) / H) * 100}%`,
        }}>
          <strong>{p.hora}:00–{p.hora}:59</strong> · {pesos(p.recaudo_centavos)} · {numero(p.viajes)} viajes
        </div>
      )}
    </div>
  );
}

/** Barras horizontales por ruta con etiqueta directa. */
export function BarrasRutas({ puntos }: { puntos: PuntoRuta[] }) {
  const max = Math.max(1, ...puntos.map((p) => p.recaudo_centavos));
  return (
    <div>
      {[...puntos].sort((a, b) => b.recaudo_centavos - a.recaudo_centavos).map((r) => (
        <div className="ruta-fila" key={r.ruta_id} title={`${r.clave} · ${pesos(r.recaudo_centavos)} · ${numero(r.viajes)} viajes`}>
          <div>
            <strong>{r.clave}</strong> <span className="sec">{r.nombre}</span>
          </div>
          <div className="num" style={{ fontWeight: 600 }}>{pesos(r.recaudo_centavos)}</div>
          <div className="ruta-pista">
            <div className="ruta-relleno" style={{ width: `${(r.recaudo_centavos / max) * 100}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
}

function barraRedondeada(x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h);
  return `M${x},${y + h} V${y + rr} Q${x},${y} ${x + rr},${y} H${x + w - rr} Q${x + w},${y} ${x + w},${y + rr} V${y + h} Z`;
}

function niceStep(max: number) {
  const bruto = max / 4;
  const mag = 10 ** Math.floor(Math.log10(bruto || 1));
  const n = bruto / mag;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * mag;
}

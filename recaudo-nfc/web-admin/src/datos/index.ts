import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { datosDemo } from "./mock";
import { crearDatosSupabase } from "./supabase";
import type { Datos } from "./tipos";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

const conexion = url && anon ? crearDatosSupabase(url, anon) : null;

/** Fuente de datos activa: Supabase si hay variables de entorno, si no la demo. */
export const datos: Datos = conexion?.datos ?? datosDemo;
export const clienteSupabase = conexion?.cliente ?? null;

export const ContextoDatos = createContext<Datos>(datos);
export const useDatos = () => useContext(ContextoDatos);

/** Carga asíncrona simple con recarga manual. */
export function useCarga<T>(fn: (d: Datos) => Promise<T>) {
  const d = useDatos();
  const [estado, setEstado] = useState<{ datos?: T; error?: string; cargando: boolean }>({ cargando: true });
  const [version, setVersion] = useState(0);
  const recargar = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    let vivo = true;
    setEstado((e) => ({ ...e, cargando: true }));
    fn(d).then(
      (r) => vivo && setEstado({ datos: r, cargando: false }),
      (e: Error) => vivo && setEstado({ error: e.message, cargando: false }),
    );
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d, version]);

  return { ...estado, recargar };
}

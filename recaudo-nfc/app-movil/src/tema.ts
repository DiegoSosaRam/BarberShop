import { useColorScheme } from "react-native";

// Misma paleta "tierra mexicana" del panel web (ver docs/diseno.md).
const claro = {
  fondo: "#F4EEE4",
  superficie: "#FBF8F3",
  amate: "#EDE4D6",
  linea: "#DCCFBD",
  tinta: "#2A211B",
  tinta2: "#5F5246",
  tinta3: "#8A7B6C",
  barro: "#A4512F",
  barroSuave: "#F1DFD3",
  sobreBarro: "#FFF8F2",
  ocre: "#8F6A1F",
  ocreSuave: "#F3E6C8",
  anil: "#3B5568",
  anilSuave: "#DDE5EA",
  maguey: "#4F5F3D",
  magueySuave: "#E1E6D6",
  grana: "#9C3D3A",
  granaSuave: "#F2DAD7",
};

const oscuro: typeof claro = {
  fondo: "#1A1613",
  superficie: "#231E1A",
  amate: "#2D2621",
  linea: "#3E352E",
  tinta: "#EFE6DA",
  tinta2: "#C4B5A4",
  tinta3: "#988A7B",
  barro: "#D07A55",
  barroSuave: "#3D2A20",
  sobreBarro: "#1A1613",
  ocre: "#D9AE55",
  ocreSuave: "#3A3020",
  anil: "#8AA6BA",
  anilSuave: "#243039",
  maguey: "#9AAE84",
  magueySuave: "#2A3123",
  grana: "#D07670",
  granaSuave: "#3D2422",
};

export type Colores = typeof claro;
export const useColores = (): Colores => (useColorScheme() === "dark" ? oscuro : claro);

export const fuentes = {
  // Sin fuentes personalizadas aún: serif del sistema para títulos.
  titulo: { fontFamily: "serif", fontWeight: "700" as const },
};

export const pesos = (centavos: number) =>
  new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(centavos / 100);

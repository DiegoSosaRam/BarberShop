import type { ReactNode } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type ViewStyle } from "react-native";
import { fuentes, useColores } from "./tema";

export function Titulo({ children, size = 26 }: { children: ReactNode; size?: number }) {
  const c = useColores();
  return <Text style={[fuentes.titulo, { fontSize: size, color: c.tinta, letterSpacing: -0.3 }]}>{children}</Text>;
}

export function Texto({ children, tono = "tinta", size = 15, peso = "400", style }: {
  children: ReactNode; tono?: "tinta" | "tinta2" | "tinta3" | "grana" | "maguey" | "barro"; size?: number;
  peso?: "400" | "500" | "600" | "700"; style?: object;
}) {
  const c = useColores();
  return <Text style={[{ color: c[tono], fontSize: size, fontWeight: peso }, style]}>{children}</Text>;
}

export function Etiqueta({ children }: { children: ReactNode }) {
  const c = useColores();
  return (
    <Text style={{ color: c.tinta3, fontSize: 11, fontWeight: "600", letterSpacing: 1.4, textTransform: "uppercase" }}>
      {children}
    </Text>
  );
}

export function Tarjeta({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  const c = useColores();
  return (
    <View style={[{ backgroundColor: c.superficie, borderColor: c.linea, borderWidth: 1, borderRadius: 14, padding: 18 }, style]}>
      {children}
    </View>
  );
}

export function Boton({ titulo, onPress, variante = "primario", cargando, deshabilitado }: {
  titulo: string; onPress: () => void; variante?: "primario" | "secundario"; cargando?: boolean; deshabilitado?: boolean;
}) {
  const c = useColores();
  const prim = variante === "primario";
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={cargando || deshabilitado}
      style={({ pressed }) => [
        s.boton,
        {
          backgroundColor: prim ? c.barro : c.superficie,
          borderColor: prim ? c.barro : c.linea,
          opacity: deshabilitado ? 0.5 : pressed ? 0.85 : 1,
        },
      ]}
    >
      {cargando ? <ActivityIndicator color={prim ? c.sobreBarro : c.tinta} /> : (
        <Text style={{ color: prim ? c.sobreBarro : c.tinta, fontWeight: "600", fontSize: 16 }}>{titulo}</Text>
      )}
    </Pressable>
  );
}

/** Greca escalonada hecha con Views (sin dependencia de SVG). */
export function Greca({ color, ancho = 18 }: { color?: string; ancho?: number }) {
  const c = useColores();
  const col = color ?? c.barro;
  const alturas = [3, 6, 9, 9, 6, 3];
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-end", height: 10, overflow: "hidden", opacity: 0.5 }}>
      {Array.from({ length: ancho }).map((_, i) => (
        <View key={i} style={{ flexDirection: "row", alignItems: "flex-end", marginRight: 3 }}>
          {alturas.map((h, j) => <View key={j} style={{ width: 3, height: h, backgroundColor: col }} />)}
        </View>
      ))}
    </View>
  );
}

export function Chip({ texto, tipo }: { texto: string; tipo: "bien" | "aviso" | "mal" | "neutro" }) {
  const c = useColores();
  const [bg, fg] = {
    bien: [c.magueySuave, c.maguey], aviso: [c.ocreSuave, c.ocre], mal: [c.granaSuave, c.grana], neutro: [c.amate, c.tinta2],
  }[tipo];
  return (
    <View style={{ backgroundColor: bg, borderRadius: 99, paddingHorizontal: 10, paddingVertical: 3, flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start" }}>
      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: fg }} />
      <Text style={{ color: fg, fontSize: 12, fontWeight: "600" }}>{texto}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  boton: { borderWidth: 1, borderRadius: 10, paddingVertical: 14, paddingHorizontal: 18, alignItems: "center", justifyContent: "center", minHeight: 50 },
});

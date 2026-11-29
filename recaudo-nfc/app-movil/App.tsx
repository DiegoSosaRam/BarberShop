import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./src/datos";
import { useColores } from "./src/tema";
import { Acceso } from "./src/pantallas/Acceso";
import { Inicio } from "./src/pantallas/Inicio";
import { Recargar } from "./src/pantallas/Recargar";
import { Vincular } from "./src/pantallas/Vincular";
import { Movimientos } from "./src/pantallas/Movimientos";

type Pestana = "inicio" | "recargar" | "movimientos" | "vincular";
const pestanas: { id: Pestana; t: string }[] = [
  { id: "inicio", t: "Inicio" },
  { id: "recargar", t: "Recargar" },
  { id: "movimientos", t: "Movimientos" },
];

export default function App() {
  return (
    <SafeAreaProvider>
      <Raiz />
    </SafeAreaProvider>
  );
}

function Raiz() {
  const c = useColores();
  const [sesion, setSesion] = useState<Session | null>(null);
  const [demo, setDemo] = useState(false);
  const [pestana, setPestana] = useState<Pestana>("inicio");

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSesion(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSesion(s));
    return () => data.subscription.unsubscribe();
  }, []);

  if (!sesion && !demo) {
    return (
      <>
        <StatusBar style="auto" />
        <Acceso onDemo={() => setDemo(true)} />
      </>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.fondo }} edges={["top"]}>
      <StatusBar style="auto" />
      <View style={{ flex: 1 }}>
        {pestana === "inicio" && <Inicio irA={setPestana} />}
        {pestana === "recargar" && <Recargar />}
        {pestana === "movimientos" && <Movimientos />}
        {pestana === "vincular" && <Vincular onListo={() => setPestana("inicio")} />}
      </View>
      <SafeAreaView edges={["bottom"]} style={[s.barra, { backgroundColor: c.superficie, borderTopColor: c.linea }]}>
        {pestanas.map((p) => {
          const activa = pestana === p.id || (p.id === "inicio" && pestana === "vincular");
          return (
            <Pressable key={p.id} onPress={() => setPestana(p.id)} style={s.tab} accessibilityRole="tab" accessibilityState={{ selected: activa }}>
              <View style={[s.indicador, { backgroundColor: activa ? c.barro : "transparent" }]} />
              <Text style={{ color: activa ? c.barro : c.tinta3, fontWeight: activa ? "700" : "500", fontSize: 13 }}>{p.t}</Text>
            </Pressable>
          );
        })}
        {supabase && (
          <Pressable onPress={() => supabase!.auth.signOut()} style={s.tab} accessibilityRole="button">
            <View style={s.indicador} />
            <Text style={{ color: c.tinta3, fontSize: 13 }}>Salir</Text>
          </Pressable>
        )}
      </SafeAreaView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  barra: { flexDirection: "row", borderTopWidth: 1 },
  tab: { flex: 1, alignItems: "center", paddingTop: 0, paddingBottom: 12, gap: 8 },
  indicador: { height: 3, width: 32, borderBottomLeftRadius: 3, borderBottomRightRadius: 3 },
});

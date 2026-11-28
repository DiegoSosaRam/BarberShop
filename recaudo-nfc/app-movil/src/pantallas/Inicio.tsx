import { useCallback, useEffect, useState } from "react";
import { Alert, RefreshControl, ScrollView, View } from "react-native";
import { miCuenta, misTarjetas, reportarTarjeta, type Cuenta, type Tarjeta } from "../datos";
import { pesos, useColores } from "../tema";
import { Boton, Chip, Etiqueta, Greca, Tarjeta as Caja, Texto, Titulo } from "../ui";

export function Inicio({ irA }: { irA: (p: "recargar" | "vincular") => void }) {
  const c = useColores();
  const [cuenta, setCuenta] = useState<Cuenta | null>(null);
  const [tarjetas, setTarjetas] = useState<Tarjeta[]>([]);
  const [cargando, setCargando] = useState(false);

  const cargar = useCallback(async () => {
    setCargando(true);
    try {
      const [cu, ta] = await Promise.all([miCuenta(), misTarjetas()]);
      setCuenta(cu);
      setTarjetas(ta);
    } finally {
      setCargando(false);
    }
  }, []);
  useEffect(() => { cargar(); }, [cargar]);

  function reportar(t: Tarjeta) {
    Alert.alert("Reportar tarjeta", `¿Reportar ${t.alias ?? t.uid} como perdida? Dejará de funcionar en los camiones; tu saldo se conserva.`, [
      { text: "Cancelar", style: "cancel" },
      { text: "Reportar", style: "destructive", onPress: async () => { await reportarTarjeta(t.id); cargar(); } },
    ]);
  }

  const saldo = cuenta?.saldo_centavos ?? 0;
  const viajes = Math.floor(Math.max(0, saldo) / 1100);

  return (
    <ScrollView contentContainerStyle={{ padding: 20, gap: 16 }} refreshControl={<RefreshControl refreshing={cargando} onRefresh={cargar} />}>
      <Titulo>Hola</Titulo>

      <View style={{ backgroundColor: c.barro, borderRadius: 18, padding: 22, gap: 6, overflow: "hidden" }}>
        <Texto size={12} peso="600" style={{ color: c.sobreBarro, opacity: 0.8, letterSpacing: 1.4 }}>SALDO DISPONIBLE</Texto>
        <Texto size={42} peso="700" style={{ color: c.sobreBarro, fontVariant: ["tabular-nums"] }}>{pesos(saldo)}</Texto>
        <Texto size={14} style={{ color: c.sobreBarro, opacity: 0.85 }}>
          {saldo < 0 ? "Tienes un adeudo por viajes sin conexión. Se descuenta en tu próxima recarga."
            : `Alcanza para ~${viajes} viajes en tarifa general`}
        </Texto>
        <View style={{ marginTop: 10 }}><Greca color={c.sobreBarro} /></View>
      </View>

      <Boton titulo="Recargar saldo" onPress={() => irA("recargar")} />

      <View style={{ marginTop: 8 }}>
        <Etiqueta>Mis tarjetas</Etiqueta>
      </View>

      {tarjetas.length === 0 && (
        <Caja><Texto tono="tinta2">Aún no tienes tarjetas. Compra una en cualquier punto de venta y vincúlala aquí.</Texto></Caja>
      )}
      {tarjetas.map((t) => (
        <Caja key={t.id} style={{ gap: 8 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Texto peso="600" size={16}>{t.alias ?? "Tarjeta Pasaje"}</Texto>
            <Chip texto={t.estado === "activa" ? "Activa" : t.estado === "perdida" ? "Reportada" : "Bloqueada"}
              tipo={t.estado === "activa" ? "bien" : t.estado === "perdida" ? "mal" : "aviso"} />
          </View>
          <Texto tono="tinta3" size={13} style={{ fontFamily: "monospace" }}>{t.uid}</Texto>
          {t.estado === "activa" && <Boton variante="secundario" titulo="Reportar perdida o robo" onPress={() => reportar(t)} />}
        </Caja>
      ))}

      <Boton variante="secundario" titulo="+ Vincular una tarjeta" onPress={() => irA("vincular")} />
    </ScrollView>
  );
}

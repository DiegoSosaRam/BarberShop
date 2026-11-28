import { useEffect, useState } from "react";
import { FlatList, View } from "react-native";
import { misMovimientos, type Movimiento } from "../datos";
import { pesos, useColores } from "../tema";
import { Chip, Texto, Titulo } from "../ui";

const fecha = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export function Movimientos() {
  const c = useColores();
  const [movs, setMovs] = useState<Movimiento[]>([]);
  useEffect(() => { misMovimientos().then(setMovs); }, []);

  return (
    <FlatList
      data={movs}
      keyExtractor={(m) => String(m.id)}
      contentContainerStyle={{ padding: 20 }}
      ListHeaderComponent={<View style={{ marginBottom: 12 }}><Titulo>Movimientos</Titulo></View>}
      ItemSeparatorComponent={() => <View style={{ height: 1, backgroundColor: c.linea }} />}
      renderItem={({ item: m }) => (
        <View style={{ flexDirection: "row", paddingVertical: 14, alignItems: "center", gap: 12 }}>
          <View style={{ flex: 1, gap: 4 }}>
            <Texto peso="600">
              {m.tipo === "cobro" ? `Viaje ${m.ruta ?? ""}` : m.tipo === "recarga" ? "Recarga SPEI" : m.tipo === "ajuste" ? "Ajuste" : "Reverso"}
            </Texto>
            <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
              <Texto tono="tinta3" size={13}>{fecha.format(new Date(m.ocurrido_en))}</Texto>
              {m.offline && <Chip texto="Sin conexión" tipo="aviso" />}
            </View>
          </View>
          <Texto peso="700" tono={m.monto_centavos > 0 ? "maguey" : "tinta"} style={{ fontVariant: ["tabular-nums"] }}>
            {m.monto_centavos > 0 ? "+" : ""}{pesos(m.monto_centavos)}
          </Texto>
        </View>
      )}
      ListEmptyComponent={<Texto tono="tinta3">Sin movimientos todavía.</Texto>}
    />
  );
}

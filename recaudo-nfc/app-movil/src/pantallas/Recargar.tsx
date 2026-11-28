import { useEffect, useState } from "react";
import { ScrollView, View } from "react-native";
import * as Clipboard from "expo-clipboard";
import { miCuenta, type Cuenta } from "../datos";
import { useColores } from "../tema";
import { Boton, Etiqueta, Tarjeta, Texto, Titulo } from "../ui";

/** Agrupa la CLABE en bloques legibles: 646 180 1570 0048 2719 */
const formatoClabe = (c: string) => `${c.slice(0, 3)} ${c.slice(3, 6)} ${c.slice(6, 10)} ${c.slice(10, 14)} ${c.slice(14)}`;

export function Recargar() {
  const c = useColores();
  const [cuenta, setCuenta] = useState<Cuenta | null>(null);
  const [copiado, setCopiado] = useState<string | null>(null);
  useEffect(() => { miCuenta().then(setCuenta); }, []);

  async function copiar(valor: string, que: string) {
    await Clipboard.setStringAsync(valor);
    setCopiado(que);
    setTimeout(() => setCopiado(null), 2000);
  }

  if (!cuenta) return null;
  const clabeConcentradora = process.env.EXPO_PUBLIC_CLABE_CONCENTRADORA ?? "646180000000000000";

  return (
    <ScrollView contentContainerStyle={{ padding: 20, gap: 16 }}>
      <Titulo>Recargar saldo</Titulo>
      <Texto tono="tinta2">
        Haz una transferencia SPEI desde la app de tu banco. El saldo se acredita automáticamente en cuanto el banco la confirma, normalmente en menos de un minuto.
      </Texto>

      {cuenta.clabe ? (
        <Tarjeta style={{ gap: 10, borderColor: c.barro, borderWidth: 1.5 }}>
          <Etiqueta>Tu CLABE personal</Etiqueta>
          <Texto size={22} peso="700" style={{ fontFamily: "monospace", letterSpacing: 0.5 }}>{formatoClabe(cuenta.clabe)}</Texto>
          <Texto tono="tinta2" size={14}>Banco destino: STP. No necesitas referencia: esta CLABE es solo tuya.</Texto>
          <Boton titulo={copiado === "clabe" ? "¡Copiada!" : "Copiar CLABE"} onPress={() => copiar(cuenta.clabe!, "clabe")} />
        </Tarjeta>
      ) : (
        <Tarjeta style={{ gap: 10 }}>
          <Etiqueta>CLABE destino</Etiqueta>
          <Texto size={20} peso="700" style={{ fontFamily: "monospace" }}>{formatoClabe(clabeConcentradora)}</Texto>
          <Boton variante="secundario" titulo={copiado === "clabe" ? "¡Copiada!" : "Copiar CLABE"} onPress={() => copiar(clabeConcentradora, "clabe")} />
          <View style={{ height: 1, backgroundColor: c.linea, marginVertical: 6 }} />
          <Etiqueta>Referencia numérica (obligatoria)</Etiqueta>
          <Texto size={28} peso="700" style={{ fontFamily: "monospace", letterSpacing: 3 }}>{cuenta.referencia_spei}</Texto>
          <Texto tono="grana" size={14}>Sin esta referencia no podemos saber que la recarga es tuya.</Texto>
          <Boton titulo={copiado === "ref" ? "¡Copiada!" : "Copiar referencia"} onPress={() => copiar(cuenta.referencia_spei, "ref")} />
        </Tarjeta>
      )}

      <Tarjeta style={{ gap: 6, backgroundColor: c.amate }}>
        <Texto peso="600">¿No ves tu saldo?</Texto>
        <Texto tono="tinta2" size={14}>
          Si pasaron más de 30 minutos, conserva tu comprobante con la clave de rastreo y repórtalo. Las transferencias sin referencia válida no se pierden: quedan en revisión.
        </Texto>
      </Tarjeta>
    </ScrollView>
  );
}

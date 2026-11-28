import { useState } from "react";
import { Platform, ScrollView, TextInput, View } from "react-native";
import { vincularTarjeta } from "../datos";
import { leerUid } from "../nfc";
import { useColores } from "../tema";
import { Boton, Etiqueta, Tarjeta, Texto, Titulo } from "../ui";

export function Vincular({ onListo }: { onListo: () => void }) {
  const c = useColores();
  const [uid, setUid] = useState<string | null>(null);
  const [codigo, setCodigo] = useState("");
  const [alias, setAlias] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function escanear() {
    setError(null);
    setOcupado(true);
    try {
      setUid(await leerUid());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  async function confirmar() {
    if (!uid) return;
    setError(null);
    setOcupado(true);
    try {
      await vincularTarjeta(uid, codigo, alias || undefined);
      onListo();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  const campo = { borderWidth: 1, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 13, fontSize: 16, borderColor: c.linea, backgroundColor: c.superficie, color: c.tinta };

  return (
    <ScrollView contentContainerStyle={{ padding: 20, gap: 16 }}>
      <Titulo>Vincular tarjeta</Titulo>

      <Tarjeta style={{ gap: 12, alignItems: "center", paddingVertical: 28 }}>
        <View style={{ width: 120, height: 76, borderRadius: 10, backgroundColor: uid ? c.maguey : c.barro, justifyContent: "center", alignItems: "center" }}>
          <Texto size={28} style={{ color: c.sobreBarro }}>{uid ? "✓" : ")))"}</Texto>
        </View>
        <Etiqueta>Paso 1 · Leer la tarjeta</Etiqueta>
        {uid
          ? <Texto size={16} peso="600" style={{ fontFamily: "monospace" }}>{uid}</Texto>
          : <Texto tono="tinta2" style={{ textAlign: "center" }}>Acerca la tarjeta a la parte trasera de tu teléfono.</Texto>}
        <View style={{ alignSelf: "stretch" }}>
          <Boton titulo={uid ? "Leer otra" : "Escanear con NFC"} variante={uid ? "secundario" : "primario"} onPress={escanear} cargando={ocupado && !uid} />
        </View>
        {Platform.OS === "web" && (
          <Texto tono="tinta3" size={13}>En web no hay NFC: usa el UID de prueba.</Texto>
        )}
        {Platform.OS === "web" && !uid && <Boton variante="secundario" titulo="Usar UID de prueba" onPress={() => setUid("04B77C2A9F1180")} />}
      </Tarjeta>

      {uid && (
        <Tarjeta style={{ gap: 12 }}>
          <Etiqueta>Paso 2 · Código del reverso</Etiqueta>
          <Texto tono="tinta2" size={14}>Son 6 caracteres impresos atrás de la tarjeta. Prueban que la tienes en la mano.</Texto>
          <TextInput style={[campo, { fontFamily: "monospace", letterSpacing: 4, fontSize: 20 }]} value={codigo}
            onChangeText={setCodigo} autoCapitalize="characters" maxLength={6} placeholder="A1B2C3" placeholderTextColor={c.tinta3} />
          <TextInput style={campo} value={alias} onChangeText={setAlias} placeholder="Nombre (opcional): «la de mi hija»" placeholderTextColor={c.tinta3} />
          <Boton titulo="Vincular" onPress={confirmar} cargando={ocupado} deshabilitado={codigo.length < 6} />
        </Tarjeta>
      )}

      {error && <Texto tono="grana">{error}</Texto>}
    </ScrollView>
  );
}

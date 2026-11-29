import { Platform } from "react-native";

/**
 * Lee el UID de una tarjeta NFC acercada al teléfono.
 *
 * Requiere un development build (expo-dev-client): NO funciona en Expo Go.
 * En iOS, leer DESFire (ISO 14443-4) requiere declarar los AIDs de la
 * aplicación de la tarjeta en `selectIdentifiers` del plugin cuando se conozcan.
 *
 * Devuelve null si el usuario canceló (no es un error que haya que mostrar).
 * Lanza Error con un mensaje redactado para el pasajero en cualquier otro caso.
 */
export async function leerUid(): Promise<string | null> {
  if (Platform.OS === "web") throw new Error("La lectura NFC solo funciona en la app del teléfono.");
  // Import diferido: el módulo nativo no existe en web ni en Expo Go.
  const { default: NfcManager, NfcTech } = await import("react-native-nfc-manager");

  if (!(await NfcManager.isSupported())) {
    throw new Error("Tu teléfono no tiene NFC. Puedes vincular la tarjeta en un punto de atención.");
  }
  await NfcManager.start();
  if (Platform.OS === "android" && !(await NfcManager.isEnabled())) {
    throw new Error("El NFC está apagado. Actívalo en Ajustes › Conexiones › NFC y vuelve a intentar.");
  }

  try {
    await NfcManager.requestTechnology([NfcTech.IsoDep, NfcTech.NfcA, NfcTech.MifareIOS], {
      alertMessage: "Acerca tu tarjeta Pasaje a la parte superior del teléfono",
    });
    const tag = await NfcManager.getTag();
    const id = tag?.id;
    if (!id) throw new Error("No se pudo leer la tarjeta. Déjala quieta pegada al teléfono 2 segundos.");
    return (Array.isArray(id) ? id.map((b) => (b & 0xff).toString(16).padStart(2, "0")).join("") : id).toUpperCase();
  } catch (e) {
    const msg = String((e as Error)?.message ?? e ?? "");
    // El usuario cerró la hoja de iOS o canceló: no es error.
    if (!msg || /cancel/i.test(msg)) return null;
    if (/timeout|tag ?lost|transceive|connection/i.test(msg)) {
      throw new Error("Se perdió la conexión con la tarjeta. Déjala quieta pegada al teléfono 2 segundos.");
    }
    // Mensajes propios (ya en español) pasan tal cual; los técnicos de la librería no.
    if (msg.startsWith("No se pudo")) throw e;
    throw new Error("No se pudo leer la tarjeta. Intenta de nuevo.");
  } finally {
    await NfcManager.cancelTechnologyRequest().catch(() => {});
  }
}

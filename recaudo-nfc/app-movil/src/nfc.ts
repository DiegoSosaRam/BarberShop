import { Platform } from "react-native";

/**
 * Lee el UID de una tarjeta NFC acercada al teléfono.
 *
 * Requiere un development build (expo-dev-client): NO funciona en Expo Go.
 * En iOS, leer DESFire (ISO 14443-4) requiere declarar los AIDs de la
 * aplicación de la tarjeta en `selectIdentifiers` del plugin cuando se conozcan.
 */
export async function leerUid(): Promise<string> {
  if (Platform.OS === "web") throw new Error("NFC no disponible en web");
  // Import diferido: el módulo nativo no existe en web ni en Expo Go.
  const { default: NfcManager, NfcTech } = await import("react-native-nfc-manager");

  if (!(await NfcManager.isSupported())) throw new Error("Este teléfono no tiene NFC");
  await NfcManager.start();
  try {
    await NfcManager.requestTechnology([NfcTech.IsoDep, NfcTech.NfcA, NfcTech.MifareIOS], {
      alertMessage: "Acerca tu tarjeta Pasaje a la parte superior del teléfono",
    });
    const tag = await NfcManager.getTag();
    const id = tag?.id;
    if (!id) throw new Error("No se pudo leer la tarjeta");
    return (Array.isArray(id) ? id.map((b) => (b & 0xff).toString(16).padStart(2, "0")).join("") : id).toUpperCase();
  } finally {
    await NfcManager.cancelTechnologyRequest().catch(() => {});
  }
}

import { useState } from "react";
import { KeyboardAvoidingView, Platform, StyleSheet, TextInput, View } from "react-native";
import { supabase } from "../datos";
import { useColores } from "../tema";
import { Boton, Greca, Texto, Titulo } from "../ui";

export function Acceso({ onDemo }: { onDemo: () => void }) {
  const c = useColores();
  const [modo, setModo] = useState<"entrar" | "registro">("entrar");
  const [nombre, setNombre] = useState("");
  const [correo, setCorreo] = useState("");
  const [clave, setClave] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);

  async function enviar() {
    if (cargando) return;
    const email = correo.trim().toLowerCase();
    const problema = validar(modo, email, clave, nombre);
    if (problema) return setError(problema);
    if (!supabase) return onDemo();
    setError(null);
    setCargando(true);
    const r = modo === "entrar"
      ? await supabase.auth.signInWithPassword({ email, password: clave })
      : await supabase.auth.signUp({ email, password: clave, options: { data: { nombre: nombre.trim() } } });
    setCargando(false);
    if (r.error) setError(traducirErrorAuth(r.error.message));
    else if (modo === "registro" && !r.data.session) setError("Te enviamos un correo para confirmar tu cuenta. Ábrelo y luego entra aquí.");
  }

  const campo = [s.campo, { borderColor: c.linea, backgroundColor: c.superficie, color: c.tinta }];

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={[s.raiz, { backgroundColor: c.fondo }]}>
      <View style={{ gap: 10 }}>
        <Greca />
        <Titulo size={40}>Pasaje</Titulo>
        <Texto tono="tinta2" size={17}>Tu tarjeta de transporte, recargada desde tu banco.</Texto>
      </View>

      <View style={{ gap: 12 }}>
        {modo === "registro" && (
          <TextInput style={campo} placeholder="Nombre completo" placeholderTextColor={c.tinta3} value={nombre} onChangeText={setNombre} />
        )}
        <TextInput style={campo} placeholder="Correo" placeholderTextColor={c.tinta3} autoCapitalize="none" keyboardType="email-address"
          value={correo} onChangeText={setCorreo} autoComplete="email" />
        <TextInput style={campo} placeholder="Contraseña" placeholderTextColor={c.tinta3} secureTextEntry value={clave} onChangeText={setClave} />
        {error && <View accessibilityRole="alert"><Texto tono="grana" size={14}>{error}</Texto></View>}
        <Boton titulo={modo === "entrar" ? "Entrar" : "Crear cuenta"} onPress={enviar} cargando={cargando} />
        <Boton
          variante="secundario"
          titulo={modo === "entrar" ? "Soy nuevo, crear cuenta" : "Ya tengo cuenta"}
          onPress={() => { setModo(modo === "entrar" ? "registro" : "entrar"); setError(null); }}
        />
        {!supabase && <Texto tono="tinta3" size={13}>Modo demostración: sin Supabase configurado.</Texto>}
      </View>
    </KeyboardAvoidingView>
  );
}

export function validar(modo: "entrar" | "registro", correo: string, clave: string, nombre: string): string | null {
  if (!correo || !clave) return "Escribe tu correo y tu contraseña.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) return "Ese correo no parece válido (revisa la @ y el punto).";
  if (modo === "registro") {
    if (nombre.trim().length < 2) return "Escribe tu nombre.";
    if (clave.length < 8) return "La contraseña debe tener al menos 8 caracteres.";
  }
  return null;
}

/** Supabase responde en inglés; al pasajero se le habla en español. */
export function traducirErrorAuth(msg: string): string {
  if (/invalid login credentials/i.test(msg)) return "Correo o contraseña incorrectos.";
  if (/already registered|already exists/i.test(msg)) return "Ya existe una cuenta con ese correo. Usa «Ya tengo cuenta».";
  if (/email not confirmed/i.test(msg)) return "Confirma tu correo: te enviamos un enlace al registrarte.";
  if (/password/i.test(msg)) return "La contraseña no cumple los requisitos (mínimo 8 caracteres).";
  if (/rate limit|too many/i.test(msg)) return "Demasiados intentos. Espera unos minutos.";
  if (/network|fetch/i.test(msg)) return "Sin conexión. Revisa tus datos o Wi-Fi.";
  return "No se pudo completar. Intenta de nuevo.";
}

const s = StyleSheet.create({
  raiz: { flex: 1, padding: 24, justifyContent: "space-between", paddingTop: 80, paddingBottom: 40 },
  campo: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 13, fontSize: 16 },
});

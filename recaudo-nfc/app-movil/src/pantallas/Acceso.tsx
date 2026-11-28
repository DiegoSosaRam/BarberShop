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
    if (!supabase) return onDemo();
    setError(null);
    setCargando(true);
    const r = modo === "entrar"
      ? await supabase.auth.signInWithPassword({ email: correo.trim(), password: clave })
      : await supabase.auth.signUp({ email: correo.trim(), password: clave, options: { data: { nombre } } });
    setCargando(false);
    if (r.error) setError(modo === "entrar" ? "Correo o contraseña incorrectos" : r.error.message);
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
        {error && <Texto tono="grana" size={14}>{error}</Texto>}
        <Boton titulo={modo === "entrar" ? "Entrar" : "Crear cuenta"} onPress={enviar} cargando={cargando} />
        <Boton
          variante="secundario"
          titulo={modo === "entrar" ? "Soy nuevo, crear cuenta" : "Ya tengo cuenta"}
          onPress={() => setModo(modo === "entrar" ? "registro" : "entrar")}
        />
        {!supabase && <Texto tono="tinta3" size={13}>Modo demostración: sin Supabase configurado.</Texto>}
      </View>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  raiz: { flex: 1, padding: 24, justifyContent: "space-between", paddingTop: 80, paddingBottom: 40 },
  campo: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 13, fontSize: 16 },
});

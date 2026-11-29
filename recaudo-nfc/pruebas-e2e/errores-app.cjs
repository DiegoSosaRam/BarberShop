// Errores de PASAJERO en la app (export web en modo demo, mismas reglas que el backend).
// Uso: (cd app-movil && npx expo export --platform web --output-dir /tmp/web) && npx serve -s /tmp/web -l 4180
//      node pruebas-e2e/errores-app.cjs [http://localhost:4180]
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const URL = process.argv[2] ?? "http://localhost:4180";
const ok = (m) => console.log("OK ", m);

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  const errores = [];
  p.on("pageerror", (e) => errores.push(e.message));
  await p.goto(URL);
  await p.waitForSelector("text=Entrar");

  const entrar = p.getByText("Entrar", { exact: true });
  await entrar.click();
  await p.waitForSelector("text=Escribe tu correo y tu contraseña.");
  ok("entrar con campos vacíos: mensaje claro");

  await p.fill('input[placeholder="Correo"]', "ana.gmail.com");
  await p.fill('input[placeholder="Contraseña"]', "12345678");
  await entrar.click();
  await p.waitForSelector("text=Ese correo no parece válido");
  ok("correo sin @: mensaje claro");

  await p.getByText("Soy nuevo, crear cuenta").click();
  assert.equal(await p.getByText("Ese correo no parece válido").count(), 0, "el error viejo debe limpiarse al cambiar de modo");
  await p.fill('input[placeholder="Nombre completo"]', "Ana");
  await p.fill('input[placeholder="Correo"]', "  Ana@Ejemplo.MX ");
  await p.fill('input[placeholder="Contraseña"]', "123");
  await p.getByText("Crear cuenta", { exact: true }).click();
  await p.waitForSelector("text=al menos 8 caracteres");
  ok("contraseña corta al registrarse: mensaje claro");

  await p.getByText("Ya tengo cuenta").click();
  await p.fill('input[placeholder="Contraseña"]', "12345678");
  await entrar.click();   // correo con espacios y mayúsculas: se limpia
  await p.waitForSelector("text=SALDO DISPONIBLE");
  ok("correo con espacios/mayúsculas se acepta");

  // ---------- Vincular ----------
  await p.getByText("+ Vincular una tarjeta").click();
  await p.getByText("Escanear con NFC").click();
  await p.waitForSelector("text=La lectura NFC solo funciona en la app del teléfono.");
  ok("NFC no disponible: mensaje entendible, no un error técnico");

  await p.getByText("Usar UID de prueba").click();
  const codigo = p.locator('input[placeholder="A1B2C3"]');
  const vincular = p.getByText("Vincular", { exact: true });
  await codigo.fill("9F1");
  assert.equal(await vincular.locator("xpath=ancestor::*[@role='button'][1]").getAttribute("aria-disabled"), "true");
  ok("código incompleto: botón deshabilitado");

  await codigo.fill("000000");
  await vincular.click();
  await p.waitForSelector("text=Te quedan 4 intentos");
  ok("código incorrecto: dice cuántos intentos quedan");

  await codigo.fill("9f 1180");          // minúsculas y con espacio
  await vincular.click();
  await p.waitForSelector("text=04B77C2A9F1180");
  ok("código en minúsculas y con espacio: vincula");

  assert.deepEqual(errores, [], "errores de JS: " + errores.join("; "));
  ok("sin errores de JavaScript");
  await b.close();
})().catch((e) => { console.error("FALLA:", e.message); process.exit(1); });

// Errores de OPERADOR en el panel web (modo demo, mismas reglas que el backend).
// Uso: (cd web-admin && npm run build && npx vite preview --port 4173) y luego
//      node pruebas-e2e/errores-panel.cjs [http://localhost:4173]
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const URL = process.argv[2] ?? "http://localhost:4173";
const ok = (m) => console.log("OK ", m);

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
  const errores = [];
  p.on("pageerror", (e) => errores.push(e.message));

  await p.goto(URL);
  await p.click('button:has-text("Entrar")');
  await p.waitForSelector(".kpi-valor");

  // ---------- Pasajeros ----------
  await p.click('.nav a:has-text("Pasajeros")');
  await p.waitForSelector('tbody button:has-text("Ajustar saldo")');
  const total = await p.locator("tbody tr").count();
  await p.fill('input[type="search"]', "maria");
  await p.waitForFunction((n) => document.querySelectorAll("tbody tr").length < n, total);
  const filas = await p.locator("tbody tr").allInnerTexts();
  assert.ok(filas.length > 0 && filas.every((f) => /María/.test(f)), "buscar maria debe encontrar María: " + JSON.stringify(filas));
  ok("búsqueda sin acentos: 'maria' encuentra 'María'");

  const fila = p.locator("tbody tr").first();
  await p.fill('input[type="search"]', "");
  await p.waitForFunction((n) => document.querySelectorAll("tbody tr").length === n, total);
  const saldoAntes = await fila.locator("td.der.num").innerText();
  await fila.locator('button:has-text("Ajustar saldo")').click();
  const monto = p.locator('.modal input[inputmode="decimal"]');
  const nota = p.locator(".modal textarea");
  const enviar = p.locator('.modal button.btn-primario');
  const alerta = p.locator('.modal [role="alert"]');

  await monto.fill("abc");
  await p.waitForSelector('text=No entiendo ese monto.');
  await enviar.click();
  assert.match(await alerta.innerText(), /monto válido/);
  ok("monto con letras: aviso inmediato y no se envía");

  await monto.fill("50,5");
  await p.waitForSelector('text=Se sumarán');
  assert.match(await p.locator(".modal").innerText(), /\$50\.50/);
  ok("'50,5' se interpreta como $50.50 y se muestra antes de enviar");

  await enviar.click();
  assert.match(await alerta.innerText(), /motivo/);
  ok("sin motivo: no se envía");

  await monto.fill("99999");
  await nota.fill("dedazo");
  await enviar.click();
  await p.waitForSelector('.modal [role="alert"]:has-text("5,000")');
  ok("monto con ceros de más ($99,999): rechazado por tope");

  await monto.fill("-4999");
  await enviar.click();
  await p.waitForSelector('.modal [role="alert"]:has-text("negativo")');
  ok("descuento mayor al saldo: rechazado");

  await monto.fill("50,5");
  await nota.fill("Cobro doble por validador 0142");
  await enviar.dblclick();
  await p.waitForSelector(".modal", { state: "detached" });
  await p.waitForTimeout(500);
  const centavos = (t) => Math.round(Number(t.replace(/[^0-9.-]/g, "")) * 100);
  const saldoDespues = await p.locator("tbody tr").first().locator("td.der.num").innerText();
  assert.equal(centavos(saldoDespues) - centavos(saldoAntes), 5050, `doble clic aplicó ${saldoAntes} -> ${saldoDespues}`);
  ok("doble clic en 'Registrar ajuste' aplica el ajuste UNA vez");

  // ---------- Tarjetas ----------
  await p.click('.nav a:has-text("Tarjetas")');
  await p.waitForSelector('tbody button:has-text("Bloquear")');
  const uidExistente = (await p.locator("tbody tr td.mono").first().innerText()).trim();

  await p.click('button:has-text("Emitir tarjeta")');
  const uid = p.locator('.modal input').nth(0);
  const cod = p.locator('.modal input').nth(1);
  await uid.fill("O4A23B1C5D6E");                       // letra O en vez de cero
  await p.waitForSelector("text=¿una O en lugar de 0?");
  await cod.fill("ABC123");
  await p.click('.modal button:has-text("Emitir")');
  await p.waitForSelector('.modal [role="alert"]:has-text("UID inválido")');
  ok("UID con letra O: aviso inmediato y rechazo claro");

  await uid.fill(uidExistente.toLowerCase().replace(/(..)/g, "$1:").slice(0, -1));
  await p.click('.modal button:has-text("Emitir")');
  await p.waitForSelector('.modal [role="alert"]:has-text("ya está registrada")');
  ok("UID duplicado (aunque venga en minúsculas con ':'): mensaje claro");

  await uid.fill("04:aa:bb:cc:dd:ee:ff");
  await cod.fill("12");
  await p.click('.modal button:has-text("Emitir")');
  await p.waitForSelector('.modal [role="alert"]:has-text("6 caracteres")');
  ok("código impreso corto: rechazado");

  await cod.fill("xy 12 34");
  await p.click('.modal button:has-text("Emitir")');
  await p.waitForSelector('td:has-text("04AABBCCDDEEFF")');
  ok("UID '04:aa:bb:…' se registra normalizado");

  // Reactivar una tarjeta reportada perdida
  await p.click('.segmentado button:has-text("Perdidas")');
  await p.waitForSelector('tbody button:has-text("Reactivar")');
  const perdida = p.locator("tbody tr").first();
  const uidPerdida = (await perdida.locator("td.mono").innerText()).trim();
  p.once("dialog", (d) => d.dismiss());
  await perdida.locator('button:has-text("Reactivar")').click();
  await p.waitForTimeout(300);
  assert.ok(await p.locator(`tr:has-text("${uidPerdida}")`).count(), "cancelar debe dejarla perdida");
  ok("reactivar tarjeta perdida pide confirmación; cancelar no hace nada");

  // Escape cierra el modal sin aplicar nada
  await p.click('.nav a:has-text("Pasajeros")');
  await p.waitForSelector('tbody button:has-text("Ajustar saldo")');
  await p.locator('tbody tr button:has-text("Ajustar saldo")').first().click();
  await p.keyboard.press("Escape");
  assert.equal(await p.locator(".modal").count(), 0);
  ok("Escape cierra el formulario sin aplicar");

  assert.deepEqual(errores, [], "errores de JS en la página: " + errores.join("; "));
  ok("sin errores de JavaScript");
  await b.close();
})().catch((e) => { console.error("FALLA:", e.message); process.exit(1); });

# Errores de usuario cubiertos

Qué pasa cuando la gente se equivoca, y dónde está la prueba que lo garantiza.

| Quién | Error | Comportamiento | Prueba |
|---|---|---|---|
| Pasajero | Pasa la tarjeta dos veces seguidas (no vio la luz) | Mismo validador, < 30 s → `tap_repetido`, no cobra | SQL 02 |
| Pasajero | Paga a un acompañante | Con **otra** tarjeta de su cuenta sí cobra | SQL 02 |
| Pasajero | Escribe el código en minúsculas o con espacios | Se normaliza; vincula | SQL 02, e2e app |
| Pasajero | Se equivoca de código | Dice cuántos intentos le quedan; a los 5 bloquea 1 h (también 10/h por tarjeta entre cuentas) | SQL 02, e2e app |
| Pasajero | Vincula una tarjeta que ya vinculó | No falla ni duplica | SQL 02 |
| Pasajero | Intenta reportar una tarjeta ajena | Rechazado | SQL 02 |
| Pasajero | Reactiva su tarjeta tras reportarla | No puede: solo staff (evita que un ladrón la reactive) | SQL 01 |
| Pasajero | Transferencia sin referencia o con referencia equivocada | Queda `en_revision`, no se pierde | SQL 01 |
| Pasajero | Viaja sin saldo en un tramo sin señal | Se cobra después; la deuda se descuenta de la siguiente recarga | SQL 02 |
| Pasajero | Login/registro con campos vacíos, correo sin @, contraseña corta, correo con espacios/mayúsculas | Mensajes en español antes de llamar al servidor; errores de Supabase traducidos | e2e app |
| Pasajero | NFC apagado / teléfono sin NFC / cancela / mueve la tarjeta | Mensaje específico; cancelar no muestra error | revisión de código (requiere teléfono físico) |
| Operador | Copia el UID con `:` o espacios, en minúsculas | Se normaliza | SQL 02, e2e panel |
| Operador | Escribe "O" en lugar de "0" en el UID | Aviso inmediato y rechazo (no se adivina) | SQL 02, e2e panel |
| Operador | Emite un UID ya registrado | "La tarjeta X ya está registrada" | SQL 02, e2e panel |
| Operador | Reactiva una tarjeta reportada perdida | Pide confirmación explícita | e2e panel |
| Admin | Doble clic en "Registrar ajuste" | Una sola aplicación (botón bloqueado + clave idempotente) | SQL 02, e2e panel |
| Admin | Monto "50,5", "$1,100.00", "1.100,50" | Se interpreta bien y se muestra antes de enviar | unit (24 casos), e2e panel |
| Admin | Ceros de más ($99,999) | Rechazado: tope $5,000 por ajuste | SQL 02, e2e panel |
| Admin | Descuento mayor al saldo / monto 0 / sin motivo | Rechazado con mensaje claro | SQL 02, e2e panel |
| Admin | Busca "maria" | Encuentra "María" | e2e panel |
| Validador | Reloj adelantado (RTC sin batería) | Hora futura se reemplaza por la del servidor | SQL 02 |
| Validador | Reintenta un tap sin respuesta | Idempotente, no cobra dos veces | SQL 01 |
| Proveedor SPEI | Reenvía clave de rastreo con otro monto | Se ignora; el saldo no cambia | SQL 02 |

## Cómo correrlas

```bash
./supabase/tests/correr.sh                       # SQL 01 + 02 (Postgres 15+ local)
cd web-admin && npm test                         # parser de montos y normalización
# e2e (requiere `npm i -g playwright && npx playwright install chromium`):
node pruebas-e2e/errores-panel.cjs               # con el panel en http://localhost:4173
node pruebas-e2e/errores-app.cjs                 # con el export web de la app en :4180
```

## No cubierto todavía

- NFC real en teléfono (Android/iOS): necesita dispositivo físico.
- Firmware del validador: anti-doble-tap local, cola offline, reloj.
- Pruebas con usuarios reales (usabilidad): esto es lo que se prueba con personas, no con scripts.

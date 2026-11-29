# Registro de decisiones · Pasaje (recaudo NFC)

Por qué el sistema está construido como está. Cada decisión dice **qué** se eligió,
**por qué**, **qué se descartó** y **cuándo habría que revisarla**.

> **Contexto importante:** todo esto se construyó **antes de recibir las specs
> completas**, a partir de un resumen del alcance (tarjetas NFC, app móvil, Supabase,
> recargas por transferencia, saldo centralizado). Las decisiones marcadas como
> **🟡 Provisional** son supuestos razonables que hay que confirmar contra las specs.
> Las marcadas como **🟢 Firme** se sostienen sin importar lo que digan las specs,
> salvo un cambio de alcance mayor.

Índice: [Supuestos](#0-supuestos-por-falta-de-specs) · [Modelo](#1-modelo-de-datos-y-dinero) ·
[Seguridad](#2-seguridad) · [Recargas SPEI](#3-recargas-spei) · [Validador](#4-validador-y-modo-offline) ·
[Errores de usuario](#5-errores-de-usuario-parámetros) · [Stack](#6-stack-técnico) ·
[Diseño](#7-diseño) · [Pruebas](#8-pruebas) · [Abiertas](#9-decisiones-que-no-tomé-y-hay-que-tomar) ·
[Mudanza](#10-cómo-mover-esto-al-repo-real)

---

## 0. Supuestos por falta de specs

| Supuesto | Dónde aparece | Estado |
|---|---|---|
| Operación en México, pagos en MXN, hora de `America/Mexico_City` | Vistas del panel, formatos | 🟡 Confirmar ciudad/zona |
| Tarifas por ruta ($11 y $13) y descuentos: estudiante 50 %, adulto mayor y discapacidad gratis | `seed.sql`, datos demo | 🟡 Son ejemplos; las reales vienen del operador |
| Los descuentos tienen fecha de vigencia (credencial escolar, INAPAM) | `perfiles.tarifa_vigente_hasta` | 🟡 Confirmar cómo se acredita el descuento |
| Tarifa plana por ruta, sin transbordos ni tarifa por distancia | `tarifa_para()` | 🟡 **Si hay transbordos o tarifa por tramo, esto cambia** |
| Las tarjetas las emite el operador y se venden sin vincular; el pasajero las vincula en la app | `emitir_tarjeta()`, `vincular_tarjeta()` | 🟡 Confirmar modelo de distribución |
| Hay un panel para operadores/admins además de la app del pasajero | `web-admin/` | 🟡 El alcance original no lo menciona explícitamente |
| Nombre "Pasaje", rutas, unidades y personas de ejemplo | Todo el proyecto | 🟡 Nombre de trabajo; datos ficticios |

---

## 1. Modelo de datos y dinero

### 1.1 Saldo en la nube, no en la tarjeta (*account-based*) 🟢
- **Decisión:** el saldo vive en `cuentas.saldo_centavos`. La tarjeta NFC solo identifica a la cuenta.
- **Por qué:** el alcance pide "administración centralizada de saldos" y recarga por transferencia. Con el saldo en la nube, una recarga bancaria se refleja sin pasar la tarjeta por ningún lado. Además, una tarjeta perdida se bloquea sin perder el saldo, se pueden tener varias tarjetas por cuenta y todo queda auditable en un solo lugar.
- **Descartado:** saldo grabado en el chip (*card-based*, como las tarjetas de transporte tradicionales). Funciona 100 % offline, pero obliga a recargar en un punto físico que escriba en la tarjeta, y si se pierde la tarjeta se pierde el saldo.
- **Costo:** el validador necesita red o un modo offline (ver [§4](#4-validador-y-modo-offline)).
- **Revisar si:** las specs exigen operar en zonas sin cobertura durante días.

### 1.2 Montos en centavos, enteros (`bigint`) 🟢
- **Por qué:** `0.1 + 0.2 ≠ 0.3` en punto flotante. Con enteros no hay redondeos que descuadren la caja. Los montos que llegan del banco en pesos ("123.45") se convierten parseando el texto, nunca con `float` (`pesosACentavos` en Edge Functions y en el panel).

### 1.3 Libro mayor inmutable (`movimientos`, solo inserción) 🟢
- **Decisión:** un trigger impide `UPDATE` y `DELETE` en `movimientos`. Los errores se corrigen con un movimiento de `ajuste` o `reverso`.
- **Por qué:** es dinero de terceros. Si un registro se puede editar, no hay forma de demostrar qué pasó. La vista `descuadres` verifica que `saldo de cada cuenta = suma de sus movimientos` y siempre debe devolver 0 filas.
- **Descartado:** solo guardar el saldo y un log aparte. Así el log y el saldo terminan divergiendo y nadie sabe cuál es el verdadero.

### 1.4 Toda operación de dinero es una función SQL idempotente con bloqueo 🟢
- **Decisión:** `cobrar_pasaje`, `acreditar_recarga` y `ajustar_saldo` son funciones `SECURITY DEFINER` que: (1) bloquean la fila de la cuenta (`FOR UPDATE`); (2) revisan una llave de idempotencia; (3) escriben el movimiento y actualizan el saldo **en la misma transacción**.
- **Por qué:** un cobro y una recarga simultáneos no pueden pisarse, y los reintentos (el validador sin respuesta, el banco que reenvía el aviso, el admin que da doble clic) no duplican dinero.
- **Descartado:** lógica de dinero en el cliente o en Edge Functions con varias consultas separadas, porque eso abre carreras entre operaciones simultáneas.

### 1.5 Varias tarjetas por cuenta 🟡
- **Por qué:** permite que un papá recargue una sola cuenta para la tarjeta de sus hijos, y es la forma limpia de pagar el pasaje de un acompañante (ver [§5](#5-errores-de-usuario-parámetros)).
- **Revisar si:** las specs exigen saldo separado por tarjeta.

---

## 2. Seguridad

### 2.1 Los clientes solo leen; escribir dinero requiere `service_role` 🟢
- **Decisión:** la app y el panel leen tablas con RLS. `cobrar_pasaje` y `acreditar_recarga` solo las puede ejecutar `service_role`, es decir, Edge Functions autenticadas por API key (validador) o por firma (banco).
- **Hallazgo:** Supabase concede `EXECUTE` sobre funciones a `authenticated` **por defecto**. En la primera versión, un pasajero podía llamar `cobrar_pasaje`; la primera prueba lo detectó. Ahora se revoca todo y se otorga explícitamente (`20261128000003_seguridad.sql`). **Cualquier función nueva debe revisarse con esto en mente.**

### 2.2 RLS: cada pasajero ve solo lo suyo; el staff ve todo 🟢
- Los roles están en `perfiles.rol` (`pasajero`, `operador`, `admin`). El pasajero solo puede editar su nombre y teléfono (permisos por columna), no su rol ni su tarifa.

### 2.3 Vincular una tarjeta exige el código impreso en el reverso 🟢
- **Por qué:** leer el UID por NFC no prueba que tengas la tarjeta: el UID se puede leer de lejos o copiar de una foto. El código impreso sí exige tener la tarjeta en la mano. Solo se guarda su hash SHA-256.
- **Descartado:** vincular solo con el UID, porque cualquiera que lea tu tarjeta en el camión se la podría quedar.

### 2.4 Identificar por UID es suficiente para un piloto, NO para producción 🟡 ⚠️
- **Estado actual:** el validador identifica la tarjeta por su UID.
- **Problema:** el UID se puede emular con hardware barato. Para producción, el validador debe **autenticar la tarjeta con criptografía**: MIFARE DESFire EV2/EV3 con llaves AES, idealmente con un módulo SAM en el validador.
- **Por qué no se hizo ya:** depende del hardware del validador, que no está definido.
- **MIFARE Classic queda descartado:** su cifrado (Crypto1) está roto desde 2008. El panel lo marca con ⚠.

### 2.5 Sin `localStorage` para nada sensible 🟢
- El panel solo guarda la preferencia de tema. La sesión de la app usa el almacenamiento que recomienda supabase-js para React Native (AsyncStorage).

---

## 3. Recargas SPEI

### 3.1 Recarga por webhook del proveedor, no "integración con el banco" 🟢
- **Realidad:** los bancos no ofrecen una API pública para avisar que te llegó una transferencia. Se necesita un **participante SPEI** que lo notifique (STP, Openpay, Conekta o la API empresarial del banco del operador). Eso implica un contrato.
- **Decisión:** la Edge Function `webhook-spei` recibe el aviso, verifica la firma HMAC y llama a `acreditar_recarga`. El formato del payload es tipo STP **como suposición**: hay que adaptar `normalizarStp()` al proveedor real, igual que su método de autenticación (STP, por ejemplo, se apoya en allowlist de IPs).

### 3.2 CLABE única por usuario como método principal; referencia numérica como respaldo 🟡
- **Por qué:** con una CLABE concentradora + referencia, una parte de los usuarios olvida capturar la referencia en su app bancaria y el dinero llega sin dueño. Con una CLABE personal no hay nada que olvidar.
- **Costo:** no todos los proveedores asignan CLABEs por cliente, o lo cobran.
- **Revisar si:** el proveedor elegido no lo soporta.

### 3.3 Dinero sin dueño identificado queda "en revisión", nunca se rechaza 🟢
- Una transferencia con referencia inválida se registra como `en_revision` con `cuenta_id = null`. El panel la muestra como alerta. Rechazarla automáticamente obligaría a devolver el dinero y daría peor experiencia.
- **Pendiente:** la acción del panel para asignarla manualmente a una cuenta.

### 3.4 Idempotencia por clave de rastreo 🟢
- `(proveedor, clave_rastreo)` es único. Si el proveedor reenvía el aviso, incluso con otro monto por error suyo, no se acredita dos veces.

---

## 4. Validador y modo offline

### 4.1 Modo offline con lista negra y cobro diferido 🟢
- **Decisión:** el validador descarga periódicamente (`GET /validador/sync`) la lista de UIDs que debe rechazar (tarjeta inactiva o saldo menor a la tarifa mínima). Sin red, decide con esa lista, deja subir al pasajero y encola el tap. Al recuperar la red, manda la cola (`POST /validador/taps`, `offline = true`).
- **Regla clave:** un tap offline **se cobra aunque deje saldo negativo**, porque el viaje ya ocurrió. La deuda se descuenta sola en la siguiente recarga. Un tap online **nunca** deja saldo negativo.
- **Por qué:** los camiones pasan por zonas sin señal. Las alternativas son peores: rechazar a todos sin red, o dejar pasar sin registrar nada.
- **Riesgo acotado:** cuánto se puede deber depende de qué tan seguido sincroniza el validador.

### 4.2 Cada tap lleva un ID generado en el equipo 🟢
- Permite reintentar sin miedo: la llave de idempotencia es `tap:<serie>:<id>`.

### 4.3 Taps de un lote se procesan en orden, uno por uno 🟢
- **Por qué:** los taps de una misma tarjeta deben aplicarse en orden cronológico. Es más lento que en paralelo, pero un lote de hasta 500 taps (`MAX_LOTE`) es manejable.

### 4.4 Hardware del validador: sin decidir 🟡
- La API sirve tanto para una terminal Android con NFC en modo kiosco (más rápida de desarrollar, puede reusar código TypeScript) como para un equipo dedicado con lector PN532/PN5180 (más barato por unidad, más trabajo de firmware).

---

## 5. Errores de usuario (parámetros)

Los números son decisiones, no verdades. Están aquí para que se puedan discutir.

| Regla | Valor | Por qué este valor | Dónde |
|---|---|---|---|
| Doble tap ignorado | misma tarjeta + mismo validador en **±30 s** | Cubre al pasajero que repite porque no vio la luz, sin afectar a quien sube 2 veces el mismo día. El acompañante paga con **otra** tarjeta de la cuenta. | `cobrar_pasaje` |
| Orden de validaciones al cobrar | estado de la tarjeta **antes** que el doble tap | Una tarjeta perdida debe reportarse como perdida, no como "tap repetido". | `cobrar_pasaje` |
| Hora futura del validador | si llega con más de **5 min** en el futuro, se usa la del servidor | Un reloj sin batería no debe inventar fechas. 5 min tolera desfases normales. | `cobrar_pasaje` |
| Intentos de vinculación | **5/h por persona** y **10/h por tarjeta** | Un código de 6 caracteres no aguanta intentos ilimitados. El límite por tarjeta frena a quien abre varias cuentas. | `vincular_tarjeta` |
| `vincular_tarjeta` devuelve JSON, no excepción, ante código incorrecto | — | Una excepción revertiría el registro del intento fallido y el límite nunca contaría. | `vincular_tarjeta` |
| Mismo mensaje para "UID no existe" y "código incorrecto" | — | No revelar qué UIDs están registrados. | `vincular_tarjeta` |
| Tope por ajuste manual | **$5,000** | Los montos mayores casi siempre son ceros de más. Si se necesita más, se hacen varios ajustes justificados. | `ajustar_saldo` |
| Ajuste negativo que deja saldo < 0 | rechazado | Un admin no debe crear deuda a mano. | `ajustar_saldo` |
| Normalizar UID | solo quita `:`, espacios y `-` | **No** quita otras letras: una "O" en vez de "0" debe fallar, no convertirse en silencio en otro UID. | `normalizar_uid` |
| Normalizar código impreso | sin espacios, en mayúsculas | El operador y el pasajero lo capturan distinto. | `hash_codigo` |
| Montos en formularios | acepta "50,5", "$1,100.00", "1.100,50" | Así escribe la gente en México. Si es ambiguo, se rechaza en vez de adivinar. | `web-admin/src/datos/entrada.ts` |
| Reactivar tarjeta reportada perdida | confirmación explícita (staff); el pasajero no puede | Evita que quien la encontró, o el ladrón, la reactive. | Panel + `cambiar_estado_tarjeta` |

Matriz completa con su prueba correspondiente: [`docs/errores-de-usuario.md`](docs/errores-de-usuario.md).

---

## 6. Stack técnico

| Pieza | Elegido | Por qué | Descartado |
|---|---|---|---|
| Backend | **Supabase** (Postgres + Auth + Edge Functions) | Venía en el alcance. Además, Postgres da transacciones, bloqueos y RLS, que es justo lo que pide el manejo de dinero. | — |
| Lógica de dinero | **Funciones SQL (PL/pgSQL)** | Atomicidad y bloqueos donde viven los datos; un solo lugar de verdad. | Lógica en Edge Functions con varias consultas (carreras) |
| Edge Functions | **Deno/TypeScript** | Es el runtime de Supabase. | — |
| Panel web | **Vite + React + TypeScript**, CSS propio | Panel interno: no necesita SSR ni SEO. Vite es simple y rápido. | Next.js (sobra para un panel interno); Tailwind (los tokens de diseño viven mejor como variables CSS) |
| Gráficas | **SVG hecho a mano** | Son dos gráficas simples; una librería de 100 KB no se justifica. | Recharts, Chart.js |
| Íconos | **SVG propios** | Pocos íconos y un trazo consistente con el diseño. | Librerías de íconos |
| App móvil | **Expo (SDK 58) + React Native** | Una base de código para Android e iOS, mismo lenguaje que el panel. | Nativo separado (doble trabajo); Flutter (otro lenguaje) |
| NFC | **react-native-nfc-manager** | La librería estándar de NFC en React Native, con plugin para Expo. **Requiere development build: no funciona en Expo Go.** | — |
| Navegación de la app | **Estado simple con pestañas** | 4 pantallas no justifican un router. | Expo Router: el template lo recomienda; vale la pena migrar si la app crece |
| Modo demo | Panel y app arrancan con datos ficticios si no hay variables de Supabase | Revisar diseño y flujos sin backend, y que las pruebas e2e corran sin infraestructura. El modo demo **aplica las mismas reglas que el SQL**. | — |

---

## 7. Diseño

### 7.1 Identidad mexicana sin la bandera 🟡
- **Pedido:** "patria mexicana en tonos neutros, no verde, blanco y rojo".
- **Decisión:** la paleta sale de **materiales y oficios** (cantera, papel amate, barro bruñido, añil, grana cochinilla, cempasúchil apagado, maguey) y los motivos, de la **arquitectura mesoamericana**: greca escalonada de Mitla y tejido de petate.
- **Por qué:** remite a México sin caer en lo patriótico ni en lo folclórico. Es una herramienta que se usa 8 horas al día, así que el tono es sobrio.
- **Descartado:** papel picado y colores de fiesta (muy saturados para una herramienta de trabajo); talavera literal (demasiado ornamental).

### 7.2 Reglas que no son de gusto 🟢
- El color de las gráficas se **validó** contra ambos fondos (claro y oscuro): contraste ≥ 3:1.
- Los estados (activa, perdida, en revisión…) **siempre llevan texto**, no solo color, por accesibilidad y daltonismo.
- Las cifras de dinero usan números tabulares para que las columnas alineen.
- El modo oscuro tiene su propia paleta ajustada, no una inversión automática.

Detalle de paleta y tipografía: [`docs/diseno.md`](docs/diseno.md).

---

## 8. Pruebas

### 8.1 SQL probado contra Postgres real, no con mocks 🟢
- `supabase/tests/correr.sh` levanta un Postgres temporal, aplica las migraciones con stubs mínimos de `auth` y corre las pruebas. Así se detectó el hueco de permisos de §2.1.

### 8.2 Pruebas de errores de usuario como categoría propia 🟢
- Además de probar que "funciona", se prueba **qué pasa cuando la gente se equivoca**: 18 escenarios SQL, 24 unitarios de captura de montos y pruebas e2e del panel y de la app con un navegador que comete errores a propósito.
- **Lo que los scripts no reemplazan:** NFC en un teléfono físico y pruebas de usabilidad con personas reales.

---

## 9. Decisiones que NO tomé y hay que tomar

| Decisión | Quién | Bloquea |
|---|---|---|
| Proveedor SPEI (STP, Openpay, Conekta, banco) | Negocio | Webhook real, CLABEs por usuario |
| Hardware del validador | Negocio + técnico | Firmware, autenticación criptográfica de tarjetas |
| Tipo de tarjeta (DESFire EV2/EV3) y gestión de llaves | Técnico | Seguridad en producción |
| Esquema tarifario real (transbordos, tarifa por distancia, horarios) | Negocio | `tarifa_para()` |
| Revisión legal: ¿guardar saldo de terceros cae en la Ley Fintech (fondos de pago electrónico)? | Legal | Operar con dinero real. **No es una conclusión, es una pregunta abierta.** |
| Cómo se acredita una tarifa preferencial (validación de credenciales) | Negocio | Flujo de descuentos |
| Nombre definitivo del producto | Negocio | Marca |

---

## 10. Cómo mover esto al repo real

Esta carpeta es autocontenida: no depende de nada de BarberShop.

```bash
# Opción A: copiar la carpeta tal cual (pierde el historial de commits)
cp -r recaudo-nfc/. /ruta/al/repo-real/
# Opción B: conservar el historial de commits
git subtree split --prefix=recaudo-nfc -b recaudo-solo     # en el clon local de BarberShop
cd /ruta/al/repo-real
git pull --no-rebase --allow-unrelated-histories /ruta/a/BarberShop recaudo-solo
# (--allow-unrelated-histories solo hace falta si el repo real ya tiene commits)
```

Después de mover:
1. Borrar `recaudo-nfc/` de la rama `claude/laughing-carson-6iksc2` del repo de BarberShop, o no mezclar esa rama a `main`.
2. Las rutas internas son relativas a la raíz del proyecto, así que no hay que cambiar nada.
3. Configurar CI con `./supabase/tests/correr.sh`, `cd web-admin && npm test && npm run build` y `cd app-movil && npx tsc --noEmit`.
4. Crear el proyecto de Supabase, aplicar migraciones (`supabase db push`) y configurar los secretos de las Edge Functions (`SPEI_WEBHOOK_SECRET`, etc.) en el dashboard, **nunca en el repo**.

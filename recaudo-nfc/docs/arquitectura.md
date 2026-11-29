# Arquitectura

```
 Pasajero                    Camión                             Nube (Supabase)
┌──────────┐  NFC (UID)   ┌──────────────┐   HTTPS + API key   ┌──────────────────────────┐
│ Tarjeta  │ ───────────► │  Validador   │ ──────────────────► │ Edge Fn  validador       │
└──────────┘              │  lista negra │ ◄── /sync ───────── │   └─ cobrar_pasaje()     │
                          │  cola offline│                     │                          │
┌──────────┐              └──────────────┘                     │ Postgres                 │
│ App      │ ── supabase-js (JWT, RLS) ──────────────────────► │   cuentas  (saldo)       │
│ móvil    │    vincular_tarjeta(), lecturas                   │   movimientos (libro)    │
└──────────┘                                                   │   recargas               │
┌──────────┐                                                   │                          │
│ Banco del│ ── SPEI ──► Proveedor (STP…) ── webhook firmado ─►│ Edge Fn  webhook-spei    │
│ pasajero │                                                   │   └─ acreditar_recarga() │
└──────────┘                                                   └──────────────────────────┘
                                                Panel web ───► lecturas + RPC de admin
```

## Decisiones tomadas (y por qué)

> Resumen. El registro completo, con alternativas descartadas y supuestos, está en
> [`../DECISIONES.md`](../DECISIONES.md).

1. **Saldo en la nube, no en la tarjeta (account-based).** Es lo que pide el alcance
   ("administración centralizada de saldos"). Permite recargar desde el banco sin pasar
   la tarjeta por ningún lado, bloquear una tarjeta perdida conservando el saldo y
   auditar todo. Costo: el validador necesita conexión o un modo offline (ver abajo).
2. **Montos en centavos (`bigint`).** Nunca `float` ni `numeric` en la app.
3. **Libro mayor inmutable.** `movimientos` es append-only (trigger). Los errores se
   corrigen con `ajuste`/`reverso`. La vista `descuadres` debe devolver 0 filas siempre.
4. **Toda operación de dinero es una función `SECURITY DEFINER` idempotente** que bloquea
   la cuenta (`FOR UPDATE`). Reintentos del validador o del banco no duplican nada.
5. **Cobro y recarga solo con `service_role`** desde Edge Functions. El cliente nunca
   puede llamarlas (las pruebas lo verifican; Supabase da `EXECUTE` a `authenticated`
   por defecto y eso se revoca explícitamente).
6. **Vinculación con código impreso.** Leer el UID por NFC no prueba posesión; el código
   del reverso sí. Se guarda solo su hash.
7. **Modo offline del validador.** Sin red, el validador decide con la lista negra local
   y encola el tap. Al sincronizar, el servidor lo cobra aunque deje saldo negativo (el
   viaje ya ocurrió); la deuda se descuenta en la siguiente recarga. La exposición
   máxima está acotada por la frecuencia de `/sync`.
8. **CLABE única por usuario como método preferido** de recarga; la referencia numérica
   de 7 dígitos queda como respaldo. Con referencia, una parte de los usuarios la olvida
   y el dinero cae en `en_revision` (no se pierde, pero requiere trabajo manual).

## Riesgos que hay que resolver antes de producción

- **Identificar por UID no es seguro contra clonación.** El UID se puede emular con
  hardware barato. Para un MVP o piloto sirve; para producción el validador debe
  **autenticar la tarjeta criptográficamente** (MIFARE DESFire EV2/EV3 con llaves AES,
  idealmente con módulo SAM en el validador). El esquema ya soporta `tecnologia`, pero
  el firmware y la gestión de llaves están pendientes.
- **No usar MIFARE Classic.** Su cifrado (Crypto1) está roto desde 2008. El panel lo marca con ⚠.
- **iOS y DESFire:** para leer tarjetas ISO 14443-4 en iPhone hay que declarar los AIDs de
  la aplicación de la tarjeta en `selectIdentifiers` (plugin de `react-native-nfc-manager`).
  En Android funciona sin eso.
- **"Integración con transferencias bancarias" no es una API pública de los bancos.** Se
  necesita un participante SPEI que notifique abonos (STP, Openpay, Conekta o el banco del
  operador con su API empresarial). Requiere contrato; el webhook se adapta a su formato.
- **Regulatorio (a validar con legal):** guardar saldo de terceros puede caer en la Ley
  Fintech (fondos de pago electrónico) según cómo se estructure. No es una conclusión, es
  una pregunta que hay que hacer antes de operar con dinero real.
- **Hardware del validador sin definir.** Opciones típicas: terminal Android con NFC en
  modo kiosco (más rápido de desarrollar, reusa código TS) o equipo dedicado con lector
  PN532/PN5180 (más barato por unidad, más trabajo de firmware). La API `/validador` sirve
  para ambos.

## Pendientes inmediatos

- [ ] Recibir specs completas y ajustar alcance.
- [ ] Elegir proveedor SPEI y adaptar `normalizarStp()` a su payload/autenticación real.
- [ ] Elegir hardware del validador; escribir su cliente (cola offline + `/sync` + `/taps`).
- [ ] Asignación manual de recargas `en_revision` desde el panel (falta la RPC).
- [ ] Reportes exportables (CSV) por ruta/unidad/día para conciliación con concesionarios.
- [ ] Mover a repo propio y configurar CI (`supabase/tests/correr.sh`, `npm run build`, `tsc`).

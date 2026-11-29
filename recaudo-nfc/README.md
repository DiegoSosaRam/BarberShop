# Pasaje · Sistema de recaudo NFC para transporte público

> Nombre de trabajo. Esta carpeta vive temporalmente en el repo de BarberShop
> (rama `claude/laughing-carson-6iksc2`) hasta moverla a su propio repositorio.

Sistema AFC (*Automatic Fare Collection*) con:

- **Tarjetas NFC** que identifican al pasajero en el validador del camión.
- **Saldo centralizado** en Supabase (la tarjeta es solo un identificador; el dinero vive en la nube).
- **Recargas por transferencia SPEI**, acreditadas automáticamente vía webhook del proveedor.
- **App móvil** para consultar saldo, vincular tarjetas por NFC, ver movimientos y obtener datos de recarga.
- **Panel web** de operación: recaudo del día, tarjetas, pasajeros, recargas, libro de movimientos, rutas y flota.

![Panel](docs/capturas/web-panel.png)
![App móvil](docs/capturas/app-movil.png)

## Estructura

```
recaudo-nfc/
├── supabase/
│   ├── migrations/      esquema, lógica de dinero (RPC) y seguridad (RLS)
│   ├── functions/
│   │   ├── webhook-spei/   recibe abonos SPEI → acreditar_recarga()
│   │   └── validador/      API de los validadores: /sync y /taps → cobrar_pasaje()
│   ├── seed.sql         rutas, unidades, validadores y tarjetas de ejemplo
│   └── tests/           pruebas SQL contra Postgres real (./supabase/tests/correr.sh)
├── web-admin/           panel de operación (Vite + React + TS)
├── app-movil/           app del pasajero (Expo + react-native-nfc-manager)
└── docs/                arquitectura, sistema de diseño, capturas
```

## Correr en local

```bash
# Backend: pruebas de la lógica de dinero y permisos (requiere Postgres 15+ local)
./supabase/tests/correr.sh

# Backend real con Supabase CLI
supabase start && supabase db reset          # aplica migraciones + seed
supabase functions serve

# Panel web (sin .env arranca en modo demostración con datos ficticios)
cd web-admin && npm install && npm run dev

# App móvil (NFC requiere development build; NO funciona en Expo Go)
cd app-movil && npm install
npx expo run:android        # o: eas build --profile development
npx expo start --web        # solo para revisar UI en modo demo, sin NFC
```

Variables: ver `web-admin/.env.example` y `app-movil/.env.example`.
Las Edge Functions usan `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SPEI_WEBHOOK_SECRET` y `SPEI_PROVEEDOR`.

## Estado

| Pieza | Estado |
|---|---|
| Esquema + RLS + funciones de dinero | ✅ Hecho: 11 pruebas funcionales + 18 de errores de usuario |
| Webhook SPEI | ✅ Hecho y con typecheck; el formato de payload es tipo STP, **ajustar al proveedor real** |
| API de validadores (online + offline) | ✅ Hecho y con typecheck; falta el firmware del equipo |
| Panel web | ✅ 7 pantallas, claro/oscuro, responsive, modo demo |
| App móvil | ✅ 5 pantallas, typecheck limpio; NFC sin probar en dispositivo físico |
| Firmware del validador | ⏳ Pendiente: depende del hardware elegido |
| Contrato con proveedor SPEI | ⏳ Pendiente: decisión de negocio |

**Por qué está hecho así:** **[DECISIONES.md](DECISIONES.md)**, que incluye supuestos, alternativas descartadas, pendientes y cómo mover el proyecto a su repo.
Arquitectura y riesgos: **[docs/arquitectura.md](docs/arquitectura.md)**.
Errores de usuario cubiertos y cómo se prueban: **[docs/errores-de-usuario.md](docs/errores-de-usuario.md)**.
Sistema de diseño: **[docs/diseno.md](docs/diseno.md)**.

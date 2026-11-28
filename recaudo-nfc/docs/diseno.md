# Sistema de diseño · "Tierra"

Identidad mexicana sin recurrir a la bandera: la paleta sale de **materiales y oficios**
(cantera, amate, barro, añil, grana cochinilla, cempasúchil, maguey) y los motivos de la
**arquitectura mesoamericana** (greca escalonada de Mitla) y el **tejido de petate**.
El tono es sobrio y operativo: es una herramienta que se usa 8 horas al día.

## Paleta

| Token | Claro | Oscuro | Origen | Uso |
|---|---|---|---|---|
| `--cantera` | `#F4EEE4` | `#1A1613` | piedra de cantera | fondo de página |
| `--superficie` | `#FBF8F3` | `#231E1A` | — | tarjetas, tablas |
| `--amate` | `#EDE4D6` | `#2D2621` | papel amate | superficies secundarias, hover |
| `--tinta` | `#2A211B` | `#EFE6DA` | obsidiana | texto |
| `--barro` | `#A4512F` | `#D07A55` | barro bruñido | acción principal, gráficas |
| `--anil` | `#3B5568` | `#8AA6BA` | azul talavera / añil | información |
| `--ocre` | `#8F6A1F` | `#D9AE55` | cempasúchil apagado | avisos |
| `--maguey` | `#4F5F3D` | `#9AAE84` | agave | éxito |
| `--grana` | `#9C3D3A` | `#D07670` | grana cochinilla | error, saldo negativo |

El color de gráficas (`--barro`) se validó contra ambas superficies: contraste ≥ 3:1 y
banda de luminosidad correcta. Los estados siempre llevan texto además del color.

## Tipografía

- **Alegreya** (títulos): serif con trazo caligráfico, cálida, de diseño latinoamericano (Juan Pablo del Peral, Argentina).
- **Work Sans** (texto): grotesca amplia con aire de señalética, muy legible en tablas.
- Cifras con `tabular-nums` para que las columnas de dinero alineen.

## Motivos

- **Greca escalonada** (SVG en el panel, Views en la app): divisor bajo la marca y en la tarjeta de saldo.
- **Petatillo**: patrón diagonal tejido al 7 % de opacidad en el login.
- **Isotipo**: boleto con muescas y un escalón ascendente.

Tokens en `web-admin/src/estilos/tokens.css` y `app-movil/src/tema.ts` (mismos valores).

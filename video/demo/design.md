# La Salida — dirección del video `demo`

Fuente de verdad de la marca para este video. Los colores **no se eligieron aquí**: son los de
la app, `app/src/main/java/com/la_salida/ui/theme/Color.kt`, fijados el 5-dic. El video y la app
tienen que parecerse, y el orden correcto es que el video herede de la app.

## Colores

| Token | Hex | Uso | Contraste sobre fondo |
|---|---|---|---|
| Fondo | `#14110F` | fondo de todo | — |
| Superficie | `#1E1A18` | tarjetas | — |
| SuperficieAlta | `#2A2522` | campos, filas marcadas | — |
| Borde | `#4A4744` | separadores, contornos | — |
| Texto | `#EDE8E4` | titulares y cuerpo | 15,6:1 |
| Apagado | `#B5ADA7` | rótulos, rutas, secundario | 8,6:1 |
| Alarma | `#EF8B80` | nivel alarma, y nada más | 7,8:1 |
| Atención | `#E8B14C` | nivel atención, y nada más | 9,8:1 |
| Acción | `#D8CFC8` | lo accionable | 12,4:1 |

**La regla del color:** el único color saturado en pantalla significa un nivel. Si algo es
salmón o ámbar en un cuadro, es porque la app lo marcó así. Nunca de adorno.

## Tipografía

- Titulares: **Archivo** 700/600, tracking `-0.02em`. `fonts/archivo-latin-{400,600,700}-normal.woff2`
- Datos, rutas y campos: **JetBrains Mono** 400/700. `fonts/jetbrains-mono-latin-{400,700}-normal.woff2`
- Las dos con licencia abierta (OFL), empaquetadas en la carpeta: el render no sale a internet.
- Mínimos en 1920×1080: titular 72 px, rótulo 34 px, dato 28 px.
  Las rutas de endpoint pueden ir a 26 px porque son **textura** (`data-leer="no"`): se ve que
  están, no hay que leerlas al vuelo.

## Movimiento

- Entradas de 0,56 s, sin rebote (`data-spring="firme"`). Esto no es una app juguetona.
- Entre bloques, **barrido**, nunca fundido: dos pantallas llenas fundiéndose son una doble
  exposición.
- Cero zoom dramático. Si hay que señalar algo, un recuadro quieto.
- Un inserto nunca se encima a la grabación: el teléfono sale, entra el inserto, vuelve.

## Tono

Perito. Afirmaciones cortas, sin adjetivos, cada una con su fuente al lado. El video no
convence: enseña dónde mirar para comprobarlo.

## Qué NO hacer

- **Recrear cualquier parte de la app.** Ni la lista, ni una notificación, ni la hoja de la
  billetera. Lo que parezca la app es grabación de la app o no está en el video.
- **Ninguna línea de atribución escrita a mano.** Sale de `atribucion.texto` de la captura.
- Ningún número que no esté en `datos/captura-*.json` o en la tabla de fuentes de `plan.md`.
- Nada de logos de CoinGecko, Solana o Seeker usados como respaldo o co-marca.
- Nada de morado: era el color del template, y ya no es el de la app.
- Nada de verde. En esta app no hay "todo bien": hay alarma, atención y neutro.
- Ni "el mejor", ni "el único", ni "revolucionario".
- Nada de degradados de fondo, destellos ni partículas.

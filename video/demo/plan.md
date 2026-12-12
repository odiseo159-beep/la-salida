# Plan: La Salida · demo para jueces · `demo`

**Estado: borrador para aprobar. No se ha compuesto nada.**
Escrito el 5-dic-2026. Carpeta: `la-salida/video/demo/` (sin commitear por ahora).

---

## 0 · La especificación, leída hoy de la página oficial

De <https://superteam.fun/earn/listing/long-tail-seeker-mobile-apps-with-coingecko-data>,
sección "What to submit", literal:

> A demo video of up to **3 minutes** (YouTube, Loom or X), **viewable by anyone with the
> link**, **showing the wallet flow** on a Seeker, an Android device or an emulator with the
> Fake Wallet.

Y en "Not considered for prizes":

> **Slides, mock-ups or a concept video without a working build.**

Las dos frases juntas definen el video: **hasta 180 s, y el flujo de billetera tiene que verse
grabado del teléfono.** Un video hecho de gráficos animados, por bueno que se vea, cae en la
segunda frase. Se apunta a **175 s**, no a 180: al pegar los bloques el montaje se corre unas
décimas y pasarse del tope sería por nada.

**Otras tres cosas que pide la entrega y que hoy NO tenemos** (las tres salen de la misma
sesión con el teléfono, por eso están aquí y no en otro lado):

| Pide | Estado |
|---|---|
| El video con el flujo de billetera | falta grabar |
| **Un APK instalable enlazado desde el README** (un release de GitHub sirve) | **no hay ningún release publicado** |
| **2 a 4 capturas o GIF en el README** | **el README no tiene ninguna** |
| README con `.env.example`, "How Coingecko API is used", "How Solana Mobile is used" | ✅ ya está |

Dato de contexto: la pista tiene **5 envíos** y **5 premios** (1.º = $3.000 USDC + 3 Seekers +
plan Analyst de un año). Quedan 10 días y 19 horas.

### El orden, que no es el que yo tenía

Esto cambia la lista de pendientes: **la llave y Railway van antes del teléfono, no después.**

```
1. Formulario de Tally  →  llave Analyst
2. Railway arriba con esa llave  →  comprobar que /health devuelve la atribución de CoinGecko
3. assembleRelease apuntando a la URL de Railway
4. Grabar con ESE APK
5. Ese mismo APK, tal cual, como release de GitHub
```

Por qué importa el orden:

- **El APK que se graba tiene que ser el que el juez instala.** Un APK compilado con
  `-PlaSalidaProxyUrl=http://localhost:8787` solo funciona con tu PC conectada por USB; no
  sirve como entrega. Ese camino (`adb reverse`) queda **solo para ensayar**.
- **La atribución se graba, y la grabación no se re-renderiza.** Sin llave, el proxy devuelve
  "On-chain data provided by GeckoTerminal" y eso quedaría en el metraje. Con llave devuelve la
  línea de CoinGecko. Los insertos sí se pueden volver a renderizar; una toma del teléfono, no.
  **Antes de grabar: abrir `/health` y ver qué atribución devuelve.**

---

## 1 · Entradas

1. **¿Qué es?** Una app Android nativa que responde una sola pregunta sobre un token de Solana:
   ¿puedo salir, y qué me cuesta salir?
2. **¿Para quién?** Quien ya tiene una posición en un token de cola larga y no sabe si la
   liquidez le alcanza para deshacerla.
3. **¿Qué lo distingue?** Los screeners dicen cuánto vale un token. Ninguno dice si puedes
   venderlo. La app no puntúa de 0 a 100: nombra hallazgos, y cada uno dice de qué endpoint y
   de qué campo salió.
4. **La afirmación más fuerte que se puede probar:** cada número en pantalla viene con su
   endpoint y su campo, y el juez puede ir a comprobarlo.
5. **El gancho visual:** la lista en vivo, donde unas filas están en rojo y otras no. La lista
   discrimina sola.
6. **El flujo real:** abrir → leer un pool → conectar la billetera → firmar qué vigilas →
   el aviso llega solo → tocarlo y volver al pool.
7. **Tono:** sobrio y técnico. Un perito, no un vendedor.
8. **Dónde vive:** YouTube o Loom, enlazado en el envío de Superteam Earn. Público: cinco
   jueces que verán decenas de videos seguidos.
9. **Línea para publicar:** *"Can I get out of this token, and what does leaving cost me?"*

### Fuentes

Regla: nada entra al video si no está en esta tabla.

| En pantalla | Valor | Fuente | Verificado |
|---|---|---|---|
| Reparto de niveles en la lista viva | p. ej. 7 alarma / 4 atención / 9 info | `GET /v1/lista` | **se captura durante la grabación** |
| Los pools en tendencia están todos en PumpSwap | 20 de 20 | `GET /v1/lista` (`dex` de cada pool) | **se captura durante la grabación** |
| Los tres hallazgos del inserto C | el pool que se abra en la toma 2 | `GET /v1/exit` de ese pool | **se captura durante la grabación** |
| Hallazgos que la app puede nombrar | 9 | `PRIORIDAD` en `proxy/src/exit.js:93` | lectura de código |
| Eventos de liquidez solo en estos DEX | `pumpswap`, `meteora-damm-v2` | `DEX_CON_EVENTOS` en `exit.js:87` + documentación CoinGecko | lectura de código y docs |
| Primera revisión | al firmar | `MainViewModel.firmarWatchlist` → `revisarAhora` | lectura de código |
| Revisiones siguientes | cada 30 minutos | `VigilanteWorker.kt:108` | lectura de código |
| Pruebas de la decisión de avisar | 11, de ellas 5 de que **no** avisa | `AvisoTest.kt` | `@Test` contados |
| Atribución | **la cadena que devuelva el propio proxy**, textual | `atribucion.texto` de la captura | ver §4 |

**La captura se toma durante la sesión de grabación, no el día del render.** Si se tomara
después, el inserto C hablaría de un pool con cifras distintas a las que se ven en el metraje.
Un solo `datos/captura.json`, hecho en el mismo rato, alimenta todos los insertos.

**Lo que NO entra, por no estar verificado:** `liquidez_retirada` y `mismo_que_puso_retiro`
nunca han corrido contra eventos reales. No se muestran funcionando. Si para la grabación ya
hay llave y se ven, entran; si no, no.

---

## 2 · Personajes

| Personaje | Qué hace | Cómo se ve | Dónde |
|---|---|---|---|
| **Quien tiene la posición** | abre la app, lee, conecta, firma, recibe el aviso | el teléfono grabado, con su dedo visible | centro |
| **El servidor** | lee CoinGecko, fotografía, verifica la firma | nadie lo opera: sin cursor, sin lado | insertos |
| **La fuente de datos** | de dónde sale cada cifra | la ruta del endpoint y el nombre del campo, nunca un logo | insertos |

A CoinGecko, Solana y Seeker **no se les usa como co-marca**: aparecen como fuente y como
plataforma, con la atribución que su guía pide, no como sellos de respaldo.

---

## 3 · Dirección

- **Estilo:** el proyecto **no tiene uno escrito**. Lo único deliberado son los tres colores de
  nivel en `Pantallas.kt:51-53` — `ROJO #B3261E`, `ÁMBAR #8A6100`, `NEUTRO #4A4744` — que están
  bien elegidos (legibles, nada caramelo). Todo lo demás es el morado del template, y
  `dynamicColor = true`. **Esto hay que decidirlo antes de grabar: ver §7.**
- **Tono:** perito. Afirmaciones cortas, sin adjetivos, cada una con su fuente al lado.
- **Reglas de movimiento:**
  1. Los insertos entran por barrido lateral, nunca por fundido sobre la grabación.
  2. El texto se detiene antes de que se le pida leerlo; el ritmo lo pone el corte, no la prisa.
  3. Un inserto nunca tapa el teléfono: el teléfono se va, entra el inserto, vuelve el teléfono.
  4. Cero zoom dramático sobre la grabación. Si hay que señalar algo, un recuadro quieto.
- **Prohibido en este video:**
  - **Recrear cualquier parte de la app en HTML.** Ni la lista, ni una notificación dibujada, ni
    la hoja de la billetera. Lo que parezca la app es grabación de la app o no está.
  - Los huecos de grabación llevan un cartel que nadie podría confundir con metraje.
  - **Ninguna línea de atribución escrita a mano.** Sale de la captura o no sale (§4).
  - Nada de "el mejor", "el único", "revolucionario".
  - Ni un número que no esté en la tabla de fuentes.
  - Nada de logos de CoinGecko, Solana o Seeker usados como respaldo.
  - Ni una palabra del calendario reestructurado de GASOK (es correo confidencial) ni de las
    notas legales del vault.

---

## 4 · La regla de la atribución

La guía de CoinGecko pide el texto aprobado **pegado a los datos** y prohíbe atribuirle a
CoinGecko datos que vinieron de otro proveedor.

Sin llave Analyst todo sale del espejo público de GeckoTerminal, y el proxy lo dice: devuelve
`"On-chain data provided by GeckoTerminal"`. Con la llave devuelve `"Powered by CoinGecko API"`.

Por eso:

- los insertos **leen `datos/captura.json`**, no números tecleados;
- el rótulo de atribución sale de `atribucion.texto` de esa misma captura, **textual**;
- ningún rótulo del video, ni el texto con que se publique, dice de dónde vienen los datos con
  palabras mías. Si el rótulo tiene que nombrar al proveedor, lo nombra la cadena de la captura.

Esto es también por qué §0 pone la llave antes de grabar.

---

## 5 · Estructura

**175 s · 1920×1080 · rótulos en inglés.**

Me aparto de motionforge a propósito y lo dejo escrito: su rejilla de BPM es para piezas de 15 a
25 s donde el ritmo es la pieza. Aquí el ritmo lo manda la narración y la grabación, así que los
tiempos van en segundos.

Cada bloque es **un render aparte**. Se montan al final. Así, si una toma del teléfono sale mal
y se vuelve a grabar, no hay que re-cronometrar nada más.

| # | Entra | Dur. | Quién | Qué se ve |
|---|---|---|---|---|
| **A** | 0:00 | 9 s | holder | Grabación: la lista ya desplazándose, con el título encima |
| **B** | 0:09 | 26 s | holder | **Grabación.** La lista viva: filas rojas y filas limpias. Toca una. La lectura en texto llano |
| **C** | 0:35 | 25 s | servidor | **Inserto.** Tres hallazgos de ese mismo pool; cada uno con su endpoint y su campo |
| **D** | 1:00 | 34 s | holder | **Grabación. El flujo obligatorio.** Conectar con Seeker Connect → marcar pools → firmar, con el texto visible en la billetera |
| **E** | 1:34 | 30 s | holder | **Grabación.** El aviso llega solo tras la firma; se toca y abre ese pool |
| **F** | 2:04 | 24 s | servidor | **Inserto.** Por qué un teléfono, y qué NO hace. El límite de DEX de frente |
| **G** | 2:28 | 18 s | nadie | Terminal: `git clone`, dos comandos, responde |
| **H** | 2:46 | 9 s | — | **Cierre.** Repo, dónde está el APK, y la atribución de la captura |

**Grabación del teléfono: 99 s de 175. Insertos y cierre: 76 s.**

### El piso de lectura, con cuentas

0,3 s por palabra **desde que el texto está quieto**. "Quieto" = (sale) − (entra + 0,6 s de
animación). Las palabras de un bloque se suman cuando se leen a la vez.

| # | Línea | Pal. | Piso | Entra | Sale | Quieto | |
|---|---|---|---|---|---|---|---|
| A | `Can I get out of this token?` | 7 | 2,1 s | 0,8 | 8,5 | 7,1 s | ✅ |
| A | `And what does leaving cost me?` | 6 | 1,8 s | 2,8 | 8,5 | 5,1 s | ✅ |
| A | *(las dos juntas)* | 13 | 3,9 s | — | — | 5,1 s | ✅ |
| B | `No score out of 100. Named findings, each with its source.` | 11 | 3,3 s | 2,0 | 8,0 | 5,4 s | ✅ |
| C | encabezado `Where each number comes from` | 5 | 1,5 s | 0,5 | 24,0 | 22,9 s | ✅ |
| C | ficha 1 (hallazgo + ruta + campo) | ~9 | 2,7 s | 2,0 | 9,0 | 6,4 s | ✅ |
| C | ficha 2 | ~9 | 2,7 s | 9,5 | 16,5 | 6,4 s | ✅ |
| C | ficha 3 | ~9 | 2,7 s | 17,0 | 24,0 | 6,4 s | ✅ |
| D | `The wallet is empty. Nothing moves. The signature records only which pools you watch.` | 14 | 4,2 s | 3,0 | 12,0 | 8,4 s | ✅ |
| E | `Signing starts the watch. The first check runs immediately.` | 9 | 2,7 s | 2,0 | 9,0 | 6,4 s | ✅ |
| E | `After that, every 30 minutes — and only when it got worse.` | 12 | 3,6 s | 14,0 | 22,0 | 7,4 s | ✅ |
| F | `Liquidity events: PumpSwap and Meteora DAMM v2 only.` | 8 | 2,4 s | 1,5 | 11,0 | 8,9 s | ✅ |
| F | `No swap. No custody. No advice.` | 6 | 1,8 s | 12,0 | 22,0 | 9,4 s | ✅ |
| G | `Clone it. Two commands. No npm install.` | 7 | 2,1 s | 1,0 | 16,0 | 14,4 s | ✅ |
| H | cierre (nombre + repo + APK + atribución) | ~11 | 3,3 s | 0,8 | 8,5 | 7,1 s | ✅ |

Las fichas de C llevan además la ruta del endpoint, que es **textura**: se ve que está, no hace
falta leerla entera en pantalla. El juez que quiera leerla pausa.

**Gancho (primeros 2 s):** la lista ya en movimiento con filas de colores distintos y una sola
línea: *"Can I get out of this token?"*. No se abre con un logo.

**Póster:** el cuadro de D en el momento en que la billetera muestra el texto que se va a firmar
— es la prueba del requisito y es el cuadro más fuerte.

---

## 6 · La lista de tomas

**Ensayo** (sin llave, para que no salga nada mal el día bueno): el camino de `adb reverse` del
README. **Toma buena:** APK de release apuntando a Railway, según §0.

### Antes de encender la cámara

| | Por qué |
|---|---|
| Idioma del teléfono en **inglés** | los rótulos de la app salen en el idioma del sistema |
| **Permiso de notificaciones concedido** (Android 13+ lo pide al abrir) | sin él `Avisos.lanzar` devuelve `false` y no hay aviso que grabar |
| **"No molestar" APAGADO** | taparía justo la notificación que es la toma |
| **Red encendida** | el worker tiene `NetworkType.CONNECTED`; sin red no corre |
| Una **billetera MWA instalada y vacía** (Fake Wallet sirve, y el track la acepta) | la frase "the wallet is empty" tiene que ser verdad |
| Al menos un pool vigilado en **alarma o atención** al momento de firmar | si todos están en `info`, la primera revisión **no avisa** y no hay notificación |
| Silenciar otras apps una por una, no con DND | mismo motivo que arriba |

### Las tomas

Lo importante, que yo tenía mal: **la notificación la dispara la firma, no un botón.**
`firmarWatchlist` olvida lo visto, programa el periódico y lanza una revisión inmediata. Así que
firmar y el aviso son **una sola toma continua**, que es mejor metraje. Un segundo "Revisar
ahora" después **no** avisaría: los niveles no cambiaron.

| Toma | Qué hacer | Para qué | Cuidado |
|---|---|---|---|
| 1 | Abrir la app, dejar cargar la lista, desplazar despacio una vez | A y B | que se vean filas de **dos niveles distintos** en el mismo cuadro |
| 2 | Tocar un pool que esté en **alarma o atención** | B y C | anotar su dirección: de ese pool sale la captura del inserto C |
| 3 | Volver, Connect, elegir la billetera, aceptar | D | que se vea la hoja de Seeker Connect |
| 4 | Marcar 2–3 pools (uno de ellos el de la toma 2) y firmar. **Dejar la pantalla de la billetera con el texto visible 3 s largos** | D + póster | es el requisito; no apurarlo |
| 5 | **Seguir grabando sin cortar.** El aviso baja solo a los pocos segundos | E | si no baja: revisar permiso, red, DND, y que algún pool no esté en `info` |
| 6 | Bajar la barra, tocar el aviso, que abra ese pool | E | que se vea la barra bajando |
| 7 | Una pasada limpia de la pantalla de detalle, quieta, sin dedo | las capturas del README | |

**Para repetir la toma 4–5:** se vuelve a firmar. `memoria.olvidar()` corre en cada firma, así
que la siguiente revisión vuelve a contar como la primera. Es repetible.

Justo después de grabar, con el proxy en el mismo estado:
`curl .../v1/lista > datos/captura-lista.json` y
`curl ".../v1/exit?pool=<el de la toma 2>&size=<lo que diga la app en pantalla>" >
datos/captura-exit.json`.

> **La historia no sale por el inserto, solo por el teléfono.** Desde el 8-dic la lectura
> trae `historia`, pero `construir.mjs` **no la lee**: el inserto del video dibuja titulares
> de hallazgos y nada más. Así que si la sección de historia tiene que verse, tiene que ser
> en la grabación de la pantalla del teléfono, y con un pool que tenga fotos —los
> fotografiados son los 24 de `data/semilla.json` y los de una watchlist firmada; el ZEC/SOL
> del inserto tiene **cero**—. O se captura un pool de la semilla, o se corre
> `node src/poller.js` sobre el del inserto antes de grabar, o el inserto aprende a leer
> `historia`, que es trabajo aparte.

> **El `&size=` no es opcional.** La captura de hoy (7-dic) se tomó sin él, y por eso el
> inserto C trae `tamano_pool` —«el pool tiene $X»— y **ningún** hallazgo sobre la salida.
> Los dos que hablan de *tu* posición, `salida_vs_pool` y `salida_vs_volumen`, solo existen
> si la petición lleva tamaño: sin él, `exit.js` cae al `else` y el video cuenta la historia
> del pool en vez de la tuya. El número tiene que ser **el mismo que se vea en el campo de
> posición en la toma grabada**, o el inserto y la pantalla dirán cifras distintas. De ahí salen los números de los insertos y la atribución. La prosa
de ese JSON no se usa: `construir.mjs` escribe sus propias frases desde `datos`, igual que la
app desde `Textos.kt`. Por eso un `captura-exit.json` viejo nunca mete una frase vieja en el
video; solo metería cifras viejas.

De la misma sesión salen el video **y** las 2–4 capturas que el README debe tener.

---

## 7 · Lo que había que decidir antes de grabar

> **Decidido el 5-dic.** (a) Fijar el esquema → **hecho, ver §7bis**. (b) Voz → **TTS ahora
> como pista de tiempos, tu voz encima después**. (c) La terminal del bloque G sigue abierta.

### a) El color de la app

`Theme.kt` es el del template sin tocar: morado `Purple40/80` y **`dynamicColor = true`**. En
Android 12+ eso significa que **la app toma los colores del fondo de pantalla de quien la usa**.
Dos consecuencias: tu grabación mostrará tu fondo de pantalla, y la app que instale el juez se
verá de otro color. "Design and demo" es uno de los cinco criterios.

| | Qué cuesta | Qué gana | Qué arriesga |
|---|---|---|---|
| **1. Apagar `dynamicColor` y fijar un esquema** oscuro hecho con los tres colores de nivel que ya existen | ~20 min + un build | la app se ve igual en todos lados; el video hereda un color | casi nada: no toca lógica |
| **2. Lo anterior + paleta y tipografía propias** | 1–2 h + build + revisar pantallas | la app parece un producto, no un template | tocar la UI a 10 días del cierre |
| **3. No tocar nada, y darle estilo solo al video** | 0 | cero riesgo sobre un build que funciona | video y app parecen cosas distintas; el morado del template se ve en todo el metraje |

### b) La voz

| | Qué cuesta | Qué gana | Qué arriesga |
|---|---|---|---|
| **Tu voz** | grabar ~3 min, en inglés | lo más creíble; un juez oye a quien lo construyó | hay que grabarlo |
| **TTS (Kokoro, local, gratis)** | yo la genero | consistente, y sirve de pista de tiempos | suena sintético |
| **Solo rótulos** | 0 | nada que grabar | 3 min en silencio se siguen peor |

Se pueden combinar: genero el TTS para que el montaje tenga pista de tiempos y exista respaldo;
si luego grabas tu voz, se reemplaza.

### c) El bloque G (la terminal)

O una captura de pantalla real tuya, o lo compongo como transcripción tecleada con la **salida
textual** guardada. Lo segundo no es la app, así que no choca con la regla de §3, pero una
captura real es mejor.

---

## 7bis · El esquema de color, ya hecho (5-dic)

Elegiste la opción 1. Queda así, y compila: `assembleRelease` → 1,5 MB.

**La idea que lo ordena:** el único color saturado en pantalla significa algo. El marco es
neutro cálido y apagado; los tres niveles son lo único que llama la atención. Un botón que
compita con una alarma es un botón que miente.

| | Antes | Ahora | Contraste sobre el fondo |
|---|---|---|---|
| Esquema | claro/oscuro del sistema + `dynamicColor` | **oscuro fijo** | — |
| Fondo | del fondo de pantalla del usuario | `#14110F` | — |
| Texto | — | `#EDE8E4` | 15,6:1 |
| Texto tenue | — | `#B5ADA7` | 8,6:1 |
| Alarma | `#B3261E` | `#EF8B80` | 7,8:1 |
| Atención | `#8A6100` | `#E8B14C` | 9,8:1 |
| Info | `#4A4744` | `#B5ADA7` | 8,6:1 |

**Por qué los tres niveles cambiaron de valor y no solo de sitio:** se eligieron contra un
fondo claro. Sobre `#14110F`, el rojo original daba **2,9:1** — por debajo del mínimo legible
de 4,5:1. Invertir el fondo sin subir los tonos habría dejado la app bonita y la alarma
ilegible.

Dos cosas más que aparecieron al hacerlo, y que no se veían desde fuera:

1. **La insignia de nivel llevaba texto blanco.** Blanco sobre el nuevo salmón son 2,4:1.
   Ahora es texto oscuro sobre el color del nivel: 6,8:1 o mejor.
2. **El tema de la ventana era `Material.Light`**, del template. Eso es un **destello blanco**
   entre que tocas el icono y que Compose dibuja — medio segundo, en cada arranque, y sería el
   primer cuadro del video. Ahora la ventana arranca ya en `#14110F`. Comprobado en el APK:
   `color/fondo #ff14110f` aplicado a `windowBackground`, `statusBarColor` y
   `navigationBarColor`.

**Lo que no está verificado:** nadie ha visto esto en una pantalla. Los contrastes están
calculados, el APK compila y los recursos están donde deben, pero el juicio de si *se ve bien*
es de la primera sesión con el teléfono. Si algo chirría, cambiarlo es editar `Color.kt`.

Archivos tocados: `ui/theme/Color.kt`, `ui/theme/Theme.kt`, `ui/Pantallas.kt`,
`res/values/themes.xml`, `res/values/colors.xml` (nuevo). **Sin commitear.**

## 8 · Construcción

- Plantilla de motionforge + `motor.js`. Un `index.html` por bloque (C, F, H y el título de A).
- Los insertos leen `datos/captura-*.json`. Nada escrito a mano.
- Los huecos de grabación: fondo plano con `[ PHONE CAPTURE — toma N ]` y la duración. Imposible
  de confundir con metraje.
- Montaje final: `ffmpeg concat` con los bloques renderizados más las tomas.

## 9 · Cuidado

- Renders de HyperFrames fallan en Windows con rutas largas: por eso `J:\longtail\la-salida\video\demo\`.
- El video tiene que quedar **visible para cualquiera con el enlace** (YouTube "no listado"
  sirve; "privado" no).
- Si al grabar la lista está toda limpia, la pestaña "nuevos" casi siempre tiene alarmas.
- 175 s, no 180: el margen es a propósito.

## 10 · Arranque

- Idioma de los rótulos y la voz: **inglés**.
- Carpeta: `la-salida/video/demo/`, sin commitear hasta que digas.
- Texto para publicar (borrador): *"La Salida — can I get out of this Solana token, and what
  does leaving cost me? A native Android app for Seeker, built for the Long Tail hackathon."*
  (sin línea de atribución tecleada: la del video sale de la captura.)

---

## Nota aparte, que no es del video

`og-image.png` en la raíz del repo es la imagen de marketing del propio template oficial: dice
"Template / Kotlin Compose Minimal" con los logos de Seeker y Kotlin. Viene del commit inicial.
No molesta a nadie —el track exige partir de ese template— pero un juez que mire los archivos
del repo ve un archivo que dice "Template". Lo dejo dicho, no lo toco.

---

## Composición, 7-dic: lo que ya está armado

Aprobado el plan, compuesto. En `video/demo/`, **sin commitear**.

**Corte de prueba renderizado: 2:55,0 exactos** (`renders/demo_*.mp4`, 3,4 MB, 5.250 cuadros).
Los bloques A, B, D y E llevan hoy un cartel a rayas `PHONE CAPTURE` con el número de toma;
el resto es definitivo salvo las cifras.

### Decisiones de composición que no estaban en el plan

- **`construir.mjs` genera `index.html`.** No se escribió el HTML a mano. Las cifras y la línea
  de atribución salen de `datos/captura-*.json`, y el script **se niega a generar** si la
  captura no trae atribución. Es la §4 hecha código, no una promesa.
- **Las frases en inglés son las de la app**, portadas de `ui/Textos.kt` función por función
  (`pct`, `usd`, `miles`, `ventana`, y los tres hallazgos). El video y la pantalla grabada
  dicen exactamente lo mismo, con las mismas comas.
- **Los ids del proxy están en castellano** (`liquidez_retirada`, `concentracion`) y se
  traducen con el mismo mapa que usa la app (`Textos.enUnaLinea`). Ninguno sale crudo.
- **La narración también se genera**, un `.txt` por bloque, y el script calcula si cabe a 150
  palabras por minuto con 8 % de aire. Cuatro bloques no cabían; se recortaron hasta que sí.
- **Tipografías empaquetadas** (Archivo + JetBrains Mono, las dos OFL, en `fonts/`): el render
  no sale a internet.

### Dos cosas que cambiaron al mirar los datos de hoy

1. **Ya no es "20 de 20 en PumpSwap".** La captura del 7-dic da **15 de 20** (15 pumpswap,
   2 meteora, 2 raydium, 1 orca), y el `meteora` de hoy no es `meteora-damm-v2`, así que no
   cuenta. La frase del bloque F sale de la captura y se recalcula sola; la del 5-dic habría
   sido falsa hoy.
2. **El gancho decía "ningún screener te dice si puedes salir".** Es una afirmación sobre
   todos los productos del mercado, que no puedo comprobar, y la lista de prohibidos no deja
   "el único". Ahora dice qué *es* un screener, no qué hacen todos: *"A screener tells you what
   a token is worth. Not whether you can get out of it."*

### Lo que se corrigió mirando cuadros, no el código

- El inserto C terminaba **vacío**: las tres fichas salían antes del final del bloque. Ahora se
  acumulan y al final se ven las tres juntas, que es lo que el bloque quiere enseñar.
- La tercera ficha **se encimaba** con el pie. Reajustados los tamaños hasta que cabe.
- Seis avisos de contraste del `check`, entre ellos **la propia línea de atribución a 2,0:1**.
  La guía de CoinGecko la pide visible; ahora va en `--mute` (8,6:1).
- La terminal del bloque G quedaba en una caja de 720 px con siete líneas: mucho aire abajo.

### Las dos puertas, pasadas

```
python mf.py lectura index.html   →  "Todo se alcanza a leer"
npm run check                     →  "Check passed", 0 errores, 0 avisos
```

### Revisión de la composición: cuatro cosas que no aguantaban

Dije que "todo menos las cifras es definitivo" y no era cierto. Lo que apareció al revisarlo:

1. **El bloque G mostraba salida de terminal inventada.** Líneas en inglés que el servidor no
   imprime (`La Salida proxy listening on…`, `data source: GeckoTerminal`). Un juez que clone
   ve otra cosa, y mi propio §7c decía "salida textual guardada". Ahora `construir.mjs` lee
   `datos/salida-servidor.txt` y `datos/salida-curl.txt`, guardados de una corrida real.
   **Efecto secundario, ya resuelto:** el proxy logueaba en castellano
   (`La Salida proxy escuchando en 0.0.0.0:8787`) y eso se veía en el video. Decidido el
   7-dic: toda la salida de terminal del proxy pasa a inglés. Ver «La terminal, en inglés».
2. **"Nothing about who you are" era falso.** `watchlist.jsonl` guarda
   `{direccion, pools, fecha, firma, guardadoEn}`: sí guarda la llave pública, y tiene que
   hacerlo para servir `/v1/watchlist`. Lo que NO guarda es tu posición ni lo que ya te avisó
   —eso vive en el teléfono—. La narración ahora dice exactamente eso.
3. **"Every 30 minutes" prometía una puntualidad que Android no da.** El propio comentario de
   `VigilanteWorker` dice que el sistema agrupa los despertares. Ahora: *"about every 30
   minutes — Android decides exactly when"*.
4. **El generador solo sabía decir 3 de los 9 hallazgos en inglés.** Con cualquier otro habría
   impreso el id en castellano (`presion_de_venta`) como titular de la ficha. Portados los
   nueve de `Textos.kt`, y ahora **revienta** ante un id desconocido en vez de sacarlo en
   pantalla. Probado contra cuatro pools distintos (orca/alarma, pumpswap/atención,
   pumpswap/info, meteora-dbc con solo dos hallazgos): los cuatro generan y pasan lectura.

Además: la fecha de la captura va ahora junto a la atribución —"15 de 20" sin fecha no se puede
comprobar—; el singular/plural de la línea de faltantes sale bien con un solo faltante; y una
narración que no quepa **falla la generación** en vez de avisar y seguir.

---

## La terminal, en inglés (7-dic)

El bloque G muestra una corrida real, así que lo que el proxy imprime es exactamente lo que
un juez ve al clonar. Estaba en castellano. Se pasó a inglés **todo lo que termina en una
terminal**, y solo eso:

| archivo | qué imprime |
|---|---|
| `src/server.js` | el banner de arranque (3 líneas) |
| `src/cg.js` | el aviso de que no pudo leer el `.env` |
| `src/poller.js` | el poller y las fotos (7 cadenas) |
| `src/semilla.js` | la semilla, con el aviso de no rehacerla (5 cadenas) |
| `tools/verificar-claves.mjs` | la tabla de claves (8 cadenas) |
| `tools/verificar-contrato.mjs` | las 37 comprobaciones |
| `tools/verificar-firma.mjs` | las 17 comprobaciones |

Las dos últimas importan tanto como el banner: el README en inglés manda al juez a correr
`npm run verificar` y `npm run verificar-contrato` (§5), y hasta hoy contestaban `FALLA` y
«la atribución nombra a quien da los datos».

**Dónde está la línea.** Esa primera pasada tradujo solo lo que acaba en una terminal y dejó
en castellano lo que viaja en una respuesta. Esa línea duró un día: ver «Todo lo que el proxy
dice», al final. Lo que no se toca, ni entonces ni ahora:

- `geckoterminal_publica` — `/health` lo devuelve como `fuenteDatos`. Se traduce la etiqueta
  del log, no el valor.
- los scripts de npm, la bandera `--forzar`, las claves del JSON, los ids de hallazgo y de
  error, los comentarios y los identificadores. Todos esos siguen en castellano a propósito.

El vocabulario sale del README en inglés, para que logs y documentación usen una palabra por
cosa: *photo* para `foto`, *seed* para `semilla`.

**Comprobado sobre la salida, no sobre el código.** Los tres scripts corren y salen con 0,
siguen siendo 37 y 17 comprobaciones —los números que el README promete—, y `node
src/semilla.js` y `node src/poller.js` tampoco dejan castellano. Recapturado **solo**
`datos/salida-servidor.txt`: tocar `captura-*.json` movería todas las cifras del video.

**De paso, un defecto que venía de antes.** La línea del `curl` se cortaba contra el borde
del panel y se comía hasta el `...`, que es justo lo que avisa de que la respuesta sigue.
`construir.mjs` ahora conoce el ancho del panel —78 columnas, calculadas del CSS— y
**revienta** si una línea capturada no cabe, en vez de dejar que el panel la recorte.

**Y lo que destapó: la app enseñaba castellano.** Ver «Los textos de la app», al final.

---

## Los textos de la app (7-dic)

Buscando de dónde salía el castellano del bloque G apareció algo peor, y dentro del APK.

**Lo que pasaba.** El proxy contestaba sus errores en castellano: `"La fuente de datos falló."`
en el 502, `"Demasiadas peticiones..."` en el 429, `"No encontramos ese pool."` en el 404.
`Api.kt` metía ese `error` en `e.message`, `MainViewModel` lo guardaba en el estado y
`Pantallas.kt` lo pintaba en rojo bajo los campos. Con el teléfono en inglés —que es como se
graba— el primer fallo enseñaba una frase en castellano.

**Y no era solo el error.** La franja de estado del encabezado la escribía `MainViewModel`
en castellano a secas: `"Watchlist firmada: 3 pools."` al firmar y `"Revisando 3 pools…"` al
tocar «Revisar ahora». Eso **sí sale en las tomas**: es exactamente lo que aparece en la toma
de la firma y en la de la alerta. Donde el plan decía que nada de esto salía en cámara, el
plan estaba mal: hablaba solo de los errores.

**Cómo quedó.** El mismo trato que los hallazgos, que es la regla de la casa: el servidor
manda ids, la app escribe la frase.

1. Cada error del proxy lleva ahora un `codigo` —un id estable— junto a la prosa. Aditivo:
   ni la prosa ni los estados HTTP cambiaron. Los ids viven en `proxy/src/errores.js`, en su
   propio archivo para que una herramienta pueda leer el contrato sin levantar el servidor, y
   devolver uno que no esté declarado revienta.
2. `Api.kt` ya **no lee `error`**. Lee `codigo`; y si no viene —un 502 del hosting mientras
   Railway reinicia, un 429 de un intermediario, una página de error que no es JSON— lo
   decide por el estado HTTP, en una función pura que la prueba llama tal cual.
3. El estado de la app guarda un `Mensaje(id, numero, detalle)`, no una frase. Ni
   `e.message` ni ninguna otra cosa que venga del servidor o de la JVM llega a la pantalla.
4. `Textos.mensaje(m, idioma)` escribe la frase, en castellano o en inglés. Solo tienen frase
   propia los casos que alguien puede provocar o resolver —pool no encontrado, dirección mal
   pegada, la fuente caída, demasiadas peticiones, la firma vencida o rechazada, sin red—.
   Los demás (una red no soportada, un `size` negativo, una ruta que no existe) son errores
   de programación que esta app no puede cometer: caen en una frase genérica **que enseña el
   id**, porque esconderlo detrás de «algo salió mal» le quita a quien lo vea lo único útil.

**Lo que lo sujeta.** `tools/verificar-errores.mjs`, nuevo y dentro de `npm run verificar`,
compara los ids del proxy contra los que `Textos.kt` sabe decir, en las dos direcciones:
un id que la app no conoce acabaría en pantalla como id crudo, y una frase escrita para un id
que el proxy ya no manda es código muerto que parece cobertura. Probado rompiéndolo a mano
en las dos direcciones: sale con 1 y dice cuál es el id.
La prueba de contrato pasa de 37 a 39: un 404 y un 400 contra el servidor vivo, comprobando
que cada uno vuelve con su id. Y las pruebas JVM pasan de 11 a 19, con ocho sobre esto:
que cada id tenga frase en los dos idiomas, que la inglesa no traiga castellano, que ninguna
frase sea idéntica en los dos idiomas, que las frases con número lo pongan, y que un id que
nadie escribió se vea en vez de tragárselo. La de las frases idénticas encontró un delator
mal puesto en la propia prueba, que es para lo que están.

Las tres suites pasan: 39 comprobaciones de contrato, 17 de firmas, 16 ids de error, 19
pruebas JVM. `assembleRelease` compila.

**Lo que falta por comprobar.** Nada de esto se ha visto en un teléfono: `adb devices` no
lista ninguno y `emulator -list-avds` no devuelve nada en esta máquina. Vale la pena pegar un token de 32 caracteres inventado en el
campo y leer la franja antes de grabar —tiene que decir *«That does not look like a Solana
token address.»*—. Y el `assembleRelease` de hoy es solo una comprobación de que compila:
el APK que se graba y se publica se arma el día de la grabación, contra la URL de Railway.

---

## Todo lo que el proxy dice (7-dic)

La primera pasada dejó en castellano la prosa que viaja en el JSON, con el argumento de que
la app no la enseña. El argumento era cierto y la conclusión no: quien curlea el proxy es el
juez, y el README que le dice que lo curlee está en inglés.

**Era mucho más que los errores.** Al ir a traducirlos apareció que cada hallazgo viaja con
`titular` y `detalle` en castellano, además de `impactoNota`, el `titular` de la lectura
entera, la `explicacion` de cada faltante y la `nota` de `/v1/exit/token`. Bastante más que
los errores que iba a traducir, y no las conté: lo que vale es que no quede ninguna. La app
no lee ninguna —escribe la suya con `Textos.kt`—,
así que estaban ahí solo para quien mire la respuesta.

**Y una que sí se ve en cámara.** `mensajeDeWatchlist` arma el texto que la billetera enseña
en su hoja de firma, y decía:

```
La Salida
Vigilar estos pools:
…
Billetera: …
Fecha: …
```

Eso es la toma 4, el plano que el track exige. Ahora dice `Watch these pools:`, `Wallet:` y
`Date:`. Es seguro cambiarlo porque el servidor arma el mensaje y lo vuelve a armar igual
para verificar, y `leer()` nunca re-verifica una firma guardada.

**Lo que no se tocó.** Las claves del JSON, los ids de hallazgo y de error, los estados HTTP,
los scripts de npm, `--forzar`, los comentarios y los identificadores. La API sigue hablando
en castellano donde es una máquina la que lee.

**De paso, las cifras no cuadraban.** `usd()` del proxy escribía `$1.50 M` y `$1.5 mil`
donde `Textos.kt` escribe `$1.50M` y `$1.5k`, y los miles salían con `toLocaleString("es-PE")`.
Eso era lo que buscaba; al imprimir la salida apareció el resto: los conteos —operaciones de
6 y de 24 horas, el ritmo esperado, vendedores y compradores de las dos ventanas, billeteras
de 24 horas— se interpolaban crudos, así que el proxy escribía `1200` donde la app escribe
`1,200`. Ahora las dos dicen igual el dinero y los conteos. Los que quedan crudos son los
que no se agrupan nunca: minutos, horas y días de edad.

**Y ese arreglo se rompió solo.** La primera versión formateaba cada conteo en el sitio,
`datosCorto.sellers.toLocaleString("en-US")`. Pero el resto de `exit.js` trata esos campos
como opcionales —`Number(x ?? 0)` en `datos` y en `elegirVentana`—, y una ventana se elige
si la muestra alcanza aunque le falte un campo. Formatearlo directo era la única línea que
daba por hecho que está: con `sellers` nulo eso es `null.toLocaleString`, un throw dentro de
un hallazgo, y como `listaDeHoy` llama a `lecturaDeSalida` pool por pool sin `try`, la lista
entera sale 502 `fuente_fallo`. Ninguna de las suites lo veía, porque sus nueve pools tienen
las cuatro ventanas completas. Y no habría salido probando contra la red: 60 pools de
`trending_pools`, `new_pools` y `pools` revisados hoy no traen un solo campo nulo. Es un
throw que espera el día que sí. Ahora los once sitios pasan por un
`miles()` que tolera nulo —el mismo agrupado que `miles()` de `Textos.kt` y de
`construir.mjs`—, y `verificar-claves` corre cuatro ventanas rotas a propósito: `sellers`
nulo, solo `unique_traders`, `transactions` vacío y sin `transactions`. Comprobado que la
comprobación sirve: devolviendo una sola llamada a la forma directa, la suite falla.

**Comprobado sobre la salida.** Un script sobre `lecturaDeSalida` con nueve pools sintéticos
—incluidos los hallazgos que solo salen con llave Analyst— imprime todas las frases: ninguna
en castellano. Ese arnés no imprime ni un faltante, porque sus casos nunca pasan `eventos` ni
`holders` con `unavailable`; las siete explicaciones de faltante hay que forzarlas una por una,
y así se vieron las siete. Del lado de los errores, las rutas contra el servidor vivo, y
además el `POST /v1/watchlist`, que nunca se había tocado: cuerpo vacío, cuerpo ilegible,
dirección mala, pools vacío, pool inválido, firma vencida y firma que no cuadra. Las siete
responden en inglés y con `codigo`. Y un volcado sin filtro de todos los literales de
`src/*.js` —sin lista de palabras marcadoras, que es lo que dejaba pasar una frase sin
tildes—: el único castellano que queda está dentro de comentarios, que es donde debe estar.
Ese volcado lee línea por línea, así que no vería una plantilla partida en dos; no hay
ninguna (`grep -n '\`' src/*.js | awk -F'\`' 'NF%2==0'` sale vacío). La primera pasada se
dejó `vigilancia.js` sin mirar, porque reventó a mitad en un `→` y la segunda lo excluyó por
error: ahí viven tres frases en castellano, las tres en comentarios. Las tres suites y los 19
tests de la app pasan.

**Lo que esto deja feo, y hay que decidir algún día.** La misma frase se escribe ahora en
tres sitios: `exit.js` la manda en el JSON, `Textos.kt` la escribe para la pantalla y
`construir.mjs` la escribe para el video. Tres ingleses que pueden separarse sin que nada
falle. Sostenerlos cuesta acordarse de los tres cada vez que cambia un hallazgo; quitar
`titular` y `detalle` del JSON cuesta que quien curlee el proxy vea solo números e ids, que
es justo lo que hace la respuesta difícil de leer para un juez. No lo toqué: ahora mismo el
juez es el lector que importa.


---

## Hallazgo nuevo: `salida_vs_volumen` (8-dic)

**Por qué.** La reserva dice si tu salida *cabe*; no dice si hay *a quién venderle*. Un pool
real de la muestra tiene $4.25M de reserva y movió $259k en 24 h: una salida de $50k es el
1.2 % de la reserva —`salida_vs_pool` contesta **«It fits»** en info— y el 19 % del día. Sin
este hallazgo ese pool se lee como seguro. Y se contradicen en las dos direcciones: en un
pool vivo de trending, $50k eran el 9.6 % de la reserva (atención) y el 3.9 % del día (info).

**Lo que me rompí solo, y hay que dejarlo escrito.** La primera versión dividía por
`volume_usd.h24` a secas. Eso pone a la app a contradecirse en una sola pantalla: `se_apago`
dice *«The 24-hour volume you see says nothing about whether you can get out today»* y dos
fichas más abajo aparecía *«Your exit is 1.0% of a day's trading. There is room.»* sobre el
mismo pool. Reproducido con un pool de 40.000 operaciones en 24 h y 10 en las últimas 6.
Arreglado en la raíz: el día contra el que se divide es el **menor** entre las 24 h y cuatro
veces las últimas 6. Ese mismo pool ahora sale en alarma y el detalle reconcilia solo:
*«trading at $3.6k a day — the pace of the last 6 hours, not the $2.00M of the last 24»*.

**Y por debajo de 24 h de vida habla, pero no dice «un día».** Primero lo dejé callado:
`volume_usd.h24` de un pool de una hora es una hora, y llamarlo «a day» es falso. Pero
callarlo lo sacaba de la lista de `nuevos` entera, que es justo donde más gente mira, así
que lo correcto era arreglar la **frase**, no borrar el número. Un pool de menos de un día
no tiene día: su `volume_usd.h24` es *todo lo que lleva movido*, y ese cociente no solo es
verdad, es el más duro de los dos, porque el denominador es la vida entera del pool. Así
que la frase dice «since it opened 3 hours ago», y en esa rama desaparece el «There is
room»: tranquilizar con tres horas de datos es el mismo error que ya cometí contra
`se_apago`, y `edad_del_pool` está diciendo en la ficha de al lado que no hay historia con
la que comparar.

**El `min` se queda a toda edad, y casi me equivoco aquí.** Iba a quitar la corrección por
ritmo en los pools jóvenes «para no extrapolar el estallido de lanzamiento». Está al revés:
`min` solo puede **bajar** el denominador, así que no hay nada que extrapolar hacia arriba,
y por debajo de 6 h de vida h6 es h24 y la regla queda inerte sola. Lo que sí hacía quitarlo
era un **salto por reloj**: el mismo pool —h24 $2 M, h6 $900, salida $50 k— daba `info` con
cociente 0,025 a las 20 horas y `alarma` con cociente 13,9 a las 25, sin que cambiara un
solo dato de la cadena. Comprobado reintroduciendo la mutación: fallan **tres**
filas de `verificar-claves`, y la tercera pesa más que el salto por reloj —un pool **parado**
de 20 h (h6 = 0, h24 = $30 k) vuelve a salir en **alarma** dividiendo por un volumen que ya
no existe, que es justo la contradicción con `se_apago` que este hallazgo tuvo al nacer. La línea correcta ya estaba trazada en la casa, en
`detectarApagon`: su rama de **alarma** es ciega a la edad porque es un hecho absoluto, y
solo la de **atención**, que sí compara contra el día, exige `edadMinimaHoras`. Este
hallazgo es del primer tipo.

**Lo que se midió, no lo que se supone.** Medido el 8-dic contra el proxy en modo público,
sobre las dos listas de 20 pools, con el tamaño por defecto de la app ($1.000):

Las listas son vivas y se mueven entre dos corridas, así que cada cifra de abajo lleva de
qué pasada sale. Y hay fallos: **4 de 40** llamadas a `/v1/exit` volvieron 502
`fuente_fallo` (3 en `nuevos`, 1 en `trending`), cosa de la fuente aguas arriba y no del
hallazgo; en una segunda pasada fueron 6 de 40. Las cuentas son sobre los que sí
contestaron.

- `nuevos`: **17 de 17** traen el hallazgo, y los diecisiete se miden contra la **vida
  entera** del pool: ninguno por ritmo, ninguno con edad nula. **13** en alarma, 2 en
  atención y 2 en info. **Ninguno dice «There is room»**, que es exactamente lo que la rama
  promete. En la corrida por **lista**, que trae a los veinte de una llamada
  y no falló, el hallazgo era el que **subía el nivel general** en 3 de ellos: nada más
  estaba hablando tan alto. Con la versión callada esta lista salía con 0 de 20. Eso es, en
  una línea, lo que compró la decisión.
- `trending`: **19 de 19**, los diecinueve en `info` a $1.000 (son pools grandes y $1.000 no
  les hace nada). 10 se miden por el ritmo de 6 h, 3 contra la vida entera, 6 contra las 24 h.
  Y entre los diez del ritmo hay dos que son la combinación que más miedo daba —**joven y
  por ritmo** a la vez, de 14 y 16 horas de vida— y salen bien: el titular habla de día,
  porque el denominador es un día proyectado, y el detalle dice «since it opened». No sube el nivel general en ninguno: donde
  habla, `salida_vs_pool` ya está igual o más alto. Aun así no es redundante —en varios pools
  el porcentaje del día es **mayor** que el de la reserva, o sea el orden se invierte—, pero
  hoy no llegó a cruzar a un nivel más alto. El caso del README —$4,25 M de reserva, $259 k
  de día, salida de $50 k: `salida_vs_pool` en info y este en atención— sale de un pool
  capturado antes, no de la lista de hoy.
- **Roce del umbral del denominador.** Si el día queda entre el 85 % y el 100 % de las 24 h,
  `porRitmo` está al filo y puede voltear entre dos revisiones. Medido de una pasada sobre
  las dos listas (34 pools con hallazgo): **1** al filo. En otra pasada salieron 4, así que
  el número se mueve con los datos; lo que no se mueve es la consecuencia. En un pool adulto
  voltear cambia las palabras del **detalle**, no el nivel, y por tanto no dispara avisos:
  `razonParaAvisar` compara niveles e ids, no frases. En un pool **joven medido por ritmo**
  sí cambiaría el titular, porque `vidaEntera` se enciende; de los **2** que hay hoy en esa
  combinación, **ninguno** está al filo. Si algún día se ve parpadear, el arreglo es una
  banda de histéresis, no mover el umbral.

**Lo que lo sujeta.** `verificar-claves` fija **diez regímenes** —menor de un día midiendo
su vida entera y sin tranquilizar, el mismo pool a las 20 y a las 25 horas, parado a dos
edades distintas, apagado por ritmo, estable por 24 h, 24 h justas, sin fecha de creación, y
sin campo `h6`— más una invariante aparte: *el reloj no cambia el nivel ni el cociente*, que
compara las dos lecturas del mismo pool a las 20 y a las 25 horas. Las dos guardias se
comprobaron rompiéndolas: atando el `min` a la edad fallan **dos filas y la invariante**, y
devolviendo el «There is room» a los jóvenes falla la primera fila. Del lado del teléfono, `SalidaVsVolumenTest` son
ahora **13 tests**; los siete nuevos cubren que un pool joven en `info` no diga «hay
espacio» ni «there is room», que hable de su vida entera, que baje a minutos por debajo de
la hora, la combinación joven + por ritmo (titular de día, detalle «since it opened»), y que
un `desdeQueAbrio` que llegue como texto no se tome por verdadero. Quitando la rama de
`Textos.kt` fallan dos de ellos. El total de la app es **32 tests**, no 19 ni 25.

**Lo que NO cubre, dicho para que no sorprenda.**
- El video muestra **solo titulares**: `construir.mjs` nunca lee `detalle`, ni el mío ni el
  de los otros nueve. La frase del ritmo existe en el JSON y en la pantalla, no en el video.
- La captura del inserto se toma **sin `&size=`** hoy, así que el video no enseña ninguno de
  los dos hallazgos de posición. Ver el aviso del §de capturas.
- Los umbrales 0.50 / 0.15 son una elección sin calibrar contra datos históricos, y en los
  pools jóvenes se aplican tal cual a una ventana más corta: son los mismos números sobre
  un denominador que es la vida del pool. También es elección mía.
- La duración en palabras («3 hours», «40 minutes») vive ahora en un ayudante `vivido()` en
  cada uno de los tres sitios, con el mismo redondeo, con el singular arreglado —un pool de
  70 minutos redondea a 1 y decía «1 hours»— y con una rama por debajo de medio minuto, que
  en `nuevos` se alcanza: los pools llegan con dos minutos de vida y el redondeo daba cero, para que `edad_del_pool` y este no digan «8
  horas» y «7 horas» en la misma pantalla. Nada automático compara los tres sitios.
- Cada pool vigilado donde el hallazgo quede por encima de `info` disparará un aviso extra
  la primera vez que corra la app nueva: `aVisto` guarda los ids que no son `info`, y un id
  que no estaba es `HALLAZGO_NUEVO`. No es «una sola vez para siempre»: `aVisto` suelta el id
  cuando baja a `info`, así que un pool que vuelva a subir vuelve a avisar, y el denominador
  de 6 h se mueve durante el día. El tamaño sí va siempre en la petición —`posicionUsd` es un
  `Double` no nulo con $1.000 por defecto—, así que no hay caso en que el hallazgo falte por
  no haber mandado tamaño.

---

## El front del MVP: atrás, y la historia visible (8-dic)

Decidido descartar iOS. El track **instala el APK** y la billetera es `seeker.connect`, que
solo existe en Android; además iOS no se compila desde Windows sin un Mac. Nada de eso suma
un punto a esta entrega, así que el front se arregla sobre el Kotlin que ya hay.

**El botón atrás cerraba la app.** No había `BackHandler` en ningún archivo. Con un pool
abierto, el detalle reemplaza la lista en el mismo sitio y la única salida era el botón
«‹ Volver» de la pantalla; apretar atrás —el reflejo de cualquiera en Android, y lo primero
que hace quien instala un APK— te sacaba de la app. Habilitado también mientras la lectura
carga, que es cuando más tienta. Compila, pero **no está probado en un teléfono**: ninguna
suite puede demostrar esto.

**Y una línea que diga qué mira y qué no.** `Textos.queMira`, en la lista y no en el
detalle: *«Mira profundidad, demanda y quién está vendiendo. No cotiza tu swap.»* Quien abre
esto por primera vez veía dos campos y una lista de pools, sin forma de saber que la cifra
que decide de verdad sale de cotizar el swap, no de aquí.

### La historia, que era el hueco de verdad

El poller abre diciendo *«toma fotos de lo que NO tiene historia»*, `fotosDe()` estaba
escrita y exportada, hay **96 fotos de 24 pools** en `data/fotos.jsonl`… y ninguna ruta la
exponía ni ninguna pantalla la mostraba. Lo único que esta app sabe y la API no, el juez no
lo podía ver: solo alimentaba la comparación interna del aviso.

**Va pegada a `/v1/exit`, no en una ruta aparte.** Es un cambio de lo acordado y la razón es
que así no hay segunda llamada, ni estado nuevo en la pantalla, ni otro spinner: se abre un
pool y la historia ya está ahí. `lecturaDeSalida` sigue **pura y sincrónica** —se prueba sin
red y sin disco—; la historia la pega el *handler* de la ruta, que es quien puede tocar el
disco. El motor de hallazgos no se entera, y los diez hallazgos y los avisos no cambian.

**El último punto es AHORA, no la última foto.** Las fotos locales acaban el 7-dic; una frase
de «primera foto → última foto» se leería como si fuera de hoy. El handler ya tiene el pool
en vivo, así que se arma un punto del presente con `fotoDe()`, la misma función con la que el
poller anota. Efecto secundario que importa: con **una sola foto** ya hay historia, así que un
pool recién puesto a vigilar no se queda mudo media hora.

**La concentración tiene presente.** `/v1/exit` ya pedía los holders para el hallazgo
`concentracion`, así que ese `top10` se le pasa al punto de ahora. Sin eso, la única serie que
de verdad no existe en ninguna API se quedaba sin delta — justo para lo que se escribió el
poller. De paso, la suma del top 10 estaba **duplicada** en `exit.js` y en `poller.js`: ahora
es una sola función exportada, `top10De()`, que usan los tres sitios.

**Las edades van en horas, no en fechas.** Así el teléfono no parsea ISO ni se pelea con
zonas horarias, y reusa la misma frase de duración que ya escribe para la edad del pool.

**Lo que se ve en la pantalla.** Debajo de los hallazgos y **antes** de «lo que no se pudo
mirar» —esto no puede ir al final junto a las disculpas—: un título con desde cuándo, las
frases de lo que cambió, y seis barras de la reserva con la edad al lado; la última dice
«ahora». Las barras tienen un mínimo visible del 1 %, porque una reserva que se fue a cero
tiene que **verse** como una raya y no desaparecer como si fuera un dato que falta.

**Sobre un pool real de la semilla**, medido hoy: la reserva de **$4.245.708 a $1.996** en
97 horas (−99,95 %), el precio a cero, el volumen de 24 h −89 %, y los vendedores del 48,4 %
al 71,6 %. Eso es el proyecto entero en una pantalla, y existe solo porque alguien lo anotó.

### Dos límites, dichos de frente

- **`data/fotos.jsonl` está en el `.gitignore`.** Un juez que clone no tiene historia de
  nada. Cada pool lo dice y explica **cómo** se empieza a tener: estar en la semilla, o estar
  en una watchlist firmada. No es una disculpa, es algo que la persona puede hacer.
- **La serie de concentración necesita la llave Analyst.** Sin ella las fotos no llevan
  `top10Pct` y esa fila **falta**, en vez de adivinarse. Se llenará cuando llegue la llave.
- **El pool del inserto del video (ZEC/SOL) tiene cero fotos.** Si se graba con ese, la
  sección sale con la explicación de «sin fotos», no con la serie. Para que el video enseñe
  la historia hay que capturar un pool de la semilla, o correr el poller sobre el del
  inserto antes de grabar.

### Lo que lo sujeta

`tools/verificar-historia.mjs`, nuevo y dentro de `npm run verificar`: **once comprobaciones**
sin red ni disco —sin fotos, una sola foto, el derrumbe completo, `share` XOR `salto`, la
concentración con llave y sin llave, nadie operando (vendedores en `null`, no en 0), un cambio
desde cero que se descarta en vez de mandar Infinity, el tope de 12 puntos, el orden— y, lo
que no cuidaba nadie hasta hoy, que **`Api.kt` lea los 15 nombres de clave** que la historia
manda. Comprobado renombrando una clave en el proxy: fallan tres filas, incluida esa.

En `verificar-contrato` hay cuatro filas nuevas contra el proxy en vivo, y no exigen que
*haya* historia —en un clon no la hay— sino que el campo esté y diga la verdad en los dos
casos. `HistoriaTest`, **10 tests**, cubre las frases: que un pool sin fotos nombre la
watchlist, que «ilegible» no se disfrace de «sin fotos», que la caída traiga las dos cifras,
que los vendedores se cuenten de cuánto a cuánto y no «subieron un 50 %», el orden
—reserva, vendedores, concentración, volumen, precio—, y que un cambio sin su número no
invente una frase. Comprobado con dos mutaciones: bajar el mínimo a 0 y voltear el orden;
cada una tumba su test.

**El mínimo para contarlo (5 %) es una elección mía**, y va en la app a propósito: no es un
umbral de nivel —esos viven en el proxy— sino una decisión de presentación. Una reserva que se
movió 0,3 % no es noticia, y llenar la pantalla de no-noticias enseña a la gente a no leerla.
Si nada se movió lo bastante, lo dice en vez de quedarse muda.

**Total: 42 tests JVM** (11 + 10 + 8 + 13), cuatro suites del proxy, el contrato en vivo, el
video y el contraste 42/42.

### Cuatro cosas que encontró la revisión, ya arregladas

1. **El tope se quedaba con la cola, y eso falseaba la historia entera.** Con el poller cada
   30 minutos —la cadencia del README— doce fotos son seis horas. El derrumbe de cuatro días
   que el proxy tiene anotado se habría leído como «las últimas 6 horas», y casi todos los
   pools habrían dicho «nada se movió». Ahora los puntos se **reparten** por toda la historia
   (siempre entran la primera y la última) y el cambio se mide contra la foto más vieja que
   hay **en el archivo**, no contra la más vieja que se manda. Comprobado con 192 fotos
   sintéticas cada 30 min: `desdeHoras` da 96, no 6.
2. **«Ponlo a vigilar y tendrá historia» era falso con el poller apagado.** `POLLER_MINUTOS`
   sin poner es el estado por defecto y el servidor lo dice en su propio log. Razón nueva,
   `poller_apagado`, con frase propia: *«Esto no se arregla desde el teléfono.»* Mandar a
   alguien a firmar una watchlist que nadie va a fotografiar es ofrecerle una acción que no
   cambia su resultado.
3. **«Cayó un 100,0 %» con $1.996 todavía dentro.** `pct` redondeaba el 99,95 % a 100, y
   justo en la frase más dramática de la pantalla. `pctCambio` tapa el 100 % para todo lo que
   no se fue del todo; una caída entera sí lo dice.
4. **Dos frases de vendedores en la misma pantalla con números distintos.**
   `presion_de_venta` mira una ventana corta y la historia mira 24 horas. La frase de la
   historia ahora nombra la suya: *«…de quienes se mueven en 24 horas»*.

Lo que **no** era un problema, comprobado antes de tocar nada: `optStringOrNull` y
`optDoubleOrNull` de `Api.kt` ya prueban `isNull`, así que el `razon: null` de una historia
con puntos y el `top10: null` del modo público llegan como null y no como el texto `"null"`.

**Total tras la revisión: 45 tests JVM** (11 + 13 + 8 + 13) y **once comprobaciones** en
`verificar-historia`. Medido otra vez sobre el mismo pool: la reserva de $4.245.708 a $2.006
en 97,5 horas, el precio a cero, el volumen −89,8 %, los vendedores del 48,4 % al 71,4 %.

### Probado en un emulador (8-dic)

Hasta hoy el `BackHandler` compilaba y nada más. Montado el emulador desde cero —no había
AVD ni imagen de sistema—: `cmdline-tools` instalado en el SDK, imagen `android-36`
`google_apis x86_64`, AVD `medium_phone`, WHPX acelerando. El APK de debug ya apunta a
`http://10.0.2.2:8787`, que es el host visto desde el emulador, así que habla con el proxy
local sin tocar nada.

**El atrás, las dos mitades:**

- Con un pool abierto, atrás vuelve a la lista y `mCurrentFocus` sigue siendo
  `com.la_salida/.MainActivity`. Antes de esto cerraba la app.
- En la lista, atrás sale al lanzador. Correcto: el handler solo está activo con un pool
  abierto.
- Atrás apretado mientras carga la lectura: la app se queda. Era justo el caso para el que
  se habilitó.

**Los tres estados de la historia, los tres en pantalla:**

- Con serie: `ACR / SOL`, «Changes since 4 days ago», la reserva de $4.25M a $2.0k, los
  vendedores del 48,4 % al 71,6 %, y tres barras —4 d, 31 h, **now**—. La de $2.0k sale como
  una rayita, que es exactamente para lo que estaba el mínimo visible del 1 %: sin él
  desaparecía y parecía un dato que falta.
- Sin fotos (poller encendido): «…watch it, sign the list, and history starts from there.»
  **Este es el que verá un juez**, porque `fotos.jsonl` no va en el repo.
- Poller apagado: «This is not something you can fix from the phone.»

**Y tres cosas que solo se ven en una pantalla, arregladas:**

1. **Tres barras seguidas decían «4 d».** Las tres fotos más viejas están a 97,2 / 96,8 /
   96,6 horas —cuarenta minutos entre ellas— y luego hay un salto de 67 horas. `repartir`
   repartía por **posición en la lista**, así que un grupo apretado se comía media pantalla
   para contar un solo momento. Ahora reparte por **tiempo** y exige una separación mínima:
   quedan 4 d, 31 h y ahora. El poller no corre a intervalos perfectos —se reinicia, se
   despliega, se cae una ronda— así que la lista casi nunca está parejita.
2. **«Connect with Seeker» se montaba ENCIMA del título.** El botón viene de la librería de
   Seeker y se queda con todo el ancho que le den; al lado del título tapaba media pregunta.
   Primer intento: `weight(1f)` al título — peor, quedó en una columna de 30 px, una letra
   por línea. Arreglado poniendo el título solo en su renglón y el botón debajo.
3. **«Lo que no se pudo mirar» decía dos veces la misma frase.** Dos hallazgos que faltan por
   la misma razón daban dos líneas idénticas sin decir qué era lo que faltaba. Ahora va el
   nombre arriba —«Liquidity removals», «Concentration in a few wallets»— y la razón debajo.

De paso, con el emulador sin billetera la app dice «The wallet failed (NO_WALLET_FOUND).»
por la vía de ids de error, en inglés y sin castellano del servidor.

**Lo que esto NO cubre:** un teléfono de verdad, la firma con la billetera Seeker, la alerta
de WorkManager en segundo plano, y la app en castellano (el emulador está en inglés; las
frases en español las cubren los tests JVM, no una pantalla).

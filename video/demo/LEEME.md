# video/demo — cómo se vuelve a armar

El guion, los tiempos y la lista de tomas están en [`plan.md`](plan.md).
La dirección visual, en [`design.md`](design.md).

## Qué hay aquí

| | |
|---|---|
| `construir.mjs` | **genera `index.html`** a partir de las capturas. Es el único sitio donde se tocan los textos |
| `index.html` | generado. **No editarlo a mano**: el script lo pisa |
| `datos/captura-*.json` | respuestas crudas del proxy **con llave**. De ahí salen todas las cifras y la atribución |
| `datos/salida-*.txt` | una corrida local **sin llave**: es lo que el bloque G enseña. Ver abajo |
| `narracion/*.txt` | generados: un archivo por bloque |
| `narracion/audio/*.wav` | TTS de referencia, un clip por bloque (Kokoro, voz `bm_george`) |
| `narracion/narracion-completa.wav` | los ocho clips ya colocados en su segundo: 175,0 s exactos. Se arrastra a la línea de tiempo y cuadra |
| `narracion.md` | la narración legible, con el cálculo de si cabe en cada bloque |
| `motor.js`, `fonts/` | el motor de motionforge y las tipografías, empaquetadas |

## El día de la grabación, en este orden

**1. El proxy tiene que estar apuntando a la llave Analyst.** Comprobarlo antes de nada
(`curl.exe`, con `.exe`: en PowerShell `curl` a secas es `Invoke-WebRequest` y no entiende `-o`):

```powershell
curl.exe https://TU-PROXY/health
```

Si `atribucion.texto` dice GeckoTerminal, **todavía no es el momento de grabar**: eso quedaría
en el metraje y una toma no se re-renderiza. Con llave tiene que decir la línea de CoinGecko.

**2. El teléfono, en inglés, antes de abrir la app.** `Idioma.delSistema()` decide TODO el
texto: los rótulos, los hallazgos, la línea de «Watchlist signed: N pools» y los errores. Con
el teléfono en castellano se graban tres minutos de app en castellano con narración en inglés,
y eso no se arregla en el montaje.

**3. Grabar las 7 tomas** de `plan.md` §6. Anotar la dirección del pool que se abre en la toma 2.

**4. Capturar los datos, con el proxy en el mismo estado y en el mismo rato:**

```powershell
curl.exe "https://TU-PROXY/v1/lista?fuente=trending" -o datos/captura-lista.json
```

```powershell
curl.exe "https://TU-PROXY/v1/exit?pool=DIRECCION_DE_LA_TOMA_2&posicionUsd=2000" -o datos/captura-exit.json
```

**4b. Lo que NO se recaptura: `datos/salida-servidor.txt` y `datos/salida-curl.txt`.**
Son una corrida local sin llave, y así tiene que quedarse. El bloque G no enseña tu servidor
de Railway: enseña lo que le sale a un juez que clona el repo y escribe dos comandos. Por eso
la terminal dice `Analyst key: no (public data mode)` mientras la app del metraje va contra
el proxy con llave —no es una contradicción, es la prueba de que la llave no viaja en el APK,
que es justo lo que narra el bloque—.

Solo hay que rehacerlas si cambia lo que el proxy imprime. Entonces, desde `proxy/`, sin
`.env` y sin `POLLER_MINUTOS` (el panel está medido para cuatro líneas, no ocho):

```powershell
Start-Process node -ArgumentList "src/server.js" -NoNewWindow -RedirectStandardOutput "..\video\demo\datos\salida-servidor.txt"
```

`Start-Process` con `-RedirectStandardOutput` escribe los bytes del proceso tal cual. Un
`node src/server.js > archivo.txt` de PowerShell no: le mete un BOM. Después se mata el
servidor y se comprueba que el archivo tiene las cuatro líneas y ningún stack trace.

**5. Regenerar y comprobar:**

```powershell
node construir.mjs
```

```powershell
npm run check
```

```powershell
python $env:USERPROFILE\.claude\skills\motionforge\scripts\mf.py lectura index.html
```

Los dos últimos tienen que pasar. `construir.mjs` avisa si alguna línea de narración dejó de
caber en su bloque al cambiar las cifras.

**6. Renderizar:**

```powershell
npm run render
```

## Antes de publicar el video: una cosa que hoy es mentira

El cierre dice **"Installable APK in Releases"**. Ahora mismo el repo **no tiene ningún
release publicado**, así que esa línea es falsa hasta que lo crees. Y la entrega lo pide
aparte: *"An installable APK, linked from the README (a GitHub release works)"*.

El release tiene que llevar **el mismo APK con el que grabaste**, no uno recompilado después.

```powershell
gh release create v1.0 app/build/outputs/apk/release/app-release.apk --repo odiseo159-beep/la-salida --title "La Salida v1.0" --notes "APK firmado, el mismo de la demo."
```

## Lo que falta para que esto sea el video final

1. **Las tomas del teléfono.** Los bloques A, B, D y E tienen hoy un cartel a rayas que dice
   `PHONE CAPTURE`. Imposible de confundir con metraje, y ese es el punto: el plan prohíbe que
   algo se parezca a la app sin ser grabación de la app.
2. **La voz.** El TTS es la pista de tiempos y el respaldo. Si grabas la tuya, se reemplaza
   archivo por archivo; los bloques son independientes a propósito.
3. **El bloque G** (la terminal) está compuesto, no grabado. Si prefieres una captura real de
   pantalla, sustituye esa escena.

## Por qué las cifras no están escritas a mano

Porque la guía de atribución de CoinGecko prohíbe atribuirle datos que vinieron de otro
proveedor, y sin llave Analyst los datos salen del espejo público de GeckoTerminal. El único
que sabe por dónde salieron de verdad es el proxy. Por eso la línea de atribución se copia
textual de su respuesta y `construir.mjs` se niega a generar el video si la captura no la trae.

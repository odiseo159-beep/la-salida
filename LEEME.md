# KYWO — Know Your Way Out

Una app Android para Seeker que responde una sola pregunta sobre un token de Solana:
**¿puedo salir, y qué me cuesta salir?**

No es un rastreador de precios. El precio que ves en una pantalla supone que hay alguien
del otro lado dispuesto a comprarte. Cuando la liquidez se va, ese precio es ficción.
KYWO mide lo otro: si la puerta sigue abierta.

**Video de demostración (2:41):** https://youtu.be/FsVcGkg92AM

<p align="center">
  <img src="docs/capturas/1-lista.png" width="200" alt="La lista de pools en tendencia de Solana, cada fila ya leída y marcada por nivel">
  <img src="docs/capturas/2-detalle.png" width="200" alt="USELESS / SOL en alarma: los vendedores pasaron de 55,9 % a 66,7 %, con el costo de salir con $1.000">
  <img src="docs/capturas/3-watchlist-firmada.png" width="200" alt="Vigilando PENGUIN / SOL después de firmar la watchlist con la billetera">
  <img src="docs/capturas/4-aviso.png" width="200" alt="La notificación de Android: 2 pools que vigilas empeoraron">
</p>
<p align="center"><sub>La lista ya leída · un pool en alarma · la watchlist firmada · el aviso.
Grabado en el emulador de Android con la Fake Wallet de Solana, con datos en vivo del 15 de diciembre de 2026.</sub></p>

**Instalar:** descarga `app-release.apk` desde
[Releases](https://github.com/odiseo159-beep/la-salida/releases/latest) y ábrelo en un
teléfono Android (Seeker o cualquier Android 8+). Habla con el proxy que ya está en Railway.

> Construida para el track **Seeker Mobile Apps** del hackathon
> [Long Tail](https://superteam.fun/earn/hackathon/long-tail) (Coingecko API × Solana × Superteam),
> del 1 al 15 de diciembre de 2026.
> **Powered by CoinGecko API** — <https://www.coingecko.com/en/api/>

*This README also exists [in English](README.md), which is the one to run from —
los jueces leen en inglés.*

---

## Cómo se usa la API de CoinGecko

Los datos onchain de CoinGecko son el producto: cada hallazgo en el teléfono sale de ellos,
y nada en la app está inventado ni escrito a mano.

- **Qué pools.** La lista de inicio es `/onchain/networks/solana/trending_pools` (y
  `new_pools` para «Just created»); pegar la dirección de un token pasa por
  `/onchain/networks/solana/tokens/{address}/pools`.
- **La lectura de cada pool.** `/onchain/networks/solana/pools/multi/{addresses}` da
  reserva, volumen de 24 h y 6 h, compradores y vendedores únicos por ventana y la edad del
  pool, de a 30 pools por llamada.
- **Los dos endpoints Analyst.** `/onchain/networks/solana/pools/{pool}/liquidity_events`
  (¿retiraron liquidez, cuánto, y fue la misma billetera que la puso?) y
  `/onchain/networks/solana/tokens/{token}/top_holders` (cuánto tienen las 10 billeteras
  más grandes, sin contar los pools del propio token).
- **El aviso.** La revisión en segundo plano del teléfono llama al proxy, que lee esos
  mismos endpoints para los pools que vigilas y dice qué empeoró.

La llave nunca sale del servidor: la app solo habla con el proxy de [`proxy/`](proxy/),
que llama a `pro-api.coingecko.com` con `x-cg-pro-api-key`. Cada pantalla que muestra los
datos lleva la atribución que manda el proxy. Cada hallazgo nombra su endpoint y sus campos
([abajo](#qué-mide-y-de-dónde-sale-cada-número)), así que cualquier cifra se puede revisar.

## Cómo se usa Solana Mobile

- **Hecha desde el template oficial**, `npx solana-mobile@latest create`
  (`kotlin-compose-minimal`): una app nativa en Kotlin + Jetpack Compose, no una web envuelta.
- **Conectar con Seeker.** La billetera se conecta con **Seeker Connect**
  (`com.solanamobile:seeker-connect` 0.2.0), con Mobile Wallet Adapter debajo, en
  `solana:devnet`. Funciona con la billetera de Seeker y con la Fake Wallet de Solana en un
  emulador.
- **Firmar la watchlist.** Para recibir avisos, firmas un mensaje legible con los pools que
  vigilas. El servidor verifica la firma ed25519 contra tu llave pública antes de guardar
  nada. No mueve fondos ni aprueba nada, así que funciona con una billetera vacía.
- **Lo que solo hace un teléfono.** Firmar arranca una revisión de WorkManager cada 30
  minutos y una notificación local cuando un pool vigilado empeora; tocar la notificación
  abre la app.

### Hecha para Seeker: SKR y el Seeker Genesis Token

La billetera firma en devnet, pero la llave pública es la misma en todas las redes: el proxy
lee lo que la billetera tiene **en Solana mainnet**, donde viven SKR y el Genesis Token. Dos
llamadas RPC con `fetch`, sin dependencias: [`proxy/src/seeker.js`](proxy/src/seeker.js).

- **Tus SKR, leídos como cualquier salida.** Al conectar aparece una tarjeta *Seeker* con tu
  saldo de SKR, valorado con la API de CoinGecko por el pool más profundo de SKR.
  **«¿Puedo salir con mis SKR?»** pone en la pregunta lo que valen tus SKR y abre la lectura de
  salida del propio SKR, con los mismos hallazgos que cualquier pool.
- **Seeker verificado, como lo recomienda Solana Mobile.** Un Genesis Token es una mint de
  Token-2022 cuya extensión `tokenGroupMember` apunta al grupo
  `GT22s89nU4iWFkNXj1Bw6uYhJJWDRPpShHt4Bk8f99Te`. Al **firmar tu watchlist**, la firma prueba
  que controlas la billetera; el proxy revisa que tenga un Genesis Token y que **esa mint no
  haya verificado ya otra billetera**. Solo entonces la tarjeta dice *Seeker verificado*.
- **Sin inventar.** Con la Fake Wallet de Solana la billetera no tiene ninguno de los dos, y la
  tarjeta lo dice. Si mainnet no contesta, la watchlist se guarda igual y se dice por qué.
  `npm run verificar` cubre los cuatro casos sin red, con firmas ed25519 reales.

### Lista para la dApp Store

[`dapp-store/`](dapp-store/LISTING.md) tiene el kit de envío: ícono, banner, cinco capturas
9:16, los textos de la ficha dentro de los límites del portal, y la
[política de privacidad](docs/privacy.md) y los [términos](docs/terms.md). Lo que falta lo
tiene que hacer una persona —el KYC del publicador y una billetera de publicación con SOL— y
está listado ahí.

---

## Qué mide, y de dónde sale cada número

No hay un puntaje de 0 a 100. Un puntaje inventado esconde de dónde viene el número.
Lo que hay son hallazgos con nombre: cada uno trae su valor, el umbral con el que se
comparó y el endpoint y los campos exactos de los que salió, **en datos estructurados y
no en una frase**: la frase la escribe la app, en español o en inglés, y una fuente
escrita en español se vería en español también para quien lee en inglés. En la app, toca
una señal para ver su endpoint y sus campos. Los umbrales están en
[`proxy/src/exit.js`](proxy/src/exit.js) y se devuelven en `GET /health`, para que no haya
que adivinarlos.

| Hallazgo | Qué pregunta responde | Dato |
|---|---|---|
| `salida_vs_pool` | ¿Cuánto del pool entero es tu salida? | `reserve_in_usd` del pool |
| `salida_vs_volumen` | ¿Hay a quién venderle? Tu salida contra lo que el pool mueve de verdad. | `volume_usd.h24`, más `volume_usd.h6` cuando el ritmo reciente es menor y `pool_created_at` cuando el pool tiene menos de un día |
| `se_apago` | ¿El pool murió después del pump? | operaciones de 6 h contra el ritmo de 24 h |
| `presion_de_venta` | ¿Los que se mueven están vendiendo, y eso cambió hace poco? | compradores y vendedores **únicos** por ventana |
| `liquidez_retirada` | ¿Alguien retiró liquidez, cuánto y quién? | `liquidity_events` del pool |
| `mismo_que_puso_retiro` | ¿La billetera que puso la liquidez la sacó? | `tx_from_address` de los `add` contra los `remove` |
| `concentracion` | ¿Cuánto tienen las 10 billeteras más grandes? | `top_holders` del token |
| `edad_del_pool` | ¿Hay historia con la que comparar? | `pool_created_at` |
| `pool_inactivo` | ¿Hay alguien del otro lado? | participantes únicos en 24 h |

### Lo que KYWO **no** hace

- **No cotiza tu swap, y ninguna de las dos cifras pretende serlo.** Profundidad y demanda
  son dos preguntas, así que son dos hallazgos. `salida_vs_pool` mide tu salida contra la
  reserva: si cabe. Sobre pools de producto constante añade una estimación de impacto,
  marcada como estimación; en pools de liquidez concentrada (CLMM) no estima nada y lo
  dice, porque la reserva total no describe la profundidad al precio de hoy.
  `salida_vs_volumen` mide tu salida contra lo que el pool mueve de verdad en un día: si
  hay a quién venderle. Se contradicen en las dos direcciones, y para eso son dos. En un
  pool con $4.25M de reserva que movió $259k en el día, una salida de $50k es el 1.2 % de
  la reserva —"cabe"— y el 19 % del día.
  El día contra el que divide es el **menor** entre las últimas 24 horas y cuatro veces las
  últimas 6, para que un pool apagado no se escude en el volumen de ayer; cuando usa el
  ritmo reciente, el hallazgo lo dice en su propia frase. Por debajo de un día de vida el
  pool no tiene día: su `volume_usd.h24` es todo lo que lleva movido, así que cuando ese es
  el denominador la frase deja de decir "en un día" y dice "desde que abrió hace 3 horas".
  Un pool joven cuyo ritmo reciente es menor sí se mide contra un día proyectado, y ahí el
  titular conserva el día y lo que cambia es solo cómo se nombra la otra cifra: lo que el
  pool lleva movido desde que abrió. En los dos casos, por debajo de un día desaparece el
  "hay espacio": tres horas de datos no dan para tranquilizar a nadie, y `edad_del_pool`
  está diciendo justo eso en la ficha de al lado. El cociente no cambia con la edad, y es a
  propósito: el tope solo puede bajar el denominador, así que atarlo a la edad haría que el
  mismo pool diera `info` a las 20 horas y `atencion` a las 25 sin un dato nuevo, y dejaría
  a un pool parado dividiendo por un volumen que ya no existe. Las dos
  salvedades —la nota de impacto y el `supuesto` de que eres el único vendiendo— viajan en
  el JSON, no en la pantalla del teléfono. La cifra real sigue saliendo de cotizar el
  swap.
- **No ve retiros de liquidez en todos los DEX.** Los eventos de liquidez de Coingecko
  cubren, en Solana, **PumpSwap y Meteora DAMM v2**, con historia desde mayo de 2026.
  En cualquier otro DEX la app dice que no puede verlo, en vez de callarse.
- **No tiene historia de concentración.** `top_holders` devuelve solo el valor de hoy;
  no existe endpoint con su historia. Por eso el poller la fotografía (ver abajo).
  Hasta tener dos fotos no hay "salto de concentración" que mostrar.
- **No predice.** Ninguno de estos hallazgos dice qué va a pasar. Dicen qué pasó y qué
  tan grande es tu salida comparada con el pool.
- **No cotiza en soles.** Coingecko no lista `PEN` entre sus monedas de cotización.

---

## Cómo correrlo

### 1. El proxy

La llave de Coingecko vive **solo en el servidor**. Cualquier cosa empaquetada en un APK
se puede extraer, y una llave filtrada deja el proyecto fuera del hackathon, así que la
app nunca la ve.

Esto **no es un proxy genérico**: no reenvía rutas arbitrarias de Coingecko. Expone solo
las lecturas que la app necesita, ya calculadas, para que la llave no quede al frente de
una API abierta a quien encuentre la URL.

Cero dependencias. Solo hace falta **Node 22 o mayor**; no hay `npm install`.

```bash
git clone https://github.com/odiseo159-beep/la-salida && cd la-salida
cd proxy
cp .env.example .env     # opcional: pega tu llave Analyst en COINGECKO_API_KEY
node src/server.js       # http://localhost:8787
```

El conjunto semilla de pools viene en el repo (`proxy/data/semilla.json`), así que no
hace falta armarlo. `node src/semilla.js` no lo sobreescribe: rehacerlo cambiaría los
pools y dejaría huérfanas las fotos ya tomadas. La semilla está congelada para el poller;
la lista de entrada de la app es la viva, la de `/v1/lista`.

**Con llave** todas las lecturas van contra `pro-api.coingecko.com/api/v3/onchain/...`.
**Sin llave** el proxy cae al espejo público de GeckoTerminal, que sirve los mismos
endpoints con la misma forma de respuesta, para poder desarrollar; en ese modo no hay
eventos de liquidez ni concentración. `GET /health` dice en qué modo está, en
`llaveAnalyst` y `sinLlaveFalta`.

Rutas:

```
GET /health
GET /v1/lista?network=solana&fuente=trending|nuevos&size=<usd>
GET /v1/exit?network=solana&pool=<direccion>&size=<usd>
GET /v1/exit/token?network=solana&token=<direccion>&size=<usd>
GET /v1/vigilancia?network=solana&pools=<a,b,c>&size=<usd>
GET /v1/semilla
GET  /v1/watchlist/mensaje?direccion=<base58>&pools=<a,b,c>
POST /v1/watchlist              { direccion, pools, fecha, firma }
GET  /v1/watchlist?direccion=<base58>
```

`/v1/lista` es la pantalla de entrada de la app: qué mirar hoy, **con el nivel de cada
pool ya calculado**, de una sola llamada. Los pools en tendencia vienen con los mismos
atributos que `/pools/multi`, así que de esa misma respuesta sale la lista y la lectura de
cada fila.

`/v1/vigilancia` lee hasta 50 pools nombrados en una llamada; es lo que usa el trabajo en
segundo plano.

Con llave gasta además hasta 10 llamadas más —`EVENTOS_MAXIMOS_EN_LOTE`— en los **eventos
de liquidez**, para los pools de un DEX cubierto y empezando por los de peor nivel. Son
una llamada por pool y vale la pena pagarlas: sin ellas la alerta nunca podría decir
"retiraron liquidez", que es la evidencia más dura que tiene el producto —viene con el
hash de la transacción y con la billetera que retiró—. CoinGecko no publica en la
documentación el límite por plan (está en su página de precios), así que el tope es
conservador.

La concentración se queda fuera del lote siempre, y no por ahorrar llamadas: `top_holders`
no tiene historia, así que en una revisión periódica no puede decir "cambió", que es lo
único que justificaría despertar a alguien. Se pide al abrir el pool.

Nada se esconde: cada pool vuelve con un `faltantes` que dice qué no se miró y por qué
—`no_en_lote`, o `dex_no_cubierto` cuando lo sabemos sin preguntar—.

Pruébalo:

```bash
curl "http://localhost:8787/v1/lista?network=solana&fuente=trending&size=2000"
curl "http://localhost:8787/v1/exit/token?network=solana&token=<direccion>&size=5000"
```

### 2. El poller

Fotografía **solo lo que no tiene historia propia**: concentración y presión de venta.
Lo que sí tiene historia (eventos de liquidez, número de holders) se lee cuando hace
falta, no se guarda. Una línea JSON por pool y por corrida, en
`proxy/data/fotos.jsonl`, en JSONL a propósito: se abre y se lee sin instalar nada.

```bash
cd proxy
node src/poller.js
```

Trae todos los pools en **una sola llamada** (`/pools/multi/`), porque la API pública
corta con 429 a la décima llamada seguida. Fotografía la semilla *y* todos los pools que
alguien haya firmado que vigila: sin eso, los pools que de verdad le importan a alguien no
tendrían historia con la que comparar.

En producción el poller **vive dentro del proceso del servidor**: se enciende con
`POLLER_MINUTOS`. El valor de las fotos está en que no se interrumpan, y un proceso que
ya está despierto sirviendo la API es lo más simple que no se olvida de correr.

#### Desplegarlo en Railway

Desde la CLI, que sube lo que hay en disco:

```bash
cd proxy
railway init
railway up
```

O desde el panel, que construye desde GitHub y redespliega en cada push:
**New Project → Deploy from GitHub repo**, y en los ajustes del servicio poner
**Root Directory** en `proxy` — sin eso la construcción empieza en la raíz del
repo y se encuentra el proyecto de Android.

No despliegan lo mismo: `railway up` manda el directorio tal como está, y la vía
del panel construye el commit que esté en GitHub.

Variables a poner en el servicio:

| Variable | Valor | Para qué |
|---|---|---|
| `COINGECKO_API_KEY` | tu llave Analyst | sin ella no hay eventos de liquidez ni concentración |
| `DATOS_DIR` | `/data` | la ruta del volumen (ver abajo) |
| `POLLER_MINUTOS` | `30` | cada cuánto toma fotos; `0` lo apaga |
| `LIMITE_POR_MINUTO` | `60` | por defecto; es el freno por IP |
| `EVENTOS_MAXIMOS_EN_LOTE` | `10` | cuántos pools del lote pueden pedir sus eventos de liquidez; `0` lo apaga |

**Hace falta un volumen montado en `/data`.**

Desde la CLI:

```bash
railway volume add -m /data
```

Desde el panel: clic derecho en el lienzo del proyecto (o `Ctrl/⌘ K`) → **Volume**, elegir
el servicio, ruta de montaje `/data`.

El disco del contenedor se borra en cada
redespliegue, y las fotos solo sirven si se acumulan: sin volumen, cada despliegue
arranca la historia de cero. Si el volumen está vacío, el servidor copia la semilla del
repo al arrancar, así que los pools siguen siendo los mismos del repo y no unos nuevos.

`railway.json` trae el comando de arranque y el chequeo de salud en `/health`, pero Railway
lo dio por obsoleto y los servicios nuevos ya no pueden usarlo. En esos, poner a mano
**Settings → Deploy → Healthcheck Path** en `/health`; el arranque sale de `npm start`.

El proxy queda público, así que tiene un **límite de 60 peticiones por minuto por IP**
—es el que carga la llave— y `/health` queda fuera de ese límite para que el chequeo del
hosting no se bloquee.

Y ahora **se ve**. `/v1/exit` trae una `historia` al lado de los hallazgos: la serie que
anotó el poller, con el pool en vivo como último punto, y el cambio de la primera foto a
ahora en reserva, precio, volumen de 24 h, porcentaje de vendedores y concentración en las
10 mayores. El teléfono la dibuja debajo de los hallazgos y escribe la frase él, en su
idioma: el proxy manda números, nunca prosa, igual que en todo lo demás.

Esto es lo único de aquí que la API no puede contestar. Sobre un pool real de la semilla que
va en el repo, con cuatro días de diferencia: la reserva de **$4,25 M a $1.996**, el precio a
cero, los vendedores del 48 % al 72 %. Ningún endpoint te dice eso; existe porque alguien lo
anotó.

Al teléfono llegan 12 puntos como máximo, **repartidos por toda la historia** y no tomados
de la cola: con el poller cada 30 minutos, quedarse con los últimos 12 convertiría un
derrumbe de cuatro días en «las últimas 6 horas» y casi ningún pool tendría nada que contar.

Dos límites dichos de frente. `proxy/data/fotos.jsonl` está en el **.gitignore**, así que un
clon recién hecho no tiene historia de nada y cada pool lo dice, explicando cómo se empieza a
tener: estar en la semilla, o estar en una watchlist firmada. Y la serie de concentración
necesita llave Analyst: sin ella las fotos no llevan `top10Pct`, y esa fila falta en vez de
adivinarse.

### 3. La watchlist firmada

Marcar un pool para vigilarlo se registra en el proxy **solo si viene firmado por la
billetera que dice ser**. Eso es lo que hace que el registro valga algo: nadie puede
meter pools en la lista de otro, y cada línea del archivo carga la firma que la autoriza.

El mensaje lo arma el servidor y la app lo pide, en vez de escribirlo cada uno por su
lado: si difirieran en una coma, ninguna firma validaría y el error sería invisible. Va
en texto legible porque la billetera se lo muestra a la persona antes de firmar:

```
KYWO
Watch these pools:
BX46tros75c1U3yJTWMbiMA5PhxmC2W9wwycCPaJ89oR
CE61pBLfoeT5i2Kv498MHzhEPGwFNQ11ip3Zkkdx6Nfp
Wallet: B9DQwxk7W5aYWxJf3QLrGr3JePFJx5LcowRYE9vBxsuk
Date: 2026-12-05T01:15:06.919Z
```

El mensaje va en inglés aunque el teléfono esté en castellano: lo escribe el servidor, que
no sabe en qué idioma está el teléfono, y el idioma tendría que viajar en la petición y
también en la verificación para que las dos armaran la misma cadena. Hoy no lo hace.

**Es a propósito el paso de firma que no mueve fondos.** Funciona con la billetera vacía,
que es el caso de cualquiera que pruebe la app por primera vez, un juez incluido.

```
GET  /v1/watchlist/mensaje?direccion=<base58>&pools=<a,b,c>
POST /v1/watchlist           { direccion, pools, fecha, firma }
GET  /v1/watchlist?direccion=<base58>
```

La verificación es ed25519 contra la llave pública de Solana, sin dependencias: Node trae
ed25519 pero espera la llave en formato SPKI/DER, y Solana la da como 32 bytes crudos en
base58, así que el puente son los 12 bytes de cabecera DER de RFC 8410.

Una sutileza que vale saber si construyes sobre MWA: **`signMessages` no devuelve la
firma.** Devuelve el payload firmado, que es el mensaje con las firmas pegadas al final
—`mensaje || firma1 || firma2 …`, 64 bytes cada una—. Se puede leer en
`mobile-wallet-adapter-clientlib` 2.1.1: el camino `signMessagesDetached` reconstruye las
partes restando `64 × nDirecciones` al largo del payload. La app recorta los últimos 64
bytes; el servidor acepta además el payload entero, pero solo si su prefijo es exactamente
el mensaje que esperaba.

Cambiar los pools después de firmar da 400. La fecha vieja también, con un error distinto,
para que la app sepa que lo que toca es volver a firmar y no reintentar igual.

### 4. La alerta

Esto es el producto. Una app que te dice el estado de un pool cuando la abres te sirve si
ya sospechabas; la que te avisa sin que la abras te sirve cuando no sospechabas nada, que
es cuando se pierde el dinero.

Firmar la watchlist es lo que la enciende. Una tercera pestaña, **Vigilados**, muestra lo
que marcaste aunque deje de estar en tendencia, y el botón para vigilar está en la
pantalla de detalle, así que un pool al que llegaste pegando una dirección de token también se puede
vigilar.

A partir de ahí un `CoroutineWorker` le pregunta a `/v1/vigilancia` cada 30 minutos y lanza una **notificación local** —sin Firebase y sin
servidor de push, así que nadie tiene que registrar tu teléfono en ninguna parte—. El piso
que Android impone al trabajo periódico es de 15 minutos; se piden 30 porque con 15 el
sistema agrupa los despertares igual, así que pedir el mínimo solo gasta batería sin ganar
puntualidad.

**Lo que decide si avisa vive en el teléfono, no en el servidor.** El servidor no necesita
saber qué pools miras para que el aviso funcione, y guardarlo sería guardar el historial de
quién vigila qué. Tres casos avisan, y solo tres: la primera revisión si ya hay algo, que
suba de nivel, y que aparezca un hallazgo que no estaba. Un pool que **mejora** no avisa,
y lo mismo repetido tampoco: una notificación que llega cada media hora diciendo lo mismo
se deja de leer a la tercera vez.

Si una notificación no se puede entregar —en Android 13 o más el permiso puede no estar
concedido todavía, y firmar dispara una revisión al instante— no se da nada por visto, así
que la revisión siguiente lo vuelve a contar en vez de tragárselo.

La notificación dice *qué* pasó ("retiraron liquidez"), no que algo pasó: una que dice
"revisa tus pools" obliga a abrir la app para saber si valía la pena. Al tocarla se abre
ese pool.

Hay un botón **"Revisar ahora"** que pasa por el mismo WorkManager, a propósito: si
tomara otro camino podría funcionar en la demo y no funcionar la alerta de verdad.

### 5. Las pruebas

El proxy manda `id`, `nivel`, `valor` y `datos` —los números crudos—; la frase la arma
la app, en español o en inglés. Eso deja una grieta: si el proxy manda `netoUsd` y la app
lee `neto`, nada falla, solo sale un guion en la pantalla. Es la clase de error que llega
hasta el juez.

Así que se verifica, sin red y sin llave, con pools sintéticos armados para disparar
**todos** los hallazgos, incluidos los que dependen del plan Analyst:

```bash
cd proxy
npm run verificar               # contratos de claves, errores e historia + firmas (sin red y sin llave)
npm run verificar-contrato      # el proxy contra lo que lee la app (con el servidor arriba)
cd .. && ./gradlew :app:testDebugUnitTest   # cuándo avisa la alerta, y cuándo se calla
```

**El contrato de claves** compara las que emite cada hallazgo contra las que
[`Textos.kt`](app/src/main/java/com/la_salida/ui/Textos.kt) lee, en los dos sentidos, con
pools sintéticos que disparan los diez hallazgos.

La misma suite le pasa ventanas con campos sueltos —`buyers` sin `sellers`, solo
`unique_traders`, o sin `transactions`—, porque la lectura misma trata esos campos como
opcionales (`Number(x ?? 0)`) y elige la ventana aunque falte uno. Una frase que formatee
directo ese campo revienta, y la lista arma una lectura por pool sin `try` alrededor de
cada una: un solo throw devuelve 502 para los veinte.

**La verificación de firmas** genera un par ed25519 de verdad, firma, y comprueba que el
servidor acepta lo bueno **y rechaza lo malo**: mensaje alterado, otra billetera, firma de
otra llave, basura, dirección que no mide 32 bytes, fechas vieja y del futuro, y un
payload de MWA pegado a otro texto. 17 comprobaciones, 9 de ellas rechazos. Una
verificación que solo se ha visto decir "sí" no sirve de nada.

**El contrato de errores.** Cuando algo falla, el proxy manda un id y la frase la escribe
la app: el mismo trato que los hallazgos, y por el mismo motivo —el servidor no sabe en qué
idioma está el teléfono—. Los ids que el proxy puede devolver están declarados en
[`proxy/src/errores.js`](proxy/src/errores.js) y se comparan, en las dos direcciones, con
los que [`Textos.kt`](app/src/main/java/com/la_salida/ui/Textos.kt) sabe decir. Un id sin
frase propia cae en la genérica a propósito; una frase escrita para un id que el proxy ya no
manda es código muerto que parece cobertura, y falla.

**La prueba de contrato** (39 comprobaciones) habla con el servidor y con la API de
verdad, y comprueba que cada campo que la app parsea esté ahí. Existe porque la app parsea
JSON a mano con `org.json`, y ahí un campo renombrado no rompe la compilación: devuelve
null y la pantalla se queda en blanco, con el teléfono en la mano. Cuatro de sus
comprobaciones son de las que no se escriben solas: que la lista no salga toda en el mismo
nivel, que ninguna cadena de `fuente` traiga prosa en castellano, y que un 404 y un 400
vuelvan cada uno con su id de error —el camino que solo se recorre cuando algo ya salió
mal—.

**Las pruebas JVM** (55) cubren la decisión de avisar y el texto que sale en pantalla, incluidas las frases de la historia y el único caso que los contratos de claves no pueden ver: un booleano o una clave que llega como texto.
Cinco comprueban que **no** avisa. Ocho cubren lo que se ve cuando algo falla: que cada id
de error tenga frase en los dos idiomas, que la inglesa no traiga castellano, que ninguna
frase sea idéntica en los dos idiomas, y que un id que nadie escribió se enseñe tal cual en
vez de tragárselo. Es lo único que se puede
verificar sin teléfono en la mano, así que se verifica.

Todas devuelven código 1 si algo falla.

### 6. La app Android

Proyecto nativo de Android, hecho desde el template oficial
`npx solana-mobile@latest create` (`kotlin-compose-minimal`): Kotlin, Jetpack Compose y
Seeker Connect, con Mobile Wallet Adapter debajo.

```bash
export JAVA_HOME="/ruta/al/jdk21"      # el JBR de Android Studio sirve
export ANDROID_HOME="/ruta/al/Android/Sdk"
./gradlew assembleRelease
# app/build/outputs/apk/release/app-release.apk  — 1,5 MB firmado, 1,4 MB con la de debug
```

`ANDROID_HOME` hace falta porque `local.properties` es de cada máquina y no va al repo:
abrir el proyecto en Android Studio lo escribe solo, compilar desde la consola no.
Comprobado desde un clon limpio de este repo: el proxy arranca sin `npm install` y el APK
sale firmado con la llave de debug.

La firma de release busca un keystore, en este orden: la variable de entorno
`LA_SALIDA_KEYSTORE_PROPERTIES`, o un `keystore.properties` en la raíz. Si no hay
ninguno, firma con la llave de debug, para que un clon limpio igual produzca un APK
instalable. El keystore nunca está en el repo.

---

## Lo construido para este hackathon

Repo nuevo, creado el 4 de diciembre de 2026. El primer commit es el template oficial sin
tocar, para que se vea exactamente qué es del template y qué es de diciembre:

- `proxy/` completo: cliente de datos, reglas de salida, servidor, poller, la vigilancia
  en lote y la lista viva, la watchlist firmada, y las tres herramientas de prueba.
- En la app: la capa de red contra el proxy, los modelos, el armado bilingüe de los
  textos, la pantalla de la lectura de salida, la lista viva, la búsqueda por token, la
  watchlist firmada, la alerta en segundo plano con su notificación, la firma de release,
  el permiso de red y el manejo del keystore.

### A dónde apunta la app

`http://10.0.2.2:8787` por defecto, que es el host visto desde el emulador. Para otro
destino:

```bash
./gradlew assembleRelease -PlaSalidaProxyUrl=https://mi-proxy.example
```

**Para probar el APK de release contra un proxy local por USB** —que es la única forma de
ejercitar R8 y la firma de verdad en un teléfono de verdad—:

```bash
adb reverse tcp:8787 tcp:8787
./gradlew assembleRelease -PlaSalidaProxyUrl=http://localhost:8787
adb install -r app/build/outputs/apk/release/app-release.apk
```

El release solo permite HTTP sin cifrar hacia `10.0.2.2`, `localhost` y `127.0.0.1`; a
cualquier otro host exige HTTPS, y `adb reverse` es lo que hace que `localhost` sea la
respuesta correcta. El build de debug sí permite HTTP a cualquier host, con un
`res/xml/network_security_config.xml` propio de debug. (Nota para quien copie esto: en
cuanto hay un network security config, su `cleartextTrafficPermitted` manda y
`android:usesCleartextTraffic` del manifiesto se ignora por completo.)

WorkManager aporta `WAKE_LOCK`, `ACCESS_NETWORK_STATE`, `RECEIVE_BOOT_COMPLETED` y
`FOREGROUND_SERVICE` al manifiesto fusionado; los permisos que declara la app son
`INTERNET` y `POST_NOTIFICATIONS`.

## Atribución

Datos de mercado y on-chain de **CoinGecko**. La app muestra la atribución pegada a los
datos en cada pantalla que los muestra, y la cadena la manda el proxy: con llave los datos
vienen por la API de CoinGecko, sin llave por la API pública de GeckoTerminal, y atribuir
los datos al equivocado de los dos es justo lo que prohíbe su
[guía de atribución](https://brand.coingecko.com/resources/attribution-guide).

## Licencia

MIT.

Archivo y JetBrains Mono, que van dentro de la app, tienen licencia SIL Open Font License 1.1.

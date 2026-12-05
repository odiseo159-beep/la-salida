# La Salida

Una app Android para Seeker que responde una sola pregunta sobre un token de Solana:
**¿puedo salir, y qué me cuesta salir?**

No es un rastreador de precios. El precio que ves en una pantalla supone que hay alguien
del otro lado dispuesto a comprarte. Cuando la liquidez se va, ese precio es ficción.
La Salida mide lo otro: si la puerta sigue abierta.

> Construida para el track **Seeker Mobile Apps** del hackathon
> [Long Tail](https://superteam.fun/earn/hackathon/long-tail) (Coingecko API × Solana × Superteam),
> del 1 al 15 de diciembre de 2026.
> Datos de mercado por **[Coingecko API](https://www.coingecko.com/en/api)**.

---

## Qué mide, y de dónde sale cada número

No hay un puntaje de 0 a 100. Un puntaje inventado esconde de dónde viene el número.
Lo que hay son hallazgos con nombre: cada uno trae su valor, el umbral con el que se
comparó y el endpoint del que salió. Los umbrales están en
[`proxy/src/exit.js`](proxy/src/exit.js) y se devuelven en `GET /health`, para que no haya
que adivinarlos.

| Hallazgo | Qué pregunta responde | Dato |
|---|---|---|
| `salida_vs_pool` | ¿Cuánto del pool entero es tu salida? | `reserve_in_usd` del pool |
| `se_apago` | ¿El pool murió después del pump? | operaciones de 6 h contra el ritmo de 24 h |
| `presion_de_venta` | ¿Los que se mueven están vendiendo, y eso cambió hace poco? | compradores y vendedores **únicos** por ventana |
| `liquidez_retirada` | ¿Alguien retiró liquidez, cuánto y quién? | `liquidity_events` del pool |
| `mismo_que_puso_retiro` | ¿La billetera que puso la liquidez la sacó? | `tx_from_address` de los `add` contra los `remove` |
| `concentracion` | ¿Cuánto tienen las 10 billeteras más grandes? | `top_holders` del token |
| `edad_del_pool` | ¿Hay historia con la que comparar? | `pool_created_at` |
| `pool_inactivo` | ¿Hay alguien del otro lado? | participantes únicos en 24 h |

### Lo que La Salida **no** hace

- **No cotiza tu swap.** `salida_vs_pool` dice qué porcentaje del pool es tu salida.
  Sobre pools de producto constante añade una estimación de impacto, marcada como
  estimación. En pools de liquidez concentrada (CLMM) no estima nada y lo dice: la
  reserva total no describe la profundidad al precio de hoy. La cifra real sale de
  cotizar el swap.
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
cd proxy
cp .env.example .env     # opcional: pega tu llave Analyst en COINGECKO_API_KEY
node src/server.js       # http://localhost:8787
```

El conjunto semilla de pools viene en el repo (`proxy/data/semilla.json`), así que no
hace falta armarlo. `node src/semilla.js` no lo sobreescribe: rehacerlo cambiaría los
pools y dejaría huérfanas las fotos ya tomadas.

**Con llave** todas las lecturas van contra `pro-api.coingecko.com/api/v3/onchain/...`.
**Sin llave** el proxy cae al espejo público de GeckoTerminal, que sirve los mismos
endpoints con la misma forma de respuesta, para poder desarrollar; en ese modo no hay
eventos de liquidez ni concentración. `GET /health` dice en qué modo está, en
`llaveAnalyst` y `sinLlaveFalta`.

Rutas:

```
GET /health
GET /v1/semilla
GET /v1/exit?network=solana&pool=<direccion>&size=<usd>
GET /v1/exit/token?network=solana&token=<direccion>&size=<usd>
```

Pruébalo:

```bash
curl "http://localhost:8787/v1/semilla"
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
corta con 429 a la décima llamada seguida.

En producción el poller **vive dentro del proceso del servidor**: se enciende con
`POLLER_MINUTOS`. El valor de las fotos está en que no se interrumpan, y un proceso que
ya está despierto sirviendo la API es lo más simple que no se olvida de correr.

#### Desplegarlo en Railway

```bash
cd proxy
railway init          # o conecta el repo desde el panel
railway up
```

Variables a poner en el servicio:

| Variable | Valor | Para qué |
|---|---|---|
| `COINGECKO_API_KEY` | tu llave Analyst | sin ella no hay eventos de liquidez ni concentración |
| `DATOS_DIR` | `/data` | la ruta del volumen (ver abajo) |
| `POLLER_MINUTOS` | `30` | cada cuánto toma fotos; `0` lo apaga |
| `LIMITE_POR_MINUTO` | `60` | por defecto; es el freno por IP |

**Hace falta un volumen montado en `/data`.** El disco del contenedor se borra en cada
redespliegue, y las fotos solo sirven si se acumulan: sin volumen, cada despliegue
arranca la historia de cero. Si el volumen está vacío, el servidor copia la semilla del
repo al arrancar, así que los pools siguen siendo los mismos del repo y no unos nuevos.

`railway.json` ya trae el comando de arranque y el chequeo de salud en `/health`.

El proxy queda público, así que tiene un **límite de 60 peticiones por minuto por IP**
—es el que carga la llave— y `/health` queda fuera de ese límite para que el chequeo del
hosting no se bloquee.

### 3. La watchlist firmada

Marcar un pool para vigilarlo se registra en el proxy **solo si viene firmado por la
billetera que dice ser**. Eso es lo que hace que el registro valga algo: nadie puede
meter pools en la lista de otro, y cada línea del archivo carga la firma que la autoriza.

El mensaje lo arma el servidor y la app lo pide, en vez de escribirlo cada uno por su
lado: si difirieran en una coma, ninguna firma validaría y el error sería invisible. Va
en texto legible porque la billetera se lo muestra a la persona antes de firmar:

```
La Salida
Vigilar estos pools:
BX46tros75c1U3yJTWMbiMA5PhxmC2W9wwycCPaJ89oR
CE61pBLfoeT5i2Kv498MHzhEPGwFNQ11ip3Zkkdx6Nfp
Billetera: B9DQwxk7W5aYWxJf3QLrGr3JePFJx5LcowRYE9vBxsuk
Fecha: 2026-12-05T01:15:06.919Z
```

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

Cambiar los pools después de firmar da 400. La fecha vieja también, con un error distinto,
para que la app sepa que lo que toca es volver a firmar y no reintentar igual.

### 4. Las pruebas: el contrato de claves y la verificación de firmas

El proxy manda `id`, `nivel`, `valor` y `datos` —los números crudos—; la frase la arma
la app, en español o en inglés. Eso deja una grieta: si el proxy manda `netoUsd` y la app
lee `neto`, nada falla, solo sale un guion en la pantalla. Es la clase de error que llega
hasta el juez.

Así que se verifica, sin red y sin llave, con pools sintéticos armados para disparar
**todos** los hallazgos, incluidos los que dependen del plan Analyst:

```bash
cd proxy
npm run verificar
```

**El contrato de claves** compara las que emite cada hallazgo contra las que
[`Textos.kt`](app/src/main/java/com/la_salida/ui/Textos.kt) lee, en los dos sentidos, con
pools sintéticos que disparan los nueve hallazgos.

**La verificación de firmas** genera un par ed25519 de verdad, firma, y comprueba que el
servidor acepta lo bueno **y rechaza lo malo**: mensaje alterado, otra billetera, firma de
otra llave, basura, dirección que no mide 32 bytes, y fechas vieja y del futuro. Una
verificación que solo se ha visto decir "sí" no sirve de nada.

Las dos corren sin red y sin llave, y devuelven código 1 si algo falla.

### 5. La app Android

Proyecto nativo de Android, hecho desde el template oficial
`npx solana-mobile@latest create` (`kotlin-compose-minimal`): Kotlin, Jetpack Compose y
Seeker Connect, con Mobile Wallet Adapter debajo.

```bash
export JAVA_HOME="/ruta/al/jdk21"      # el JBR de Android Studio sirve
./gradlew assembleRelease
# app/build/outputs/apk/release/app-release.apk
```

La firma de release busca un keystore, en este orden: la variable de entorno
`LA_SALIDA_KEYSTORE_PROPERTIES`, o un `keystore.properties` en la raíz. Si no hay
ninguno, firma con la llave de debug, para que un clon limpio igual produzca un APK
instalable. El keystore nunca está en el repo.

---

## Lo construido para este hackathon

Repo nuevo, creado el 4 de diciembre de 2026. El primer commit es el template oficial sin
tocar, para que se vea exactamente qué es del template y qué es de diciembre:

- `proxy/` completo: cliente de datos, reglas de salida, servidor, poller y la prueba del
  contrato de claves.
- En la app: la capa de red contra el proxy, los modelos, el armado bilingüe de los
  textos, la pantalla de la lectura de salida, la firma de release, el permiso de red y
  el manejo del keystore.

### A dónde apunta la app

`http://10.0.2.2:8787` por defecto, que es el host visto desde el emulador. Para otro
destino:

```bash
./gradlew assembleRelease -PlaSalidaProxyUrl=https://mi-proxy.example
```

El release solo permite HTTP sin cifrar hacia `10.0.2.2`, `localhost` y `127.0.0.1`; a
cualquier otro host exige HTTPS. El build de debug sí permite HTTP a cualquier host,
porque un teléfono conectado por USB apunta a la IP del proxy en la red local.

## Licencia

MIT.

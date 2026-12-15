# KYWO — Know Your Way Out

An Android app for Seeker that answers one question about a Solana token:
**can I get out, and what does leaving cost me?**

It is not a price tracker. The price on your screen assumes somebody on the other side is
willing to buy from you. When liquidity leaves, that price is fiction. KYWO measures
the other thing: whether the door is still open.

**Demo video (2:41):** https://youtu.be/FsVcGkg92AM

<p align="center">
  <img src="docs/capturas/1-lista.png" width="200" alt="The list of trending Solana pools, each row already read and flagged by level">
  <img src="docs/capturas/2-detalle.png" width="200" alt="USELESS / SOL at alarm: sellers went from 55.9% to 66.7%, with the cost of a $1,000 exit">
  <img src="docs/capturas/3-watchlist-firmada.png" width="200" alt="Watching PENGUIN / SOL after signing the watchlist with the wallet">
  <img src="docs/capturas/4-aviso.png" width="200" alt="The Android notification: 2 pools you watch got worse">
</p>
<p align="center"><sub>The list, already read · a pool at alarm · the signed watchlist · the alert.
Recorded in the Android emulator with Solana's Fake Wallet, on live data from 15 December 2026.</sub></p>

**Install:** download `app-release.apk` from
[Releases](https://github.com/odiseo159-beep/la-salida/releases/latest) and open it on an
Android phone (Seeker or any Android 8+). It talks to the proxy already deployed on Railway.

> Built for the **Seeker Mobile Apps** track of the
> [Long Tail](https://superteam.fun/earn/hackathon/long-tail) hackathon
> (CoinGecko API × Solana × Superteam), 1–15 December 2026.
>
> **Powered by CoinGecko API** — <https://www.coingecko.com/en/api/>

*Este README también existe [en español](LEEME.md). The English one is the one to run from.*

---

## The 60-second version

```bash
git clone https://github.com/odiseo159-beep/la-salida && cd la-salida

# 1. the proxy (Node 22+, zero dependencies, no npm install)
cd proxy && node src/server.js          # http://localhost:8787

# 2. does it work?
curl "http://localhost:8787/v1/lista?network=solana&fuente=trending&size=2000"

# 3. the APK
export JAVA_HOME="/path/to/jdk21"       # Android Studio's JBR works
export ANDROID_HOME="/path/to/Android/Sdk"
./gradlew assembleRelease               # app/build/outputs/apk/release/app-release.apk
```

`ANDROID_HOME` is needed because `local.properties` is machine-specific and not in the
repo — opening the project in Android Studio writes it for you, building from a terminal
does not. Verified from a clean clone of this repo: the proxy runs with no `npm install`,
and the APK comes out at about 2 MB, signed with the Android debug key (see
[release signing](#the-android-app) for why).

Without a CoinGecko key the proxy falls back to GeckoTerminal's public API and everything
still runs, minus two findings. `GET /health` tells you which mode you are in.

---

## How Coingecko API is used

CoinGecko's onchain data is the product: every finding on the phone is computed from it,
and nothing in the app is made up or hard-coded.

- **Which pools.** The home list is `/onchain/networks/solana/trending_pools` (plus
  `new_pools` for "Just created"); pasting a token address goes through
  `/onchain/networks/solana/tokens/{address}/pools`.
- **Reading each pool.** `/onchain/networks/solana/pools/multi/{addresses}` gives reserve,
  24 h and 6 h volume, unique buyers and sellers per window and the pool's age, for up to
  30 pools in one call.
- **The two Analyst endpoints.** `/onchain/networks/solana/pools/{pool}/liquidity_events`
  (was liquidity pulled, how much, and by the same wallet that added it?) and
  `/onchain/networks/solana/tokens/{token}/top_holders` (how much the 10 largest wallets
  hold, with the token's own pools taken out).
- **The alert.** The background check on the phone calls the proxy, which reads the same
  endpoints for the pools you watch and says what got worse.

The key never leaves the server: the app only talks to the proxy in [`proxy/`](proxy/),
which calls `pro-api.coingecko.com` with `x-cg-pro-api-key`. Every screen that shows the
data carries the attribution the proxy sends. Each finding names its endpoint and fields
([below](#what-it-measures-and-where-every-number-comes-from)), so any number can be checked.

## How Solana Mobile is used

- **Built from the official template**, `npx solana-mobile@latest create`
  (`kotlin-compose-minimal`): a native Kotlin + Jetpack Compose app, not a wrapped web app.
- **Connect with Seeker.** The wallet connects through **Seeker Connect**
  (`com.solanamobile:seeker-connect` 0.2.0), with Mobile Wallet Adapter underneath, on
  `solana:devnet`. It works with the Seeker wallet and with Solana's Fake Wallet in an
  emulator.
- **Sign the watchlist.** To be alerted, you sign a human-readable message listing the
  pools you watch. The server verifies the ed25519 signature against your public key before
  it records anything ([details](#3-the-signed-watchlist)). It moves no funds and approves
  nothing, so it works with an empty wallet.
- **What only a phone does.** Signing starts a WorkManager check every 30 minutes and a
  local notification when a watched pool gets worse; tapping the notification opens the app.

### Built for Seeker: SKR and the Seeker Genesis Token

The wallet signs on devnet, but a public key is the same on every cluster, so the proxy reads
what the wallet holds **on Solana mainnet**, where SKR and the Genesis Token live. Two RPC
calls with `fetch`, no dependencies: [`proxy/src/seeker.js`](proxy/src/seeker.js).

- **Your SKR, read like any exit.** Connecting shows a *Seeker* card with your SKR balance
  (`getTokenAccountsByOwner` for mint `SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3`), valued
  with the CoinGecko API through SKR's deepest pool. **"Can I get out with my SKR?"** sets the
  question's amount to what your SKR are worth and opens SKR's own exit reading — the same
  findings as any pool (on 15 December: the 10 largest wallets held 61.7% of SKR).
- **Seeker verified, the way Solana Mobile recommends.** A Seeker Genesis Token is a
  Token-2022 mint whose `tokenGroupMember` extension points to the group
  `GT22s89nU4iWFkNXj1Bw6uYhJJWDRPpShHt4Bk8f99Te`; joining that group needs the group
  authority's signature, so membership is the proof (the same check as
  `@solana-mobile/skr-genesis-token`). When you **sign your watchlist**, the signature proves
  you control the wallet, and the proxy then checks it holds a Genesis Token and that **the
  same mint has not already verified another wallet**. Only then is the row marked
  `genesis`, and the card says *Seeker verified*.
- **Honest by default.** With Solana's Fake Wallet the wallet holds neither, and the card
  says so ("No Seeker Genesis Token in this wallet", "No SKR in this wallet") instead of
  pretending. If mainnet does not answer, the watchlist is still saved and the reason is
  returned (`mainnet_no_responde`). `npm run verificar` covers all four cases offline with
  real ed25519 signatures ([`tools/verificar-seeker.mjs`](proxy/tools/verificar-seeker.mjs)).

```bash
curl "https://la-salida-production.up.railway.app/v1/billetera?direccion=<your public key>"
```

### Ready for the dApp Store

[`dapp-store/`](dapp-store/LISTING.md) holds the submission kit: icon, banner, five 9:16
screenshots, the listing texts within the portal's limits, and the
[privacy policy](docs/privacy.md) and [terms](docs/terms.md) the portal links to. What is left
needs a person — publisher KYC and a publishing wallet with SOL — and is listed there.

---

## What it measures, and where every number comes from

**There is no 0–100 score.** A made-up score hides where the number came from. What there
is instead are named findings: each one carries its value, the threshold it was compared
against, and the exact endpoint and field it came from — in the app, tap a signal to see
them. The app draws each scale with the thresholds the proxy sent. They live in
[`proxy/src/exit.js`](proxy/src/exit.js) and are returned by `GET /health`, so you never
have to guess them.

| Finding | The question it answers | Data |
|---|---|---|
| `salida_vs_pool` | How much of the whole pool is your exit? | `reserve_in_usd` |
| `salida_vs_volumen` | Is there anybody to sell to? Your exit against what the pool actually trades. | `volume_usd.h24`, plus `volume_usd.h6` when the recent pace is slower and `pool_created_at` when the pool is under a day old |
| `se_apago` | Did the pool die after the pump? | 6 h trades against the 24 h pace |
| `presion_de_venta` | Are the people moving selling, and did that change recently? | **unique** buyers and sellers per window |
| `liquidez_retirada` | Did somebody pull liquidity, how much, and who? | `liquidity_events` |
| `mismo_que_puso_retiro` | Did the wallet that added the liquidity take it out in the last 24 h, and not put it back? | `tx_from_address` of `add` vs `remove` |
| `concentracion` | How much do the 10 largest wallets hold, **not counting the pools themselves**? | `top_holders`, minus the token's pools |
| `edad_del_pool` | Is there any history to compare against? | `pool_created_at` |
| `pool_inactivo` | Is anybody on the other side? | unique traders in 24 h |

Every finding ships its source **as structured data**, not prose:

```json
{
  "id": "se_apago",
  "level": "alarma",
  "datos": { "operaciones24": 12400, "operaciones6": 31, "esperadas6": 3100, "ritmo": 0.01 },
  "fuente": {
    "endpoint": "/networks/{network}/pools/multi/{addresses}",
    "campos": ["transactions.h6.buys", "transactions.h6.sells",
               "transactions.h24.buys", "transactions.h24.sells"]
  }
}
```

The app writes the sentence; the server sends ids and numbers. That is what lets the app
speak Spanish or English without touching the server — needed when the product is for
Latin America and the people judging it read English. It also means you can take that
`fuente` string, go to the endpoint, and check the number yourself.

### What KYWO does **not** do

- **It does not quote your swap, and neither number pretends to be a quote.** Depth and
  demand are two questions, so they are two findings. `salida_vs_pool` measures your exit
  against the reserve: whether it fits. On constant-product pools it adds an impact
  estimate, labelled as an estimate; on concentrated-liquidity pools (CLMM) it estimates
  nothing and says so, because total reserve does not describe depth at today's price.
  `salida_vs_volumen` measures your exit against what the pool actually trades in a day:
  whether there is anybody to sell to. They disagree in both directions, and that is why
  there are two. A pool holding $4.25M that traded $259k in a day makes a $50k exit 1.2%
  of the reserve — "it fits" — and 19% of the day.
  The day it divides by is the **lower** of the last 24 hours and four times the last 6,
  so a pool that went quiet cannot hide behind yesterday's volume; when the recent pace is
  the one used, the finding says so in its own sentence. Under a day old the pool has no
  day at all — its `volume_usd.h24` is everything it has ever traded — so when that is the
  denominator the sentence stops saying "a day" and says "since it opened 3 hours ago"
  instead. A young pool whose recent pace is slower is still measured against a projected
  day, so there the headline keeps the day wording and only the second figure is named as
  what the pool has traded since it opened. Either way the reassuring "there is room" is
  gone below a day: three hours of data is not grounds for comfort, and `edad_del_pool` is
  saying as much in the card beside it. The ratio itself is unchanged at
  every age, deliberately: the cap can only lower the denominator, so tying it to the
  pool's age would make the same pool read `info` at 20 hours and `atencion` at 25 with no
  new data, and would let a stopped pool divide by volume that is gone. Both caveats — the impact note and the `supuesto` that you are the only one
  selling — travel in the JSON response, not on the phone screen. The real figure still
  comes from quoting the swap.
- **It cannot see liquidity removals on every DEX.** CoinGecko's liquidity events cover,
  on Solana, **PumpSwap and Meteora DAMM v2**, with history from May 2026. On any other
  DEX the app says it cannot see it rather than going quiet. (As it happens, all 20 trending
  Solana pools were on PumpSwap when this was written, on 5 December 2026.)
- **There is no concentration history.** `top_holders` returns today's value only; no
  endpoint serves its history. That is why the poller photographs it (below). Until there
  are two photos there is no "concentration jumped" to show.
- **It does not predict.** None of these findings say what will happen. They say what
  happened, and how big your exit is next to the pool.
- **It does not price in Peruvian soles.** CoinGecko does not list `PEN` among its quote
  currencies.

---

## How to run it

### 1. The proxy

**The CoinGecko key lives on the server only.** Anything packaged into an APK can be
extracted, and a leaked key takes the entry out of the running, so the app never sees it.

This is **not a generic proxy**: it does not forward arbitrary CoinGecko routes. It
exposes only the readings the app needs, already computed, so the key is not sitting
behind an open API for whoever finds the URL.

Zero dependencies. **Node 22 or newer**; there is no `npm install`.

```bash
cd proxy
cp .env.example .env     # optional: paste your Analyst key into COINGECKO_API_KEY
node src/server.js       # http://localhost:8787
```

**With a key** every read goes to `pro-api.coingecko.com/api/v3/onchain/...`.
**Without a key** the proxy falls back to GeckoTerminal's public mirror, which serves the
same endpoints with the same response shape, so you can develop; in that mode there are
no liquidity events and no concentration. `GET /health` reports which mode it is in, in
`llaveAnalyst` and `sinLlaveFalta`, and returns the attribution string the app displays.

Routes:

```
GET /health
GET /v1/lista?network=solana&fuente=trending|nuevos&size=<usd>
GET /v1/exit?network=solana&pool=<address>&size=<usd>
GET /v1/exit/token?network=solana&token=<address>&size=<usd>
GET /v1/vigilancia?network=solana&pools=<a,b,c>&size=<usd>
GET /v1/semilla
GET  /v1/watchlist/mensaje?direccion=<base58>&pools=<a,b,c>
POST /v1/watchlist              { direccion, pools, fecha, firma }
GET  /v1/watchlist?direccion=<base58>
GET  /v1/billetera?direccion=<base58>   SKR balance and Seeker Genesis Token, on mainnet
```

Try it:

```bash
curl "http://localhost:8787/v1/lista?network=solana&fuente=trending&size=2000"
curl "http://localhost:8787/v1/exit/token?network=solana&token=<address>&size=5000"
```

`/v1/lista` is the app's entry screen: what is worth looking at today, **with each pool's
level already computed**, out of a single API call. Trending pools come back carrying the
same attributes as `/pools/multi` — reserve, transactions, creation date — so one request
yields both the list and the reading for every row.

`/v1/vigilancia` reads up to 50 named pools in one call. That is what the background job
uses.

With a key it then spends up to 10 more calls — `EVENTOS_MAXIMOS_EN_LOTE` — on
**liquidity events**, for pools on a covered DEX, worst level first. Those calls are one
per pool and they are worth paying for: without them the alert could never say "liquidity
was pulled", which is the hardest evidence the product has — it arrives with the
transaction hash and the wallet that pulled it. CoinGecko does not publish the per-plan
rate limit in the docs (it is on the pricing page), so the cap is conservative.

**Concentration** is read for every row too, up to `HOLDERS_MAXIMOS_EN_LOTE`. It used to be
left for the detail screen, and the list said "no signals" about pools that turned out to be
at watch level once opened. It is at most two calls per token every 15 minutes, and neither
signal can hold the list for more than 6 seconds: past that, the row says it is missing.

Nothing is hidden: every pool comes back with a `faltantes` entry saying what was not
looked at and why — `no_en_lote`, `sin_datos`, `no_respondio`, or `dex_no_cubierto` when we know without asking.

### 2. The poller

It photographs **only what has no history of its own**: concentration and sell pressure.
Things that do have history (liquidity events, holder counts) are read on demand, not
stored. One JSON line per pool per run, in `proxy/data/fotos.jsonl`, in JSONL on purpose:
you can open it and read the raw data without installing anything.

```bash
cd proxy
node src/poller.js
```

It fetches every pool in **one call** (`/pools/multi/`), because the public API starts
returning 429 around the tenth consecutive request. It photographs the seed set *and*
every pool anybody has signed a watchlist for — without that, the pools that actually
matter to somebody would have no history to compare against.

The seed set ships in the repo (`proxy/data/semilla.json`), so there is nothing to build.
`node src/semilla.js` will not overwrite it: rebuilding it would change the pools and
orphan the photos already taken. The seed is frozen for the poller's sake; the app's entry
list is the live one, from `/v1/lista`.

In production the poller **runs inside the server process**, switched on with
`POLLER_MINUTOS`. The value of the photos is in their not being interrupted, and a process
that is already awake serving the API is the simplest thing that does not forget to run.

#### Deploying to Railway

Either from the CLI, which uploads what is on disk:

```bash
cd proxy
railway init
railway up
```

Or from the dashboard, which builds from GitHub and redeploys on every push:
**New Project → Deploy from GitHub repo**, then in the service's settings set
**Root Directory** to `proxy` — without it the build starts at the repo root and
finds the Android project instead.

The two differ in what gets deployed: `railway up` sends the working directory as
it stands, the dashboard route builds the commit that is on GitHub.

Variables to set on the service:

| Variable | Value | What for |
|---|---|---|
| `COINGECKO_API_KEY` | your Analyst key | without it there are no liquidity events and no concentration |
| `DATOS_DIR` | `/data` | the volume path (see below) |
| `POLLER_MINUTOS` | `30` | how often to photograph; `0` turns it off |
| `LIMITE_POR_MINUTO` | `60` | the default; the per-IP brake |
| `EVENTOS_MAXIMOS_EN_LOTE` | `10` | how many pools per batch may fetch liquidity events; `0` turns it off |
| `HOLDERS_MAXIMOS_EN_LOTE` | `50` | how many pools per batch may read their concentration |

**A volume mounted at `/data` is required.**

From the CLI:

```bash
railway volume add -m /data
```

From the dashboard: right-click the project canvas (or `Ctrl/⌘ K`) → **Volume**, pick the
service, mount path `/data`.

The container disk is wiped on every
redeploy, and the photos are only useful if they accumulate: with no volume, each deploy
restarts history from zero. If the volume is empty the server copies the seed from the
repo on boot, so the pools stay the same ones as in the repo rather than a fresh set.

`railway.json` carries the start command and the health check on `/health`, but Railway has
deprecated that file and new services cannot opt in. On those, set **Settings → Deploy →
Healthcheck Path** to `/health` by hand; the start command comes from `npm start`.

The proxy is public, so it has a **60 requests per minute per IP limit** — it is the thing
holding the key — and `/health` is exempt so the host's health check never gets throttled.

And now you can **see** it. `/v1/exit` carries a `historia` next to the findings: the
series the poller wrote, with the live pool as its last point, and the first-to-now change
for reserve, price, 24-hour volume, seller share and top-10 concentration. The phone draws
it under the findings and writes the sentence itself, in its own language — the proxy sends
numbers, never prose, same as everywhere else.

This is the one thing in here that the API cannot answer. On a real pool from the shipped
seed, four days apart: reserve from **$4.25M to $1,996**, price to essentially zero, sellers
from 48% to 72%. No endpoint will tell you that; it exists because something wrote it down.

At most 12 points reach the phone, **spread across the whole history** rather than taken
from the tail: with the poller at 30 minutes, keeping the last 12 would turn a four-day
collapse into "the last 6 hours" and most pools would have nothing to say.

Two honest limits. `proxy/data/fotos.jsonl` is **gitignored**, so a fresh clone has no
history at all and every pool says so, explaining how one starts having it — be in the seed,
or be in a signed watchlist. And the concentration series needs an Analyst key: without one
the photos carry no `top10Billeteras`, so that row is absent rather than guessed.

### 3. The signed watchlist

Marking a pool to watch is recorded on the proxy **only if it arrives signed by the wallet
it claims to be from**. That is what makes the record worth anything: nobody can put pools
on somebody else's list, and every line of the file carries the signature authorising it.

The server composes the message and the app fetches it, rather than each writing its own:
if they differed by one comma, no signature would ever validate and the failure would be
invisible. It is human-readable text because the wallet shows it to the person before they
sign — whoever signs has to be able to read what they are agreeing to:

```
KYWO
Watch these pools:
BX46tros75c1U3yJTWMbiMA5PhxmC2W9wwycCPaJ89oR
CE61pBLfoeT5i2Kv498MHzhEPGwFNQ11ip3Zkkdx6Nfp
Wallet: B9DQwxk7W5aYWxJf3QLrGr3JePFJx5LcowRYE9vBxsuk
Date: 2026-12-05T01:15:06.919Z
```

The message is in English even when the phone is in Spanish: the server writes it, and the
server does not know what language the phone is in. Making it follow the phone means sending
the language on the request and into verification too, so that both sides build the same
string. It does not do that today.

**It is deliberately the signing step that moves no funds.** It works with an empty
wallet, which is the case for anyone trying the app for the first time, a judge included.

Verification is ed25519 against the Solana public key, with no dependencies: Node ships
ed25519 but wants the key in SPKI/DER, and Solana gives it as 32 raw bytes in base58, so
the bridge is the 12 DER header bytes from RFC 8410.

One subtlety worth knowing if you build on MWA: **`signMessages` does not return the
signature.** It returns the signed payload, which is the message with the signatures
appended — `message || sig1 || sig2 …`, 64 bytes each. You can read it in
`mobile-wallet-adapter-clientlib` 2.1.1: the `signMessagesDetached` path reconstructs the
parts by subtracting `64 × nAddresses` from the payload length. The app slices the last 64
bytes; the server also accepts the whole payload, but only if its prefix is exactly the
message it expected.

Changing the pools after signing returns 400. A stale timestamp does too, with a
*different* error, so the app knows the move is to sign again rather than retry as-is.

### 4. The alert

This is the product. An app that tells you a pool's state when you open it helps if you
already suspected something; the one that tells you without being opened helps when you
suspected nothing, which is when the money goes.

Signing the watchlist is what switches it on; a third tab, **Watched**, shows what you
marked even after it drops out of trending, and the toggle lives on the detail
screen, so a pool you reached by pasting a token address can be watched too.

From then on a `CoroutineWorker` asks `/v1/vigilancia` every 30 minutes and raises a **local notification** — no Firebase, no
push server, so nobody has to register your phone anywhere. The floor Android imposes on
periodic work is 15 minutes; 30 is asked for because at 15 the system batches the wakeups
anyway, so asking for the minimum only spends battery without buying punctuality.

**What decides whether it notifies lives on the phone, not on the server.** The server
does not need to know which pools you watch for the alert to work, and storing it would
mean storing a record of who watches what. Three cases notify, and only three: the first
check if there is already something, the level going up, and a finding appearing that was
not there before. A pool that **improves** does not notify, and neither does the same
thing twice — a notification that arrives every half hour saying the same thing stops
being read by the third time.

If a notification cannot be delivered — on Android 13+ the permission may not be granted
yet, and signing fires a check immediately — nothing is recorded as seen, so the next
check reports it again instead of swallowing it.

The notification says *what* happened ("liquidity was pulled"), not that something
happened: one that says "check your pools" forces you to open the app to find out whether
it was worth it. Tapping it opens that pool.

There is a **"Check now"** button that goes through the same WorkManager path, on purpose:
if it took a different route it could work in the demo while the real alert did not.

### 5. The tests

```bash
cd proxy
npm run verificar               # key, error-id and history contracts, signature verification (offline, no key)
npm run verificar-contrato      # the proxy against what the app reads (needs the server up)
cd .. && ./gradlew :app:testDebugUnitTest   # when the alert fires, and when it stays quiet
```

**The key contract.** The proxy sends `id`, `level`, `valor` and `datos` — raw numbers —
and the app writes the sentence. That leaves a crack: if the proxy sends `netoUsd` and the
app reads `neto`, nothing fails, a dash just shows up on screen. So the keys each finding
emits are compared against the ones
[`Textos.kt`](app/src/main/java/com/la_salida/ui/Textos.kt) reads, both directions, using
synthetic pools that fire all ten findings including the Analyst-only ones.

The same suite feeds it ragged windows — `buyers` with no `sellers`, only `unique_traders`,
no `transactions` at all — because the reading itself treats those fields as optional
(`Number(x ?? 0)`) and still picks a window when one is missing. A sentence that formats
such a field directly throws instead, and the list builds one reading per pool with no
`try` around each, so a single throw answers 502 for all twenty.

**The error contract.** When something fails, the proxy sends an id and the app writes the
sentence — the same deal as the findings, and for the same reason: the server does not know
what language the phone is in. Every id the proxy can return is declared in
[`proxy/src/errores.js`](proxy/src/errores.js) and compared, both directions, against the
ones [`Textos.kt`](app/src/main/java/com/la_salida/ui/Textos.kt) can say. An id with no
sentence of its own falls back to a generic one on purpose; an id the app writes that the
proxy never sends is dead code that looks like coverage, and fails the check.

**Signature verification.** Generates a real ed25519 keypair, signs, and checks that the
server accepts the good **and rejects the bad**: altered message, another wallet, another
key's signature, garbage, an address that is not 32 bytes, stale and future timestamps,
and an MWA payload glued to a different text. 17 checks, 9 of them rejections. A verifier
that has only ever been seen saying "yes" is worth nothing.

**The contract test** (39 checks) talks to the running server and the real API, and
asserts that every field the app parses is actually there. It exists because the app
parses JSON by hand with `org.json`, where a renamed field does not break the build — it
returns null and the screen goes blank, with the phone in your hand. Four of its checks are
the kind that do not write themselves: that the list does not come back all at one level,
that no `fuente` string carries Spanish prose, and that a 404 and a 400 each come back with
an error id — the path only taken once something has already gone wrong.

**The JVM tests** (57 of them) cover the decision to notify and the text the screen shows, including the history's sentences and the one case the key contracts cannot see: a boolean or a key that arrives as text.
Five check that the alert **does not** notify. Eight cover what a person sees when something
fails: that every error id has a sentence in both languages, that the English one carries no
Spanish, that no sentence is identical in the two languages, and that an id nobody wrote is
shown as an id instead of being swallowed. These are
the only parts that can be verified without a phone in hand, so they are verified.

All of them exit 1 on failure.

### 6. The Android app

A native Android project, from the official template
`npx solana-mobile@latest create` (`kotlin-compose-minimal`): Kotlin, Jetpack Compose and
Seeker Connect, with Mobile Wallet Adapter underneath.

```bash
export JAVA_HOME="/path/to/jdk21"      # Android Studio's JBR works
export ANDROID_HOME="/path/to/Android/Sdk"
./gradlew assembleRelease
# app/build/outputs/apk/release/app-release.apk  — about 2 MB (1.9 MB signed)
```

Release signing looks for a keystore, in this order: the `LA_SALIDA_KEYSTORE_PROPERTIES`
environment variable, then a `keystore.properties` at the project root. If there is
neither it signs with the debug key, so a clean clone still produces an installable APK.
The keystore is never in the repo.

#### Where the app points

`http://10.0.2.2:8787` by default, which is the host as seen from the emulator. For
anywhere else:

```bash
./gradlew assembleRelease -PlaSalidaProxyUrl=https://my-proxy.example
```

**To test the release APK against a local proxy over USB** — which is the only way to
exercise R8 and the real signature on a real phone:

```bash
adb reverse tcp:8787 tcp:8787
./gradlew assembleRelease -PlaSalidaProxyUrl=http://localhost:8787
adb install -r app/build/outputs/apk/release/app-release.apk
```

Release builds permit cleartext HTTP only to `10.0.2.2`, `localhost` and `127.0.0.1`, and
require HTTPS for any other host — `adb reverse` is what makes `localhost` the right
answer. Debug builds permit cleartext anywhere, via a debug-only
`res/xml/network_security_config.xml`. (Note for anyone copying this: once a network
security config is present, its `cleartextTrafficPermitted` wins and
`android:usesCleartextTraffic` in the manifest is ignored entirely.)

WorkManager contributes `WAKE_LOCK`, `ACCESS_NETWORK_STATE`, `RECEIVE_BOOT_COMPLETED` and
`FOREGROUND_SERVICE` to the merged manifest; the app's own declared permissions are
`INTERNET` and `POST_NOTIFICATIONS`.

---

## What was built for this hackathon

New repo, created 4 December 2026. The first commit is the official template untouched, so
you can see exactly what is template and what is December:

- All of `proxy/`: data client, exit rules, server, poller, the batch watch and live list,
  the signed watchlist, and the three test tools.
- In the app: the network layer, the models, the bilingual text assembly, the exit
  reading screen, the live list, the token lookup, the signed watchlist, the background
  alert with its notification, release signing, network permission and keystore handling.

## Attribution

Market and onchain data from **CoinGecko**. The app displays the attribution next to the
data on every screen that shows it, and the proxy is what supplies the string — with a key
the data comes through the CoinGecko API, without one through GeckoTerminal's public API,
and attributing data to the wrong one of the two is exactly what their
[attribution guide](https://brand.coingecko.com/resources/attribution-guide) forbids.

## Licence

MIT.

IBM Plex Sans and IBM Plex Mono, bundled in the app as published by Google Fonts, are under the SIL Open Font License 1.1.

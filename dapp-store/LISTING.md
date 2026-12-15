# KYWO — Solana dApp Store submission kit

Everything the [Publisher Portal](https://publish.solanamobile.com) asks for, ready to paste or
upload. Requirements checked against the Solana Mobile docs
([submit a new app](https://docs.solanamobile.com/dapp-store/submit-new-app),
[listing guidelines](https://docs.solanamobile.com/dapp-store/listing-page-guidelines),
[build and sign](https://docs.solanamobile.com/dapp-store/build-and-sign-an-apk)) on
15 December 2026.

## The APK

| Requirement | KYWO |
|---|---|
| Release build, not debug | ✅ `app-release.apk` from [Releases](https://github.com/odiseo159-beep/la-salida/releases/latest) |
| Signed with a release key, separate from any Google Play key | ✅ `CN=La Salida, OU=SimplifAI, O=SimplifAI SAC` · cert SHA-256 `3ffc83fe04452f0b39bb58bc5f85658918f0af36dec56da0b4c5cb7b0840a0bf` (there is no Play build) |
| Supports `arm64-v8a` | ✅ Pure Kotlin, no native libraries, so it runs on every ABI |
| Package name | `com.la_salida` — **it cannot be changed after the first submission** |
| Version | `versionName 1.2`, `versionCode 3`; each update needs a higher `versionCode` |
| Under 2 GB | ✅ about 2 MB |

Check it yourself: `apksigner verify --print-certs app-release.apk`

## The listing

| Field | Limit | Text |
|---|---|---|
| App name | 25 | `KYWO — Know Your Way Out` (24) |
| Short description | 50 | `Can you still get out of a Solana pool?` (39) |
| Category | — | Finance |
| Website | HTTPS | <https://github.com/odiseo159-beep/la-salida> |
| Privacy policy | HTTPS | <https://github.com/odiseo159-beep/la-salida/blob/main/docs/privacy.md> |
| Terms of service | HTTPS | <https://github.com/odiseo159-beep/la-salida/blob/main/docs/terms.md> |

**Long description**

> Everyone sees the price. Nobody sees the exit.
>
> KYWO reads every trending Solana pool before you tap: how big your exit is next to the pool,
> whether anybody is trading, who is selling and whether that changed in the last hour, whether
> liquidity was pulled and by whom, and how much the largest wallets hold. Every finding shows
> the number, the threshold it was compared against, and the exact CoinGecko API endpoint and
> fields it came from, so you can check it yourself.
>
> Sign a watchlist with your wallet — a readable message, no transaction, it works with an empty
> wallet — and KYWO checks your pools about every 30 minutes in the background. It only speaks
> up when something got worse, and the notification says what happened.
>
> Built for Seeker: connect, and KYWO reads your SKR and your Seeker Genesis Token on Solana
> mainnet. "Can I get out with my SKR?" reads SKR's own exit at what yours are worth, and
> signing your watchlist with a Genesis Token marks the wallet as Seeker verified.
>
> It never swaps, never holds your keys and never tells you what to do. Open source.
> Powered by CoinGecko API.

## The pictures

All rendered from [`fuente/piezas.html`](fuente/piezas.html) with
`node dapp-store/fuente/hacer.mjs`, using real screens from the app.

| File | Size | Rule |
|---|---|---|
| [`icon-512.png`](icon-512.png) | 512 × 512 | no transparency, solid background ✅ |
| [`banner-1200x600.png`](banner-1200x600.png) | 1200 × 600 | ✅ |
| [`screenshot-1.png`](screenshot-1.png) … [`screenshot-5.png`](screenshot-5.png) | 1080 × 1920 each | 4–8, portrait 9:16, all the same size, ≥1080 px, under 3 MB ✅ |
| Video (optional) | MP4 ≤ 30 MB | the demo video, compressed copy |

## What only the publisher can do

These need a person, an identity and a wallet, so they are not in the repo:

1. Sign up at <https://publish.solanamobile.com> and create the publisher profile.
2. Complete **KYC** (individual) or **KYB** (SimplifAI S.A.C.). No app can be added before approval.
3. Connect a **new browser-extension wallet used only for publishing** (Solflare, Phantom…)
   with a small amount of SOL. It mints the App NFT and signs every release, and it is needed
   for all future versions of this app: keep its seed phrase safe.
4. Create the app, upload the APK and the pictures above, paste the texts, and submit.
   Review usually takes 3–4 business days.

Later versions can go through the CLI:
`npm install -g @solana-mobile/dapp-store-cli`, then
`dapp-store --apk-file app-release.apk --keypair <publisher keypair> --whats-new "..."`
with `DAPP_STORE_API_KEY` set. The keypair never goes in this repo.

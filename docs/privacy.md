# KYWO — Privacy policy

*Last updated: 15 December 2026 · Applies to the KYWO Android app (`com.la_salida`) and its proxy.*

KYWO is published by SimplifAI S.A.C. (Lima, Peru). It reads public market data and tells you
how hard it would be to get out of a Solana pool. It does not hold funds, does not swap and does
not ask for your name, email or phone number.

## What the app sends, and what is kept

| What | When | Where it goes | Kept? |
|---|---|---|---|
| The pool or token address you open, and the dollar amount you typed | Each time you read an exit | KYWO's proxy, which asks the CoinGecko API | No. It is answered and not stored. |
| Your wallet's **public key** | When you connect a wallet | KYWO's proxy, to read your SKR balance and Seeker Genesis Token on Solana mainnet (public data) | No. It is cached in memory for 5 minutes, then dropped. |
| Your public key, the pools you chose to watch, the date and your **signature** | When you sign your watchlist | KYWO's proxy | **Yes**, in a file on the proxy. This is what lets anyone check that the list was authorised by that wallet. If you hold a Seeker Genesis Token, its mint address is stored with it, so the same token cannot verify a second wallet. |
| Your IP address | Every request | KYWO's proxy | Only in memory, to apply a per-minute request limit. Not written to disk. |

A public key is not secret: it is already visible to anyone on the blockchain. KYWO never sees
your private key or seed phrase, and never asks the wallet to sign a transaction. Signing the
watchlist moves no funds and approves no token.

## What stays on your phone

The pools you watch, the amount you use and which alerts you have already seen are kept in the
app's private storage. The wallet authorisation is kept by Seeker Connect on the phone.
Notifications are **local**: there is no push server and no Firebase, so your phone is not
registered anywhere.

## Third parties

- **CoinGecko API** supplies the market and onchain data. The proxy calls it; your phone does
  not. See CoinGecko's own privacy policy.
- **Solana mainnet RPC** (`api.mainnet-beta.solana.com`) is asked for your SKR balance and
  Genesis Token by public key.
- **Railway** hosts the proxy and may keep standard server logs.
- Your **wallet app** (Seeker Wallet, or any Mobile Wallet Adapter wallet) handles the
  connection and the signature under its own policy.

There are no ads, no analytics and no trackers in the app.

## Deleting your data

Uninstalling the app deletes everything stored on the phone. To remove your signed watchlist
from the proxy, open an issue at <https://github.com/odiseo159-beep/la-salida/issues> from the
GitHub account you prefer and include your public key; it is removed within 30 days. Signing a
new, smaller watchlist also replaces the old one.

## Children

KYWO is not directed to children under 18.

## Changes

Changes to this policy are published in this file, with its history in the repository.

# KYWO · guion para la voz (ElevenLabs)

Video de **165 s**. Son 8 bloques; cada uno entra en su segundo y tiene un tope.
Graba **un archivo por bloque** (`01-a.mp3` … `08-h.mp3`): yo los coloco cada uno en su
segundo, así que si un bloque sale mal se rehace solo ese.

El texto ya está escrito para que la voz lo lea bien: cifras en letras, «DAMM vee two»,
«read-me». Lo que va entre corchetes es una nota para ti, **no se pega en ElevenLabs**.

| Bloque | Entra | Tope | Lo que se ve |
|---|---|---|---|
| 01-a | 0:00 | 14 s | «Everyone sees the price…» → «the last one out…» → 66,7 % en rojo → «Can I still get out?» |
| 02-b | 0:14 | 15 s | la lista baja; se abre USELESS / SOL en alarma |
| 03-c | 0:29 | 25 s | las fichas con su endpoint y sus campos |
| 04-d | 0:54 | 34 s | Connect with Seeker → Fake Wallet → vigilar dos pools → firmar |
| 05-e | 1:28 | 26 s | el aviso baja solo; se toca y abre la app |
| 06-f | 1:54 | 24 s | el límite de DEX y «No swap · No custody · No advice» |
| 07-g | 2:18 | 18 s | la terminal: git clone, node, curl |
| 08-h | 2:36 | 9 s | el logo, el repo y la atribución |

---

**01-a** · 0:00 · tope 14 s

Everyone sees the price. Nobody sees the exit. When sellers pile up, the last one out gets the worst price. In the last hour, two in three traders on this pool were selling. Can you get out?

[Cuatro golpes, con una pausa corta entre cada uno. En pantalla: la primera frase entra a los 0 s, «When sellers pile up» a los 3,8 s, el 66,7 % a los 7,6 s y «Can I still get out?» a los 12 s. «Two in three» es 14 vendedores contra 7 compradores en la última hora: dos de cada tres, exacto.]

---

**02-b** · 0:14 · tope 15 s

KYWO. Know Your Way Out. A native Android app for Seeker. It has already read every pool trending on Solana. Open one, and it tells you what it found, and where it read it.

[Pronunciación de KYWO: elige una y úsala igual en el bloque 08. «Kai-wo» suena como palabra; si ElevenLabs lo lee raro, escríbelo así.]

---

**03-c** · 0:29 · tope 25 s

And every finding names where it came from. Sellers were fifty-five point nine percent over twenty-four hours, and sixty-six point seven percent in the last hour. Underneath it: the endpoint, and the exact fields behind that number, so anyone can check it. One more check is not covered on this DEX: liquidity removals.

---

**04-d** · 0:54 · tope 34 s

To be told when something changes, you sign a watchlist. This is the wallet flow, through Seeker Connect. The wallet can be empty: nothing moves, no token is approved, no transaction is sent. The server writes the message, the phone signs it, and the server verifies it against the key that signed. What it stores is a public key and the pools it watches. Not your position, and not what you've already been told.

[El bloque más largo: unos 30 s a ritmo normal. Si se pasa de 34 s, corta «through Seeker Connect».]

---

**05-e** · 1:28 · tope 26 s

Signing is what starts the watch, so the first check runs straight away. There it is. Tap it, and the app opens. After this, it checks about every thirty minutes in the background, and it only speaks up when something got worse.

[«There it is» cae cuando el aviso baja, unos 2 s después de entrar el bloque. Deja una pausa corta antes.]

---

**06-f** · 1:54 · tope 24 s

One limit, up front: liquidity events exist for PumpSwap and Meteora DAMM vee two only. That's the API's boundary, not a shortcut, and today it covers thirteen of the twenty trending pools. Where it can't read, the app says so. It never swaps, never holds your keys, and never tells you what to do.

---

**07-g** · 2:18 · tope 18 s

It runs from the read-me. Clone it, start the proxy with Node, with no install step and no dependencies, and it answers. The API key lives on the server. Nothing is bundled into the APK.

---

**08-h** · 2:36 · tope 9 s

KYWO. Know your way out. The repository is public, and the installable APK is in Releases.

[Esta frase solo es verdad cuando el release de GitHub ya esté publicado.]

---

## Ajustes sugeridos en ElevenLabs

- Voz en inglés con energía y seguridad, ritmo firme; el bloque 01 más intenso que el resto.
- Stability media-alta (≈ 0,5–0,6) para que los ocho bloques suenen a la misma persona sin
  quedar plana.
- Exporta en mp3 o wav, sin música: la mezcla la hago yo.
- Si un bloque se pasa de su tope, no lo aceleres en la edición: dímelo y recorto el texto.

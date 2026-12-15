# Sonido del video KYWO

La voz va en `guion-voz.md`. Aquí van la música y los golpes. Los generas en ElevenLabs y me
pasas los archivos; yo los coloco en su segundo y dejo la música por debajo de la voz.

## 1 · Música (ElevenLabs Music)

Una sola pista instrumental de **2:41 (161 s)**: el corte final, con la entrada del logo (3,6 s), el bloque de Seeker y los silencios acortados. Si sale más corta, me sirve igual: la repito
o la corto en un compás.

Prompt sugerido:

> Instrumental, no vocals. Modern tech product launch, confident and tense, 118 BPM.
> Opens sparse and tense for 7 seconds, a hard hit at 0:07, then a tight pulsing synth bass
> and crisp electronic drums from 0:14. Builds energy through the middle, a short breakdown
> around 1:44, a final lift and a clean ending hit at 2:32. Minimal, not cinematic, no risers
> that drown speech. Leaves room for a voiceover.

Archivo: `musica.mp3`.

## 2 · Golpes (ElevenLabs Sound Effects)

Cuatro sonidos cortos. Cada uno se repite donde dice la tabla.

| Archivo | Prompt | Dura |
|---|---|---|
| `golpe.mp3` | deep cinematic impact hit with short sub boom, clean, no reverb tail | 1,5 s |
| `swoosh.mp3` | fast clean UI whoosh transition, short, modern | 0,6 s |
| `tic.mp3` | soft digital UI tick, subtle, single click | 0,3 s |
| `aviso.mp3` | short phone notification chime, two notes, clean | 1 s |

## 3 · Dónde cae cada uno (segundos del corte final de 2:41, con la entrada del logo)

| Segundo | Sonido | Qué pasa en pantalla |
|---|---|---|
| 0,30 | swoosh | entrada: se arma el logo |
| 1,20 | golpe | entrada: aparece KYWO |
| 6,90 | swoosh | When sellers pile up |
| 10,70 | golpe | 66,7 % en rojo |
| 15,10 | swoosh | Can I still get out? |
| 17,10 | swoosh | la lista viva |
| 28,60 | tic | acercamiento a la alarma |
| 30,65 | swoosh | de dónde sale cada cifra |
| 51,80 | swoosh | flujo de billetera |
| 57,10 | tic | Fake Wallet: autorizar |
| 64,70 | tic | Watch this pool |
| 75,80 | tic | Sign my watchlist (2) |
| 80,10 | tic | Fake Wallet: firmar |
| 82,05 | tic | Watchlist signed |
| 83,45 | swoosh | bloque del aviso |
| 84,65 | aviso | baja el aviso |
| 100,95 | swoosh | Built for Seeker |
| 102,25 | tic | tarjeta Seeker |
| 108,85 | tic | Fake Wallet: firmar |
| 111,85 | aviso | SKR / USDC: alarm |
| 115,95 | swoosh | los límites |
| 133,15 | tic | No swap |
| 134,35 | tic | No custody |
| 135,75 | tic | No advice |
| 138,00 | swoosh | la terminal |
| 151,95 | golpe | se arma el logo KYWO |

Ya están puestos en `renders/KYWO-demo_final_sfx.mp4`, calculados desde el timeline de 180 s con los cortes actuales. Niveles fijos por tipo, sin compresor: tic −18 dB de pico, swoosh −20, golpe −12/−14, aviso −12. La pista de efectos sola está en `renders/KYWO-demo_efectos.wav`.

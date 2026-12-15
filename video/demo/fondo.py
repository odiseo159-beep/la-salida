# Fondo ambiental para el video de KYWO: dos acordes cálidos que se funden, hecho nota por nota.
# Sin samples ni derechos de terceros. Sigue la forma del video y se hunde bajo la voz.
import site, sys, wave
site.addsitedir(r"C:\Users\danie\AppData\Roaming\Python\Python313\site-packages")
import numpy as np

SR = 48000
DUR = 160.667
RENDERS = r"J:\longtail\la-salida\video\demo\renders"
SALIDA = sys.argv[1]
t = np.arange(int(SR * DUR)) / SR

def tono(f, det):
    """Una nota con un poco de segundo armónico; det la abre a izquierda y derecha."""
    l = np.sin(2 * np.pi * f * (1 - det) * t) + 0.22 * np.sin(2 * np.pi * 2 * f * (1 - det) * t + 0.7)
    r = np.sin(2 * np.pi * f * (1 + det) * t + 0.3) + 0.22 * np.sin(2 * np.pi * 2 * f * (1 + det) * t + 1.1)
    return l, r

def lfo(per, fase, prof):
    return 1 - prof + prof * (0.5 + 0.5 * np.sin(2 * np.pi * t / per + fase))

# Re menor 9 y Si bemol maj7: (frecuencia, volumen)
A = [(73.42, 0.55), (110.00, 0.38), (174.61, 0.30), (261.63, 0.20), (329.63, 0.14)]
B = [(58.27, 0.55), (87.31, 0.38), (146.83, 0.30), (220.00, 0.20), (261.63, 0.16)]
w = 0.5 - 0.5 * np.cos(2 * np.pi * t / 21.4)  # se funde de A a B y vuelve, cada 10,7 s

L = np.zeros_like(t); R = np.zeros_like(t)
for k, ((fa, va), (fb, vb)) in enumerate(zip(A, B)):
    mov = lfo(9 + 4 * k, k * 1.3, 0.35)
    la, ra = tono(fa, 0.0012 + 0.0004 * k)
    lb, rb = tono(fb, 0.0012 + 0.0004 * k)
    L += mov * ((1 - w) * va * la + w * vb * lb)
    R += mov * ((1 - w) * va * ra + w * vb * rb)

# Un brillo alto, solo donde el video se abre: entrada, Seeker y cierre.
brillo_env = np.interp(t, [0, 0.5, 4, 9, 99, 101.5, 108, 113, 146, 150, 158, DUR],
                          [0, 0.8, 0.8, 0, 0, 0.7, 0.7, 0, 0, 1, 0.8, 0])
for f, fase in [(659.26, 0.0), (880.0, 1.7)]:
    lb, rb = tono(f, 0.002)
    m = lfo(6.5, fase, 0.7) * 0.05 * brillo_env
    L += m * lb; R += m * rb

# La forma del video: entrada, narración más baja, Seeker y cierre arriba.
env = np.interp(t, [0, 0.4, 1.2, 3.6, 7, 95, 100.9, 104, 116, 137, 147, 151.95, 157.5, DUR],
                   [0, 0.6, 0.95, 0.75, 0.55, 0.5, 0.75, 0.58, 0.5, 0.55, 0.75, 1.0, 0.8, 0])

# Bajo la voz: la envolvente de la voz, suavizada, hunde el fondo hasta ~6 dB.
with wave.open(RENDERS + r"\KYWO-demo_final_voz.wav") as v:
    voz = np.frombuffer(v.readframes(v.getnframes()), dtype=np.int16).astype(np.float32) / 32768
    if v.getnchannels() == 2: voz = voz.reshape(-1, 2).mean(axis=1)
voz = np.pad(voz, (0, max(0, len(t) - len(voz))))[: len(t)]
bloque = SR // 50
rms = np.sqrt(np.convolve(voz ** 2, np.ones(bloque) / bloque, mode="same"))
hablando = np.clip(rms / 0.03, 0, 1)
# suavizado: sube en 0,15 s, suelta en 0,6 s
suave = np.empty_like(hablando); s = 0.0
a_sub, a_baja = 1 - np.exp(-1 / (0.15 * SR)), 1 - np.exp(-1 / (0.6 * SR))
for i in range(0, len(hablando), 48):
    objetivo = hablando[i]
    k = a_sub if objetivo > s else a_baja
    s += (objetivo - s) * (1 - (1 - k) ** 48)
    suave[i:i + 48] = s
duck = 1 - 0.5 * suave

g = env * duck
L *= g; R *= g
pico = max(np.abs(L).max(), np.abs(R).max())
L /= pico; R /= pico
pcm = (np.stack([L, R], axis=1) * 0.89 * 32767).astype(np.int16)
with wave.open(SALIDA, "wb") as o:
    o.setnchannels(2); o.setsampwidth(2); o.setframerate(SR); o.writeframes(pcm.tobytes())
print("fondo escrito", SALIDA, f"{len(t)/SR:.2f} s")

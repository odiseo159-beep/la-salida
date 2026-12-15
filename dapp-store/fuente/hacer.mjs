// Saca las piezas de la ficha del dApp Store con Chrome sin cabeza.
//
//   node dapp-store/fuente/hacer.mjs ["C:/ruta/a/chrome.exe"]
//
// Escribe en dapp-store/: icon-512.png, banner-1200x600.png y screenshot-1…5.png.

import { execFileSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const AQUI = dirname(fileURLToPath(import.meta.url));
const SALIDA = resolve(AQUI, "..");
const CHROME = process.argv[2] || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const pagina = pathToFileURL(join(AQUI, "piezas.html")).href;

const piezas = [
  ["icono", 512, 512, "icon-512.png"],
  ["banner", 1200, 600, "banner-1200x600.png"],
  ...[1, 2, 3, 4, 5].map((n) => [`c${n}`, 1080, 1920, `screenshot-${n}.png`]),
];
for (const [id, w, h, archivo] of piezas) {
  execFileSync(CHROME, [
    "--headless=new", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=1",
    "--allow-file-access-from-files", "--virtual-time-budget=3000",
    `--window-size=${w},${h}`, `--screenshot=${join(SALIDA, archivo)}`, `${pagina}?p=${id}`,
  ], { stdio: "ignore" });
  console.log(`${archivo}  ${w}×${h}`);
}

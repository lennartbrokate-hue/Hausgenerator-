// Erfundenes Höhenraster für die Tests der Laserdaten: die echten Gebäude der Testkachel, nur hat das Haus an der Adresse
// Fichtenweg 1 ein anderes Dach (form) als in den amtlichen Daten. Dazu Messrauschen, ein Schornstein und ein Baum.
// Aufruf: node --import ./test/register.mjs test/dom_bauen.mjs → test/daten/dom1_*.bin.gz (cm über dem Meer, 16 Bit, zeilenweise von
// Norden) und dom1.json mit der Lage der linken oberen Ecke
import fs from 'node:fs';
import { gzipSync } from 'node:zlib';
import { kachel } from './kachel.mjs';
import { inMeter, meterJeGrad, auswerten, echtDaten, hoeheAn } from '../js/adresse/hausform.js';
import { insMeternetz } from '../js/adresse/dom.js';
import { andereDachform } from '../js/haus/dachwahl.js';
import { hoehe } from '../js/haus/dachflaechen.js';
import { zumRand } from '../js/haus/vieleck.js';
import { zufall } from '../js/params.js';

export const ORT = [54.075440, 12.091800], BODEN = 12.4, HALB = 70;
/** Gebäude der Kachel in Metern um die Adresse; das nächste (das Haus an der Adresse) zuerst. */
export function gebaeudeUmAdresse() { const G = kachel().G.map((g) => inMeter(g, ...ORT)), d = (g) => Math.min(...g.F.map((f) => (hoeheAn([f], 0, 0) > 0 ? 0 : zumRand([0, 0], [f[0]])))); return G.map((g) => ({ g, d: d(g), a: Math.max(...g.F.flatMap((f) => f[0].map((q) => q[2]))) })).filter((q) => q.d < 110 && q.a > 1.4).sort((p, q) => p.d - q.d).map((q) => q.g); }
/** Dasselbe Gebäude mit anderer Form des Hauptdachs. */
export function umgebaut(g, form) { const A = auswerten(g), E = echtDaten(g, A.t, 0, []), h = andereDachform({ l: E.l, b: E.b, echt: E.echt }, '0_0', form), c = Math.cos(A.t), s = Math.sin(A.t); return { ...g, F: h.echt.F.map((f) => f.R.map((R) => R.map((v) => { const [x, y] = h.echt.V[v]; return [x * c - y * s + E.mitte[0], x * s + y * c + E.mitte[1], hoehe(f.e, [x, y])]; }))) }; }
export function hoehenraster(form) {
  const G = gebaeudeUmAdresse(), W = form ? [umgebaut(G[0], form), ...G.slice(1)] : G, F = W.flatMap((g) => g.F), { mitte, um } = insMeternetz(...ORT, 33, ...meterJeGrad(ORT[0])), x0 = Math.floor(mitte[0]) - HALB, y1 = Math.floor(mitte[1]) + HALB, r = zufall(7), Z = [];
  const M = W[0].F.flatMap((f) => f[0]), kx = M.reduce((s, p) => s + p[0], 0) / M.length + 1, ky = M.reduce((s, p) => s + p[1], 0) / M.length - 1;
  for (let j = 0; j < 2 * HALB; j++) for (let i = 0; i < 2 * HALB; i++) { const [x, y] = um(x0 + i + 0.5, y1 - j - 0.5); let z = hoeheAn(F, x, y); if (!z) for (const [a, b] of [[0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]]) z = Math.max(z, hoeheAn(F, x + a, y + b)); if (z && Math.hypot(x - kx, y - ky) < 0.6) z += 1.1; if (Math.hypot(x - kx - 9, y - ky - 7) < 2.5) z = Math.max(z, 5 + 3 * r()); Z.push(Math.round((z + BODEN + (r() + r() + r() - 1.5) * 0.14) * 100)); }
  return { x0, y1, n: 2 * HALB, Z };
}
if (process.argv[1].endsWith('dom_bauen.mjs')) { let ecke = null; for (const f of ['amtlich', 'krueppel', 'sattel']) { const R = hoehenraster(f === 'amtlich' ? null : f); ecke = { x0: R.x0, y1: R.y1, n: R.n }; fs.writeFileSync(new URL(`./daten/dom1_${f}.bin.gz`, import.meta.url), gzipSync(Buffer.from(Uint16Array.from(R.Z).buffer), { level: 9 })); } fs.writeFileSync(new URL('./daten/dom1.json', import.meta.url), JSON.stringify(ecke) + '\n'); console.log(ecke); }

// Adresssuche ohne Netz: eine echte Kachel der amtlichen 3D-Gebäude (Rostock) lesen und jedes Gebäude in Angaben für den
// Baukasten umrechnen. Geprüft wird, ob Traufe und First des Modells zu den Daten passen und jedes Haus gebaut werden kann.
// Aufruf: node --import ./test/register.mjs test/adresse_test.mjs
import './laden.mjs';
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { parseContent } from '../js/adresse/tiles3d.js';
import { sammle, fertigen } from '../js/adresse/gebaeude.js';
import { inMeter, auswerten, angaben } from '../js/adresse/hausform.js';
import { normalize } from '../js/params.js';
import { bauplan } from '../js/haus/plan.js';
import { modell } from '../js/modell.js';
import { pruefen } from '../js/export.js';
import { freeAll } from '../js/lib/geo.js';
const buf = gunzipSync(fs.readFileSync(new URL('./daten/10_695_895.glb.gz', import.meta.url))), alle = new Map();
sammle(parseContent(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), { transform: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 3941416, 726944.625, 4944959.5, 1] }), alle);
const G = fertigen(alle, null); let mist = 0; const sag = (ok, t) => { console.log(`${ok ? 'ok ' : 'XX '} ${t}`); if (!ok) mist++; }; sag(G.length > 100, `${G.length} Gebäude in der Kachel`);
const L = G.map((g) => { const f = g.faces[0][0], t0 = performance.now(), A = auswerten(inMeter(g, f[0], f[1])), p = normalize(angaben(A, 0)), P = bauplan(p); return { p, he: A.dach.traufe, fi: A.dach.first, l: A.l, b: A.b, first: (P.zT + (P.dach.typ === 'kappe' ? P.dach.hf : P.dach.hoch + P.dach.dick)) / P.k, ms: performance.now() - t0 }; });
const typ = L.filter((q) => Math.min(q.l, q.b) > 5.5 && Math.max(q.l, q.b) < 20 && q.he > 2.8 && q.he < 11), gut = typ.filter((q) => Math.abs(q.first - q.fi) < 0.6);
sag(gut.length >= typ.length * 0.85, `First des Modells höchstens 0,6 m daneben: ${gut.length} von ${typ.length} Wohnhausgrößen`); sag(Math.max(...L.map((q) => q.ms)) < 1500, `langsamstes Gebäude ${Math.max(...L.map((q) => q.ms)).toFixed(0)} ms`);
const doppel = L.find((q) => q.p.haus.l === 9.8 && q.p.haus.b === 10.3); sag(doppel && doppel.p.dach.form === 'krueppel' && doppel.p.anbauten.length === 1, 'Doppelhaushälfte 9,8 × 10,3 m mit Krüppelwalm und Anbau erkannt');
let gebaut = 0; for (const q of typ.slice(0, 40)) { const F = pruefen(modell(q.p, { fein: true }), true); if (F.length) { sag(false, `${q.p.haus.l} × ${q.p.haus.b} m, ${q.p.dach.form}: ${F.join(', ')}`); } else gebaut++; freeAll(); } sag(gebaut === Math.min(40, typ.length), `${gebaut} Häuser aus den Daten gebaut und geprüft`);
console.log(mist ? `${mist} Punkte offen` : 'alles in Ordnung'); process.exitCode = mist ? 1 : 0;

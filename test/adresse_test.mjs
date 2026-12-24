// Adresssuche ohne Netz: eine echte Kachel der amtlichen 3D-Gebäude (Rostock) lesen und jedes Gebäude in Angaben für den
// Baukasten umrechnen. Geprüft wird, ob Traufe und First des Modells zu den Daten passen, jedes Haus gebaut werden kann und die
// echten Dächer den amtlichen Flächen folgen.
// Aufruf: node --import ./test/register.mjs test/adresse_test.mjs
import './laden.mjs';
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { parseContent } from '../js/adresse/tiles3d.js';
import { sammle, fertigen } from '../js/adresse/gebaeude.js';
import { inMeter, auswerten, angaben, gebaeudeart, echtDaten } from '../js/adresse/hausform.js';
import { Adresssuche } from '../js/adresse/suche.js';
import { normalize } from '../js/params.js';
import { bauplan } from '../js/haus/plan.js';
import { hoehe } from '../js/haus/dachflaechen.js';
import { drin } from '../js/haus/vieleck.js';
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
// Dächer wie in echt: Höhe über jedem Punkt im 0,2-m-Raster, amtliche Dachflächen gegen das übernommene Dach
{
  const W = []; for (const g of G) {
    const f = g.faces[0][0], M = inMeter(g, f[0], f[1]), A = auswerten(M); if (gebaeudeart(A) !== 'haus') continue; const D = echtDaten(M, A.t, 0); if (!D) continue; const c = Math.cos(A.t), s = Math.sin(A.t), mx = D.mitte[0] * c + D.mitte[1] * s, my = -D.mitte[0] * s + D.mitte[1] * c; let n = 0, weit = 0;
    const roh = M.F.map((q) => { const P = q.map((R) => R.map(([x, y, z]) => [x * c + y * s - mx, -x * s + y * c - my, z])), R = P[0], v = [0, 0, 0], m = [0, 0, 0]; R.forEach((a, i) => { const b = R[(i + 1) % R.length]; v[0] += (a[1] - b[1]) * (a[2] + b[2]); v[1] += (a[2] - b[2]) * (a[0] + b[0]); v[2] += (a[0] - b[0]) * (a[1] + b[1]); m.forEach((_, k) => { m[k] += a[k] / R.length; }); }); return { P, e: [-v[0] / v[2], -v[1] / v[2], m[2] + (v[0] * m[0] + v[1] * m[1]) / v[2]] }; }).filter((q) => q.e.every(Number.isFinite)), neu = D.echt.F.map((q) => ({ P: q.R.map((R) => R.map((j) => D.echt.V[j])), e: q.e })), hoch = (L, p) => L.reduce((z, q) => (drin(p, q.P) ? Math.max(z, hoehe(q.e, p)) : z), -1);
    for (let x = 0.1 - D.l / 2; x < D.l / 2; x += 0.2) for (let y = 0.1 - D.b / 2; y < D.b / 2; y += 0.2) { const a = hoch(roh, [x, y]), b = hoch(neu, [x, y]); if (a < 0 && b < 0) continue; n++; weit += Math.abs(a - b) > 0.4; } W.push(weit / n);
  }
  W.sort((a, b) => a - b); const p = (v) => `${(100 * v).toFixed(1)} %`, l = W.length; sag(l > 80 && W[Math.floor(l * 0.9)] < 0.03 && W[l - 1] < 0.08, `${l} Dächer wie in echt, Fläche mehr als 0,4 m neben den Daten: neun von zehn unter ${p(W[Math.floor(l * 0.9)])}, höchstens ${p(W[l - 1])} (Haus mit rundem Grundriss)`);
}
// Mehrere Gebäude: jedes Haus mit seinen nächsten Nachbarn auswählen. Alle müssen aufs Modell passen, Doppelhäuser Wand an Wand,
// und wo nichts zusammenrücken musste, stimmen die Abstände.
{
  const el = { addEventListener() {}, innerHTML: '', querySelector: () => ({}) }, S = new Adresssuche({ form: el, feld: el, ziel: el, melde() {}, nimm() {} }), f = G[0].faces[0][0]; S.G = G.map((g) => inMeter(g, f[0], f[1])); S.W = []; S.o = { text: '', strasse: '' };
  const E = S.G.map((g, i) => { const Q = g.F.flatMap((q) => q[0]); return { i, art: gebaeudeart(S.einzeln(i)), A: S.einzeln(i), c: [0, 1].map((k) => Q.reduce((a, q) => a + q[k], 0) / Q.length) }; }), weit = (a, b) => Math.hypot(a.c[0] - b.c[0], a.c[1] - b.c[1]); let n = 0, fehlt = 0, wand = 0, genau = 0, daneben = 0, gebaut2 = 0; const zeit = [];
  for (const h of E.filter((q) => q.art === 'haus' && Math.max(q.A.l, q.A.b) < 20)) {
    const nah = E.filter((q) => q !== h && weit(q, h) < (q.art === 'haus' ? 14 : 22)).sort((a, b) => weit(a, h) - weit(b, h)).slice(0, 5); if (!nah.length) continue; n++;
    S.waehle(h.i); S.gewaehlt = [h.i, ...nah.map((q) => q.i)]; S.rechne(); const t0 = performance.now(), p = normalize(S.angaben()), P = bauplan(p); zeit.push(performance.now() - t0); fehlt += p.neben.length - P.neben.length; wand += p.neben.filter((q) => q.an).length;
    if (!P.hinweise.some((x) => /näher beieinander/.test(x.text))) for (const B of P.neben) if (!B.q.an) { const d = Math.hypot(B.T.x / P.k - B.q.x, B.T.y / P.k - B.q.y); d < 0.5 ? genau++ : daneben++; }
    if (n % 6 === 0) { const F = pruefen(modell(p, { fein: true }), true); if (F.length) sag(false, `Haus ${h.i} mit ${p.neben.length} Nachbarn: ${F.join(', ')}`); else gebaut2++; freeAll(); }
  }
  sag(n > 30 && !fehlt, `${n} Häuser mit Nachbarn ausgewählt, kein Gebäude fehlt`); sag(wand >= 15, `${wand} Nachbarhäuser Wand an Wand erkannt`); sag(daneben <= genau * 0.35, `Lage auf 0,5 m genau: ${genau} von ${genau + daneben} freistehenden Gebäuden, wo der Platz reicht`); sag(gebaut2 >= 5, `${gebaut2} Gruppen gebaut und geprüft`); sag(Math.max(...zeit) < 400, `Bauplan mit allen Gebäuden in höchstens ${Math.max(...zeit).toFixed(0)} ms`);
}
console.log(mist ? `${mist} Punkte offen` : 'alles in Ordnung'); process.exitCode = mist ? 1 : 0;

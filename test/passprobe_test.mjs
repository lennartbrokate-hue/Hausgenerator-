// Passprobe im Rechner: alle Teile an ihren Platz setzen und nachsehen, ob sich zwei davon durchdringen. Klemmrippen und
// Rastzungen der weißen Fenster dürfen das Dach um ein paar Zehntel berühren, sie sollen ja halten. Aufruf: node --import ./test/register.mjs test/passprobe_test.mjs [Zufallshäuser] [Startzahl] [echt: Häuser aus der Adresssuche, quer: erfundene Häuser mit Querflügeln]
import './laden.mjs';
import { pathToFileURL } from 'node:url';
import { ausVorlage, VORLAGEN } from '../js/params.js';
import { modell } from '../js/modell.js';
import { freeAll, inter3, kasten3 } from '../js/lib/geo.js';
import { haus } from './zufallshaus.mjs';
import { suchhaeuser } from './kachel.mjs';
import { querhaus, querangaben } from './quer_test.mjs';
/** Alle Teile eines Hauses an ihren Platz setzen; liefert die Paare, die sich durchdringen. */
export function durchdringungen(p) {
  const M = modell(p), T = M.teile.map((t) => ({ id: t.id, auf: t.auf, m: t.roh.m.transform(t.lage) })), B = T.map((t) => kasten3(t.m)), F = [];
  for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length; j++) {
    if (T[j].auf === T[i].id || T[i].auf === T[j].id) continue; // zwei Farben desselben Teils
    if ([0, 1, 2].some((k) => B[i][k] > B[j][k + 3] - 0.01 || B[j][k] > B[i][k + 3] - 0.01)) continue;
    const q = inter3(T[i].m, T[j].m), v = q.isEmpty() ? 0 : q.decompose().reduce((sum, d) => { const x = d.volume(), a = d.surfaceArea() || 1; d.delete(); return sum + (x > 0.3 && (2 * x) / a > 0.1 ? x : 0); }, 0), // Splitter und hauchdünne Schichten (2 V / A = mittlere Dicke unter 0,1 mm) zählen nicht: Dort berühren sich die Teile nur
      klemmt = /^(front|fenster)/.test(T[i].id + T[j].id.replace(/^dach.*/, '')) || /^(front|fenster)/.test(T[j].id); const b3 = q.isEmpty() ? null : kasten3(q); if (v > (klemmt ? 2.2 : /^haus/.test(T[i].id) && /^dach/.test(T[j].id) ? 1.2 : 0.6) && Math.min(b3[3] - b3[0], b3[4] - b3[1], b3[5] - b3[2]) > 0.11) // dünner als 0,1 mm: Die Teile berühren sich nur
      F.push(`${T[i].id} und ${T[j].id} durchdringen sich, ${v.toFixed(1)} mm³ bei ${kasten3(q).map((x) => x.toFixed(1)).join(' ')}`);
  }
  for (const t of T) t.m.delete(); freeAll(); return F;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const n = +(process.argv[2] || 60), start = +(process.argv[3] || 5000); let mist = 0, zahl = 0;
  const art = process.argv[4], echt = art === 'echt' ? suchhaeuser() : null, alle = art === 'quer' ? Array.from({ length: n }, (_, i) => [`Querhaus ${start + i}`, () => querangaben(querhaus(start + i))]) : echt ? Array.from({ length: n }, (_, i) => [`Suchhaus ${start + i}`, () => echt(start + i).p]) : [...VORLAGEN.map((v) => [v.id, () => ausVorlage(v.id, { text: { vorn: 'Zuhause', nummer: '7' }, licht: { kabel: true } })]), ...Array.from({ length: n }, (_, i) => [`Zufallshaus ${start + i}`, () => haus(start + i)])];
  for (const [name, p] of alle) { zahl++; for (const f of durchdringungen(p())) { mist++; console.log(`${name}: ${f}`); } }
  console.log(mist ? `${mist} Durchdringungen in ${zahl} Häusern` : `${zahl} Häuser passen ohne Durchdringung zusammen`); process.exitCode = mist ? 1 : 0;
}

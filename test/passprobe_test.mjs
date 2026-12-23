// Passprobe im Rechner: alle Teile an ihren Platz setzen und nachsehen, ob sich zwei davon durchdringen. Klemmrippen und
// Rastzungen der weißen Fenster dürfen das Dach um ein paar Zehntel berühren, sie sollen ja halten. Aufruf: node --import ./test/register.mjs test/passprobe_test.mjs [Zufallshäuser] [Startzahl]
import './laden.mjs';
import { ausVorlage, VORLAGEN } from '../js/params.js';
import { modell } from '../js/modell.js';
import { freeAll, inter3, vol3, kasten3 } from '../js/lib/geo.js';
import { haus } from './zufallshaus.mjs';
const n = +(process.argv[2] || 60), start = +(process.argv[3] || 5000); let mist = 0, zahl = 0;
const alle = [...VORLAGEN.map((v) => [v.id, () => ausVorlage(v.id, { text: { vorn: 'Zuhause', nummer: '7' }, licht: { kabel: true } })]), ...Array.from({ length: n }, (_, i) => [`Zufallshaus ${start + i}`, () => haus(start + i)])];
for (const [name, p] of alle) {
  const M = modell(p()), T = M.teile.map((t) => ({ id: t.id, auf: t.auf, m: t.roh.m.transform(t.lage) })), B = T.map((t) => kasten3(t.m)); zahl++;
  for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length; j++) {
    if (T[j].auf === T[i].id || T[i].auf === T[j].id) continue; // zwei Farben desselben Teils
    if ([0, 1, 2].some((k) => B[i][k] > B[j][k + 3] - 0.01 || B[j][k] > B[i][k + 3] - 0.01)) continue;
    const q = inter3(T[i].m, T[j].m), v = q.isEmpty() ? 0 : vol3(q), klemmt = /^(front|fenster)/.test(T[i].id + T[j].id.replace(/^dach.*/, '')) || /^(front|fenster)/.test(T[j].id); if (v > (klemmt ? 2.2 : 0.6)) { mist++; console.log(`${name}: ${T[i].id} und ${T[j].id} durchdringen sich, ${v.toFixed(1)} mm³ bei ${kasten3(q).map((x) => x.toFixed(1)).join(' ')}`); }
  }
  for (const t of T) t.m.delete(); freeAll();
}
console.log(mist ? `${mist} Durchdringungen in ${zahl} Häusern` : `${zahl} Häuser passen ohne Durchdringung zusammen`); process.exitCode = mist ? 1 : 0;

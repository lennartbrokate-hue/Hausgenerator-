// Zufallstest: beliebige Häuser aus dem Baukasten bauen und prüfen (Prüfung: pruefung.mjs), jedes dritte steht am Hang.
// Aufruf: node --import ./test/register.mjs test/zufall_test.mjs [Anzahl] [Startzahl]
import { pruefe } from './pruefung.mjs';
import { freeAll } from '../js/lib/geo.js';
import { haus } from './zufallshaus.mjs';

const n = +(process.argv[2] || 100), start = +(process.argv[3] || 1), nur = process.argv[4] ? [+process.argv[4]] : null, bruecken = {}, zaehl = {}, zeiten = []; let schlecht = 0;
for (const nr of nur || Array.from({ length: n }, (_, i) => start + i)) {
  try { const p = haus(nr), { F, ms } = pruefe(p, { dateien: nr % 10 === 0, bruecken }); zeiten.push(ms); zaehl[p.dach.form] = (zaehl[p.dach.form] || 0) + 1; if (p.garten.hang.x || p.garten.hang.y) zaehl.hang = (zaehl.hang || 0) + 1; if (F.length) { schlecht++; console.log(`Haus ${nr}: ${F.join(' | ')}`); } } catch (e) { schlecht++; console.log(`Haus ${nr}: ${e.stack.split('\n').slice(0, 3).join(' ')}`); }
  freeAll();
}
const m = nur ? 1 : n; zeiten.sort((a, b) => a - b); console.log(`${m - schlecht} von ${m} Häusern ohne Fehler, Dachformen ${JSON.stringify(zaehl)}, Zeit je Haus im Mittel ${(zeiten.reduce((a, b) => a + b, 0) / zeiten.length / 1000).toFixed(1)} s, höchstens ${(zeiten[zeiten.length - 1] / 1000).toFixed(1)} s, mittlere Breite der größten freien Unterseite in mm ${JSON.stringify(Object.fromEntries(Object.entries(bruecken).map(([k, v]) => [k, +v.toFixed(1)])))}`);
process.exitCode = schlecht ? 1 : 0;

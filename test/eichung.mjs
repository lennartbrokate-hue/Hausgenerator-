// Haus, Dach und Grundplatte der Haustypen als STL schreiben, dazu die Richtwerte des Programms (für test/eichung.py).
// Aufruf: node --import ./test/register.mjs test/eichung.mjs <Ordner> [Haustyp …]
import './laden.mjs';
import fs from 'node:fs';
import { ausVorlage, VORLAGEN } from '../js/params.js';
import { modell } from '../js/modell.js';
import { richtwerte } from '../js/export.js';
import { writeSTL } from '../js/lib/stl.js';
import { freeAll } from '../js/lib/geo.js';
const [, , aus, ...nur] = process.argv, daten = {}; fs.mkdirSync(aus, { recursive: true });
for (const { id } of VORLAGEN) {
  if (nur.length && !nur.includes(id)) continue; const M = modell(ausVorlage(id, { text: { vorn: 'Zuhause', nummer: '7' }, charge: '20261222-P1S' }), { fein: true });
  for (const [n, T] of [['haus', ['haus']], ['dach', ['dach']], ['platte', ['platte', 'garten']]]) {
    const teile = M.teile.filter((t) => T.includes(t.id)); fs.writeFileSync(`${aus}/${id}_${n}.stl`, writeSTL(teile.map((t) => ({ positions: t.positions, indices: t.indices, offset: [0, 0, 0] }))));
    const nurDiese = { ...M, platten: [{ name: n, art: n, slots: [1], items: [{ teile: T }] }] }, r = richtwerte(nurDiese).platten[0]; daten[`${id}_${n}`] = { g: r.g, s: r.zeit - 420 }; // ohne die 7 min Vorlauf des Druckers
  }
  freeAll();
}
fs.writeFileSync(`${aus}/richtwerte.json`, JSON.stringify(daten));

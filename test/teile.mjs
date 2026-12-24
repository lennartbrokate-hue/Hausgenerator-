// Alle Teile eines Hauses einzeln als STL schreiben, in Drucklage und mit der Art der Druckeinstellung (für test/teile_schnitt.py).
// Aufruf: node --import ./test/register.mjs test/teile.mjs <Ordner> <Haustyp oder einstellungen.json> '<weitere Angaben als JSON>'
import './laden.mjs';
import fs from 'node:fs';
import { ausVorlage, normalize } from '../js/params.js';
import { modell } from '../js/modell.js';
import { writeSTL } from '../js/lib/stl.js';
import { netz } from '../js/lib/geo.js';
const [, , aus, id = 'efh', mehr = '{}'] = process.argv; fs.mkdirSync(aus, { recursive: true }); const M = modell(id.endsWith('.json') ? normalize({ ...JSON.parse(fs.readFileSync(id, 'utf8')), ...JSON.parse(mehr) }) : ausVorlage(id, JSON.parse(mehr)), { fein: true }), L = {};
const art = (t) => M.platten.find((p) => p.items.some((i) => i.teile.includes(t.id))).art;
for (const t of M.teile) { if (t.gruppe === 'platte' || (!t.roh.ganz && M.teile.some((q) => q.auf === t.id))) continue; const n = t.roh.ganz ? netz(t.roh.ganz) : t; fs.writeFileSync(`${aus}/${t.id}.stl`, writeSTL([{ positions: n.positions, indices: n.indices, offset: [0, 0, 0] }])); L[t.id] = { name: t.name, art: art(t) }; }
fs.writeFileSync(`${aus}/teile.json`, JSON.stringify(L)); console.log(Object.keys(L).join(' '), M.hinweise.map((h) => h.text).join(' | '));

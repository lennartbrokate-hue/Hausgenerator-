// Projektdatei, STL-Dateien und Prüfbericht ohne Browser schreiben.
// Aufruf: node --import ./test/register.mjs test/export.mjs <Ordner> efh friesen …   oder   … <Ordner> einstellungen.json
import './laden.mjs';
import fs from 'node:fs';
import { ausVorlage, normalize } from '../js/params.js';
import { modell } from '../js/modell.js';
import { richtwerte, pruefen, projektdatei, stlZip, bericht, dateiname, hm } from '../js/export.js';
import { freeAll } from '../js/lib/geo.js';
const [, , aus, ...was] = process.argv; fs.mkdirSync(aus, { recursive: true });
for (const w of was) {
  const p = w.endsWith('.json') ? normalize((({ projekt, ...o }) => projekt || o)(JSON.parse(fs.readFileSync(w, 'utf8')))) : ausVorlage(w, { ...(process.env.MEHR ? JSON.parse(process.env.MEHR) : {}), text: { vorn: 'Zuhause', nummer: '7', unten1: 'Zum Einzug' } });
  const M = modell(p, { fein: true }), F = pruefen(M, true), rw = richtwerte(M), n = `${aus}/${w.endsWith('.json') ? dateiname(M) : w}`; fs.writeFileSync(`${n}.3mf`, projektdatei(M).bytes); fs.writeFileSync(`${n}_STL.zip`, stlZip(M)); fs.writeFileSync(`${n}_Pruefbericht.txt`, bericht(M, F, rw));
  console.log(w, F.length ? F : 'ohne Fehler', hm(rw.zeit), `${rw.g} g`, M.platten.map((q) => q.name).join(', ')); freeAll();
}

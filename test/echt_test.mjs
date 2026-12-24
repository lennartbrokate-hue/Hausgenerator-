// Häuser aus der Adresssuche mit echtem Grundriss und echten Dachflächen: jedes Wohnhaus der Testkachel (Rostock) mit
// beliebigen Nachbarn, Vorderseite, Hang und Zubehör bauen und prüfen (Prüfung: pruefung.mjs).
// Aufruf: node --import ./test/register.mjs test/echt_test.mjs [Anzahl] [Startzahl]
import { pruefe } from './pruefung.mjs';
import { suchhaeuser } from './kachel.mjs';
import { freeAll } from '../js/lib/geo.js';
import { normalize } from '../js/params.js';

const n = +(process.argv[2] || 60), start = +(process.argv[3] || 1), nur = process.argv[4] ? +process.argv[4] : null, haus = suchhaeuser(), zeiten = [], zahl = { echt: 0, hang: 0, neben: 0 }; let schlecht = 0;
for (let nr = nur ?? start; nr < (nur == null ? start + n : nur + 1); nr++) {
  try {
    const { p, i } = haus(nr); if (JSON.stringify(normalize(JSON.parse(JSON.stringify(p)))) !== JSON.stringify(p)) throw new Error('Angaben ändern sich beim Speichern und Laden');
    zahl.echt += !!p.haus.echt; zahl.hang += !!(p.garten.hang.x || p.garten.hang.y); zahl.neben += p.neben.length; const { F, ms } = pruefe(p, { dateien: nr % 10 === 0 }); zeiten.push(ms); if (F.length) { schlecht++; console.log(`Haus ${nr} (Gebäude ${i}): ${F.join(' | ')}`); }
  } catch (e) { schlecht++; console.log(`Haus ${nr}: ${e.stack.split('\n').slice(0, 4).join(' ')}`); } freeAll();
}
const m = nur == null ? n : 1; zeiten.sort((a, b) => a - b); console.log(`${m - schlecht} von ${m} Häusern ohne Fehler (${zahl.echt} mit echten Dachflächen, ${zahl.hang} am Hang, ${zahl.neben} Nebengebäude), Zeit je Haus im Mittel ${(zeiten.reduce((a, b) => a + b, 0) / zeiten.length / 1000).toFixed(1)} s, höchstens ${(zeiten[zeiten.length - 1] / 1000).toFixed(1)} s`);
process.exitCode = schlecht ? 1 : 0;

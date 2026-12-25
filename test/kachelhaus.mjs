// Angaben für Häuser der Testkachel, wie sie die Adresssuche übernimmt, als JSON: { Nummer: { echt, einfach, hoch, mehr } }.
// hoch: wie in echt mit 0,6 m höheren Geschossen, mehr: mit einem Geschoss mehr.
// Aufruf: node --import ./test/register.mjs test/kachelhaus.mjs 17 98
import { kachel } from './kachel.mjs';
import { normalize } from '../js/params.js';
import { firstlage } from '../js/haus/echtplan.js';
import { andereHoehen } from '../js/haus/dachwahl.js';
const { S } = kachel(), aus = {}, seiten = (n) => ({ v: { auto: true, n: n.v, tuer: 0.5 }, r: { auto: true, n: n.r }, h: { auto: true, n: n.h }, l: { auto: true, n: n.l } });
for (const nr of process.argv.slice(2).map(Number)) { S.waehle(nr); const q = S.angaben(), f = q.fassung, E = [q, f].find((x) => x && x.haus.echt), first = E ? firstlage(E.haus) : null, fertig = (x) => normalize({ haus: x.haus, dach: x.dach, anbauten: x.anbauten, neben: [], seiten: seiten(x.achsen), schornstein: { an: true, ...(first ? { x: first[0], y: first[1] } : {}) } }); const e = E ? fertig(E) : null, anders = (w) => (e ? normalize({ ...e, haus: andereHoehen(e.haus, w) }) : null); aus[nr] = { echt: e, einfach: fertig([q, f].find((x) => x && !x.haus.echt)), hoch: e && anders({ gh: e.haus.gh + 0.6 }), mehr: e && anders({ g: e.haus.g + 1 }) }; }
console.log(JSON.stringify(aus));

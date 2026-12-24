// Angaben für Häuser der Testkachel, wie sie die Adresssuche übernimmt, als JSON: { Nummer: { echt, einfach } }.
// Aufruf: node --import ./test/register.mjs test/kachelhaus.mjs 17 98
import { kachel } from './kachel.mjs';
import { normalize } from '../js/params.js';
import { firstlage } from '../js/haus/echtplan.js';
const { S } = kachel(), aus = {}, seiten = (n) => ({ v: { auto: true, n: n.v, tuer: 0.5 }, r: { auto: true, n: n.r }, h: { auto: true, n: n.h }, l: { auto: true, n: n.l } });
for (const nr of process.argv.slice(2).map(Number)) { S.waehle(nr); const q = S.angaben(), f = q.fassung, E = [q, f].find((x) => x && x.haus.echt), first = E ? firstlage(E.haus) : null, fertig = (x) => normalize({ haus: x.haus, dach: x.dach, anbauten: x.anbauten, neben: [], seiten: seiten(x.achsen), schornstein: { an: true, ...(first ? { x: first[0], y: first[1] } : {}) } }); aus[nr] = { echt: E ? fertig(E) : null, einfach: fertig([q, f].find((x) => x && !x.haus.echt)) }; }
console.log(JSON.stringify(aus));

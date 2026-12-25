// Grundstücke für regler_test.py: Haustypen mit Nachbarn aller Arten, Häuser aus der Suche mit Nachbarn. Ausgabe: JSON.
import { kachel } from './kachel.mjs';
import { normalize, VORLAGEN, ausVorlage } from '../js/params.js';
import { mitHaustuer } from '../js/adresse/hausform.js';
import { andereDachform } from '../js/haus/dachwahl.js';
const Z = [];
VORLAGEN.forEach((v, i) => { const p = JSON.parse(JSON.stringify(ausVorlage(v.id))), h = p.haus, w = VORLAGEN[(i + 3) % 10].o, x = h.l / 2 + 8; p.neben = [{ art: 'haus', x, y: 0, haus: w.haus || h, dach: w.dach || p.dach }, { art: ['garage', 'schuppen', 'carport'][i % 3], x: -x + 2, y: 0 }, ...(i % 2 ? [{ art: 'haus', an: 'l', haus: { ...h }, dach: { ...p.dach } }] : [])]; p.gauben = [...p.gauben, { art: 'schlepp', seite: 'h', x: 0.5, b: 2 }]; p.dachfenster = [{ seite: 'h', x: 0.2, y: 0.5, b: 1, h: 1.4 }]; if (i % 4 === 1) p.garten = { ...p.garten, hang: { x: 0, y: 12 } }; Z.push({ name: `Vorlage ${v.id}`, p: normalize(p) }); });
const { S, E } = kachel(), weit = (a, b) => Math.hypot(a.c[0] - b.c[0], a.c[1] - b.c[1]), seiten = (n) => ({ v: { auto: true, n: n.v, tuer: 0.5 }, r: { auto: true, n: n.r }, h: { auto: true, n: n.h }, l: { auto: true, n: n.l } });
const H = E.filter((q) => q.art === 'haus' && Math.max(q.A.l, q.A.b) < 30);
for (let j = 0; j < H.length; j += 7) { const h = H[j], nah = E.filter((q) => q !== h && weit(q, h) < (q.art === 'haus' ? 18 : 24)).sort((a, b) => weit(a, h) - weit(b, h)).slice(0, 3); S.waehle(h.i); S.gewaehlt = [h.i, ...nah.map((q) => q.i)]; S.rechne(); const q = S.angaben(); let p = mitHaustuer(normalize({ ...q, seiten: seiten(q.achsen), fassung: q.fassung ? { ...q.fassung, seiten: seiten(q.fassung.achsen) } : null, garten: { hang: j % 3 ? q.hang : { x: 0, y: 8 } } })); if (p.haus.echt && j % 2) { const n = andereDachform(p.haus, '0_0', 'walm'); if (n) p = normalize({ ...p, haus: n }); } Z.push({ name: `Suche ${h.i}`, p }); }
console.log(JSON.stringify(Z));

// Passprobe für den Klick: ein Stück Dach mit Fensteröffnung und Gaubentasche, dazu Dachfenster und Gaubenfenster mit je drei
// Nasen- bzw. Rippenhöhen (ein bis drei Punkte). Aufruf: node --import ./test/register.mjs werkzeug/passprobe_klick.mjs <Ordner>
import '../test/laden.mjs';
import fs from 'node:fs';
import { poly2, rechteck, prisma, union3, diff3, lege, schiebe3, quader, netz, stuecke3, kasten3, vol3, inter3, putze3, freeAll } from '../js/lib/geo.js';
import { dachfenster, dachoeffnung } from '../js/haus/dachfenster.js';
import { fensterMasse, KLICK } from '../js/haus/fenstermasse.js';
import { gaubenfront } from '../js/haus/bau.js';
import { writeSTL } from '../js/lib/stl.js';
import { writeProject } from '../js/lib/b3mf.js';
import { weissDruck, DACHDRUCK } from '../js/export.js';
import { HAUSFARBE } from '../js/params.js';
const aus = process.argv[2] || 'test/aus/klick'; fs.mkdirSync(aus, { recursive: true });
const grad = 42, RAD = Math.PI / 180, c = Math.cos(grad * RAD), s = Math.sin(grad * RAD), H = 2.2, B = 30, b = 11, h = 15;
// Dachstück: Keil mit 42° Neigung, innen hohl, hinten eine senkrechte Wand
const T = 21, z0 = 3, zt = z0 + (T * s) / c, hinten = T + 4.6, aussen = [[0, 0], [hinten, 0], [hinten, zt], [T, zt], [0, z0]], Hz = H / c, innen = [[1.6, -1], [T, -1], [T, zt - Hz], [1.6, z0 - Hz + (1.6 * s) / c]];
const quer = (P, x0, x1) => lege(prisma(poly2([P]), x0, x1), [0, 1, 0], [0, 0, 1], [1, 0, 0], [0, 0, 0]);
let dach = diff3(quer(aussen, -B / 2, B / 2), quer(innen, -B / 2 + 1.6, B / 2 - 1.6));
const M = fensterMasse(b, h), l = T / c, mitte = l / 2, O = dachoeffnung({ b, h, lippe: H }), v0 = mitte - M.mitte; // v0: untere Kante der Öffnung auf der Schräge
const auf = (m) => lege(m, [1, 0, 0], [0, c, s], [0, -s, c], [0, v0 * c, z0 + v0 * s]);
dach = diff3(dach, union3(O.weg.map(auf)));
const teile = [{ name: 'Dachstueck', m: dach }];
for (const [i, n] of [0.25, 0.35, 0.45].entries()) teile.push({ name: `Dachfenster_${i + 1}`, m: dachfenster({ b, h, lippe: H, nase: n, punkte: i + 1 }).m });
// Tasche für die Gaubenfenster in der Rückwand, gleicher Schnitt wie im Dach (gaube in js/haus/dach.js)
const G = { feld: 15, hw: 11.5, z0: 4.4, art: 'schlepp' }, h2 = G.feld / 2 + 0.15, zs = G.z0 + G.hw - 2.8, hs = G.feld / 2 - 0.9, ch = Math.max(0, hs - 4), y = (q) => hinten - q;
dach = diff3(dach, union3([quer([[y(-2.5), G.z0 - 0.4], [y(2.1), G.z0 - 0.4], [y(2.1), G.z0 + G.hw - 1.95], [y(-2.5), G.z0 + G.hw + 2.65]].reverse(), -h2, h2), lege(prisma(poly2([[[-hs, G.z0], [hs, G.z0], [hs, zs - ch], [hs - ch, zs], [ch - hs, zs], [-hs, zs - ch]]]), -hinten + 2, -T + 1), [1, 0, 0], [0, 0, 1], [0, -1, 0], [0, 0, 0])])); teile[0].m = dach;
for (const [i, n] of [0.2, 0.3, 0.4].entries()) teile.push({ name: `Gaubenfenster_${i + 1}`, m: gaubenfront(G, 'kreuz', n, i + 1).m });
for (const t of teile) { const k = kasten3(t.m); console.log(t.name, 'Stücke', stuecke3(t.m), k.map((q) => q.toFixed(2)).join(' '), `${vol3(t.m).toFixed(0)} mm³`); t.netz = netz(putze3(t.m)); fs.writeFileSync(`${aus}/${t.name}.stl`, writeSTL([{ positions: t.netz.positions, indices: t.netz.indices, offset: [0, 0, 0] }])); }
// Sitz prüfen: Fenster an seinen Platz legen, Durchdringung nur an der vorgespannten Zunge erlaubt
const F = teile[2].m, drin = lege(F, [-1, 0, 0], [0, c, s], [0, s, -c], [0, v0 * c - s * KLICK.rand, z0 + v0 * s + c * KLICK.rand]), q = inter3(drin, dach); console.log('Durchdringung im Sitz:', q.isEmpty() ? 'keine' : `${vol3(q).toFixed(3)} mm³ ${kasten3(q).map((z) => z.toFixed(2)).join(' ')}`);
void rechteck; void schiebe3; void quader;
// Projektdatei: alles auf einer Platte, eine Farbe
const L = [[128, 118], [100, 92], [113, 92], [126, 92], [142, 94], [160, 94], [178, 94]], f = HAUSFARBE, bild = (n) => { try { return new Uint8Array(fs.readFileSync(`${aus}/bild_${n}.png`)); } catch (e) { return null; } }, gross = bild(512), kleinB = bild(128);
const objects = teile.map((t, i) => { const k = kasten3(t.m); void k; return { name: t.name.replace('Dachstueck', 'Dachstück').replace('_', ' '), x: L[i][0], y: L[i][1], settings: i ? weissDruck('0.16', false) : DACHDRUCK, parts: [{ name: t.name, slot: 1, positions: t.netz.positions, indices: t.netz.indices }] }; });
const r = writeProject({ title: 'Passprobe Klick', plates: [{ name: 'Passprobe', tower: null, objects }], thumbs: gross && kleinB ? [[gross, kleinB]] : null, description: 'Passprobe für Dachfenster und Gaubenfenster, Hausgenerator, 3D-Druckservice Rostock', filaments: [{ color: f.color, label: f.label, kind: f.kind }], process: { enable_prime_tower: '0' } });
fs.writeFileSync(`${aus}/Passprobe_Dachfenster_Klick.3mf`, r.bytes); console.log('Projektdatei', r.bytes.length); freeAll();

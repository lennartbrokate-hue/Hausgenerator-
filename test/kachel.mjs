// Testkachel der amtlichen 3D-Gebäude (Rostock, © GeoBasis-DE / BKG 2026, CC BY 4.0) als Adresssuche ohne Netz und ohne Oberfläche.
import './laden.mjs';
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { parseContent } from '../js/adresse/tiles3d.js';
import { sammle, fertigen } from '../js/adresse/gebaeude.js';
import { inMeter, gebaeudeart } from '../js/adresse/hausform.js';
import { Adresssuche } from '../js/adresse/suche.js';
import { zufall } from '../js/params.js';
import { ausSuche } from './zufallshaus.mjs';

/** { G: Gebäude in Grad, S: Adresssuche mit allen Gebäuden, E: je Gebäude Nummer, Art, Auswertung und Mitte, W: Straßen rund um den Fichtenweg (OpenStreetMap, ODbL) in Metern } */
export function kachel() {
  const buf = gunzipSync(fs.readFileSync(new URL('./daten/10_695_895.glb.gz', import.meta.url))), alle = new Map(); sammle(parseContent(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), { transform: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 3941416, 726944.625, 4944959.5, 1] }), alle);
  const G = fertigen(alle, null), el = { addEventListener() {}, innerHTML: '', querySelector: () => ({}) }, S = new Adresssuche({ form: el, feld: el, ziel: el, melde() {}, nimm() {} }), f = G[0].faces[0][0]; S.G = G.map((g) => inMeter(g, f[0], f[1])); S.W = []; S.o = { text: '', strasse: '' };
  const W = JSON.parse(fs.readFileSync(new URL('./daten/strassen.json', import.meta.url))).elements.filter((e) => e.geometry).map((e) => ({ name: e.tags.name || '', art: e.tags.highway, P: e.geometry.map((g) => [(g.lon - f[1]) * 111320 * Math.cos((f[0] * Math.PI) / 180), (g.lat - f[0]) * 110574]) }));
  return { G, S, W, E: S.G.map((g, i) => { const Q = g.F.flatMap((q) => q[0]); return { i, art: gebaeudeart(S.einzeln(i)), A: S.einzeln(i), c: [0, 1].map((k) => Q.reduce((a, q) => a + q[k], 0) / Q.length) }; }) };
}

/** Häuser der Kachel der Reihe nach, jedes mit beliebigen Nachbarn, Vorderseite, Hang und Zubehör: nr → { p: Angaben, i: Nummer des Gebäudes }. */
export function suchhaeuser() {
  const { S, E } = kachel(), H = E.filter((q) => q.art === 'haus' && Math.max(q.A.l, q.A.b) < 40);
  return (nr) => {
    const r = zufall(nr * 31 + 5), h = H[nr % H.length], nah = E.filter((q) => q !== h && Math.hypot(q.c[0] - h.c[0], q.c[1] - h.c[1]) < (q.art === 'haus' ? 18 : 24)).filter(() => r() < 0.6).slice(0, 5);
    S.waehle(h.i); S.gewaehlt = [h.i, ...nah.map((q) => q.i)]; S.rechne(); if (r() < 0.5) S.vorn = Math.floor(r() * 4); let q = S.angaben(); if (q.fassung && !q.haus.echt && r() < 0.6) { const f = q.fassung; q = { ...q, ...f, neben: [...f.neben, ...q.neben.map((n) => ({ ...n, x: n.x + f.d[0], y: n.y + f.d[1] }))] }; } return { p: ausSuche(q, nr), i: h.i };
  };
}

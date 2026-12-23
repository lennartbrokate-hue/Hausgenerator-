// bau.js – setzt aus dem Bauplan alle Teile zusammen: Haus, Dächer, Gaubenfronten, Balkone, Carports, Grundplatte.
//
// Jedes Teil liegt in seiner Drucklage vor (steht oder liegt auf z = 0); lage ist die Matrix (spaltenweise, 16 Zahlen),
// die es an seinen Platz am fertigen Haus bringt.
import { DRUCK as D, HAUSFARBE, zufall } from '../params.js';
import { rechteck, rechtecke, poly2, union2, diff2, offset2, prisma, quader, huelle, union3, diff3, lege, schiebe3, drehe3, istLeer, stuecke3, kasten3, ohneSplitter } from '../lib/geo.js';
import { bauplan, ort, wandhoehe, pfosten } from './plan.js';
import { gartenplan } from './garten.js';
import { grundplatte } from './platte.js';
import { fassade, wand3, eckstueck } from './fassade.js';
import { kappe, dachplatte, plattenlage, federn, federring, frontUmriss, feldMitten } from './dach.js';

const W = D.wand;
const matrix = (U, V, N, O) => [...U, 0, ...V, 0, ...N, 0, ...O, 1];
/** Matrix aus Drehung (Vierteldrehungen um z) und Verschiebung. */
const dreh4 = (n, O) => { const [c, s] = [[1, 0], [0, 1], [-1, 0], [0, -1]][((n % 4) + 4) % 4]; return matrix([c, s, 0], [-s, c, 0], [0, 0, 1], O); };
const mal = (A, B) => { const C = new Array(16).fill(0); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let l = 0; l < 4; l++) C[j * 4 + i] += A[l * 4 + i] * B[j * 4 + l]; return C; };

/** Die beiden Wände an der Ecke s (0 links, 1 rechts) der Wand w, je mit der Lage der Ecke auf ihr. */
function eckwaende(P, w, s) {
  const um = w.haupt ? { v: ['l', 'r'], r: ['v', 'h'], h: ['r', 'l'], l: ['h', 'v'] }[w.id][s] : `A${w.anbau.i}${s ? 'r' : 'l'}`, n = P.waende.find((q) => q.id === um);
  return [[w, s ? w.len : 0], [n, s ? 0 : n.len]];
}
/** Liegt an der Ecke in dieser Höhe ein Dach oder Balkon an? */
function anliegend(P, w0, s, z0, z1) {
  return eckwaende(P, w0, s).some(([w, u]) => (w.frei || []).some((q) => { const us = q.map((c) => c[0]), vs = q.map((c) => c[1]); return u > Math.min(...us) - 0.5 && u < Math.max(...us) + 0.5 && z1 > Math.min(...vs) && z0 < Math.max(...vs); }));
}

/** Hauskörper: Wände mit Relief, Durchgänge, Federn fürs Dach und Stufen. Lage wie am fertigen Haus. */
export function hauskoerper(P, G) {
  const { p, k } = P, waende = [], weg = [], dazu = [], flaechen = [], fehlt = [], nummer = { ok: !p.text.nummer.trim() };
  const ebenen = P.zF.slice(1, p.haus.g + 1), rnd = zufall(p.licht.wuerfel);
  const mitTuer = P.waende.find((w) => w.haupt && w.oeffnungen.some((o) => o.a === 'tuer'));
  for (const w of P.waende) {
    const an = w.anbau, c = { k, sockel: P.zF[0], grenze: an && an.art !== 'quer' ? null : P.zF[1], ebenen: an && an.art !== 'quer' ? [] : ebenen, unten: p.fassade.unten, oben: an && an.art !== 'quer' ? p.fassade.unten : p.fassade.oben, fenster: p.fassade.fenster, laeden: p.fassade.laeden && !an, nummer: w === mitTuer ? p.text.nummer : '', bilder: p.licht.gardinen, rnd };
    if (!an && p.haus.g === 1 && w.oben.every((q) => q[1] < 1)) c.oben = c.unten; // ohne Obergeschoss kein Wechsel des Materials
    const f = fassade(w, c); fehlt.push(...f.fehlt); if (c.nummerOk) nummer.ok = true;
    // Vorder- und Rückwand gehen über die Ecken, die Seitenwände enden kurz davor; Anbauten greifen ins Haupthaus ein
    const e = 0.6, kurz = !an ? (w.id === 'l' || w.id === 'r' ? [e, e] : [0, 0]) : w.lage === 'a' ? [0, 0] : w.lage === 'l' ? [-e, e] : [e, -e];
    waende.push(wand3(f, w.r, kurz)); flaechen.push({ w, f });
    if (!an ? w.id === 'v' || w.id === 'h' : w.lage === 'a') for (const [z0, z1, h, steht] of f.bander) for (const s of [0, 1]) { const c = ort(w.r, s ? w.len : 0, 0), q = s ? 1 : -1; if (anliegend(P, w, s, z0, z1)) continue; const zo = Math.min(z1, (an ? an.z : P.zT) + Math.min(...eckwaende(P, w, s).map(([x, u]) => wandhoehe(x.oben, Math.min(Math.max(u, 0.01), x.len - 0.01)))) - 0.05); if (zo > z0 + 0.6) dazu.push(eckstueck(c[0], c[1], w.r.u[0] * q + w.r.n[0], w.r.u[1] * q + w.r.n[1], z0, zo, h, steht)); }
  }
  // Pultdach: hohe Wand oben schräg abschneiden
  const dachL = (m) => schiebe3(drehe3(m, 0, 0, 90 * P.dach.dreh), 0, 0, P.zT);
  const inPlatte = (d, m) => { const L = plattenlage(d); return lege(m, L.U, L.V, L.N, L.O); };
  if (P.dach.typ === 'platte' && P.dach.t > 0) weg.push(dachL(inPlatte(P.dach, prisma(rechteck(-400, -400, 400, 400), 0, 200))));
  const fest = [];
  if (P.dach.typ === 'platte') fest.push(dachL(inPlatte(P.dach, prisma(federring(P.dach, 0), -0.8, D.plattenFeder)))); else {
    let f = federn(P.dach, 0); // über dem Durchgang zu einem Querbau gibt es keine Wand und keine Feder
    for (const A of P.anbauten.filter((q) => q.art === 'quer')) { const r = P.R[A.seite], a = ort(r, A.u0 + W - 0.2, 1), b = ort(r, A.u1 - W + 0.2, -W - 1), q = ((4 - P.dach.dreh) % 4), dr = ([x, y]) => [[x, y], [-y, x], [-x, -y], [y, -x]][q], c = dr(a), e = dr(b); f = diff3(f, quader(Math.min(c[0], e[0]), Math.min(c[1], e[1]), -5, Math.max(c[0], e[0]), Math.max(c[1], e[1]), 9)); }
    fest.push(dachL(f));
  }
  for (const A of P.anbauten) {
    if (A.art === 'quer') { if (A.tief > 9) fest.push(lege(federn({ ...A.d, a: A.tief / 2 }, 0), [P.R[A.seite].n[0], P.R[A.seite].n[1], 0], [P.R[A.seite].u[0], P.R[A.seite].u[1], 0], [0, 0, 1], [...ort(P.R[A.seite], (A.u0 + A.u1) / 2, A.tief / 2), P.zT])); continue; }
    const m = A.d.typ === 'platte' ? inPlatte(A.d, prisma(federring(A.d, 0), -0.8, D.plattenFeder)) : federn(A.d, 0); fest.push(anbauLage(P, A, m)); }
  for (const s of G.stufen) { const a = ort(s.r, s.u0, -0.6), b = ort(s.r, s.u1, s.t); fest.push(quader(Math.min(a[0], b[0]), Math.min(a[1], b[1]), P.boden, Math.max(a[0], b[0]), Math.max(a[1], b[1]), s.z)); }
  if (P.kabel) { // unten offener Ausschnitt, oben spitz und damit ohne Brücke
    const q = P.kabel, r = P.R[q.seite], h = D.kabel / 2; weg.push(lege(prisma(poly2([[[q.u - h, -9], [q.u + h, -9], [q.u + h, 3.2], [q.u, 3.2 + h], [q.u - h, 3.2]]]), -W - 2, 3), [r.u[0], r.u[1], 0], [0, 0, 1], [r.n[0], r.n[1], 0], [r.o[0], r.o[1], 0]));
  }
  let koerper = union3([...waende, ...dazu]); if (weg.length) koerper = diff3(koerper, union3(weg)); koerper = union3([koerper, ...fest]);
  if (P.pfosten.length && G.stufen.length) koerper = diff3(koerper, prisma(rechtecke(P.pfosten.map(([x, y]) => [x - 1.65, y - 1.65, x + 1.65, y + 1.65])), P.boden - 1, Math.max(...G.stufen.map((q) => q.z)) + 0.5));
  return { koerper, flaechen, fehlt, nummerOk: nummer.ok };
}

/** Achsenkreuz eines Anbaudachs → Hauslage. */
function anbauAchsen(P, A) {
  const r = P.R[A.seite], u = (A.u0 + A.u1) / 2, m = ort(r, u, A.tief / 2);
  return A.d.typ === 'platte' ? { X: [r.u[0], r.u[1], 0], Y: [-r.n[0], -r.n[1], 0], O: [m[0], m[1], A.z] } : { X: [r.n[0], r.n[1], 0], Y: [r.u[0], r.u[1], 0], O: [m[0], m[1], A.z] };
}
const anbauLage = (P, A, m) => { const q = anbauAchsen(P, A); return lege(m, q.X, q.Y, [0, 0, 1], q.O); };

/** Scheibe einer Gaubenfront, liegend (Rückseite auf dem Druckbett). */
function gaubenfront(G, art) {
  const giebel = G.art === 'sattel', dick = 2.0, F = poly2([frontUmriss(G)]), h = G.feld / 2, z0 = G.z0 - 0.4, oben = G.z0 + G.hw, S = rechteck(-h + 1.4, z0 + 1.8, h - 1.4, oben - (giebel ? 0.2 : 1.7)), b = G.feld - 2.8, H = oben - (giebel ? 0.2 : 1.7) - z0 - 1.8, fr = 0.8, st = [];
  const sp = art === 'eins' || b < 6 ? 1 : 2, rz = art === 'sprossen' && H > 9 ? 3 : art === 'kreuz' && H > 7.5 ? 2 : 1;
  for (let i = 1; i < sp; i++) { const x = -h + 1.4 + (b * i) / sp; st.push([x - 0.5, -99, x + 0.5, 99]); }
  for (let i = 1; i < rz; i++) { const y = z0 + 1.8 + (rz === 2 ? H * 0.62 : (H * i) / rz); st.push([-99, y - 0.5, 99, y + 0.5]); }
  const Q = diff2(offset2(S, -fr), rechtecke(st)), roh = giebel ? prisma(F, 0, dick) : huelle([-h, h].flatMap((x) => [[x, z0, 0], [x, z0, dick], [x, oben - dick, 0], [x, oben, dick]]));
  return { m: schiebe3(diff3(roh, union3([prisma(S, dick - 0.4, dick + 1), prisma(Q, 0.8, dick + 1)])), 0, -z0, 0), z0, dick, F, S, Q };
}

function balkon(q) {
  // Platte unten auf dem Druckbett, Zapfen für die Hauswand hinten (y = 0 ist die Wandebene, nach vorn −y)
  const b = q.b / 2, t = q.t, m = [quader(-b, -t, 0, b, -0.15, 2.0)], h = Math.max(8, q.hoch), ps = [], stab = 1.0, zo = 2 + h;
  for (const e of [-1, 1]) m.push(quader(e * (b - 4.5) - 1.95, -0.5, 0, e * (b - 4.5) + 1.95, W + 0.2, 1.7));
  const lauf = (x0, y0, x1, y1) => { const l = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.round((l - 1.4) / 2.6)), qx = x1 !== x0; for (let i = 1; i < n; i++) { const s = i / n, x = x0 + (x1 - x0) * s, y = y0 + (y1 - y0) * s; ps.push(qx ? [x - stab / 2, y - 0.6, x + stab / 2, y + 0.6] : [x - 0.6, y - stab / 2, x + 0.6, y + stab / 2]); } };
  const i = 0.75; lauf(-b + i, -t + i, b - i, -t + i); lauf(-b + i, -t + i, -b + i, -1.75); lauf(b - i, -t + i, b - i, -1.75); // hinten 1 mm Luft zu Läden und Gesims
  const ring = diff2(rechteck(-b, -t, b, -1), rechteck(-b + 1.5, -t + 1.5, b - 1.5, 9)), pf = [[-b, -t, -b + 1.5, -t + 1.5], [b - 1.5, -t, b, -t + 1.5], [-b, -2.5, -b + 1.5, -1], [b - 1.5, -2.5, b, -1]];
  m.push(prisma(rechtecke(ps), 1.9, zo - 1), prisma(rechtecke(pf), 1.9, zo), prisma(ring, zo - 1.3, zo));
  return union3(m);
}

/** Carport auf dem Kopf stehend: Dach auf dem Druckbett, Pfosten nach oben. */
function carport(A) {
  const b = (A.x1 - A.x0) / 2, t = (A.y1 - A.y0) / 2, m = [prisma(rechteck(-b, -t, b, t), 0, 2.0), prisma(diff2(rechteck(-b, -t, b, t), rechteck(-b + 1.4, -t + 1.4, b - 1.4, t - 1.4)), 1.9, 2.8)], pf = pfosten(b, t), h = 2.0 + A.z + D.rasen + 1.8;
  const n = Math.max(1, Math.round((2 * t) / 11)); for (let i = 1; i < n; i++) { const y = -t + (2 * t * i) / n; m.push(prisma(rechteck(-b + 1, y - 0.7, b - 1, y + 0.7), 1.9, 2.8)); }
  m.push(prisma(rechtecke(pf.map(([x, y]) => [x - 1.4, y - 1.4, x + 1.4, y + 1.4])), 1.9, h));
  return { m: union3(m), h };
}

/** Alle Teile des Modells. Ergebnis: { P, G, teile, flaechen, hinweise }. */
export function baue(p) {
  const P = bauplan(p), G = gartenplan(P), hin = P.hinweise, teile = [], f = p.farben, dazu = (t) => { if (t.stuecke === 1) t.m = ohneSplitter(t.m); teile.push(t); return t; };
  const farbe = (x) => (x === 'haus' ? HAUSFARBE.id : x === 'dach' ? f.dach : x);
  const H = hauskoerper(P, G);
  if (H.fehlt.length) hin.push({ art: 'warn', text: `Diese Zeichen gibt es in der Schrift nicht: ${[...new Set(H.fehlt)].join(' ')}` });
  if (!H.nummerOk) hin.push({ art: 'warn', text: P.waende.some((w) => w.haupt && w.oeffnungen.some((o) => o.a === 'tuer')) ? 'Neben der Haustür ist kein Platz für die Hausnummer.' : 'Die Hausnummer sitzt neben der Haustür, hier fehlt aber eine Haustür.' });
  dazu({ id: 'haus', gruppe: 'haus', name: 'Haus', farbe: HAUSFARBE.id, m: schiebe3(H.koerper, 0, 0, -P.boden), lage: matrix([1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, P.boden]), stuecke: 1 });

  // ---------------------------------------------------------------- Dach des Haupthauses
  const d = P.dach, q0 = d.dreh % 4, lageDach = dreh4(q0, [0, 0, P.zT]);
  let kamin = null;
  if (p.schornstein.an) {
    const wx = -P.L / 2 + p.schornstein.x * P.L, wy = -P.B / 2 + p.schornstein.y * P.B, [cx, cy] = [[wx, wy], [wy, -wx], [-wx, -wy], [-wy, wx]][q0], b = Math.max(6.4, 0.95 * P.k), t = Math.max(5.4, 0.62 * P.k), quer = q0 % 2 === 1;
    const kb = quer ? t : b, kt = quer ? b : t, first = d.typ === 'kappe' ? d.hf : (cy + d.b) * d.t + d.dick;
    const lx = d.typ === 'kappe' ? Math.max(4, (d.xaussen ? d.a - (d.hf - d.c0) / d.t * 0.35 : d.a - W - 2) - kb / 2) : d.a - 4 - kb / 2, x = Math.min(Math.max(cx, -lx), lx), y = Math.min(Math.max(cy, -d.b + kt / 2 + 3), d.b - kt / 2 - 3);
    const hoehe = d.typ === 'kappe' ? Math.min(d.hf + Math.max(4, 0.55 * P.k), Math.min(...d.aussen.map((g) => g.z0 - (Math.max(0, Math.abs(y) - kt / 2) - g.r0) * g.t)) + 2.6 * P.k) : first + Math.max(6, 0.9 * P.k);
    kamin = { x, y, b: kb, t: kt, hoch: hoehe };
  }
  if (d.typ === 'kappe') dazu({ id: 'dach', gruppe: 'dach', name: 'Dach', farbe: f.dach, m: kappe(d, { gauben: P.gauben, kamin }), lage: lageDach, stuecke: 1 });
  else { const L = plattenlage(d); dazu({ id: 'dach', gruppe: 'dach', name: 'Dach', farbe: f.dach, m: dachplatte(d, { kamin }), lage: mal(lageDach, matrix(L.U, L.V, L.N, L.O)), stuecke: 1 }); }

  // ---------------------------------------------------------------- Dächer der Anbauten
  P.anbauten.forEach((A, i) => {
    if (A.art === 'quer') return;
    const q = anbauAchsen(P, A), M = matrix(q.X, q.Y, [0, 0, 1], q.O), name = { anbau: 'Dach Anbau', garage: 'Dach Garage', winter: 'Dach Wintergarten' }[A.art], weiss = A.winter, L = A.d.typ === 'platte' ? plattenlage(A.d) : null;
    const t = dazu({ id: `dach-a${i}`, gruppe: weiss ? 'weiss' : 'dach', name, farbe: weiss ? HAUSFARBE.id : f.dach, m: L ? dachplatte(A.d, { glas: weiss }) : kappe(A.d, { start: 11 + i }), lage: L ? mal(M, matrix(L.U, L.V, L.N, L.O)) : M, stuecke: 1, anbau: A });
    if (weiss && A.d.glasfelder) t.front = { ...A.d.glasfelder, z0: 0 };
  });

  // ---------------------------------------------------------------- Gaubenfronten
  P.gauben.forEach((Ga, i) => {
    if (Ga.art === 'zwerch' || Ga.art === 'quer') return;
    const r = P.R[Ga.seite], g = gaubenfront(Ga, p.fassade.fenster);
    feldMitten(Ga).forEach((u, j) => { const c = ort(r, u, -Ga.qf - g.dick); dazu({ id: `front${i}-${j}`, gruppe: 'weiss', name: 'Gaubenfenster', farbe: HAUSFARBE.id, m: g.m, lage: matrix([r.u[0], r.u[1], 0], [0, 0, 1], [r.n[0], r.n[1], 0], [c[0], c[1], P.zT + g.z0]), stuecke: 1, front: g }); });
  });

  // ---------------------------------------------------------------- Balkone und Carports
  P.balkone.forEach((q, i) => {
    const r = q.w.r, c = ort(r, q.u, 0), fb = farbe(f.balkon);
    dazu({ id: `balkon${i}`, gruppe: f.balkon === 'haus' ? 'weiss' : f.balkon === 'dach' ? 'dach' : 'extra', name: 'Balkon', farbe: fb, m: balkon({ ...q, hoch: 0.95 * P.k }), lage: matrix([r.u[0], r.u[1], 0], [-r.n[0], -r.n[1], 0], [0, 0, 1], [c[0], c[1], q.z - 2.4]), stuecke: 1 });
  });
  P.carports.forEach((A, i) => {
    const q = carport(A), fb = farbe(f.carport);
    dazu({ id: `carport${i}`, gruppe: f.carport === 'haus' ? 'weiss' : f.carport === 'dach' ? 'dach' : 'extra', name: 'Carport', farbe: fb, m: q.m, lage: matrix([1, 0, 0], [0, -1, 0], [0, 0, -1], [(A.x0 + A.x1) / 2, (A.y0 + A.y1) / 2, A.z + 2.0]), stuecke: 1 });
  });

  // ---------------------------------------------------------------- Grundplatte mit Garten
  const B = grundplatte(P, G); if (B.fehlt.length) hin.push({ art: 'warn', text: `Diese Zeichen gibt es in der Schrift nicht: ${[...new Set(B.fehlt)].join(' ')}` });
  let platte = B.platte; const zU = -D.rasen - D.platte;
  const loecher = P.pfosten.map(([x, y]) => [x - 1.65, y - 1.65, x + 1.65, y + 1.65]);
  if (loecher.length) platte = diff3(platte, prisma(rechtecke(loecher), -D.rasen - 2.0, 1));
  const garten = loecher.length ? diff3(B.garten, prisma(rechtecke(loecher), -D.rasen - 1, 3)) : B.garten, mP = matrix([1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, zU]);
  dazu({ id: 'platte', gruppe: 'platte', name: 'Grundplatte', farbe: f.platte, m: schiebe3(platte, 0, 0, -zU), lage: mP, stuecke: 1 });
  dazu({ id: 'garten', gruppe: 'platte', name: 'Garten', farbe: f.garten, m: schiebe3(garten, 0, 0, -zU), lage: mP, stuecke: 0 });
  if (P.schriftPasst === false) hin.push({ art: 'warn', text: 'Der Text am Sockel ist zu lang und wird abgeschnitten.' });
  return { P, G, teile, flaechen: H.flaechen, hinweise: hin };
}
export { stuecke3, kasten3, istLeer };

// fassade.js – eine Hauswand als Relief: Fenster und Türen dünn (hell), Mauerwerk dick (glimmt nur).
//
// Alles liegt in der Wandebene (u nach rechts, v nach oben) und wird in Stufen von 0,4 mm beschrieben:
//   A[i] außen vertieft zwischen i·0,4 und (i+1)·0,4 mm, I[i] innen vertieft, E[i] außen erhaben.
// Wo beim Drucken Material über Luft liegt (Sturz, Fuge, Fensterbank), laufen die Kanten schräg zu (gekippt in geo.js):
// So steigen alle Unterseiten unter 45° und brauchen keine Stützen.
import { DRUCK as D } from '../params.js';
import { poly2, rechteck, rechtecke, kreis2, union2, diff2, inter2, offset2, schiebe2, geoeffnet, istLeer, leer2, bounds2, huelle, lege, prisma, union3, diff3, stapel3, stuecke3, gekippt, EPS } from '../lib/geo.js';
import { textStraight } from '../lib/text.js';

const ST = D.stufe, stufen = (x) => Math.round(x / ST);

export class Lagen {
  constructor() { this.A = []; this.I = []; this.E = []; }
  /** Vertiefung S von der Tiefe von bis zur Tiefe bis (art 'A' außen, 'I' innen). */
  mulde(art, S, von, bis) {
    if (istLeer(S)) return;
    const a = stufen(von), L = this[art];
    for (let i = a; i < stufen(bis); i++) (L[i] ||= []).push(i === a ? S : inter2(S, schiebe2(S, 0, -(i - a) * ST)));
  }
  /** Erhabenes Teil S; steht = true: es beginnt auf dem Druckbett und braucht unten keine Schräge. */
  erhaben(S, von, bis, steht = false) {
    if (istLeer(S)) return;
    const a = stufen(von);
    for (let i = a; i < stufen(bis); i++) (this.E[i] ||= []).push(i === a || steht ? S : inter2(S, schiebe2(S, 0, (i - a) * ST)));
  }
  /** Flächen je Stufe, streng ineinander geschachtelt (keine Hinterschneidung, keine zusammenfallenden Ränder). */
  fertig(U, loch, glatt = leer2()) { // glatt: hier liegt ein anderes Teil an, nichts steht vor
    if (!istLeer(loch) || !istLeer(glatt)) { const g = union2([offset2(loch, 0.45), glatt]); this.E = this.E.map((L) => L.map((e) => offset2(offset2(diff2(e, g), -0.4), 0.4))); }
    const tief = (L) => {
      const out = []; for (let i = L.length - 1; i >= 0; i--) out[i] = union2([...(L[i] || []), ...(out[i + 1] ? [out[i + 1]] : [])]);
      for (let i = 1; i < out.length; i++) { const v = out[i - 1]; out[i] = inter2(out[i], offset2(inter2(v, schiebe2(v, 0, -ST)), -EPS)); }
      return out;
    };
    const A = tief(this.A), I = tief(this.I), E = []; let vor = diff2(U, A[0] || leer2());
    for (let i = 0; i < this.E.length; i++) { const e = inter2(union2(this.E.slice(i).flat()), offset2(vor, -EPS)); if (istLeer(e)) break; E.push(e); vor = inter2(e, schiebe2(e, 0, ST)); }
    return { A, I, E };
  }
}

const zoll = (o) => rechteck(o.u - o.b / 2, o.v0, o.u + o.b / 2, o.v1);
/** Umriss einer Öffnung. */
export function oeffnungsflaeche(o) {
  if (o.a === 'rund') return kreis2(o.b / 2, o.u, o.v0 + o.h / 2, 40);
  if (o.a === 'bogen') {
    const r = o.b / 2, stich = Math.min(r, o.h * 0.42), R = (r * r + stich * stich) / (2 * stich), cy = o.v1 - R, p = [[o.u - r, o.v0], [o.u + r, o.v0]];
    const w = Math.asin(Math.min(1, r / R)); for (let i = 0; i <= 20; i++) { const a = w - (2 * w * i) / 20; p.push([o.u + R * Math.sin(a), cy + R * Math.cos(a)]); }
    return poly2([p]);
  }
  return zoll(o);
}

/** Scheiben einer Öffnung: Fläche ohne Rahmen und Sprossen. */
function scheiben(o, art, S) {
  const fr = Math.min(1.3, Math.max(0.9, o.b * 0.085)), m = D.sprosse, bi = o.b - 2 * fr, hi = o.h - 2 * fr, stege = [], x0 = o.u - bi / 2, y0 = o.v0 + fr;
  let sp = 1, rz = [];
  if (o.a === 'terrasse') { sp = Math.max(2, Math.round(o.b / 9.5)); if (o.b < 9) sp = o.b < 6.5 ? 1 : 2; if (art === 'sprossen') rz = [0.36, 0.68]; }
  else if (o.a === 'rund') { sp = art === 'eins' ? 1 : 2; rz = art === 'eins' ? [] : [0.5]; }
  else if (art === 'eins') sp = o.b > 1.7 * o.h ? 2 : 1;
  else if (art === 'zwei') sp = o.b < 7 ? 1 : Math.max(2, Math.round(o.b / Math.max(8, 0.62 * o.h)));
  else if (art === 'kreuz') { sp = o.b < 6.6 ? 1 : Math.max(2, Math.round(o.b / Math.max(7.5, 0.7 * o.h))); if (o.h > 8) rz = [0.64]; }
  else { sp = Math.min(6, Math.max(2, Math.round(bi / 4.1))); const n = Math.min(5, Math.max(2, Math.round(hi / 4.2))); for (let i = 1; i < n; i++) rz.push(i / n); }
  while (sp > 1 && (bi - (sp - 1) * m) / sp < 2.1) sp--;
  for (let i = 1; i < sp; i++) { const x = x0 + (bi * i) / sp; stege.push([x - m / 2, o.v0 - 1, x + m / 2, o.v1 + 1]); }
  for (const q of rz) if (hi * Math.min(q, 1 - q) > 2.2) { const y = y0 + hi * q; stege.push([o.u - o.b, y - m / 2, o.u + o.b, y + m / 2]); }
  const P = diff2(offset2(S, -fr, 'Miter'), rechtecke(stege));
  return o.a === 'rund' || o.a === 'bogen' ? geoeffnet(P, 0.9) : P;
}

// ---------------------------------------------------------------------------
// Schattenbilder im Fenster: innen erhaben, nur bei Licht zu sehen
// ---------------------------------------------------------------------------
const punkte = (P, x, y, s, spiegel = 1) => P.map(([a, b]) => [x + a * s * spiegel, y + b * s]);
function schattenbild(art, u, v, h, spiegel) {
  const k = (r, x, y) => kreis2(r * h, u + x * h * spiegel, v + y * h, 24), p = (P) => poly2([punkte(P, u, v, h, spiegel)], 'NonZero');
  if (art === 'katze') return union2([k(0.27, 0, 0.24), p([[-0.27, 0], [0.27, 0], [0.2, 0.5], [-0.14, 0.62]]), k(0.19, -0.04, 0.72), p([[-0.22, 0.76], [-0.19, 1.0], [-0.05, 0.88]]), p([[0.13, 0.78], [0.12, 1.0], [-0.02, 0.88]]), p([[0.2, 0], [0.46, 0], [0.56, 0.2], [0.44, 0.22], [0.38, 0.12], [0.2, 0.13]])]);
  if (art === 'topf') return union2([p([[-0.17, 0], [0.17, 0], [0.23, 0.32], [-0.23, 0.32]]), p([[-0.05, 0.3], [0.05, 0.3], [0.05, 0.6], [-0.05, 0.6]]), k(0.15, -0.17, 0.55), k(0.16, 0.16, 0.58), k(0.18, 0, 0.8), p([[-0.05, 0.42], [-0.2, 0.5], [-0.12, 0.62], [0.12, 0.62], [0.2, 0.5], [0.05, 0.42]])]);
  if (art === 'lampe') return union2([rechteck(u - 0.42, v - 0.34 * h, u + 0.42, v + 1), p([[-0.09, -0.32], [0.09, -0.32], [0.3, -0.62], [-0.3, -0.62]]), k(0.09, 0, -0.62)]);
  // Weihnachten: Tannenbaum mit Topf, Stern am Faden, Schwibbogen mit Kerzen
  if (art === 'baum') return union2([p([[-0.1, 0], [0.1, 0], [0.13, 0.16], [-0.13, 0.16]]), ...[[0.14, 0.42, 0.36], [0.36, 0.33, 0.3], [0.56, 0.23, 0.32]].map(([y, w, t]) => p([[-w, y], [w, y], [0.02, y + t], [-0.02, y + t]])), stern(u, v + 0.92 * h, 0.12 * h)]);
  if (art === 'stern') return union2([rechteck(u - 0.4, v - 0.34 * h, u + 0.4, v + 1), stern(u, v - 0.56 * h, 0.3 * h)]);
  if (art === 'bogen') { // v = Fensterbank, h = Breite des Bogens
    const R = h / 2, B = diff2(inter2(diff2(kreis2(R, u, v, 48), kreis2(R - 1.0, u, v, 40)), rechteck(u - h, v, u + h, v + h)), rechteck(u - 0.01, v - 9, u + 0.01, v - 8)), L = [B, rechteck(u - R - 0.5, v - 1, u + R + 0.5, v + 1.0)], n = h > 13 ? 5 : 3;
    for (let i = 0; i < n; i++) { const w = Math.PI * (0.5 + ((i - (n - 1) / 2) / n) * 0.86), x = u + Math.cos(w) * (R - 0.5), y = v + Math.sin(w) * (R - 0.5); L.push(rechteck(x - 0.42, y, x + 0.42, y + 1.9)); }
    return union2(L);
  }
  return leer2();
}
const stern = (x, y, r) => poly2([Array.from({ length: 10 }, (_, i) => { const w = Math.PI / 2 + (i * Math.PI) / 5, q = i & 1 ? r * 0.46 : r; return [x + q * Math.cos(w), y + q * Math.sin(w)]; })]);
function gardine(o) {
  // seitlich geraffte Vorhänge
  const l = o.u - o.b / 2, b = o.b, h = o.h, f = [[0, 1.02], [0.36, 1.02], [0.3, 0.8], [0.19, 0.48], [0.15, 0.4], [0.2, 0.3], [0.24, -0.02], [0, -0.02]];
  return union2([poly2([f.map(([x, y]) => [l + x * b, o.v0 + y * h])]), poly2([f.map(([x, y]) => [l + (1 - x) * b, o.v0 + y * h])])]);
}

// ---------------------------------------------------------------------------
// Wandflächen
// ---------------------------------------------------------------------------
/** Reste schmaler als eine Fugenschräge entfernen, Ecken bleiben scharf. */
const ohneReste = (V) => offset2(offset2(V, -0.205), 0.205);
function klinker(R, v0, len, versatz = 0) {
  if (istLeer(R)) return leer2();
  const [x0, y0, x1, y1] = bounds2(R), H = 2.1, B = 5.8, f = 0.6, g = 0.5, r = [];
  const n0 = Math.floor((y0 - v0) / H), n1 = Math.ceil((y1 - v0) / H);
  for (let n = n0; n <= n1; n++) {
    const v = v0 + n * H; r.push([x0 - 1, v, x1 + 1, v + f]);
    for (let i = Math.floor(x0 / B) - 1; i <= Math.ceil(x1 / B) + 1; i++) { const u = versatz + i * B + (n & 1 ? B / 2 : 0); r.push([u - g / 2, v + f - 0.02, u + g / 2, v + H + 0.02]); }
  }
  return ohneReste(inter2(rechtecke(r), R));
}
function bretter(R, v0) {
  if (istLeer(R)) return leer2();
  const [x0, y0, x1, y1] = bounds2(R), H = 2.3, r = [];
  for (let n = Math.floor((y0 - v0) / H); n <= Math.ceil((y1 - v0) / H); n++) { const v = v0 + n * H; r.push([x0 - 1, v, x1 + 1, v + 0.65]); }
  return ohneReste(inter2(rechtecke(r), R));
}
const strebe = (x0, y0, x1, y1, b) => { const l = Math.hypot(x1 - x0, y1 - y0), n = [(-(y1 - y0) / l) * (b / 2), ((x1 - x0) / l) * (b / 2)]; return poly2([[[x0 - n[0], y0 - n[1]], [x1 - n[0], y1 - n[1]], [x1 + n[0], y1 + n[1]], [x0 + n[0], y0 + n[1]]].reverse()], 'NonZero'); };

/** Gefache eines Fachwerks: Fläche R ohne Balken. ebenen = Höhen der Schwellen und Rähme. */
export function gefache(R, w, ebenen, offen) {
  const b = 1.7, balken = [], schraeg = [], len = w.len, [, y0, , y1] = bounds2(R), E = ebenen.filter((e) => e > y0 + 6 && e < y1 - 5);
  const H = [y0, ...E, y1];
  balken.push([0, y0, b, y1], [len - b, y0, len, y1]);
  for (let s = 0; s + 1 < H.length; s++) {
    const a = H[s], z = H[s + 1], hs = z - a, F = offen.filter((o) => o.v0 < z - 1 && o.v1 > a + 1).sort((p, q) => p.u - q.u);
    if (s > 0) balken.push([0, a - b / 2, len, a + b / 2]); else balken.push([0, a, len, a + b]);
    if (s + 2 === H.length) balken.push([0, z - b, len, z]);
    // Ständer an Ecken und Öffnungen, dazwischen gleichmäßig
    const fest = [[0, b]]; for (const o of F) fest.push([o.u - o.b / 2 - b, o.u - o.b / 2], [o.u + o.b / 2, o.u + o.b / 2 + b]); fest.push([len - b, len]); fest.sort((p, q) => p[0] - q[0]);
    const felder = [];
    for (let i = 0; i + 1 < fest.length; i++) {
      const l = fest[i][1], r = fest[i + 1][0]; balken.push([fest[i][0], a, fest[i][1], z], [fest[i + 1][0], a, fest[i + 1][1], z]);
      const o = F.find((q) => Math.abs(q.u - (l + r) / 2) < 0.6 && Math.abs(q.b - (r - l)) < 0.6);
      if (o) { // Riegel über und unter dem Fenster, unter der Brüstung ein Andreaskreuz oder Ständer
        balken.push([l - 0.1, o.v1, r + 0.1, o.v1 + b]); if (o.v0 > a + 3) balken.push([l - 0.1, o.v0 - b, r + 0.1, o.v0]);
        const unten = o.v0 - b - (a + b * (s ? 0.5 : 1)); if (unten > 4.5 && r - l > 7) { const q0 = a + b * (s ? 0.5 : 1); schraeg.push([l, q0, r, o.v0 - b], [l, o.v0 - b, r, q0]); }
        continue;
      }
      if (r - l < 2.2) continue;
      const n = Math.max(1, Math.ceil((r - l + b) / 12.5)), fb = (r - l - (n - 1) * b) / n;
      for (let j = 0; j < n; j++) { const x = l + j * (fb + b); if (j) balken.push([x - b, a, x, z]); felder.push([x, x + fb]); }
    }
    felder.forEach(([l, r], i) => {
      const rand = i === 0 || i === felder.length - 1, m = a + hs * 0.5;
      if (rand && r - l > 4.5 && hs > 12) { const li = i === 0; schraeg.push(li ? [l, a + b, r, z - b] : [r, a + b, l, z - b]); if (hs / (r - l) > 2.4) balken.push([l - 0.1, m - b / 2, r + 0.1, m + b / 2]); }
      else if (hs > 11) balken.push([l - 0.1, m - b / 2, r + 0.1, m + b / 2]);
    });
  }
  const Bk = union2([rechtecke(balken), ...schraeg.map((q) => strebe(...q, b * 0.94))]);
  const rahmenF = diff2(R, offset2(R, -b, 'Miter')); // Balken entlang der Dachkante
  return geoeffnet(diff2(diff2(R, Bk), rahmenF), 1.0);
}

/**
 * Relief einer Wand. w = Wand aus dem Bauplan; c = { k, sockel, grenze, ebenen, unten, oben, fenster, laeden, nummer,
 * gardinen, rnd }. Ergebnis: { U, A, I, E, loch, fehlt } mit den Flächen je Stufe.
 */
export function fassade(w, c) {
  const L = new Lagen(), U = union2([poly2([w.umriss]), ...(w.zusatz || []).map((q) => poly2([q]))]), len = w.len, zS = c.sockel, boden = w.boden ?? -D.rasen, zu = boden - 5;
  const maske = [...(w.maske || []).map(([a, b, z, z0 = -5]) => rechteck(a, z0, b, z)), ...(w.maskenflaechen || []).map((q) => poly2([q]))], fehlt = [];
  const loch = union2((w.durchgang || []).map((q) => poly2([q])).concat((w.zapfen || []).map(([u, v]) => rechteck(u - 2.15, v - 1.05, u + 2.15, v + 1.05))));

  // Wintergarten: fast nur Glas
  if (w.glas) {
    const top = Math.min(...w.oben.map((q) => q[1])), hMin = w.anbau.z + top, n = Math.max(1, Math.round((len - 1.6) / 8.5)), f = (len - 2 * 1.6 - (n - 1) * 1.4) / n, r = [];
    for (let i = 0; i < n; i++) { const x = 1.6 + i * (f + 1.4); r.push([x, 1.4, x + f, 60]); }
    const innen = offset2(U, -1.9, 'Miter'), P = diff2(inter2(rechtecke(r), innen), rechteck(-1, 1.4 + (hMin - 3.4) * 0.34, len + 1, 1.4 + (hMin - 3.4) * 0.34 + 1.0));
    L.mulde('A', P, 0, 0.8); L.mulde('I', w.r.len > 6 ? inter2(P, rechteck(D.wand + 0.2, 0, len - D.wand - 0.2, 99)) : P, 0, 0.8);
    return { U, ...L.fertig(U, loch), loch, fehlt, bander: [], boden };
  }

  const offen = w.oeffnungen.map((o) => ({ ...o, S: oeffnungsflaeche(o) })), alleS = union2(offen.map((o) => o.S));
  const zoneU = c.unten === c.oben ? null : c.grenze;
  // Sockel: stehendes Band bis zum Fußboden
  if (zS > 1.3) L.erhaben(diff2(diff2(rechteck(-0.4, zu, len + 0.4, zS), union2(offen.filter((o) => o.v0 < zS - 0.2).map((o) => (o.g < 0 ? rechteck(o.u - o.b / 2 - 0.6, o.a === 'terrasse' ? zu - 4 : o.v0 - 0.6, o.u + o.b / 2 + 0.6, o.v1 + 0.6) : rechteck(o.u - o.b / 2 - 0.6, zu - 4, o.u + o.b / 2 + 0.6, 99))))), union2(maske)), 0, 0.4, true);
  if (zoneU) L.erhaben(diff2(diff2(rechteck(-0.4, zoneU - 0.8, len + 0.4, zoneU + 0.8), union2(offen.map((o) => offset2(o.S, 0.6)))), union2(maske)), 0, 0.4);

  const frei0 = diff2(U, union2([...maske, rechteck(-9, zu - 4, len + 9, zS > 1.3 ? zS : zu)]));
  const zonen = zoneU ? [[c.unten, inter2(frei0, rechteck(-9, zu - 4, len + 9, zoneU - 0.8)), true], [c.oben, inter2(frei0, rechteck(-9, zoneU + 0.8, len + 9, 999)), false]] : [[c.unten, frei0, true]];
  const matBei = (v) => (zoneU && v > zoneU ? c.oben : c.unten);

  // ---------------------------------------------------------------- Fenster, Türen, Tore
  const rand = []; // Flächen, die Mauerwerk und Bretter freilassen
  const ladenFlaechen = [];
  offen.forEach((o, i) => {
    const { S } = o, mat = matBei((o.v0 + o.v1) / 2), b2 = o.b / 2;
    if (o.a === 'tuer') {
      const griff = rechteck(o.u + b2 - 2.5, o.v0 + o.h * 0.42, o.u + b2 - 1.6, o.v0 + o.h * 0.42 + 2.2);
      const gy = o.v0 + o.h * 0.79, kr = Math.min(2.7, o.b * 0.26), kranz = c.weihnacht && kr > 1.7 ? diff2(kreis2(kr, o.u, gy, 28), kreis2(kr - 1.15, o.u, gy, 20)) : leer2(); // Weihnachtskranz auf dem Türblatt
      L.mulde('A', diff2(S, union2([griff, kranz])), 0, 0.4);
      const gb = Math.max(3, o.b * 0.52), gu = o.u, g0 = o.v0 + o.h * 0.58, g1 = o.v1 - 2.0;
      const G = diff2(rechteck(gu - gb / 2, g0, gu + gb / 2, g1), istLeer(kranz) ? rechtecke([...(gb > 5.6 ? [[gu - 0.45, g0 - 1, gu + 0.45, g1 + 1]] : []), ...(g1 - g0 > 6 ? [[gu - 9, (g0 + g1) / 2 - 0.45, gu + 9, (g0 + g1) / 2 + 0.45]] : [])]) : offset2(kranz, 0.25, 'Round'));
      if (g1 - g0 > 3) { L.mulde('A', G, 0.4, 0.8); L.mulde('I', G, 0, 0.8); }
      const f0 = o.v0 + 1.8, f1 = g0 - 1.4, fm = (f0 + f1) / 2; if (f1 - f0 > 5) L.mulde('A', rechtecke([[gu - gb / 2, f0, gu + gb / 2, fm - 0.55], [gu - gb / 2, fm + 0.55, gu + gb / 2, f1]]), 0.4, 0.8);
      if (mat !== 'fachwerk') { const R0 = rechteck(o.u - b2 - 1.3, o.v0, o.u + b2 + 1.3, o.v1 + 1.3); L.erhaben(diff2(R0, S), 0, 0.4); rand.push(R0); }
    } else if (o.a === 'tor') {
      L.mulde('A', S, 0, 0.4);
      const n = Math.max(3, Math.round(o.h / 4.4)), hh = o.h / n, fugen = []; for (let j = 1; j < n; j++) fugen.push([o.u - b2 + 0.8, o.v0 + j * hh - 0.35, o.u + b2 - 0.8, o.v0 + j * hh + 0.35]);
      L.mulde('A', rechtecke(fugen), 0.4, 0.8);
      const m = Math.max(3, Math.round(o.b / 6.5)), fb = (o.b - 2.4) / m, licht = []; if (hh > 3.6) for (let j = 0; j < m; j++) { const x = o.u - b2 + 1.2 + (j + 0.5) * fb; licht.push([x - fb / 2 + 0.7, o.v0 + (n - 2) * hh + 0.95, x + fb / 2 - 0.7, o.v0 + (n - 1) * hh - 0.95]); }
      const G = rechtecke(licht); L.mulde('A', G, 0.4, 0.8); L.mulde('I', G, 0, 0.8);
      if (mat !== 'fachwerk') { const R0 = rechteck(o.u - b2 - 1.2, o.v0, o.u + b2 + 1.2, o.v1 + 1.2); L.erhaben(diff2(R0, S), 0, 0.4); rand.push(R0); }
    } else {
      const P = scheiben(o, c.fenster, S); L.mulde('A', S, 0, 0.4); L.mulde('A', P, 0.4, 0.8);
      // innen: Vorhänge etwas dicker, Schattenbilder ganz dick, einzelne Fenster gedämpft
      const z = c.rnd(), z2 = c.rnd(), z3 = c.rnd(), matt = z > 0.86; let bild = leer2();
      if (c.bilder && o.a !== 'rund' && o.h > 9 && o.b > 8) {
        if (c.weihnacht) { // im Advent: Baum in der Terrassentür, sonst Schwibbogen, Stern oder kleiner Baum
          const br = Math.min(o.b * 0.8, 17); if (o.a === 'terrasse') bild = z2 < 0.7 ? schattenbild('baum', o.u + (z3 > 0.5 ? 1 : -1) * o.b * 0.22, o.v0, Math.min(o.h * 0.8, o.b * 0.9), 1) : leer2();
          else if (z2 < 0.36 && br > 8.4 && o.h > br * 0.72) bild = schattenbild('bogen', o.u, o.v0, br, 1); else if (z2 < 0.68) bild = schattenbild('stern', o.u + (o.b > 9 ? (z3 > 0.5 ? 1 : -1) * o.b * 0.21 : 0), o.v1, Math.min(9.5, o.h * 0.68, o.b * 0.85), 1); else if (z2 < 0.88) bild = schattenbild('baum', o.u, o.v0, Math.min(9.5, o.h * 0.72), 1);
        } else if (z2 < 0.17) bild = schattenbild('katze', o.u + (z3 - 0.5) * o.b * 0.35, o.v0, Math.min(6.4, o.h * 0.46), z3 > 0.5 ? 1 : -1);
        else if (z2 < 0.42) bild = schattenbild('topf', o.u + (z3 > 0.5 ? 1 : -1) * o.b * 0.2, o.v0, Math.min(6.6, o.h * 0.48), 1);
        else if (z2 < 0.55 && o.a !== 'terrasse') bild = schattenbild('lampe', o.u, o.v1, Math.min(8, o.h * 0.55), 1);
      }
      const K = c.bilder && o.a !== 'rund' && z < 0.7 && o.b > 6 && !(c.weihnacht && !istLeer(bild)) ? gardine(o) : leer2(), Q = geoeffnet(diff2(P, bild), 0.6);
      L.mulde('I', inter2(Q, K), 0, 0.4); L.mulde('I', diff2(Q, K), 0, matt ? 0.4 : 0.8);
      const modern = c.fenster === 'eins';
      if (o.a === 'rund') { if (mat !== 'fachwerk') { const R0 = kreis2(o.b / 2 + 1.2, o.u, o.v0 + o.h / 2, 40); L.erhaben(diff2(R0, S), 0, 0.4); rand.push(R0); } else rand.push(kreis2(o.b / 2 + 1.5, o.u, o.v0 + o.h / 2, 40)); return; }
      if (o.v0 > zS + 1.6 || o.a !== 'terrasse') { // Fensterbank
        const e = modern ? 0.2 : 0.8, R0 = rechteck(o.u - b2 - e, o.v0 - 1.2, o.u + b2 + e, o.v0); if (mat !== 'fachwerk' && o.a !== 'terrasse') { L.erhaben(R0, 0, modern ? 0.4 : 0.8); rand.push(R0); }
      }
      if (mat === 'putz' && !modern) { const R0 = diff2(offset2(S, 1.2), rechteck(o.u - b2 - 9, -99, o.u + b2 + 9, o.v0)); L.erhaben(diff2(R0, S), 0, 0.4); }
      if (mat === 'holz') { const R0 = diff2(offset2(S, 1.3), rechteck(o.u - b2 - 9, -99, o.u + b2 + 9, o.v0)); L.erhaben(diff2(R0, S), 0, 0.4); rand.push(R0); }
      if (mat === 'klinker' && o.a !== 'bogen') { // Rollschicht als Sturz
        const R0 = rechteck(o.u - b2 - 0.9, o.v1, o.u + b2 + 0.9, o.v1 + 3.0), f = []; f.push([o.u - b2 - 0.9, o.v1 + 2.5, o.u + b2 + 0.9, o.v1 + 3.0]);
        const n = Math.max(3, Math.round((o.b + 1.8) / 2)), s = (o.b + 1.8) / n; for (let j = 0; j <= n; j++) f.push([o.u - b2 - 0.9 + j * s - 0.25, o.v1 + 0.3, o.u - b2 - 0.9 + j * s + 0.25, o.v1 + 2.6]);
        L.mulde('A', ohneReste(inter2(rechtecke(f), diff2(U, union2(maske)))), 0, 0.4); rand.push(offset2(R0, 0.05));
      }
      if (mat === 'klinker' && o.a === 'bogen') rand.push(offset2(S, 0.7));
      if (c.laeden && o.a !== 'terrasse' && mat !== 'fachwerk') {
        const lb = Math.min(o.b * 0.5, 7); const paar = [-1, 1].map((e) => { const x = o.u + e * (b2 + 1.5 + lb / 2); return [x - lb / 2, o.v0, x + lb / 2, o.v1]; });
        const passt = paar.every((q) => q[0] > 0.8 && q[2] < len - 0.8 && !offen.some((z4, j) => j !== i && z4.u + z4.b / 2 + 0.8 > q[0] && z4.u - z4.b / 2 - 0.8 < q[2] && z4.v0 < q[3] && z4.v1 > q[1]) && !ladenFlaechen.some((r) => r[0] < q[2] + 0.5 && r[2] > q[0] - 0.5 && r[1] < q[3] && r[3] > q[1])) && lb > 3;
        if (passt && inter2(rechtecke(paar), U).area() > rechtecke(paar).area() - 0.05) {
          ladenFlaechen.push(...paar); const Q0 = rechtecke(paar), r = []; for (const q of paar) for (let v = q[1] + 1.3; v < q[3] - 1.6; v += 1.6) r.push([q[0] + 0.8, v, q[2] - 0.8, v + 0.7]);
          L.erhaben(Q0, 0, 0.4); L.erhaben(diff2(Q0, rechtecke(r)), 0.4, 0.8); rand.push(offset2(Q0, 0.3));
        }
      }
    }
  });

  // ---------------------------------------------------------------- Hausnummer: Schild neben der Tür, Ziffern leuchten
  const nr = (c.nummer || '').trim(), tuer = offen.find((o) => o.a === 'tuer');
  if (nr && tuer) {
    const cap = 5, T = textStraight(nr, 'fira-xb', cap, 0, 0, 0.35); fehlt.push(...T.missing);
    if (!istLeer(T.cs)) {
      const [tx0, , tx1] = bounds2(T.cs), bb = tx1 - tx0 + 2.6, hh = cap + 2.6, v = Math.min(tuer.v0 + tuer.h * 0.7, tuer.v1 - hh / 2);
      const passt = (u, vv) => u - bb / 2 > 1 && u + bb / 2 < len - 1 && !offen.some((o) => Math.abs(o.u - u) < (o.b + bb) / 2 + 1.5 && vv - hh / 2 < o.v1 + 1.6 && vv + hh / 2 > o.v0 - 1.6 && (o !== tuer || vv < tuer.v1 + hh / 2)) && !ladenFlaechen.some((q) => q[0] < u + bb / 2 + 0.4 && q[2] > u - bb / 2 - 0.4 && q[1] < vv + hh / 2 && q[3] > vv - hh / 2) && inter2(rechteck(u - bb / 2 - 1, vv - hh / 2, u + bb / 2 + 1, vv + hh / 2 + 1), U).area() > (bb + 2) * (hh + 1) - 0.1 && !(w.frei || []).some((q) => { const x = q.map((a) => a[0]), y = q.map((a) => a[1]); return u + bb / 2 + 0.3 > Math.min(...x) && u - bb / 2 - 0.3 < Math.max(...x) && vv + hh / 2 + 0.3 > Math.min(...y) && vv - hh / 2 - 0.3 < Math.max(...y); });
      const orte = [[tuer.u + tuer.b / 2 + 2 + bb / 2, v], [tuer.u - tuer.b / 2 - 2 - bb / 2, v], [tuer.u, tuer.v1 + 2 + hh / 2], ...[-3, -6].flatMap((dz) => [1, -1].map((e) => [tuer.u + e * (tuer.b / 2 + 2 + bb / 2), v + dz])), ...[4, 8, 12].flatMap((dx) => [1, -1].map((e) => [tuer.u + e * (tuer.b / 2 + 2 + bb / 2 + dx), v]))].filter(([u, vv]) => passt(u, vv));
      if (orte.length) {
        const [u, vv] = orte[0], Z = schiebe2(T.cs, u, vv), Sch = rechteck(u - bb / 2, vv - hh / 2, u + bb / 2, vv + hh / 2);
        L.erhaben(diff2(Sch, Z), 0, 0.4); L.mulde('I', offset2(Z, 0.35, 'Round'), 0, 1.2); rand.push(offset2(Sch, 0.2));
        c.nummerOk = true;
      }
    }
  }

  // ---------------------------------------------------------------- Lichterkette unter dem Dachrand: kleine Rauten, dünn wie die Scheiben
  if (c.kette && !w.brand) {
    const r = 1.0, L0 = [], gesperrt = union2([...offen.map((o) => offset2(o.S, 1.7)), ...maske, ...rand, ...ladenFlaechen.map((q) => rechteck(q[0] - 0.4, q[1] - 0.4, q[2] + 0.4, q[3] + 0.4)), ...(w.frei || []).map((q) => poly2([q])), offset2(loch, 1.2)]), innen = w.echt ? inter2(offset2(U, -(r + 0.7), 'Miter'), rechteck(3.4, -99, len - 3.4, 999)) : offset2(U, -(r + 0.7), 'Miter');
    const kette = (P) => { let weit = 0; const l = P.slice(1).map((q, i) => Math.hypot(q[0] - P[i][0], q[1] - P[i][1])); for (const x of l) weit += x; const n = Math.max(1, Math.round(weit / 4.6)); for (let i = 0; i < n; i++) { let t = (weit * (i + 0.5)) / n; let j = 0; while (j < l.length - 1 && t > l[j]) t -= l[j++]; const a = P[j], b = P[j + 1], f = l[j] ? t / l[j] : 0; L0.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]); } };
    for (const q of c.kettenlinien || []) kette(q);
    const Rt = L0.map(([x, y]) => poly2([[[x - r, y], [x, y - r], [x + r, y], [x, y + r]]])).filter((q) => inter2(q, innen).area() > q.area() - 0.02 && istLeer(inter2(q, gesperrt)));
    if (Rt.length) { const G = union2(Rt); L.mulde('A', G, 0, 0.8); L.mulde('I', inter2(G, rechteck(D.wand + 0.3, -99, len - D.wand - 0.3, 999)), 0, 0.8); rand.push(rechtecke(L0.map(([x, y]) => [x - r - 0.45, y - r - 0.45, x + r + 0.45, y + r + 0.45]))); } // gerade Ränder, damit Klinkerfugen daneben sauber enden
  }

  // ---------------------------------------------------------------- Mauerwerk, Bretter, Balken
  if (!istLeer(loch)) rand.push(offset2(loch, 0.8));
  const aus = union2([alleS, ...rand]);
  for (const [mat, Z, unten] of zonen) {
    if (istLeer(Z)) continue;
    const R = diff2(Z, aus), v0 = unten ? Math.max(zS > 1.3 ? zS : 0, 0) : zoneU + 0.8;
    if (mat === 'klinker') L.mulde('A', klinker(R, v0 + 1.5, len), 0, 0.4);
    else if (mat === 'holz') L.mulde('A', bretter(inter2(R, rechteck(1.7, -9, len - 1.7, 999)), v0 + 0.4), 0, 0.4);
    else if (mat === 'fachwerk') {
      const [, y0, , y1] = bounds2(Z), F = offen.filter((o) => o.v1 > y0 + 1 && o.v0 < y1 - 1), G = diff2(gefache(Z, w, c.ebenen, F), aus);
      const Gg = geoeffnet(diff2(G, union2(F.map((o) => offset2(o.S, o.a === 'rund' || o.a === 'bogen' ? 1.5 : 0.0, 'Round')))), 1.0);
      L.mulde('A', Gg, 0, 0.4); L.mulde('I', inter2(Gg, rechteck(D.wand + 0.4, -9, len - D.wand - 0.4, 999)), 0, 0.4);
    }
  }
  const bander = []; if (zS > 1.3) bander.push([boden, zS, 0.4, true]); if (zoneU) bander.push([zoneU - 0.8, zoneU + 0.8, 0.4, false]);
  return { U, ...L.fertig(U, loch, union2((w.frei || []).map((q) => poly2([q])))), loch, fehlt, bander, boden };
}

/**
 * Wand mit Relief als ein Körper in Hauslage. Von der Kernplatte aus werden nach außen und innen immer kleinere Platten
 * gestapelt; so entsteht das Relief ohne 3D-Schnitt. kurz = [links, rechts]: so viel kürzer ist die Wand an den Enden
 * (dort übernimmt die Nachbarwand die Ecke), negativ = länger. f.stufe: Höhe einer Stufe; f.gerade: Kanten ohne 45°-Schräge,
 * für das flache Relief im Modellbau.
 */
export function wand3(f, r, kurz = [0, 0]) {
  const D0 = D.wand, len = r.len, ST = f.stufe ?? D.stufe, kippe = f.gerade ? (p) => p : gekippt; let U = f.U;
  if (kurz[0] < 0) U = union2([U, inter2(schiebe2(U, kurz[0], 0), rechteck(-99, -999, 1, 999))]); if (kurz[1] < 0) U = union2([U, inter2(schiebe2(U, -kurz[1], 0), rechteck(len - 1, -999, len + 99, 999))]);
  if (kurz[0] > 0 || kurz[1] > 0) U = inter2(U, rechteck(Math.max(0, kurz[0]) || -99, -999, kurz[1] > 0 ? len - kurz[1] : len + 99, 999));
  U = diff2(U, f.loch);
  const nA = f.A.length, nI = f.I.length, boden = f.boden ?? -D.rasen, innen = [], aussen = [], ein = (j) => offset2(U, -EPS * j), P = (cs) => cs.toPolygons(), fest = P(f.loch).map((c) => [Math.min(...c.map((q) => q[0])), Math.min(...c.map((q) => q[1])), Math.max(...c.map((q) => q[0])), Math.max(...c.map((q) => q[1]))]);
  // je Platte die Umrisse auf der Außenseite und, zum Kern hin gekippt, auf der Innenseite
  for (let k = 0; k < nI; k++) { const p = P(diff2(ein(nI - k), f.I[k])); innen.push({ P0: p, P1: kippe(p, -ST, boden + 0.1, fest, true), z0: -D0 + k * ST, z1: -D0 + (k + 1) * ST }); }
  for (let k = nA - 1; k >= 0; k--) { const p = P(diff2(ein(nA - k), f.A[k])); aussen.push({ P0: kippe(p, -ST, boden + 0.1, fest), P1: p, z0: -(k + 1) * ST, z1: -k * ST, auf: true }); }
  let E = f.E; if (kurz[0] > 0 || kurz[1] > 0) { const g = offset2(U, -EPS * (nA + 2)); E = E.map((e) => inter2(e, g)); } else E = E.map((e) => inter2(e, offset2(f.U, -EPS * (nA + 2))));
  for (let k = 0; k < E.length; k++) { const p = P(E[k]); if (!p.length) break; aussen.push({ P0: p, P1: kippe(p, ST, boden + 0.1), z0: k * ST, z1: (k + 1) * ST, auf: true }); }
  let m; try { m = stapel3([...innen, { P0: P(U), P1: P(U), z0: -D0 + nI * ST, z1: -nA * ST }, ...aussen]); if (stuecke3(m) > 1) throw new Error('Reliefstück ohne Verbindung'); } catch (e) {
    // seltener Fall mit verschränkten Umrissen: dasselbe Relief als 3D-Schnitt mit geraden Stufen
    m = diff3(prisma(U, -D0, 0), union3([...f.A.map((S, k) => prisma(S, -(k + 1) * ST, 1)), ...f.I.map((S, k) => prisma(S, -D0 - 1, -D0 + (k + 1) * ST))])); m = union3([m, ...E.map((S, k) => prisma(S, -0.2, (k + 1) * ST))]); wand3.ersatz = (wand3.ersatz || 0) + 1;
  }
  return lege(m, [r.u[0], r.u[1], 0], [0, 0, 1], [r.n[0], r.n[1], 0], [r.o[0], r.o[1], 0]);
}
/** Eckstück eines umlaufenden Bandes (Sockel, Gurtgesims), das über die Ecke zweier Wände greift. */
export function eckstueck(x, y, sx, sy, z0, z1, h, steht) { // sx, sy zeigen von der Ecke nach außen
  const e = steht ? 0 : h, q = (d, z) => [[x - sx * 0.9, y - sy * 0.9, z], [x + sx * d, y - sy * 0.9, z], [x + sx * d, y + sy * d, z], [x - sx * 0.9, y + sy * d, z]];
  return huelle([...q(e ? -0.05 : h, z0), ...q(h, z0 + e), ...q(h, z1)]);
}

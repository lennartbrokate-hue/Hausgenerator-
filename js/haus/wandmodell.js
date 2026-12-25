// wandmodell.js – eine Hauswand für den Modellbau: maßstäbliches Relief, Taschen für Fenster und Türen, dazu die Teile, die
// hineingesetzt werden. Alle Maße in Millimetern, (u, v) in der Wandebene, w nach außen.
//
// Die Wand druckt stehend in ihrer Farbe. Fenster, Türen, Läden und Fachwerk drucken flach liegend in eigenen Farben und werden
// von außen eingesetzt. Ein Fenster ist unten Scheibe (zwei Schichten) und darüber Rahmen: So genügt je Platte ein Farbwechsel.
import { DRUCK as D, MODELL as M } from '../params.js';
import { poly2, rechteck, rechtecke, union2, diff2, inter2, offset2, schiebe2, istLeer, leer2, bounds2, huelle, prisma, quader, union3, diff3, inter3, halb3, track, EPS } from '../lib/geo.js';
import { oeffnungsflaeche, gefache } from './fassade.js';
import { frontUmriss } from './dach.js';

const W = D.wand, klemm = (v, lo, hi) => Math.min(Math.max(v, lo), hi), BRUECKE = 26; // weiter soll ein Sturz beim Drucken nicht frei gespannt sein

/** Maße der Einzelheiten im Maßstab k (mm je m), so fein der Drucker es zulässt. schicht: Schichthöhe der Wände. */
export function modellmass(k, schicht) {
  const L = schicht, f = Math.max(1, Math.round(0.2 / L)) * L, reihe = (m, mind) => Math.max(mind, Math.round((m * k) / L)) * L, n = Math.round(f / L);
  return {
    k, L, fuge: f, // Höhe einer waagerechten Fuge: ganze Schichten
    raster: (boden, z) => boden + 0.2 + Math.round((z - boden - 0.2) / L) * L, // Höhe an einer Schichtgrenze (erste Schicht 0,2 mm)
    klinker: { h: reihe(0.0833, n + 3), l: Math.max(2, 0.25 * k) }, bretter: { h: reihe(0.16, n + 4) },
    rahmen: klemm(0.085 * k, 0.8, 2.4), mitte: klemm(0.11 * k, 0.84, 2.6), sprosse: klemm(0.035 * k, 0.45, 1.2), fasche: klemm(0.1 * k, 0.8, 2.6), balken: klemm(0.17 * k, 1.2, 4.5),
  };
}

// ---------------------------------------------------------------------------
// Teile zum Einsetzen, liegend: Rückseite auf dem Druckbett, (0, 0) = Mitte der Unterkante der Öffnung
// ---------------------------------------------------------------------------
/** Umriss mit Luft zur Tasche: ringsum etwas kleiner, oben mehr. */
const mitLuft = (S) => { const A = offset2(S, -M.luft, 'Miter'); return inter2(A, schiebe2(A, 0, M.luft - M.luftOben)); };
/** Pfosten, Riegel und Sprossen eines Fensters: { haupt, sprossen } als Rechtecke, S = Fläche innerhalb des Rahmens. */
function teilung(o, art, m) {
  const { k } = m, bm = o.b / k, hm = o.h / k, fr = m.rahmen, x0 = -o.b / 2 + fr, bi = o.b - 2 * fr, hi = o.h - 2 * fr, haupt = [], sprossen = []; let n = 1, q = [];
  if (o.a === 'feld') return { haupt, sprossen };
  if (o.a === 'terrasse') n = bm < 0.85 ? 1 : Math.max(2, Math.round(bm / 0.9));
  else if (o.a === 'rund') { n = art === 'eins' ? 1 : 2; q = art === 'eins' ? [] : [0.5]; }
  else if (art === 'eins') n = bm > 1.7 * hm ? 2 : 1;
  else n = bm < 0.66 ? 1 : Math.max(2, Math.round(bm / Math.max(0.72, 0.62 * hm)));
  if (o.a === 'bogen' && art !== 'eins') q = [1 - Math.min(o.b / 2, o.h * 0.42) / o.h]; else if (art === 'kreuz' && o.a === 'fenster' && hm > 0.72) q = [0.64];
  while (n > 1 && (bi - (n - 1) * m.mitte) / n < 1.4) n--;
  for (let i = 1; i < n; i++) { const x = x0 + (bi * i) / n; haupt.push([x - m.mitte / 2, -9, x + m.mitte / 2, o.h + 9]); }
  for (const y0 of q) { const y = fr + hi * y0; if (Math.min(y - fr, o.h - fr - y) > 1.6) haupt.push([-o.b, y - m.mitte / 2, o.b, y + m.mitte / 2]); }
  if (art === 'sprossen' && o.a !== 'rund') { // je Flügel ein Netz aus dünnen Stäben, die Felder sind etwa 30 × 36 cm groß
    const bf = (bi - (n - 1) * m.mitte) / n, teile = (l, ziel) => { let t = Math.max(1, Math.round(l / k / ziel)); while (t > 1 && (l - (t - 1) * m.sprosse) / t < 1.1) t--; return t; }, sx = teile(bf, 0.32), sy = teile(hi, o.a === 'terrasse' ? 0.62 : 0.36);
    for (let i = 0; i < n; i++) { const a = x0 + (bi * i) / n + (i ? m.mitte / 2 : 0), b = x0 + (bi * (i + 1)) / n - (i < n - 1 ? m.mitte / 2 : 0); for (let j = 1; j < sx; j++) { const x = a + ((b - a) * j) / sx; sprossen.push([x - m.sprosse / 2, -9, x + m.sprosse / 2, o.h + 9]); } }
    for (let j = 1; j < sy; j++) { const y = fr + (hi * j) / sy; sprossen.push([-o.b, y - m.sprosse / 2, o.b, y + m.sprosse / 2]); }
  }
  return { haupt, sprossen };
}
/** Fenster: { glas, rahmen } als Körper. offen: ohne Scheibe, für Folie. bank: mit Fensterbank. */
export function fensterteil(o, art, m, offen = false) {
  const F = mitLuft(schiebe2(o.S || oeffnungsflaeche(o), -o.u, -o.v0)), fr = o.a === 'feld' ? Math.min(m.rahmen, 0.8) : m.rahmen, { haupt, sprossen } = teilung(o, art, m), z = offen ? 0 : M.glas, h = M.rahmen - M.glas + z, hs = M.sprosse - M.glas + z;
  const R = [prisma(union2([diff2(F, offset2(F, -(fr - M.luft), 'Miter')), ...(haupt.length ? [inter2(rechtecke(haupt), F)] : [])]), z, h)]; if (sprossen.length) R.push(prisma(inter2(rechtecke(sprossen), F), z, hs));
  if (o.bank) R.push(quader(-o.b / 2 + M.luft, M.luft, z, o.b / 2 - M.luft, M.luft + klemm(0.05 * m.k, 0.6, 1.4), M.tasche + klemm(0.035 * m.k, 0.4, 0.9)));
  return { glas: offen ? null : prisma(offset2(F, -0.1, 'Miter'), 0, M.glas), rahmen: union3(R) };
}
/** Körper einer Tür oder eines Tors: oben schräg, wie der Sturz der Tasche. */
function blatt(o) { const x = o.b / 2 - M.luft, y = o.h - M.luftOben - M.tuer; return huelle([-x, x].flatMap((q) => [[q, 0.1, 0], [q, 0.1, M.blatt], [q, y, 0], [q, y + M.blatt, M.blatt]])); }
/** Haustür mit Scheibe und Füllungen: { glas, rahmen }. Ohne Scheibenfarbe ist sie ein einziges Teil. */
export function tuerteil(o, m, offen = false) {
  const B = blatt(o), { k } = m, r = klemm(0.13 * k, 0.9, 3.2), ho = o.h - 0.65, gb = o.b - 2 * M.luft - 2 * r, g0 = o.h * 0.56, g1 = ho - r, weg = [], unten = [r, g0 - r];
  if (gb > 1.2 && g1 - g0 > 1.2) { const S = rechteck(-gb / 2, g0, gb / 2, g1), st = gb > 5 ? [[-m.sprosse / 2, g0 - 1, m.sprosse / 2, g1 + 1]] : []; weg.push(prisma(st.length ? diff2(S, rechtecke(st)) : S, M.glas - 0.02, 9)); }
  if (gb > 1.2 && unten[1] - unten[0] > 1.4) { const mi = (unten[0] + unten[1]) / 2, zwei = unten[1] - unten[0] > 4.2; weg.push(prisma(rechtecke(zwei ? [[-gb / 2, unten[0], gb / 2, mi - r / 2], [-gb / 2, mi + r / 2, gb / 2, unten[1]]] : [[-gb / 2, unten[0], gb / 2, unten[1]]]), M.blatt - 0.4, 9)); }
  const G = diff3(B, weg.length ? union3(weg) : null), x = o.b / 2 - M.luft - r / 2, y = o.h * 0.46, ganz = union3([G, quader(x - 0.3, y, M.blatt - 0.1, x + 0.3, y + klemm(0.12 * k, 0.8, 2.5), M.blatt + 0.4)]);
  return offen ? { glas: null, rahmen: ganz } : geteilt(ganz);
}
/** Garagentor aus Lamellen. */
export function torteil(o, m, offen = false) {
  const n = Math.max(3, Math.round(o.h / m.k / 0.5)), h = o.h / n, f = 0.35, F = []; for (let i = 1; i < n; i++) if (i * h + f / 2 < o.h - M.luftOben - M.tuer + M.blatt - 0.7) F.push([-o.b, i * h - f / 2, o.b, i * h + f / 2]); // in der Schräge oben keine Fuge, sie trennte die letzte Lamelle ab
  const ganz = F.length ? diff3(blatt(o), prisma(rechtecke(F), M.blatt - 0.4, 9)) : blatt(o); return offen ? { glas: null, rahmen: ganz } : geteilt(ganz);
}
/** Die unteren zwei Schichten in der Farbe der Scheiben, darüber die eigene. */
const geteilt = (K, z = M.glas) => ({ glas: halb3(K, [0, 0, -1], -z), rahmen: halb3(K, [0, 0, 1], z) });
/** Fensterladen mit Lamellen, zum Aufkleben. (0, 0) = Mitte der Unterkante. */
export function ladenteil(b, h, m) {
  const r = klemm(0.07 * m.k, 0.7, 1.6), p = klemm(0.09 * m.k, 1.0, 2.2), F = rechteck(-b / 2, 0, b / 2, h), Q = []; if (b - 2 * r > 0.8) for (let y = r + 0.2; y + p * 0.45 < h - r; y += p) Q.push([-b / 2 + r, y, b / 2 - r, y + p * 0.45]);
  return diff3(prisma(F, 0, M.laden), prisma(rechtecke(Q), M.laden - 0.4, 9));
}
/** Front einer Gaube mit Fenster: Umriss wie die Tasche im Dach, 2 mm dick, oben schräg (außer bei der Giebelgaube). */
export function gaubenteil(G, art, m, offen = false) {
  const giebel = G.art === 'sattel', dick = 2.0, h = G.feld / 2, z0 = G.z0 - 0.4, oben = G.z0 + G.hw, F = poly2([frontUmriss(G)]), ro = klemm(0.09 * m.k, 0.8, 1.4), S = rechteck(-h + ro, z0 + ro + 0.4, h - ro, oben - (giebel ? 0.2 : 1.7)), [x0, y0, x1, y1] = bounds2(S);
  const roh = giebel ? prisma(F, 0, dick) : huelle([-h, h].flatMap((x) => [[x, z0, 0], [x, z0, dick], [x, oben - dick, 0], [x, oben, dick]])), T = teilung({ a: 'fenster', b: x1 - x0, h: y1 - y0 }, art, m), stege = (L) => L.map((q) => [q[0], q[1] + y0, q[2], q[3] + y0]);
  const Q = diff2(offset2(S, -m.rahmen, 'Miter'), T.haupt.length ? rechtecke(stege(T.haupt)) : leer2()), P = T.sprossen.length ? diff2(Q, rechtecke(stege(T.sprossen))) : Q, zg = offen ? -1 : M.glas - 0.02; // etwas tiefer als die Farbgrenze, sonst bliebe dort ein Häutchen ohne Dicke
  const K = schiebeHoch(diff3(roh, union3([prisma(S, M.rahmen, 9), prisma(Q, M.sprosse, 9), prisma(P, zg, 9)])), -z0); return { ...(offen ? { glas: null, rahmen: K } : geteilt(K)), z0, dick };
}
const schiebeHoch = (K, y) => track(K.translate([0, y, 0]));
/** Flaches Dachfenster zum Einkleben. (0, 0) = Mitte der Unterkante der Tasche. */
export function dachfensterteil(b, h, m, offen = false) { return fensterteil({ a: 'feld', u: 0, v0: 0, v1: h, b, h }, 'eins', { ...m, rahmen: klemm(0.09 * m.k, 0.8, 1.6) }, offen); }

// ---------------------------------------------------------------------------
// Wandflächen
// ---------------------------------------------------------------------------
/** Fugen eines Klinkers im Läuferverband: Reihen auf ganzen Schichten, an beiden Wandenden sauber. */
function klinker(R, v0, len, m) {
  if (istLeer(R)) return leer2(); const [x0, y0, x1, y1] = bounds2(R), { h: H, l } = m.klinker, f = m.fuge, n = Math.max(2, Math.round((2 * len) / l)), B = (2 * len) / n, g = 0.15, r = [];
  for (let i = Math.floor((y0 - v0) / H) - 1; i <= Math.ceil((y1 - v0) / H); i++) { const v = v0 + i * H; r.push([x0 - 1, v + H - f, x1 + 1, v + H]); for (let j = Math.floor(x0 / B) - 1; j <= Math.ceil(x1 / B) + 1; j++) { const u = j * B + (i & 1 ? B / 2 : 0); if (u > x0 - 0.5 && u < x1 + 0.5) r.push([u - g, v - 0.01, u + g, v + H - f + 0.01]); } }
  return inter2(rechtecke(r), R);
}
function bretter(R, v0, m) {
  if (istLeer(R)) return leer2(); const [x0, y0, x1, y1] = bounds2(R), H = m.bretter.h, r = []; for (let i = Math.floor((y0 - v0) / H) - 1; i <= Math.ceil((y1 - v0) / H); i++) r.push([x0 - 1, v0 + (i + 1) * H - m.fuge, x1 + 1, v0 + (i + 1) * H]); return inter2(rechtecke(r), R);
}

/** Tasche für ein Fenster in Wandlage: außen in voller Größe, hinten bleibt ringsum eine Kante stehen. Über weiten Öffnungen stützen dünne Stege den Sturz. */
function fenstertasche(S, o, boden) {
  const H = offset2(S, -M.auflage, 'Miter'), unten = o.v0 <= boden + 0.05, H2 = unten && !istLeer(H) ? union2([H, rechteck(o.u - o.b / 2 + M.auflage, boden - 1, o.u + o.b / 2 - M.auflage, o.v0 + M.auflage + 0.1)]) : H; let K = union3([prisma(S, -M.tasche, 1), prisma(H2, -W - 0.3, -M.tasche + 0.1)]); const n = Math.ceil(o.b / BRUECKE) - 1;
  if (n > 0) K = diff3(K, prisma(rechtecke(Array.from({ length: n }, (_, i) => { const x = o.u - o.b / 2 + (o.b * (i + 1)) / (n + 1); return [x - 0.25, o.v0 - 9, x + 0.25, o.v1 + 9]; })), -W - 1, 2)); return { K, stege: Math.max(0, n) };
}
/** Tasche für Tür oder Tor: hinten geschlossen, der Sturz steigt nach außen unter 45°. */
function tuertasche(o) { const x = o.b / 2, t = M.tuer; return huelle([-x, x].flatMap((q) => [[o.u + q, o.v0 - 0.02, -t], [o.u + q, o.v0 - 0.02, 1], [o.u + q, o.v1 - t, -t], [o.u + q, o.v1, 0], [o.u + q, o.v1, 1]])); }

/**
 * Relief einer Wand im Modellbau. c = { m (Maße), haus (Unterkante des Hauses), sockel, grenze, ebenen, unten, oben, fenster, laeden, fein }. Ergebnis wie bei
 * fassade(), dazu: fugen (Fläche der Fugen für die Vorschau; nur mit c.fein werden sie auch gebaut), taschen (Körper zum
 * Abziehen in Wandlage), teile (was eingesetzt wird), gitter (Fachwerk) und versenkt (Felder, die das Fachwerk aufnehmen).
 */
export function wandmodell(w, c) {
  const { m, haus } = c, { k } = m, U = union2([poly2([w.umriss]), ...(w.zusatz || []).map((q) => poly2([q]))]), len = w.len, boden = w.boden ?? -D.rasen, zu = boden - 5, zS = c.sockel > 1.3 ? m.raster(haus, c.sockel) : 0, st = M.fuge;
  const maske = union2([...(w.maske || []).map(([a, b, z, z0 = -5]) => rechteck(a, z0 === -5 ? -999 : z0, b, z)), ...(w.maskenflaechen || []).map((q) => poly2([q]))]), glatt = union2((w.frei || []).map((q) => poly2([q])));
  const loch = union2((w.durchgang || []).map((q) => poly2([q])).concat((w.zapfen || []).map(([u, v]) => rechteck(u - 2.15, v - 1.05, u + 2.15, v + 1.05)))), out = { U, A: [], I: [], E: [], loch, fehlt: [], bander: [], boden, stufe: st, gerade: true, fugen: leer2(), taschen: [], teile: [], gitter: null, versenkt: null, stege: 0 };
  const fenster = (o, S) => { const t = fenstertasche(S, o, boden); out.taschen.push(t.K); out.stege += t.stege; out.teile.push({ art: 'fenster', o }); };

  if (w.glas) { // Wintergarten: schmale Pfosten, dazwischen lauter Fenster
    const n = Math.max(1, Math.round((len - 2.4) / klemm(0.8 * k, 5.5, 17))), p = 1.0, e = 2.0, f = (len - 2 * e - (n - 1) * p) / n, innen = offset2(U, -1.6, 'Miter');
    for (let i = 0; i < n; i++) { const x = e + i * (f + p), S = inter2(rechteck(x, boden + 1.6, x + f, 999), innen); if (istLeer(S)) continue; const [a, y0, b, y1] = bounds2(S); if (b - a < 2.4 || y1 - y0 < 3) continue; fenster({ a: 'feld', u: (a + b) / 2, v0: y0, v1: y1, b: b - a, h: y1 - y0, S }, S); }
    return out;
  }

  // Unter einem Balkon stecken seine Zapfen in der Wand: Fenster und Türen daneben bleiben darunter
  const unterZapfen = (o) => { let v1 = o.v1; for (const [u, v] of w.zapfen || []) if (Math.abs(u - o.u) < o.b / 2 + 2.5 && v1 > v - 1.6 && o.v0 < v) v1 = v - 1.6; return v1 === o.v1 ? o : { ...o, v1, h: v1 - o.v0 }; };
  const offen = w.oeffnungen.map(unterZapfen).filter((o) => o.h > 2.9).map((o) => ({ ...o, S: oeffnungsflaeche(o) })), alle = union2(offen.map((o) => o.S)), zU = c.unten === c.oben || c.grenze == null ? null : m.raster(haus, c.grenze), hb = Math.max(0.5, Math.round((0.06 * k) / m.L) * m.L); // hb: halbe Höhe des Bandes zwischen zwei Materialien
  const E0 = [], E1 = [], frei = [], laeden = [], stoff = (v) => (zU != null && v > zU ? c.oben : c.unten);
  if (zS) { const S = diff2(diff2(rechteck(-0.4, zu, len + 0.4, zS), union2(offen.filter((o) => o.v0 < zS - 0.2).map((o) => (o.g < 0 ? rechteck(o.u - o.b / 2 - 0.5, o.a === 'terrasse' ? zu - 4 : o.v0 - 0.5, o.u + o.b / 2 + 0.5, o.v1 + 0.5) : rechteck(o.u - o.b / 2 - 0.5, zu - 4, o.u + o.b / 2 + 0.5, 99))))), maske); E0.push(S); E1.push(S); out.bander.push([boden, zS, 2 * st, true]); }
  if (zU != null) { E0.push(diff2(diff2(rechteck(-0.4, zU - hb, len + 0.4, zU + hb), offset2(alle, 0.4)), maske)); out.bander.push([zU - hb, zU + hb, st, false]); }

  // Steht dicht vor der Wand ein anderer Hausteil, kommen dort weder Läden noch Fachwerk hin
  const vorn = []; if (c.vorn && (c.laeden || c.unten === 'fachwerk' || c.oben === 'fachwerk')) { const n = Math.max(1, Math.ceil(len / 1.2)), s = len / n; for (let i = 0; i < n; i++) { const z = c.vorn((i + 0.5) * s); if (z > boden) vorn.push([i * s - 0.55, -999, (i + 1) * s + 0.55, z + 0.5]); } } const davor = vorn.length ? rechtecke(vorn) : leer2();

  // ---------------------------------------------------------------- Fenster, Türen, Tore, Läden
  const J = []; // zusätzliche Fugen
  for (const [i, o] of offen.entries()) {
    const { S } = o, mat = stoff((o.v0 + o.v1) / 2), b2 = o.b / 2, tuer = o.a === 'tuer' || o.a === 'tor', modern = c.fenster === 'eins', fa = m.fasche; frei.push(offset2(S, 0.12));
    if (tuer) { out.taschen.push(tuertasche(o)); out.teile.push({ art: o.a, o }); } else fenster({ a: o.a, u: o.u, v0: o.v0, v1: o.v1, b: o.b, h: o.h, bank: o.a !== 'terrasse' && o.a !== 'rund' && istLeer(inter2(rechteck(o.u - b2, o.v0 - 0.2, o.u + b2, o.v0 + 1.6), glatt)) }, S); // keine Fensterbank, wo ein Dach oder Carport anliegt
    if (mat === 'fachwerk') continue;
    if ((mat === 'putz' && !(modern && !tuer)) || mat === 'holz' || o.a === 'rund') { const R0 = diff2(offset2(S, fa, 'Miter'), o.a === 'rund' ? leer2() : rechteck(o.u - b2 - 99, -999, o.u + b2 + 99, o.v0)); E0.push(R0); frei.push(R0); }
    else if (mat === 'klinker' && o.a !== 'bogen') { // Rollschicht als Sturz: hochkant gestellte Steine
      const hr = Math.max(1.6, Math.round((0.24 * k) / m.L) * m.L), ue = 0.06 * k, R0 = rechteck(o.u - b2 - ue, o.v1, o.u + b2 + ue, o.v1 + hr), n = Math.max(2, Math.round((o.b + 2 * ue) / Math.max(1.0, 0.0833 * k))), s = (o.b + 2 * ue) / n, F = [[o.u - b2 - ue, o.v1 + hr - m.fuge, o.u + b2 + ue, o.v1 + hr]];
      for (let j = 0; j <= n; j++) F.push([o.u - b2 - ue + j * s - 0.15, o.v1, o.u - b2 - ue + j * s + 0.15, o.v1 + hr]); const Fr = diff2(inter2(rechtecke(F), diff2(U, maske)), union2(offen.map((q) => q.S))); if (!istLeer(Fr)) J.push(Fr); frei.push(R0);
    }
    if (c.laeden && (o.a === 'fenster' || o.a === 'bogen')) {
      const lb = Math.min(o.b * 0.5, 0.65 * k), lu = (mat === 'klinker' ? 0.03 * k : fa) + 0.25, paar = [-1, 1].map((e) => { const x = o.u + e * (b2 + lu + lb / 2); return [x - lb / 2, o.v0, x + lb / 2, o.v1]; }), Q = rechtecke(paar);
      const passt = lb > 2 && o.v0 > zS - 0.01 && paar.every((q) => q[0] > 0.6 && q[2] < len - 0.6 && !offen.some((z, j) => j !== i && z.u + z.b / 2 + 0.6 > q[0] && z.u - z.b / 2 - 0.6 < q[2] && z.v0 < q[3] && z.v1 > q[1]) && !laeden.some((r) => r[0] < q[2] + 0.4 && r[2] > q[0] - 0.4 && r[1] < q[3] && r[3] > q[1])) && inter2(Q, U).area() > Q.area() - 0.05 && istLeer(inter2(Q, union2([glatt, maske, davor])));
      if (passt) { laeden.push(...paar); frei.push(offset2(Q, 0.12)); for (const q of paar) out.teile.push({ art: 'laden', o: { u: (q[0] + q[2]) / 2, v0: q[1], b: q[2] - q[0] - 0.1, h: q[3] - q[1] - 0.1 } }); }
    }
  }

  // ---------------------------------------------------------------- Mauerwerk, Bretter, Fachwerk
  const frei0 = diff2(U, union2([maske, rechteck(-9, zu - 4, len + 9, zS || zu)])), zonen = zU != null ? [[c.unten, inter2(frei0, rechteck(-9, zu - 4, len + 9, zU - hb)), true], [c.oben, inter2(frei0, rechteck(-9, zU + hb, len + 9, 999)), false]] : [[c.unten, frei0, true]], aus = union2([alle, ...frei, ...(istLeer(loch) ? [] : [offset2(loch, 0.4)])]);
  for (const [mat, Z, unten] of zonen) {
    if (istLeer(Z)) continue; const v0 = unten ? zS || m.raster(haus, Math.max(0, haus)) : m.raster(haus, zU + hb);
    if (mat === 'klinker') J.push(klinker(diff2(Z, aus), v0, len, m)); else if (mat === 'holz') J.push(bretter(diff2(Z, aus), v0, m));
    else if (mat === 'fachwerk') { const g = fachwerk(w, c, Z, offen, union2([glatt, davor, ...c.stufen.map((s) => rechteck(s.u0 - 0.2, -999, s.u1 + 0.2, s.z + 0.15)), ...(istLeer(loch) ? [] : [offset2(loch, 0.6)])])); if (g) { (out.gitter ||= []).push(g); (out.versenkt ||= []).push(g.feld); } }
  }
  if (laeden.length && c.fein) J.push(offset2(rechtecke(laeden), 0.06)); // Läden liegen etwas tiefer: So sieht man, wo sie hingehören
  out.fugen = J.length ? union2(J) : leer2(); const A0 = c.fein ? inter2(out.fugen, U) : leer2(); if (!istLeer(A0)) out.A = [A0];

  // Erhabenes, streng ineinander: nichts davon, wo ein anderes Teil anliegt oder ein Loch ist
  const sperre = union2([glatt, ...(istLeer(loch) ? [] : [offset2(loch, 0.4)])]), sauber = (L) => { const E = diff2(union2(L), sperre); return istLeer(E) ? E : offset2(offset2(E, -0.3), 0.3); };
  let e0 = inter2(sauber(E0), offset2(istLeer(A0) ? U : diff2(U, A0), -EPS)); if (!istLeer(e0)) { out.E.push(e0); const e1 = inter2(sauber(E1), offset2(e0, -EPS)); if (!istLeer(e1)) out.E.push(e1); }
  return out;
}

/** Balkengitter eines Fachwerks für die Zone Z: { F (Balken), feld: [von, bis, unten] }. Gerechnet wird in der Größe, für die gefache() ausgelegt ist. */
function fachwerk(w, c, Z, offen, sperre) {
  const { m } = c, s = m.balken / 1.7, [, y0, , y1] = bounds2(Z), klein = (cs) => track(cs.scale([1 / s, 1 / s])), wieder = (cs) => track(cs.scale([s, s])), O = offen.filter((o) => o.v1 > y0 + 1 && o.v0 < y1 - 1), Zs = klein(Z);
  const G = wieder(gefache(Zs, { len: w.len / s }, c.ebenen.map((e) => e / s), O.map((o) => ({ ...o, u: o.u / s, b: o.b / s, v0: o.v0 / s, v1: o.v1 / s, h: o.h / s })))), feste = union2(O.map((o) => offset2(o.S, o.a === 'rund' || o.a === 'bogen' ? m.balken : 0, 'Round')));
  let F = diff2(Z, istLeer(G) ? leer2() : diff2(G, feste)); F = diff2(F, union2([...offen.map((o) => offset2(o.S, 0.1)), sperre])); F = inter2(F, schiebe2(F, 0, w.echt ? -0.45 : -0.15)); F = offset2( /* unter hohen Traufen fällt die Dachkante nach innen ab */ offset2(F, -0.35, 'Miter'), 0.35, 'Miter');
  return istLeer(F) || F.area() < 4 ? null : { F, feld: [bounds2(Z), Z] };
}
export { W as WANDDICKE, inter3 };

// echtplan.js – Bauplan für Häuser aus der Adresssuche: Grundriss und Dach Fläche für Fläche wie in den amtlichen Daten.
// Reine Zahlen ohne Geometriekern, wie plan.js; die Körper dazu baut echtdach.js.
//
// Ein Haus besteht aus Dachteilen. Jedes Teil ist entweder eine einzelne Fläche (Platte, liegend gedruckt) oder eine Kappe
// aus mehreren Flächen, die mit ihrer tiefsten Traufe auf dem Druckbett steht. Zwischen zwei Teilen ist eine Stufe: Dort
// trägt das höhere Teil eine eigene Wand über das Dach des niedrigeren hinaus.
import { DRUCK as D, SEITENFOLGE, SEITEN, OEFFNUNGEN, GAUBEN } from '../params.js';
import { hoehe, kanten, kantenkarte, dachteile, verkette } from './dachflaechen.js';
import { inhalt, drin, zumRand, zurStrecke, innerster, kastenVon, konvex, flaechenmitte } from './vieleck.js';
import { rahmen, ort, wandhoehe, engstes, ZU_KLEIN } from './plan.js';
import { fensterart } from './fenstermasse.js';
import { zuNah } from './lage.js';
import { gelaende, hangEbene, tiefe, fussboden, kellerdecke, amHang, terrasseGeht, kellerfenster, nebenStufen, einstand } from './hang.js';

const W = D.wand, S = D.dachSpiel, RAD = Math.PI / 180;
export const Q40 = Math.tan(40 * RAD); // flachste Neigung, unter der Decken ohne Stützen frei gedruckt werden
export const PLATTE = 3.0; // Dicke der Dachplatten
export const LUFT_STUFE = 0.3; // Luft zwischen einem Dach und der höheren Wand daneben
const HOCH = 2.2, KANTE = 1.4; // Überstand und Dicke der Dachkante an höheren Traufen
const klemm = (v, lo, hi) => Math.min(Math.max(v, lo), Math.max(lo, hi)), skal = (a, b) => a[0] * b[0] + a[1] * b[1], kreuz = (a, b) => a[0] * b[1] - a[1] * b[0], plus = (p, a, u, b = 0, v = [0, 0]) => [p[0] + a * u[0] + b * v[0], p[1] + a * u[1] + b * v[1]];
const tiefer = (H, t) => H * Math.hypot(1, t); // senkrechte Dicke einer Dachhaut H bei der Steigung t

/** Netz der Dachflächen in Millimeter umrechnen: Mitte bei 0, z ab Rasenkante. tief (m): so weit liegt die Unterkante der Daten unter dem Rasen an der Haustür. */
export function netzInMm(H, k, tief = 0) {
  const { V, F } = H.echt, [x0, y0, x1, y1] = kastenVon([V]), sx = H.l / (x1 - x0), sy = H.b / (y1 - y0), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  return { V: V.map(([x, y]) => [(x - cx) * sx * k, (y - cy) * sy * k]), F: F.map((f) => ({ R: f.R, e: [f.e[0] / sx, f.e[1] / sy, (f.e[0] * cx + f.e[1] * cy + f.e[2] - tief) * k] })) };
}
/** Größter Kreis im Haus in Metern: Danach richtet sich, ab welcher Größe ein Teelicht hineinpasst. */
export function platzFuerLicht(H) {
  const N = netzInMm(H, 1), { gegen } = kantenkarte(N); let r = 0;
  for (const T of dachteile(N, 0.35)) { const S1 = new Set(T), K = T.flatMap((i) => kanten(N.F[i]).filter(([a, b]) => { const j = gegen(a, b); return j == null || !S1.has(j); })), R = verkette(K, N.V); if (R) r = Math.max(r, innerster(ordne(R.map((q) => q.map((i) => N.V[i])))).r); } return 2 * r;
}
/** Außenring zuerst, Löcher danach. */
const ordne = (R) => R.slice().sort((a, b) => inhalt(b) - inhalt(a));

// ---------------------------------------------------------------------------
// Dachteile
// ---------------------------------------------------------------------------
/** Höhe eines Zelts über dem Punkt (x, y): Kegel mit 40° unter jeder Stelle der Strecke p–q. */
function zeltBei({ p, q, zp, zq }, x, y) {
  const L = Math.hypot(q[0] - p[0], q[1] - p[1]), dx = x - p[0], dy = y - p[1]; if (L < 1e-6) return Math.max(zp, zq) - Q40 * Math.hypot(dx, dy); const ux = (q[0] - p[0]) / L, uy = (q[1] - p[1]) / L, a = dx * ux + dy * uy, d = Math.abs(dx * uy - dy * ux), m = (zq - zp) / L, s = klemm(Math.abs(m) >= Q40 - 1e-6 ? (m > 0 ? L : 0) : a + (d * m) / Math.sqrt(Q40 * Q40 - m * m), 0, L); return zp + m * s - Q40 * Math.hypot(a - s, d);
}
/**
 * Lichtraum unter einer Kappe: Höhe der Decke über einem Punkt. Steile Flächen tragen sich beim Drucken selbst, dort reicht
 * der Raum bis unter die Dachhaut. Unter flachen steigt er in Zelten mit 40° bis zu First, Grat oder Kehle (f.gruppe).
 */
export function deckeBei(T, x, y) {
  const f = T.flaechen.find((g) => drin([x, y], g.P)); if (!f) return -Infinity; const u = hoehe(f.e, [x, y]) - tiefer(T.H, f.t); if (f.gruppe < 0) return u; let z = -Infinity; for (const q of f.zelte) z = Math.max(z, zeltBei(q, x, y)); return Math.min(u, z);
}
/** Höchster Punkt der Dächer an einer Stelle (ohne Überstände); null außerhalb des Hauses. */
export function dachBei(E, x, y) { for (const T of E.teile) for (const f of T.flaechen) if (drin([x, y], f.P)) return hoehe(f.e, [x, y]); return null; }

const schnitt = (p, u, q, v) => { const c = kreuz(u, v); return Math.abs(c) < 1e-6 ? null : plus(p, kreuz([q[0] - p[0], q[1] - p[1]], v) / c, u); };
/**
 * Springt eine Wand unter derselben Dachfläche ein Stück zurück (Eingang, Loggia), läuft das Dach in echt gerade darüber
 * hinweg. Die amtlichen Daten schneiden es dort aus. Hier wird es wieder ergänzt: decken = zusätzliche Dachflächen,
 * virtuell = Traufen ohne Wand darunter. Das geht nur an der tiefsten Traufe, die auf dem Druckbett steht. Steile Dächer sind
 * dort unten offen (Wände bis unter die Dachhaut), flache unten geschlossen, deshalb nur bei kleinen Rücksprüngen.
 */
function ruecksprunge(T, k, o) {
  const unten = Math.min(...T.rand.filter((e) => e.art === 'traufe').map((e) => (e.za + e.zb) / 2 - o * e.gi)), basis = (e) => (e.za + e.zb) / 2 - o * e.gi < unten + 1.5, offen = (f) => f.t >= Q40 - 0.02;
  T.decken = []; T.virtuell = []; const eck = (a, b) => (a && b ? kreuz(a.u, b.u) : 0), tief = (d, l, f) => (offen(f) ? d < 0.9 * k || (d < 2.2 * k && l < 5.5 * k) : d < Math.min(0.9, 0.5 / f.t) * k), abstand = (e, p) => skal([p[0] - e.A[0], p[1] - e.A[1]], e.n), dazu = (f, A, B, art) => { const len = Math.hypot(B[0] - A[0], B[1] - A[1]); if (len < 0.3) return; const u = [(B[0] - A[0]) / len, (B[1] - A[1]) / len]; T.virtuell.push({ A, B, u, n: [u[1], -u[0]], len, f, art, za: hoehe(f.e, A), zb: hoehe(f.e, B) }); };
  const frei = (e) => e && e.aussen && !e.brand && !e.deckt;
  for (const e of T.rand) {
    if (e.art !== 'traufe' || !frei(e) || !basis(e)) continue;
    { const s1 = e.nach, r = s1 && s1.nach, s2 = r && r.nach; // rechts von der Traufe geht es zurück
      if (frei(s1) && frei(r) && s1.f === e.f && r.f === e.f && r.art === 'traufe' && eck(e, s1) > 0.8 && eck(s1, r) < -0.8 && skal(e.u, r.u) > 0.98 && s2) {
        const d = -abstand(e, r.A); if (d > 0.05 * k && tief(d, r.len, e.f)) {
          const e2 = s2.nach; if (frei(s2) && s2.f === e.f && e2 && e2.f === e.f && e2.art === 'traufe' && eck(r, s2) < -0.8 && eck(s2, e2) > 0.8 && Math.abs(abstand(e, e2.A)) < 0.08 * k) { T.decken.push({ f: e.f, Q: [e.B, e2.A, r.B, r.A], offen: offen(e.f) }); dazu(e.f, e.B, e2.A, 'traufe'); for (const q of [s1, r, s2]) q.deckt = true; }
          else if (eck(r, s2) > 0.6) { const X = schnitt(e.A, e.u, s2.A, s2.u); if (X && skal([X[0] - e.B[0], X[1] - e.B[1]], e.u) > 0) { T.decken.push({ f: e.f, Q: [e.B, X, r.B, r.A], offen: offen(e.f) }); dazu(e.f, e.B, X, 'traufe'); dazu(e.f, X, r.B, 'giebel'); for (const q of [s1, r]) q.deckt = true; } }
        }
      } }
    { const s1 = e.vor, r = s1 && s1.vor, s0 = r && r.vor; // links davon
      if (frei(e) && frei(s1) && frei(r) && s1.f === e.f && r.f === e.f && r.art === 'traufe' && eck(s1, e) > 0.8 && eck(r, s1) < -0.8 && skal(e.u, r.u) > 0.98 && s0 && eck(s0, r) > 0.6) {
        const d = -abstand(e, r.B), X = schnitt(e.A, e.u, s0.A, s0.u); if (d > 0.05 * k && tief(d, r.len, e.f) && X && skal([e.A[0] - X[0], e.A[1] - X[1]], e.u) > 0) { T.decken.push({ f: e.f, Q: [X, e.A, r.B, r.A], offen: offen(e.f) }); dazu(e.f, X, e.A, 'traufe'); dazu(e.f, r.A, X, 'giebel'); for (const q of [s1, r]) q.deckt = true; }
      } }
  }
  for (const e of T.rand) {
    if (e.deckt) { e.art = 'unter'; e.offen = offen(e.f); continue; }
    // Leicht schräge Traufe (abgeschnittene Hausecke, schiefer Grundriss): wie eine hohe Traufe, aber mit steigender Kante
    if (e.art === 'giebel' && e.gi > 0.5 * e.f.t && Math.abs(e.gu) * e.len < Math.max(8, 0.9 * k)) { e.art = 'traufe'; e.schief = true; }
  }
}

/**
 * Stufen mitten in einem Dach: Die Seite eines Flügels ragt aus der Dachfläche daneben heraus. Dort steht eine Wand wie am
 * Dachrand (T.innen), die tiefere Fläche stößt mit etwas Luft daran (T.senke). Diese Wände hängen an einer Außenwand (fest: an
 * welchem Ende). Niedrige Absätze und Stufen ohne Verbindung nach außen bleiben ein Teil des Dachs.
 */
function stufenwaende(T, k) {
  T.innen = []; T.senke = []; const K = [], drehung = (p, q) => Math.atan2(kreuz(p.u, q.u), skal(p.u, q.u)), linkste = (L, f) => L.reduce((p, q) => (!p || f(q) > f(p) ? q : p), null);
  for (const g of T.grate) {
    if (g.art !== 'stufe') continue; const um = g.hoch !== g.f, f = g.hoch, tief = um ? g.f : g.g, [a, b, A, B] = um ? [g.b, g.a, g.B, g.A] : [g.a, g.b, g.A, g.B], u = um ? [-g.u[0], -g.u[1]] : g.u, n = [u[1], -u[0]], za = hoehe(f.e, A), zb = hoehe(f.e, B), ua = hoehe(tief.e, A), ub = hoehe(tief.e, B);
    if (Math.min(za - ua, zb - ub) < -0.1 * k || g.len < 4) continue;
    const kante = (e, r) => { const gu = e.e[0] * r.u[0] + e.e[1] * r.u[1], gi = -(e.e[0] * r.n[0] + e.e[1] * r.n[1]); return { ...r, f: e, gu, gi }; }, o = kante(f, { a, b, A, B, u, n, len: g.len, za, zb, ua, ub, j: tief.i, tief, nb: T.nr, innen: true, aussen: false, brand: false, g });
    o.art = Math.abs(o.gu) <= 0.02 ? (o.gi > 0.02 ? 'traufe' : o.gi < -0.02 ? 'hoch' : 'flach') : 'giebel'; if (o.art === 'giebel' && o.gi > 0.5 * f.t && Math.abs(o.gu) * o.len < Math.max(8, 0.9 * k)) { o.art = 'traufe'; o.schief = true; }
    if (Math.max(za - ua, zb - ub) < (o.art === 'traufe' ? 0.8 : 0.6) * k) continue; // davon wäre unter dem Dachrand nichts zu sehen
    o.unten = kante(tief, { a: b, b: a, A: B, B: A, u: [-u[0], -u[1]], n: [-n[0], -n[1]], len: g.len, za: ub, zb: ua, j: f.i, nb: T.nr, innen: true, aussen: false, brand: false, art: 'wand', d: -LUFT_STUFE, oben: o }); K.push(o);
  }
  if (!K.length) return; const am = (v) => T.rand.some((e) => e.a === v || e.b === v); for (const e of K) e.fest = (am(e.a) ? 'a' : '') + (am(e.b) ? 'b' : '');
  for (let neu = true; neu;) { neu = false; for (const x of K) for (const y of K) if (x !== y && x.b === y.a) { if (x.fest === 'a' && !y.fest) { y.fest = 'a'; y.halt = x; neu = true; } if (y.fest === 'b' && !x.fest) { x.fest = 'b'; x.halt = y; neu = true; } } }
  T.innen = K.filter((e) => e.fest); T.senke = T.innen.map((e) => e.unten);
  const an = (e, vorn) => { // Nachbarn an den Enden: Das hohe und das tiefe Dach haben dort je ihren eigenen Rand
    const v = vorn ? e.a : e.b, L = [...T.innen, ...T.senke].filter((x) => x !== e && x !== e.unten && x !== e.oben), rand = T.rand.filter((x) => (vorn ? x.b : x.a) === v), S1 = L.filter((x) => (vorn ? x.b : x.a) === v), q = linkste([...rand, ...S1], (x) => (vorn ? drehung(x, e) : drehung(e, x))); return q;
  };
  for (const e of [...T.innen, ...T.senke]) { const v = an(e, true), h = an(e, false); if (v) { e.vor = v; if (!v.innen) v.nach = e; } if (h) { e.nach = h; if (!h.innen) h.vor = e; } }
  for (const e of T.innen) e.g.wand = true;
}

/** Dachteile mit Randkanten, Traufhöhen und Überständen. o: Dachüberstand (mm); nachbar(A, B, z): Länge, auf der dort ein Nachbarhaus bis über die Höhe z reicht. */
export function dachplanEcht(N, opt) {
  const ohne = new Set(); let E = dachplan1(N, opt, ohne);
  for (let runde = 0; runde < 4; runde++) { // Stoßen Überstände zweier Teile aneinander, entfällt der kleinere
    const S1 = E.teile.flatMap((T) => T.rand.filter((e) => e.d > 0.1 && e.art !== 'wand' && e.art !== 'unter').map((e) => { const oben = Math.max(e.za, e.zb) + 1.6, unten = Math.min(e.oa ?? T.zB, e.ob ?? T.zB, e.za - e.d * e.gi, e.zb - e.d * e.gi) - 0.4; return { T, e, Q: [plus(e.A, 0, e.u, e.d, e.n), plus(e.B, 0, e.u, e.d, e.n), e.B, e.A], unten, oben }; })); let neu = false;
    for (let i = 0; i < S1.length; i++) for (let j = i + 1; j < S1.length; j++) { const a = S1[i], b = S1[j]; if (a.T === b.T || a.unten > b.oben || b.unten > a.oben || !zuNah(a.Q, b.Q, 0.12)) continue; const w = a.e.len * a.e.d < b.e.len * b.e.d ? a : b; ohne.add(`${w.e.a},${w.e.b}`); neu = true; }
    if (!neu) break; E = dachplan1(N, opt, ohne);
  }
  return E;
}
function dachplan1(N, { k, o, deckung, nachbar = () => 0 }, ohne) {
  const { gegen } = kantenkarte(N), gruppen = dachteile(N, 0.35 * k), nr = []; gruppen.forEach((g, t) => { for (const i of g) nr[i] = t; });
  const haut = deckung === 'reet' ? D.dachhaut + 0.8 : D.dachhaut, teile = gruppen.map((G, t) => {
    const flaechen = G.map((i) => { const f = N.F[i], g = Math.hypot(f.e[0], f.e[1]); return { i, R: f.R, P: ordne(f.R.map((r) => r.map((v) => N.V[v]))), e: f.e, t: g, n: g > 1e-6 ? [-f.e[0] / g, -f.e[1] / g] : [0, -1] }; }), von = new Map(flaechen.map((f) => [f.i, f]));
    const T = { nr: t, typ: G.length === 1 ? 'platte' : 'kappe', flaechen, H: haut, deckung, rand: [], grate: [] };
    for (const f of flaechen) for (const [a, b] of kanten(f)) {
      const j = gegen(a, b), A = N.V[a], B = N.V[b], len = Math.hypot(B[0] - A[0], B[1] - A[1]), u = [(B[0] - A[0]) / len, (B[1] - A[1]) / len], n = [u[1], -u[0]], m = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2];
      if (j != null && nr[j] === t) { if (j < f.i) continue; const g = von.get(j), dA = hoehe(f.e, A) - hoehe(g.e, A), dB = hoehe(f.e, B) - hoehe(g.e, B), quer = (g.e[0] - f.e[0]) * n[0] + (g.e[1] - f.e[1]) * n[1], stufe = Math.max(Math.abs(dA), Math.abs(dB)) > 0.12 * k; T.grate.push({ a, b, A, B, u, n, len, f, g, steig: (hoehe(f.e, B) - hoehe(f.e, A)) / len, art: stufe ? 'stufe' : quer < 0 ? 'first' : 'kehle', hoch: dA + dB > 0 ? f : g }); continue; }
      const gu = f.e[0] * u[0] + f.e[1] * u[1], gi = -(f.e[0] * n[0] + f.e[1] * n[1]), unter = j != null && hoehe(f.e, m) < hoehe(N.F[j].e, m), brand = j == null ? nachbar(A, B, Math.min(hoehe(f.e, A), hoehe(f.e, B)) - 4) : 0;
      T.rand.push({ a, b, A, B, u, n, len, f, j, nb: j == null ? null : nr[j], gu, gi, za: hoehe(f.e, A), zb: hoehe(f.e, B), brand: brand > 0.3 * k, aussen: j == null, art: unter ? 'wand' : Math.abs(gu) <= 0.02 ? (gi > 0.02 ? 'traufe' : gi < -0.02 ? 'hoch' : 'flach') : 'giebel' });
    }
    T.ringe = ordne((verkette(T.rand.map((e) => [e.a, e.b]), N.V) || []).map((r) => r.map((v) => N.V[v]))); for (const e of T.rand) { const L = T.rand.filter((q) => q.a === e.b && !q.vor); e.nach = L.length > 1 ? L.reduce((p, q) => (Math.atan2(kreuz(e.u, q.u), skal(e.u, q.u)) > Math.atan2(kreuz(e.u, p.u), skal(e.u, p.u)) ? q : p)) : L[0]; if (e.nach) e.nach.vor = e; } for (let neu = true; neu;) { neu = false; for (const e of T.rand) if (e.nach && e.brand !== e.nach.brand && e.aussen && e.nach.aussen && skal(e.u, e.nach.u) > 0.99) { e.brand = e.nach.brand = true; neu = true; } } // in einer Flucht überall ohne Überstand
    T.oben = Math.max(...flaechen.flatMap((f) => f.P[0].map((p) => hoehe(f.e, p)))); T.flaeche = T.ringe.reduce((s, r) => s + inhalt(r), 0); return T;
  });
  for (const T of teile) if (T.typ === 'kappe') { ruecksprunge(T, k, o); stufenwaende(T, k); }
  const E = { N, teile, nr }, steilUeber = (t) => Math.min(o, (0.55 * k) / Math.max(t, 0.1)); // an sehr steilen Flächen (Mansarddach unten) steht das Dach weniger über, sonst hinge seine Kante weit unter der Wandkrone
  // Bleibt unter einem Überstand (Tiefe d) genug Luft über den niedrigeren Dächern daneben? unten(x, y): seine Unterseite. An
  // einer Außenkante liegt daneben höchstens ein Dach hinter einem schmalen Spalt; an ihren Enden darf eine Wand quer stehen
  const freiUeber = (T, e, d, unten) => { const frei = e.nb == null, r = frei ? -d - 0.8 : d; if (teile.length < 2) return true; for (let s = -r; s <= e.len + r + 1e-6; s += Math.max(1, (e.len + 2 * r) / 40)) for (let w = frei ? 0.1 : 0.4; w <= d + (frei ? 0.4 : 0.8); w += frei ? 0.5 : 0.9) { const [x, y] = plus(e.A, s, e.u, w, e.n); for (const T2 of teile) if (T2 !== T) for (const f of T2.flaechen) if (drin([x, y], f.P) && hoehe(f.e, [x, y]) + 1.0 > unten(x, y)) return false; } return true; };
  for (const T of teile) {
    if (T.typ === 'platte') { // liegend gedruckt, Überstand rundum
      const f = T.flaechen[0], flach = f.t < 1e-6, oT = flach ? Math.min(o, 0.14 * k) : steilUeber(f.t), dz = tiefer(PLATTE, f.t); T.p = Math.atan(f.t) / RAD; T.o = oT; T.deckung = flach ? 'glatt' : deckung; T.dz = dz;
      for (const e of T.rand) { e.d = e.art === 'wand' ? -LUFT_STUFE - (Math.max(0, e.gi) * PLATTE) / Math.hypot(1, f.t) : e.brand || ohne.has(`${e.a},${e.b}`) ? 0 : oT; if (e.art !== 'wand' && (e.nb != null || e.d > 0) && !freiUeber(T, e, oT, (x, y) => hoehe(f.e, [x, y]) - dz)) e.d = -Math.max(0, e.gi) * PLATTE / Math.hypot(1, f.t); e.oa = e.za - dz; e.ob = e.zb - dz; }
      T.zB = Math.min(...T.rand.map((e) => Math.min(e.oa, e.ob))); continue;
    }
    T.o = o; T.zelte = []; const alle = [...T.rand, ...T.innen];
    // Giebel: Überstand nur bei steilen Dächern, sonst steht die Wand bündig bis über die Ziegel; gleich für alle Kanten einer Giebelwand. Endet ein steiles Dach oben an einem anderen Dachteil, deckt es die Wand dort zu
    const giebel = alle.filter((e) => e.art === 'giebel' || e.art === 'hoch'); for (const e of giebel) e.steil = e.art === 'hoch' ? e.nb != null && e.f.t >= Math.tan((D.giebelAb - 0.6) * RAD) : e.f.t >= Math.tan(22 * RAD), e.weit = !e.brand && e.f.t >= Math.tan((D.giebelAb - 0.6) * RAD) && o > 0.4; // steil: Die Dachhaut geht bis an die Außenseite der Wand durch, nur auf flachen Dächern bleibt die Wand als Kante sichtbar. weit: mit Überstand
    for (let i = 0; i < 3; i++) for (const e of giebel) for (const g of giebel) if (e !== g && (e.b === g.a || e.a === g.b) && skal(e.u, g.u) > 0.99) { if (!g.steil) e.steil = false; if (!g.weit) e.weit = false; }
    for (const e of alle) e.d = e.art === 'wand' ? -LUFT_STUFE : e.brand || ohne.has(`${e.a},${e.b}`) ? 0 : e.art === 'traufe' ? steilUeber(e.gi) : e.steil && e.weit ? Math.max(1.2, o) : 0;
    for (const e of giebel) if (e.steil && e.d > 0 && e.gi > 0 && Math.abs(e.gu) < Math.tan((D.giebelAb - 0.6) * RAD)) e.d = 0; // fällt das Dach dort auch nach außen, hinge ein Überstand beim Drucken in der Luft
    const traufen = T.rand.filter((e) => e.art === 'traufe' && !e.schief), tief = () => Math.min(...traufen.map((e) => (e.za + e.zb) / 2 - e.d * e.gi)); let c0 = 0;
    // Höhere Traufen tragen beim Drucken einen Keil aus 40° unter sich: Damit er schlank bleibt, stehen sie nur wenig über
    if (traufen.length) {
      const z0 = tief(), kurz = alle.filter((e) => e.art === 'traufe' && e.d > HOCH && (e.schief || e.innen || (e.za + e.zb) / 2 - e.d * e.gi >= z0 + 1.5)); for (const e of kurz) e.d = HOCH;
      for (const e of kurz) for (const s of ['vor', 'nach']) for (let q = e[s], i = 0; q && i++ < 9 && q.steil && q.d > HOCH && skal(q.u, e.u) > 0.99; q = q[s]) q.d = HOCH; // Krüppelwalm: in einer Flucht mit den Giebelkanten daneben
    }
    const setze = () => { // Höhe des Druckbetts: tiefste Traufe
      const z0 = traufen.length ? tief() : Infinity, basis = traufen.filter((e) => (e.za + e.zb) / 2 - e.d * e.gi < z0 + 1.5); c0 = traufen.length ? Math.min(3.2, Math.max(deckung === 'reet' ? 2.4 : D.traufkante, D.federHoehe + 0.3 + 1.2 - Math.min(...basis.map((e) => (e.d + 0.7) * e.gi)))) : 2;
      T.zB = Math.min(z0 - c0, ...T.rand.filter((e) => e.art !== 'traufe' && e.art !== 'unter').map((e) => Math.min(e.za, e.zb) - 2.0), ...alle.filter((e) => e.schief).map((e) => Math.min(e.za, e.zb) - e.d * e.gi - KANTE), ...T.grate.map((g) => Math.min(hoehe(g.f.e, g.A), hoehe(g.g.e, g.A), hoehe(g.f.e, g.B), hoehe(g.g.e, g.B)) - 3)); T.c0 = c0;
    };
    setze(); // Fällt ein Überstand weg, kann das ganze Dach tiefer rutschen: dann die übrigen noch einmal prüfen
    for (let i = 0, neu = true; neu && i < 6; i++) { neu = false; for (const e of T.rand) if (e.art !== 'wand' && e.art !== 'unter' && e.d > 0) { // hohe Traufen haben unter sich einen Keil, der bis an die Wand reicht
      const z = Math.min(e.za, e.zb) - e.d * e.gi, keil = z - c0 >= T.zB + 1.5, unten = e.art !== 'traufe' ? (x, y) => hoehe(e.f.e, [x, y]) - tiefer(haut, e.f.t) : keil ? (x, y) => z - KANTE - (e.d - klemm(skal([x - e.A[0], y - e.A[1]], e.n), 0, e.d)) * Q40 : () => Math.max(T.zB, z - c0); if (!freiUeber(T, e, e.d, unten)) { e.d = 0; neu = true; } }
      if (neu) setze(); }
    for (const e of alle) {
      if (e.art === 'wand') continue;
      if (e.art === 'unter' && !e.offen) { e.zs = T.zB; e.oa = e.ob = T.zB; continue; }
      if (e.art === 'traufe') { // zsa, zsb: Unterkante der Dachkante an beiden Enden, bei schrägen Kanten verschieden
        const z = (e.za + e.zb) / 2, fall = e.d * e.gi; let [za, zb] = e.schief ? [e.za - fall, e.zb - fall] : [z - fall, z - fall]; e.hebt = Math.min(za, zb) - c0 >= T.zB + 1.5 || (e.schief && Math.max(za, zb) - c0 >= T.zB + 1.5); const c = e.dick = e.hebt ? KANTE : c0; za -= c; zb -= c;
        if (!e.hebt) { e.zs = e.zsa = e.zsb = e.oa = e.ob = T.zB; e.schraeg = false; continue; } const a = za - e.d * Q40, b = zb - e.d * Q40; Object.assign(e, { zsa: za, zsb: zb, zs: Math.min(za, zb), oa: Math.max(T.zB, a), ob: Math.max(T.zB, b), wa: a, wb: b, schraeg: Math.max(a, b) > T.zB }); if (a < T.zB !== b < T.zB) e.knick = (T.zB - a) / (b - a); continue;
      }
      // Wand unter der Dachhaut (steil) oder bündig bis über die Ziegel; fällt das Dach quer zur Wand, zählt die ungünstigere Seite
      const quer = e.gi * W, h = e.steil || e.offen ? -tiefer(haut, e.f.t) + Math.min(0, quer) : 0.6 + Math.max(0, quer); e.ueber = e.steil; e.oa = Math.max(T.zB, e.za + h); e.ob = Math.max(T.zB, e.zb + h);
      if (e.oa === T.zB || e.ob === T.zB) { const a = e.za + h, b = e.zb + h; if (a < T.zB !== b < T.zB) e.knick = (T.zB - a) / (b - a); } // hier erreicht die Schräge die Traufhöhe
    }
    for (const v of T.virtuell) { const g = v.art === 'giebel' && T.rand.find((e) => e.f === v.f && e.art === 'giebel' && Math.abs(kreuz(e.u, v.u)) < 0.05 && Math.hypot(e.A[0] - v.B[0], e.A[1] - v.B[1], 0) * Math.hypot(e.B[0] - v.A[0], e.B[1] - v.A[1]) < 1); v.d = v.art === 'traufe' ? o : g ? g.d : 0; }
    // Zelte: Unter Firsten, Graten und Kehlen steigt der Lichtraum mit 40° bis unter die Dachhaut. Zusammenhängende flache Flächen bilden eine Gruppe
    const unterHaut = (P, F) => Math.min(...F.map((f) => hoehe(f.e, P) - tiefer(haut, f.t))), glatt = T.grate.filter((g) => g.art !== 'stufe'); T.flaechen.forEach((f, i) => { f.gruppe = f.t >= Q40 - 0.005 ? -1 : i; });
    for (let neu2 = true; neu2;) { neu2 = false; for (const { f, g } of glatt) if (f.gruppe >= 0 && g.gruppe >= 0 && f.gruppe !== g.gruppe) { const a = f.gruppe, b = g.gruppe; for (const x of T.flaechen) if (x.gruppe === a) x.gruppe = b; neu2 = true; } }
    const zelt = (gruppe, p, q, F) => T.zelte.push({ gruppe, p, q, zp: unterHaut(p, F), zq: unterHaut(q, F) });
    for (const k2 of glatt) { const { f, g, art, steig } = k2, F = [f, g], flache = F.filter((x) => x.gruppe >= 0); if (!flache.length || (art === 'kehle' && flache.length === 2 && Math.abs(steig) < 0.15)) continue; zelt(flache[0].gruppe, k2.A, k2.B, F); }
    for (const e of [...alle, ...T.senke]) if (e.f.gruppe >= 0 && (e.art === 'hoch' || (e.art === 'wand' && Math.abs(e.gu) < 0.02 && e.gi < 0))) zelt(e.f.gruppe, e.A, e.B, [e.f]);
    for (const f of T.flaechen) if (f.gruppe >= 0) { const top = f.P[0].reduce((a, p) => (hoehe(f.e, p) > hoehe(f.e, a) ? p : a)), z = unterHaut(top, [f]); if (Math.max(-Infinity, ...T.zelte.filter((q) => q.gruppe === f.gruppe).map((q) => zeltBei(q, top[0], top[1]))) < z - 1.2) zelt(f.gruppe, top, top, [f]); }
    T.zelte = T.zelte.filter((z) => Math.max(z.zp, z.zq) > T.zB + 0.6);
    // Neben einer Stufe reicht ein Zelt aus dem hohen Dach nicht unter das tiefe: Dort läge die Decke sonst zu flach
    const stufig = T.grate.some((g) => g.art === 'stufe'), unterDach = (q, f) => f.P[0].every((A, i) => { const B = f.P[0][(i + 1) % f.P[0].length], n = Math.max(1, Math.ceil(Math.hypot(B[0] - A[0], B[1] - A[1]) / 1.5)); for (let j = 0; j < n; j++) { const x = A[0] + ((B[0] - A[0]) * j) / n, y = A[1] + ((B[1] - A[1]) * j) / n; if (zeltBei(q, x, y) > unterHaut([x, y], [f]) + 0.4) return false; } return true; });
    for (const f of T.flaechen) if (f.gruppe >= 0) f.zelte = T.zelte.filter((q) => q.gruppe === f.gruppe && (!stufig || unterDach(q, f)));
  }
  for (const T of teile) T.hoeher = teile.filter((q) => q !== T && T.rand.some((e) => e.art === 'wand' && e.nb === q.nr)).map((q) => q.ringe); // Dächer daneben, deren Wand über dieses hinausragt
  E.haupt = teile.reduce((a, b) => (b.flaeche * Math.max(1, b.zB) > a.flaeche * Math.max(1, a.zB) ? b : a)); return E;
}

// ---------------------------------------------------------------------------
// Wände
// ---------------------------------------------------------------------------
const seiteVon = (n) => (Math.abs(n[1]) >= Math.abs(n[0]) - 1e-3 ? (n[1] < 0 ? 'v' : 'h') : n[0] > 0 ? 'r' : 'l');

/** Wände aus den Randkanten: Kanten in einer Flucht werden eine Wand, ihre Oberkante folgt den Dächern. */
function waendeEcht(P) {
  const { echt: E, boden, zT } = P, kante = E.teile.flatMap((T) => [...T.rand.filter((e) => e.art !== 'wand'), ...(T.innen || [])].map((e) => ({ e, T }))), ab = new Map(); for (const s of kante) { if (!ab.has(s.e.a)) ab.set(s.e.a, []); ab.get(s.e.a).push(s); }
  for (const s of kante) { const L = (ab.get(s.e.b) || []).filter((q) => !q.vor && q !== s && skal(q.e.u, s.e.u) > 0.9975).sort((p, q) => skal(q.e.u, s.e.u) + (q.T === s.T ? 1 : 0) - skal(p.e.u, s.e.u) - (p.T === s.T ? 1 : 0)); if (L.length) { s.nach = L[0]; L[0].vor = s; } }
  const W0 = []; for (const s of kante) if (!s.vor) {
    const K = []; for (let q = s; q && !K.includes(q); q = q.nach) K.push(q); const A = K[0].e.A, B = K[K.length - 1].e.B, len = Math.hypot(B[0] - A[0], B[1] - A[1]); if (len < 0.5) continue; const u = [(B[0] - A[0]) / len, (B[1] - A[1]) / len], r = { o: A, u, n: [u[1], -u[0]], len }, w = { r, len, seite: seiteVon(r.n), haupt: true, echt: true, boden, segmente: [], oeffnungen: [], zu: [], va: K[0].e.a, vb: K[K.length - 1].e.b, oben: [] };
    for (const { e, T } of K) { const u0 = klemm(skal([e.A[0] - A[0], e.A[1] - A[1]], u), 0, len), u1 = klemm(skal([e.B[0] - A[0], e.B[1] - A[1]], u), 0, len); w.segmente.push({ u0, u1, e, T }); const L = [[u0, e.oa - zT], ...(e.knick != null ? [[u0 + (u1 - u0) * e.knick, T.zB - zT]] : []), [u1, e.ob - zT]]; for (const q of L) { const v = w.oben[w.oben.length - 1]; if (!v || Math.abs(v[0] - q[0]) > 1e-6 || Math.abs(v[1] - q[1]) > 1e-6) w.oben.push(q); } }
    w.umriss = [[0, boden], [len, boden], ...w.oben.slice().reverse().map(([x, z]) => [x, zT + z])]; W0.push(w);
  }
  // Namen: die längste, am weitesten außen stehende Wand einer Seite heißt wie die Seite
  for (const s of SEITENFOLGE) { const R = P.R[s], L = W0.filter((w) => w.seite === s).map((w) => ({ w, g: w.len + 1.5 * skal([w.r.o[0] - R.o[0], w.r.o[1] - R.o[1]], R.n) })).sort((a, b) => b.g - a.g); L.forEach(({ w }, i) => { w.id = i ? `${s}${i + 1}` : s; w.nr = i; }); }
  // Enden: Ecke, Rücksprung oder Stoß an eine durchlaufende Wand
  for (const w of W0) w.ecken = [0, 1].map((s) => {
    const v = s ? w.vb : w.va, V = s ? ort(w.r, w.len) : w.r.o, T = s ? w.segmente[w.segmente.length - 1].T : w.segmente[0].T, am = s ? w.segmente[w.segmente.length - 1].e : w.segmente[0].e, link = s ? am.nach : am.vor, an = link && (link.innen || am.innen) ? (link.art === 'wand' ? null : { e: link }) : kante.find((q) => q.T === T && !q.e.innen && (s ? q.e.a : q.e.b) === v), w2 = an && W0.find((x) => x !== w && x.segmente.some((g) => g.e === an.e));
    if (w2) { const ende = s ? w2.va === v : w2.vb === v, d = s ? kreuz(w.r.u, w2.r.u) : kreuz(w2.r.u, w.r.u), c = skal(w.r.u, w2.r.u), phi = Math.atan2(d, c); return { art: ende ? (phi > 0 ? 'aussen' : 'innen') : 'stossInnen', w: w2, phi, V }; }
    // sonst stößt sie von außen an eine andere Wand. Stehen dort mehrere, zählt die, auf deren Außenseite diese Wand liegt
    const hin = s ? [-w.r.u[0], -w.r.u[1]] : w.r.u, w3 = W0.reduce((best, x) => { const g = x !== w && (x.va === v || x.vb === v || x.segmente.some((q) => q.e.a === v || q.e.b === v)) && Math.abs(skal(x.r.u, w.r.u)) < 0.98 ? skal(hin, x.r.n) : 0; return g > (best ? best.g : 0.05) ? { x, g } : best; }, null); return w3 ? { art: 'stossAussen', w: w3.x, V, phi: Math.PI / 2 } : { art: 'frei', V, phi: 0 };
  });
  P.pflock = [];
  for (const w of W0) {
    w.kurz = [0, 0]; w.schnitt = [];
    w.ecken.forEach((q, s) => {
      const { V } = q, n2 = q.w && q.w.r.n, recht = Math.abs(Math.abs(q.phi) - Math.PI / 2) < 0.012, c = q.w ? Math.abs(skal(w.r.u, q.w.r.u)) : 0, sn = q.w ? Math.max(0.3, Math.abs(kreuz(w.r.u, q.w.r.u))) : 1;
      if (q.art === 'aussen') { const quer = (x) => (x.seite === 'v' || x.seite === 'h' ? 1 : 0), drueber = quer(w) !== quer(q.w) ? quer(w) > quer(q.w) : w.len > q.w.len + 1e-6 || (Math.abs(w.len - q.w.len) <= 1e-6 && w.id < q.w.id); q.drueber = drueber; if (!drueber && q.phi > 1.05) w.kurz[s] = 0.6; if (!recht) w.schnitt.push({ n: [-n2[0], -n2[1]], d: -skal(n2, V) }); }
      else if (q.art === 'innen') { if (s && q.phi > -2.5) { const u1 = w.r.u, n1 = w.r.n, u2 = q.w.r.u, m = 1 + skal(n1, n2), I = plus(V, -W / m, n1, -W / m, n2), x = 1.4, e = 0.02; P.pflock.push({ Q: [plus(V, -x, u1, -e, n1), plus(V, -x, u1, -W + e, n1), plus(I, 0, u1), plus(V, x, u2, -W + e, n2), plus(V, x, u2, -e, n2), plus(V, -e, n1, -e, n2)], w: [w, q.w] }); } }
      else if (q.art === 'stossInnen') { if (recht) w.kurz[s] = 0.6; else w.schnitt.push({ n: [-n2[0], -n2[1]], d: -skal(n2, V) + 0.6 }); }
      else if (q.art === 'stossAussen' && c > 0.9) w.kurz[s] = -0.6; else if (q.art === 'stossAussen') { w.kurz[s] = -(0.6 + (recht || c < 0.02 ? 0 : (W * c) / sn)) / (recht ? 1 : sn); if (c > 0.02) w.schnitt.push({ n: [n2[0], n2[1]], d: skal(n2, V) - 0.8 }); }
    });
  }
  // Zwei Wände, die in einer Flucht liegen, aber nach verschiedenen Seiten schauen, berühren sich nur in einer Linie: Ein Pflock im niedrigeren Teil verbindet sie
  for (const w of W0) for (const s of [0, 1]) for (const x of W0) {
    if (x === w || (s ? x.vb !== w.vb : x.va !== w.va) || skal(x.r.u, w.r.u) > -0.97) continue; const am = (q) => q.segmente[s ? q.segmente.length - 1 : 0]; if (am(w).e.innen || am(x).e.innen) continue; const hoch = (q) => zT + q.oben[s ? q.oben.length - 1 : 0][1], g = am(w); if (am(x).e.nb == null) continue;
    const V = s ? ort(w.r, w.len) : w.r.o, d = s ? [-w.r.u[0], -w.r.u[1]] : w.r.u, n = w.r.n, dort = E.teile.find((T) => drin(plus(V, -1.2, d, -1.2, n), T.ringe)); if (w.kurz[s] < 0) w.kurz[s] = 0; P.pflock.push({ Q: [plus(V, 1, d), plus(V, 1, d, -W, n), plus(V, -2.2, d, -W, n), plus(V, -2.2, d, 0.6, n), plus(V, -0.05, d, 0.6, n), plus(V, -0.05, d)], z: Math.min(hoch(w), hoch(x)) - (g.T.typ === 'platte' ? g.T.flaechen[0].t * 2.6 : 0.2) - (g.e.schraeg ? W * Q40 : 0) - 0.05 }); if (dort && dort !== g.T) { const q = P.pflock[P.pflock.length - 1]; q.z = Math.min(q.z, dort.zB - 0.05); }
  }
  // Eine Wand über mehrere fast gerade Kanten steht bis zu einem halben Millimeter neben ihnen: rein, raus. Und sie greift am Ende in die Wand daneben: vonA, bisB
  for (const w of W0) w.segmente.forEach(({ e }, i, L) => { const D2 = [e.A, e.B].map((V) => skal([V[0] - w.r.o[0], V[1] - w.r.o[1]], w.r.n)); Object.assign(e, { rein: Math.max(0, ...D2), raus: Math.max(0, ...D2.map((d) => -d)), vonA: i ? 0 : Math.max(0, -w.kurz[0]), bisB: i < L.length - 1 ? 0 : Math.max(0, -w.kurz[1]) }); });
  for (const w of W0) for (const { e, u0, u1 } of w.segmente) if (e.nb != null && e.raus > 0.02) (E.teile[e.nb].wandlinien ||= []).push([ort(w.r, u0, -1), ort(w.r, u0, LUFT_STUFE), ort(w.r, u1, LUFT_STUFE), ort(w.r, u1, -1)]); // so weit hält eine flache Platte daneben Abstand
  haengewaende(W0, P); for (const q of P.pflock) if (q.w && q.w[0].segmente[q.w[0].segmente.length - 1].e.innen && q.w[1].segmente[0].e.innen) { q.innen = true; P.fuesse.push(q.Q); } // Knick zwischen zwei Innenwänden: Der Pflock steht als Säule auf dem Boden
  for (const q of P.pflock) if (q.w) { const [a, b] = q.w, za = zT + a.oben[a.oben.length - 1][1], zb = zT + b.oben[0][1], h = (w, i) => { const g = i ? w.segmente[w.segmente.length - 1] : w.segmente[0]; return g.e.schraeg ? W * Q40 + 0.2 : 0; }; q.z = Math.min(za - h(a, 1), zb - h(b, 0)) - 0.02; }
  return W0;
}

/**
 * Wände auf Stufen mitten im Dach reichen nicht bis zum Boden: Sie hängen an der Außenwand, und ihre Unterkante steigt nach innen
 * mit 45° an. So drucken sie sich ohne Stützen, und darunter bleibt Platz für das Licht. w.haengt: Unterkante als Linienzug.
 * P.fuesse: Stücke dieser Wände, die bis zum Boden reichen, dort braucht der Kragen der Grundplatte eine Lücke.
 */
function haengewaende(L, P) {
  P.fuesse = []; const boden = P.boden, tief = boden + D.kragenHoehe + 0.8, fussab = (w, u0, u1) => { if (u1 - u0 > 0.02) P.fuesse.push([ort(w.r, u0, -W), ort(w.r, u1, -W), ort(w.r, u1), ort(w.r, u0)]); }, G = []; for (const w of L) { let r = null; w.segmente.forEach((g, i) => { if (!g.e.innen) { r = null; return; } if (!r) G.push(r = { w, i, g: [] }); r.g.push(g); }); }
  const fuss = (r) => { // Höhe der Unterkante am gehaltenen Ende
    if (r.z0 != null) return r.z0; r.z0 = boden; const { w, g } = r, a = g[0], b = g[g.length - 1], u0 = a.u0, u1 = b.u1, links = a.e.fest.includes('a'), rechts = b.e.fest.includes('b'), ecke = (s) => (s ? b.u1 >= w.len - 0.1 : a.u0 <= 0.1) && (w.ecken[s].art === 'stossInnen' || (s ? b : a).e.halt), p0 = links && !ecke(0) ? W + 1.6 : 0, p1 = rechts && !ecke(1) ? W + 1.6 : 0; // Pfosten bis zum Boden, wo eine niedrigere Wand anschließt
    r.weit = (u) => Math.min(links ? Math.max(0, u - u0 - p0) : Infinity, rechts ? Math.max(0, u1 - u - p1) : Infinity); if (r.weit(u0) === Infinity) r.weit = () => 0; Object.assign(r, { u0, u1, p0, p1, links, rechts });
    const N = g.flatMap((q) => { const d = tiefer(q.T.H, q.e.tief.t) + 2, o = (u) => P.zT + wandhoehe(w.oben, u) - 1.2; return [[q.u0, Math.min(q.e.ua - d, o(q.u0 + 0.01))], [q.u1, Math.min(q.e.ub - d, o(q.u1 - 0.01))]]; });
    for (const x of G) if (x !== r) { const e = x.g[0].e.halt ? x.g[0].e : x.g[x.g.length - 1].e, h = e.halt && g.find((q) => q.e === e.halt); if (h) N.push([e.fest === 'a' ? h.u1 : h.u0, fuss(x)]); } // daran hängt die nächste Wand
    return (r.z0 = Math.min(...N.map(([u, z]) => z - r.weit(u))));
  };
  for (const r of G) fuss(r);
  for (const w of L) {
    const R = G.filter((r) => r.w === w); if (!R.length) continue; const unten = [[0, boden]]; w.haengt = [];
    for (const r of R) {
      const a = r.u0 + r.p0, b = r.u1 - r.p1, z = (u) => Math.max(boden, r.z0 + r.weit(u)), kn = boden - r.z0, X = [a, ...(r.links && r.rechts ? [(a + b) / 2] : []), b, ...(kn > 0 ? [...(r.links ? [a + kn] : []), ...(r.rechts ? [b - kn] : [])] : [])].filter((u) => u >= a - 1e-6 && u <= b + 1e-6).sort((p, q) => p - q), H = X.map((u) => [u, z(u)]); w.haengt.push(H); if (r.p0) fussab(w, r.u0, a); if (r.p1) fussab(w, b, r.u1);
      H.slice(1).forEach(([u1, z1], i) => { const [u0, z0] = H[i], m = (tief - z0) / (z1 - z0 || 1e-9); if (Math.min(z0, z1) < tief) fussab(w, z0 < tief ? u0 : u0 + (u1 - u0) * m, z1 < tief ? u1 : u0 + (u1 - u0) * m); }); unten.push([H[0][0], boden], ...H, [H[H.length - 1][0], boden]);
    }
    unten.push([w.len, boden]); const U = unten.filter((q, i) => !i || Math.hypot(q[0] - unten[i - 1][0], q[1] - unten[i - 1][1]) > 1e-6); while (U.length > 2 && Math.abs(U[0][0] - U[1][0]) < 1e-6) U.shift(); while (U.length > 2 && Math.abs(U[U.length - 1][0] - U[U.length - 2][0]) < 1e-6) U.pop();
    w.umriss = [...U, ...w.oben.slice().reverse().map(([x, z]) => [x, P.zT + z])];
  }
}

/** Nur die Außenkanten als Wände, um die Haustür zu finden, bevor Höhen und Dächer feststehen. */
export function aussenwaende(N) { const { gegen } = kantenkarte(N); return N.F.flatMap((f) => kanten(f).filter(([a, b]) => gegen(a, b) == null).map(([a, b]) => { const A = N.V[a], B = N.V[b], len = Math.hypot(B[0] - A[0], B[1] - A[1]), u = [(B[0] - A[0]) / len, (B[1] - A[1]) / len], n = [u[1], -u[0]]; return { r: { o: A, u, n, len }, len, seite: seiteVon(n), haupt: true, echt: true, nr: 0 }; })); }
/** Steht ein höheres Teil frei im Inneren (Turm in einem Flachdach), halten flache Stege am Boden seine Wände an den anderen fest. */
function stege(P) {
  const L = P.waende, par = L.map((_, i) => i), find = (i) => { while (par[i] !== i) i = par[i]; return i; }; L.forEach((w, i) => { for (const q of w.ecken) if (q.w && q.art !== 'frei') { const a = find(i), b = find(L.indexOf(q.w)); if (a !== b) par[b] = a; } });
  const lang = new Map(); L.forEach((w, i) => { const r = find(i); lang.set(r, (lang.get(r) || 0) + w.len); }); P.stege = []; const G = [...lang].sort((a, b) => b[1] - a[1]).map((q) => q[0]);
  for (let i = 1; i < G.length; i++) { // jede weitere Gruppe an die schon verbundenen anbinden
    const fest = new Set(G.slice(0, i)), S = []; L.forEach((w, a) => { if (find(a) !== G[i] || w.len < 6) return; for (const f of [0.5, 0.25, 0.75]) { const p = ort(w.r, w.len * f, 0); for (const e of [1, -1]) { let best = null; L.forEach((v, b) => { if (!fest.has(find(b))) return; const c = skal(w.r.n, v.r.n) * e; if (Math.abs(c) < 0.5) return; const t = ((v.r.o[0] - p[0]) * v.r.n[0] + (v.r.o[1] - p[1]) * v.r.n[1]) / c, x = plus(p, t * e, w.r.n), u = skal([x[0] - v.r.o[0], x[1] - v.r.o[1]], v.r.u); if (t > 0 && u > 4 && u < v.len - 4 && (!best || t < best.t)) best = { t }; }); if (best) S.push({ p, n: [w.r.n[0] * e, w.r.n[1] * e], u: w.r.u, t: best.t }); } } });
    S.sort((a, b) => a.t - b.t); const da = []; for (const q of S) { if (da.length >= 3) break; if (da.some((x) => skal(x.n, q.n) > 0.4)) continue; da.push(q); const a = -1.2, b = q.t + 0.4; P.stege.push([plus(q.p, a, q.n, 2.2, q.u), plus(q.p, b, q.n, 2.2, q.u), plus(q.p, b, q.n, -2.2, q.u), plus(q.p, a, q.n, -2.2, q.u)]); }
  }
}

/** Tiefster Punkt des Dachs über einem Stück Wand der Breite b um die Stelle u. */
export function traufeEcht(P, w, u, b) {
  let z = Infinity; for (const g of w.segmente) { if (g.u1 < u - b / 2 || g.u0 > u + b / 2) continue; const { T, e } = g; z = Math.min(z, e.hebt ? e.zs : T.typ === 'platte' ? Math.min(e.oa, e.ob) - e.d * T.flaechen[0].t : Math.min(e.oa, e.ob)); } return z;
}
/** Oberkante der Wand (Hauslage) an der Stelle u. */
export const obenBei = (P, w, u) => P.zT + wandhoehe(w.oben, u);
/** Bis zu dieser Höhe scheint an der Stelle u Licht auf die Innenseite der Wand. */
export function hellBei(P, w, u) {
  const g = w.segmente.find((q) => u <= q.u1 + 1e-6) || w.segmente[w.segmente.length - 1], T = g.T, [x, y] = ort(w.r, u, -W - 0.5); if (T.typ === 'platte') return hoehe(T.flaechen[0].e, [x, y]) - T.dz; return Math.max(g.e.hebt ? obenBei(P, w, u) - 0.6 : T.zB, deckeBei(T, x, y));
}

/** Wo niedrigere Dächer an einer Wand liegen: Relief dort weglassen, darunter ein Bogen fürs Licht. */
function anschluesse(P) {
  const { echt: E, boden } = P;
  for (const w of P.waende) for (const g of w.segmente) {
    if (g.e.nb == null) continue; const T = E.teile[g.e.nb], f = T.flaechen.find((q) => q.i === g.e.j), z = (u) => hoehe(f.e, ort(w.r, u, 0.4)), rand = T.rand, za = z(g.u0), zb = z(g.u1), unterDach = T.typ === 'platte' ? T.dz : tiefer(T.H, f.t);
    // Überstand des niedrigeren Dachs links und rechts neben dem Anschluss
    const neben = g.e.innen ? [g.e.unten.nach, g.e.unten.vor].map((q) => (q && !q.innen ? Math.max(0, q.d) : 0)) : [g.e.a, g.e.b].map((v) => Math.max(0, ...rand.filter((e) => (e.a === v || e.b === v) && e.art !== 'wand').map((e) => e.d))), u0 = g.u0 - neben[0] - 0.5, u1 = g.u1 + neben[1] + 0.5, zu = Math.max(za, zb) + 1.0, ab = (T.typ === 'platte' ? Math.min(za, zb) - T.dz - Math.max(...neben) * f.t : T.zB) - 0.6;
    (w.maskenflaechen ||= []).push([[g.u0 + (g.u0 < 0.1 ? -1 : 0), boden - 5], [g.u1 + (g.u1 > w.len - 0.1 ? 1 : 0), boden - 5], [g.u1 + (g.u1 > w.len - 0.1 ? 1 : 0), zb - 0.4], [g.u0 + (g.u0 < 0.1 ? -1 : 0), za - 0.4]]); (w.frei ||= []).push([[u0, ab], [u1, ab], [u1, zb + 1.2], [u0, za + 1.2]]);
    w.zu.push([g.u0, g.u1, -199, zu]); if (Math.max(...neben) > 0.2) w.zu.push([u0, u1, ab, zu]);
    if (g.e.innen) continue;
    // Durchgang fürs Licht: spitz zulaufende Bögen unter dem niedrigeren Dach
    const vu = boden + 3.4, a = g.u0 + W + 1.4, b = g.u1 - W - 1.4, deck = (u) => { const q = ort(w.r, u, 1.2); return (T.typ === 'platte' ? hoehe(f.e, q) - unterDach : Math.max(T.zB, deckeBei(T, q[0], q[1]))) - 1.6; }, hoch = Math.min(deck(a), deck(b), deck((a + b) / 2), obenBei(P, w, a) - 2, obenBei(P, w, b) - 2, obenBei(P, w, (a + b) / 2) - 2); if (b - a < 5 || hoch - vu < 5) continue;
    const weit = 7 + 2 * Math.max(0, hoch - vu - 3.4), n = Math.max(1, Math.ceil((b - a + 3) / (weit + 3))), br = Math.min(weit, (b - a - (n - 1) * 3) / n); if (br < 5) continue;
    for (let i = 0; i < n; i++) { const m = a + ((b - a) * (i + 0.5)) / n, sp = Math.max(0, Math.min((br - 7) / 2, hoch - vu - 3.4)), i0 = m - br / 2, i1 = m + br / 2; (w.durchgang ||= []).push([[i0, vu], [i1, vu], [i1, hoch - sp], [i1 - sp, hoch], [i0 + sp, hoch], [i0, hoch - sp]]); }
  }
  for (const w of P.waende) for (const q of w.ecken.map((e, s) => [e, s])) if (q[0].art === 'stossInnen') { const w2 = q[0].w, u = skal([q[0].V[0] - w2.r.o[0], q[0].V[1] - w2.r.o[1]], w2.r.u), H = w.segmente[q[1] ? w.segmente.length - 1 : 0].e.innen && w.haengt[q[1] ? w.haengt.length - 1 : 0]; w2.zu.push([u - W - 1.4, u + W + 1.4, H ? Math.min(...H.map((p) => p[1])) - 1 : -999, 999]); } // dahinter steht eine Querwand
}

// ---------------------------------------------------------------------------
// Rohbau
// ---------------------------------------------------------------------------
/** Punkte am Dachrand: bis zur Höhe z darf dort das Gelände reichen, dann bleibt gut ein halber Meter Wand unter der Traufe zu sehen. k: Einheiten je Meter, mm: Einheiten je Millimeter im Druck. Sehr steile Flächen sind senkrecht gemessen dicker. */
export const dachrand = (N, ueber, k, mm = 1) => { const o = (ueber + 0.1) * k; return N.F.flatMap((f) => { const t = Math.hypot(f.e[0], f.e[1]), ab = 0.95 * k + ueber * k * Math.min(1.5, t) + (t > 1.2 ? PLATTE * (Math.hypot(1, t) - 1) * mm : 0); return f.R[0].map((i) => { const [x, y] = N.V[i]; return { p: [x + Math.sign(x) * o, y + Math.sign(y) * o], z: hoehe(f.e, N.V[i]) - ab }; }); }); };
/**
 * So tief liegt der unterste Punkt am Haus unter dem Rasen vor der Haustür: Dort zählen die amtlichen Höhen ab 0. Über der
 * Haustür bleiben mindestens 2,35 m Wand. jetzt: Gelände im Modell, wenn es vom gemessenen abweicht (von Hand eingestellt).
 */
export function hausTiefe(N, H, ueber, tuer, k, jetzt = null) {
  const t = tiefe({ hang: hangEbene(H.echt.hang, tuer) }, N.V); if (!t) return 0; let z = Infinity;
  for (const r of [0.45, 0.8, 1.2, 1.8]) for (let i = 0; i < 16; i++) { const p = [tuer[0] + r * k * Math.cos((i * Math.PI) / 8), tuer[1] + r * k * Math.sin((i * Math.PI) / 8)]; for (const f of N.F) if (drin(p, f.R.map((R) => R.map((j) => N.V[j])))) z = Math.min(z, hoehe(f.e, p) - 2.35 * k); }
  if (jetzt) for (const q of dachrand(N, ueber, k)) z = Math.min(z, q.z - jetzt(q.p)); return Math.min(t, Math.max(0, z));
}
/** Grundgerüst: Dachteile, Wände, Höhen. teil: freistehendes Gebäude neben dem Haupthaus. */
export function rohbauEcht(p, groesse, hin, amHangStehen, tuerpunkt) {
  const H = p.haus, k = groesse / Math.max(H.l, H.b), L = H.l * k, B = H.b * k, zF = []; for (let g = 0; g <= 8; g++) zF.push((H.sh + g * H.gh) * k);
  // Am Hang: Die Höhen der Daten zählen ab dem tiefsten Punkt am Haus, die Höhen im Bauplan ab dem Rasen vor der Haustür.
  // Dafür gilt der Hang aus der Adresssuche (echt.hang). Ändert man den Hang von Hand, bleibt das Haus an der Haustür so hoch, wie es ist
  let N = netzInMm(H, k, 0); const G0 = { p, k, R: rahmen(-L / 2, -B / 2, L / 2, B / 2), echt: true, waende: aussenwaende(N) }, tuer = tuerpunkt(G0), G1 = { hang: hangEbene(p.garten.hang, tuer) }, gel = ([x, y]) => gelaende(G1, x, y), tief = hausTiefe(N, H, p.dach.ueber, tuer, k, gel); if (tief) N = netzInMm(H, k, tief / k);
  const R = rahmen(-L / 2, -B / 2, L / 2, B / 2), [kx0, ky0, kx1, ky1] = kastenVon([H.echt.V]), inMm = (x, y) => [((x - (kx0 + kx1) / 2) * L) / (kx1 - kx0), ((y - (ky0 + ky1) / 2) * B) / (ky1 - ky0)], nb = (H.echt.nb || []).map(([x0, y0, x1, y1, h0, h1]) => { const A = inMm(x0, y0), B2 = inMm(x1, y1); return { A, B: B2, h0: h0 * k + gel(A), h1: h1 * k + gel(B2) }; }); // Höhen des Nachbarn zählen ab seinem eigenen Boden
  // Stück eines Nachbarhauses längs einer Linie ab O: [von, bis, Höhe von, Höhe bis] oder null
  const langs = (q, O, u, len) => { const n = [u[1], -u[0]], a = [q.A[0] - O[0], q.A[1] - O[1]], b = [q.B[0] - O[0], q.B[1] - O[1]]; if (Math.max(Math.abs(skal(a, n)), Math.abs(skal(b, n))) > 0.5 * k) return null; const [[s0, h0], [s1, h1]] = [[skal(a, u), q.h0], [skal(b, u), q.h1]].sort((x, y) => x[0] - y[0]), lo = Math.max(0, s0), hi = Math.min(len, s1), bei = (s) => h0 + ((h1 - h0) * (s - s0)) / Math.max(1e-6, s1 - s0); return hi - lo > 0.01 ? [lo, hi, bei(lo), bei(hi)] : null; };
  // Länge, auf der an einer Außenkante ein Nachbarhaus höher als z steht
  const nachbar = (A, B0, z) => { const len = Math.hypot(B0[0] - A[0], B0[1] - A[1]), u = [(B0[0] - A[0]) / len, (B0[1] - A[1]) / len]; let s = 0; for (const q of nb) { const t = langs(q, A, u, len); if (t) s += (t[1] - t[0]) * klemm((Math.max(t[2], t[3]) - z) / Math.max(1e-6, Math.abs(t[3] - t[2])), 0, 1); } return s; };
  const E = dachplanEcht(N, { k, o: p.dach.ueber * k, deckung: p.dach.deckung, nachbar }), zT = E.haupt.zB, idx = (s) => SEITENFOLGE.indexOf(s);
  const P = { p, k, groesse, L, B, W, zF, zT, eng: engstes(p, k), echt: E, dach: { typ: 'echt', form: 'echt', o: p.dach.ueber * k, deckung: p.dach.deckung, dreh: 0, hf: Math.max(...E.teile.map((T) => T.oben)) - zT, enden: [], ende: [] }, R, eigen: idx, brand: new Set(H.brand || ''), hinweise: hin, waende: [], anbauten: [], carports: [], gauben: [], dachfenster: [], balkone: [], vordaecher: [], stufen: [], boden: -einstand(p), kasten: [-L / 2, -B / 2, L / 2, B / 2], nachbarn: nb };
  P.waende = aussenwaende(N); amHangStehen(P, tuerpunkt(P), N.V);
  P.waende = waendeEcht(P); stege(P); anschluesse(P);
  for (const w of P.waende) { // dort keine Fenster und kein Relief; an der ganzen Wand: „Hier steht das Nachbarhaus“
    let deckt = 0; for (const q of nb) { const t = langs(q, w.r.o, w.r.u, w.len); if (!t) continue; const [lo, hi, a, b] = t, n = Math.max(1, Math.ceil(Math.abs(b - a) / 3)), bei = (i) => a + ((b - a) * i) / n; for (let i = 0; i < n; i++) w.zu.push([lo + ((hi - lo) * i) / n - 0.5, lo + ((hi - lo) * (i + 1)) / n + 0.5, -99, Math.max(bei(i), bei(i + 1))]); (w.frei ||= []).push([[lo - 1, P.boden - 1], [hi + 1, P.boden - 1], [hi + 1, b + 1], [lo - 1, a + 1]]); if ((a + b) / 2 > obenBei(P, w, (lo + hi) / 2) - 0.9 * k) deckt += hi - lo; }
    if (deckt > 0.8 * w.len) w.brand = true;
  }
  // konvexe Stücke für Abstände auf dem Grundstück und den Garten
  P.stuecke = E.teile.flatMap((T) => konvex(T.ringe).map((Q) => ({ Q, z: T.oben, zB: T.zB, o: Math.max(0, ...T.rand.map((e) => e.d)) })));
  // Dachüberstände als einzelne Streifen: Wo ein Nachbarhaus steht, gibt es keinen
  P.raender = E.teile.flatMap((T) => [...T.rand, ...(T.virtuell || [])].filter((e) => e.d > 0.1 && e.art !== 'wand' && e.art !== 'unter').map((e) => { const eck = (q, s) => (q && kreuz(s ? e.u : q.u, s ? q.u : e.u) > 0.2 ? Math.max(0, q.d) : 0), a = eck(e.vor, 0), b = eck(e.nach, 1); return { Q: [plus(e.A, -a, e.u, e.d, e.n), plus(e.B, b, e.u, e.d, e.n), plus(e.B, b, e.u), plus(e.A, -a, e.u)], z0: Math.min(e.oa ?? T.zB, e.ob ?? T.zB) - 0.2, z1: T.oben + 2 }; }));
  return P;
}

// ---------------------------------------------------------------------------
// Fenster und Türen
// ---------------------------------------------------------------------------
/** Wand und Stelle zu einer Lage x (0…1) auf einer Seite des Hauses. nr: Nummer der Wand, wenn mehrere hintereinander stehen. */
export function wandBei(P, s, x, nr = null) {
  const R = P.R[s], X = x * R.len; let best = null;
  for (const w of P.waende) { if (!w.haupt || w.seite !== s) continue; if (!w.echt) return { w, u: X }; const c = skal(w.r.u, R.u), U0 = skal([w.r.o[0] - R.o[0], w.r.o[1] - R.o[1]], R.u), u = (X - U0) / c, vor = skal([w.r.o[0] - R.o[0], w.r.o[1] - R.o[1]], R.n), dn = u < 0 ? -u : Math.max(0, u - w.len), g = (nr === w.nr ? 1e6 : 0) - dn * 1000 + vor; if (!best || g > best.g) best = { g, w, u: klemm(u, 0, w.len) }; }
  return best;
}
/** Lage x (0…1) auf der Seite zu einer Stelle u der Wand w. */
export function stelleAuf(P, w, u) { const R = P.R[w.seite], c = ort(w.r, u); return skal([c[0] - R.o[0], c[1] - R.o[1]], R.u) / R.len; }
/** So viel Wand muss über einer Öffnung bleiben. Unter einer hohen Traufe fällt die Wand oben nach innen ab, dort stieße ein eingesetztes Fenster sonst ans Dach. */
const sturzBei = (P, w, u, b) => ((w.segmente || []).some((g) => g.e.schraeg && g.u0 < u + b / 2 && g.u1 > u - b / 2) ? Math.max(1.8, P.eng.sturz) : P.eng.sturz);
/** Passt ein Fenster (Mitte u, Breite b, Höhen v0…v1) in die Wand: unter den Dachrand, ins Licht, nicht hinter ein anderes Dach? */
export function passt(P, w, u, b, v0, v1, licht = true) {
  const { ecke, seite } = P.eng, sturz = sturzBei(P, w, u, b); if (u - b / 2 < ecke - 0.1 || u + b / 2 > w.len - ecke + 0.1) return false;
  for (const e of [-1, -0.5, 0, 0.5, 1]) { const x = u + (e * b) / 2; if (obenBei(P, w, klemm(x + e * seite, 0, w.len)) < v1 + sturz || (licht && hellBei(P, w, x) < v1 - 0.4)) return false; }
  if (w.oben.some(([x, z]) => x > u - b / 2 - seite && x < u + b / 2 + seite && P.zT + z < v1 + sturz)) return false;
  return !w.zu.some(([a, c, y0, y1]) => u + b / 2 + 0.8 > a && u - b / 2 - 0.8 < c && v0 - 1.4 < y1 && v1 + 0.8 > y0);
}

/** Platz für die Haustür: an der Stelle x der Seite s, sonst so nah wie möglich daneben, zuerst an derselben Wand. */
function tuerplatz(P, s, x) {
  const { p, k, zF } = P, b = 1.1 * k, h = 2.15 * k, n = Math.round(P.R[s].len), geht = (w, u) => passt(P, w, u, b, zF[0] + 1.5, zF[0] + Math.min(h, 0.86 * p.haus.gh * k), false), q0 = wandBei(P, s, x); if (!q0) return null;
  for (let d = 0; d < q0.w.len; d += 1) for (const u of [q0.u - d, q0.u + d]) if (geht(q0.w, u)) return { w: q0.w, u, b, h };
  for (let i = 1; i < n; i++) for (const y of [x - i / n, x + i / n]) { const q = y > 0 && y < 1 ? wandBei(P, s, y) : null; if (q && q.w !== q0.w && geht(q.w, q.u)) return { w: q.w, u: q.u, b, h }; } return null;
}

/** Fenster einer Seite nach Regel verteilen: gleichmäßige Achsen auf jeder Wand, im Giebel so viele, wie unter die Schrägen passen. */
export function autoEcht(P, s) {
  const { p, k, zF } = P, e = p.seiten[s], L = P.waende.filter((w) => w.haupt && w.seite === s), out = [], modern = p.fassade.fenster === 'eins', lang = L.filter((w) => w.len > 1.7 * k && w.len > P.eng.wand), summe = lang.reduce((q, w) => q + w.len, 0) || 1, R = P.R[s], bal = p.balkone.filter((x) => x.seite === s);
  const melde = (w, o) => { const x = Math.round(stelleAuf(P, w, o.u) * 1e4) / 1e4, vorn = wandBei(P, s, x); out.push({ a: o.a, g: o.g, x, b: Math.round((o.b / k) * 100) / 100, h: Math.round((o.h / k) * 100) / 100, br: Math.round(o.br * 100) / 100, ...(vorn && vorn.w === w ? {} : { w: w.nr }) }); };
  // Achsen auf die Wände verteilen, jede längere Wand bekommt mindestens eine
  const soll = e.n ? Math.max(e.n, Math.round((summe / R.len) * e.n)) : 0, zahl = new Map(lang.map((w) => [w, soll ? Math.max(1, Math.round((soll * w.len) / summe)) : 0]));
  const tuer = e.tuer == null ? null : tuerplatz(P, s, e.tuer), hinten = s === 'h' && p.garten.terrasse && lang.length ? lang.reduce((a, w) => (w.len > a.len + 1 ? w : a)) : null;
  for (const w of L) {
    const n = zahl.get(w) || 0, achse = n ? w.len / k / n : 3, b = (modern ? klemm(achse * 0.58, 0.9, 2.2) : klemm(achse * 0.52, 0.8, p.fassade.fenster === 'zwei' ? 1.3 : 1.2)) * k, h = (modern ? 1.55 : 1.35) * k, br = modern ? 0.7 : 0.9, fest = [], hoechst = P.zT + Math.max(...w.oben.map((q) => q[1]));
    if (tuer && tuer.w === w) fest.push({ a: 'tuer', g: 0, u: tuer.u, b: tuer.b, h: tuer.h, br: 0 });
    for (const q of bal) { const o = wandBei(P, s, q.x); if (o && o.w === w) fest.push({ a: 'terrasse', g: q.g, u: o.u, b: Math.min(2, q.b * 0.62) * k, h: 2.1 * k, br: 0 }); }
    const keller = P.hang && n ? kellerfenster(P, w.r, Array.from({ length: n }, (_, i) => (w.len * (i + 0.5)) / n).sort((x, y) => Math.abs(x - w.len / 2) - Math.abs(y - w.len / 2)), w === hinten && !terrasseGeht(P, w.r, w.len / 2), (u, b0, v0, v1) => passt(P, w, u, b0, v0, v1, false) && !fest.some((t) => t.g === 0 && Math.abs(t.u - u) < (t.b + b0) / 2 + 2.4)) : [];
    for (const o of keller) melde(w, o);
    if (w === hinten && n && !keller.some((o) => o.a === 'terrasse')) { const bt = klemm(achse * 0.72, 1.4, 2.2) * k, ht = 2.15 * k, X = Array.from({ length: n }, (_, i) => (w.len * (i + 0.5)) / n).sort((x, y) => Math.abs(x - w.len / 2) - Math.abs(y - w.len / 2)), u = X.find((x) => terrasseGeht(P, w.r, x) && passt(P, w, x, bt, zF[0] + 1.5, zF[0] + ht) && !fest.some((f) => f.g === 0 && Math.abs(f.u - x) < (f.b + bt) / 2 + 1)); if (u != null) fest.push({ a: 'terrasse', g: 0, u, b: bt, h: ht, br: 0 }); }
    for (const f of fest) melde(w, f); if (!n) continue;
    for (let g = 0; g < 7 && zF[g] + br * k < hoechst; g++) {
      const F = fest.filter((f) => f.g === g), nimm = (u, bb, hh, a = 'fenster', b0 = br) => { if (!F.some((f) => Math.abs(f.u - u) < (f.b + bb) / 2 + 0.45 * k)) melde(w, { a, g, u, b: bb, h: hh, br: b0 }); }, X = Array.from({ length: n }, (_, i) => (w.len * (i + 0.5)) / n), geht = (u, bb, hh, b0 = br) => { const v0 = zF[g] + b0 * k; return passt(P, w, u, bb, v0, v0 + hh) && (g > 0 || amHang(P, w, { a: 'fenster', u, b: bb, v0, v1: v0 + hh, h: hh })); };
      const ganz = [1, 0.88, 0.76].map((f) => ({ f, L: X.filter((u) => geht(u, b, h * f)) })), viel = Math.max(...ganz.map((q) => q.L.length)), nimmt = ganz.find((q) => q.L.length === viel); if (viel && (viel === n || viel > n / 2 || !g)) { for (const u of nimmt.L) nimm(u, b, h * nimmt.f); continue; }
      if (!viel) { const f = [0.64, 0.52].find((q) => X.every((u) => geht(u, b, h * q))); if (f) { for (const u of X) nimm(u, b, h * f); continue; } } // niedriges Dachgeschoss unter waagerechter Traufe
      // Giebel: Fenster in die freie Mitte setzen, wenn nötig kleiner
      for (const [bb, hh, b0] of [[1.1, 1.3, 0.85], [1.0, 1.15, 0.75], [0.9, 0.95, 0.6], [0.8, 0.8, 0.5]]) {
        const O = []; let a = null; for (let u = P.eng.ecke - 0.1; u <= w.len; u += 0.5) { const ok = geht(u, bb * k, hh * k, b0); if (ok && a == null) a = u; if (!ok && a != null) { O.push([a, u - 0.5]); a = null; } } if (!O.length) continue; const ab = 1.95 * k;
        for (const [x0, x1] of O) { const m = Math.min(3, 1 + Math.floor((x1 - x0) / ab)), sp = m > 1 ? Math.min((x1 - x0) / (m - 1), Math.max(ab, w.len / n)) : 0; for (let i = 0; i < m; i++) nimm((x0 + x1) / 2 + (i - (m - 1) / 2) * sp, bb * k, hh * k, 'fenster', b0); } break;
      }
    }
  }
  return out;
}

/** Modellbau: Bis zu dieser Höhe steht an der Stelle u weniger als 3 mm vor der Wand schon ein anderer Hausteil. Dort lässt sich nichts von außen einsetzen. */
export const vornZu = (P, w, u) => Math.max(...[0.4, 1.5, 3].map((d) => dachBei(P.echt, ...ort(w.r, u, d)) ?? -1e3));
/** Modellbau: Ist das Haus hinter der Öffnung tief genug? In sehr schmalen Teilen lägen sonst zwei eingesetzte Fenster Rücken an Rücken ineinander. */
const tiefGenug = (P, w, u, b) => [-1, 0, 1].every((e) => [3, 5.8].every((d) => { const q = ort(w.r, u + (e * b) / 2, -d); return P.echt.teile.some((T) => drin(q, T.ringe)); }));
/** Öffnungen auf die Wände setzen: P.waende[…].oeffnungen, dazu Hinweise für selbst gesetzte, die nicht passen. */
export function oeffnungenEcht(P, hinweis) {
  const { p, k, zF, eng } = P; P.auto = (s) => autoEcht(P, s);
  for (const s of SEITENFOLGE) {
    const auto = p.seiten[s].auto, liste = auto ? P.auto(s) : p.seiten[s].liste || [];
    for (const [nr, o] of liste.entries()) {
      const q = wandBei(P, s, o.x, o.w ?? null); if (!q || q.w.len < eng.wand) continue; const { w } = q, ecke = o.a === 'tor' ? Math.min(eng.tor, eng.ecke) : eng.ecke, bb = klemm(o.b * k, eng.b, w.len - 2 * ecke + 0.2), boden = ['tuer', 'tor', 'terrasse'].includes(o.a), u = klemm(q.u, bb / 2 + ecke, w.len - bb / 2 - ecke), v0 = o.g < 0 ? fussboden(P, -1) + Math.max(0, o.br) * k : zF[o.g] + (boden ? (o.g ? 0.6 : 0) : Math.max(o.br * k, 1.4)), oben = Math.min(o.g < 0 ? kellerdecke(P) + eng.sturz : Infinity, ...[-1, 0, 1].map((e) => obenBei(P, w, klemm(u + e * (bb / 2 + eng.seite), 0, w.len))), ...w.oben.filter(([x]) => x > u - bb / 2 - eng.seite && x < u + bb / 2 + eng.seite).map((c) => P.zT + c[1]));
      const v1 = Math.min(v0 + o.h * k, oben - sturzBei(P, w, u, bb)), X = { ...o, nr, u, b: bb, v0, v1, h: v1 - v0, ...(bb > o.b * k * 1.08 ? { breiter: true } : {}) }, name = `${OEFFNUNGEN[o.a].label} ${SEITEN[s].toLowerCase()}`;
      if (P.hang && X.h >= eng.h && !amHang(P, w, X)) { if (!auto) hinweis(`${name}: liegt dort im Hang und fehlt deshalb.`, 'warn'); continue; }
      if (X.h < eng.h) { if (!auto) hinweis(`${name}: ${o.h * k < eng.h ? ZU_KLEIN : 'passt dort nicht unter das Dach und fehlt deshalb.'}`, 'warn'); else if (o.h * k < eng.h) P.winzig = (P.winzig || 0) + 1; continue; }
      if (p.modus === 'modell' && !tiefGenug(P, w, u, bb)) { if (!auto) hinweis(`${name}: Dort ist das Haus zu schmal, sie fehlt deshalb.`, 'warn'); continue; }
      if (o.a === 'rund') { const d = Math.min(X.b, X.h); X.b = d; X.h = d; X.v1 = X.v0 + d; }
      if ((p.modus === 'modell' && [-1, 0, 1].some((e) => vornZu(P, w, u + (e * bb) / 2) > v0 - 0.2)) || w.zu.some(([a, c, y0, y1]) => y0 > -900 && u + bb / 2 + 0.6 > a && u - bb / 2 - 0.6 < c && v0 - 0.2 < y1 && v1 + 0.4 > y0)) { if (!auto) hinweis(`${name}: verdeckt von einem anderen Dach oder dem Nachbarhaus und fehlt deshalb.`); continue; }
      if (w.oeffnungen.some((z) => Math.abs(z.u - u) < (z.b + bb) / 2 + eng.luecke && v0 < z.v1 + eng.luecke && v1 > z.v0 - eng.luecke)) { if (!auto) hinweis(`${SEITEN[s]}: Zwei Öffnungen liegen übereinander, eine davon fehlt deshalb.`, 'warn'); continue; }
      w.oeffnungen.push(X);
    }
  }
  if (P.hang) for (const w of P.waende) w.oeffnungen = nebenStufen(w.oeffnungen);
}

// ---------------------------------------------------------------------------
// Licht und Schornstein
// ---------------------------------------------------------------------------
/** Unterkante der hängenden Wände im Umkreis r um den Punkt (x, y); unendlich, wenn dort keine hängt. */
function haengtBei(P, x, y, r) {
  let z = Infinity; for (const w of P.waende) for (const H of w.haengt || []) for (let i = 0; i + 1 < H.length; i++) { const [u0, z0] = H[i], [u1, z1] = H[i + 1], n = Math.max(1, Math.ceil((u1 - u0) / 0.6)); for (let j = 0; j <= n; j++) { const p = ort(w.r, u0 + ((u1 - u0) * j) / n, -W / 2); if (Math.hypot(p[0] - x, p[1] - y) < r + W / 2) z = Math.min(z, z0 + ((z1 - z0) * j) / n); } }
  for (const w of P.waende) for (const H of w.haengt || []) for (const [a, b] of [[H[0][0] - W - 1.6, H[0][0]], [H[H.length - 1][0], H[H.length - 1][0] + W + 1.6]]) if (a > -0.1 && b < w.len + 0.1 && w.segmente.some((g) => g.e.innen && g.u0 < b - 0.5 && g.u1 > a + 0.5)) for (const u of [a, (a + b) / 2, b]) { const p = ort(w.r, u, -W / 2); if (Math.hypot(p[0] - x, p[1] - y) < r + W / 2) z = P.boden; } // Pfosten
  for (const q of P.pflock) if (q.innen && (drin([x, y], [q.Q]) || q.Q.some((a, i) => zurStrecke([x, y], a, q.Q[(i + 1) % q.Q.length]) < r))) z = P.boden;
  return z;
}
/** Teelicht an die Stelle mit dem meisten Platz, in langen Häusern zwei. */
export function lichtEcht(P, hinweis, teil) {
  P.teelichter = []; P.lichtHoehe = 0; const r0 = D.teelicht / 2 + W + 0.4, frei = P.echt.teile.map((T) => ({ T, q: innerster(T.ringe) })).sort((a, b) => Math.min(b.q.r, 30) + b.T.oben * 0.1 - Math.min(a.q.r, 30) - a.T.oben * 0.1), best = frei.find((f) => f.q.r >= r0);
  P.lichtteil = best ? best.T : P.echt.haupt; if (!P.p.licht.teelicht) return; if (!best) { if (!teil) hinweis('Für ein Teelicht ist das Haus zu schmal.', 'warn'); return; }
  const { T } = best, [x0, y0, x1, y1] = kastenVon([T.ringe[0]]), lx = x1 - x0 >= y1 - y0, lang = Math.max(x1 - x0, y1 - y0), kurz = Math.min(x1 - x0, y1 - y0), luft = ([x, y]) => haengtBei(P, x, y, D.teelicht / 2 + 0.3) > P.boden + 22 && haengtBei(P, x, y, 6) > P.boden + 44, geht = (q) => drin(q, T.ringe) && zumRand(q, T.ringe) >= r0 && luft(q);
  const zwei = [-1, 1].map((e) => (lx ? [(x0 + x1) / 2 + (e * lang) / 4, (y0 + y1) / 2] : [(x0 + x1) / 2, (y0 + y1) / 2 + (e * lang) / 4])); P.teelichter = lang >= 109 && lang / kurz > 1.4 && zwei.every(geht) ? zwei : geht([0, 0]) && T === P.echt.haupt && zumRand([0, 0], T.ringe) > best.q.r - 3 ? [[0, 0]] : [[best.q.x, best.q.y]];
  if (P.teelichter.length === 1 && !luft(P.teelichter[0])) { let g = -Infinity; const [qx, qy] = P.teelichter[0]; for (let x = x0 + r0; x <= x1 - r0; x += 2) for (let y = y0 + r0; y <= y1 - r0; y += 2) if (geht([x, y])) { const v = Math.min(30, zumRand([x, y], T.ringe)) - 0.3 * Math.hypot(x - qx, y - qy); if (v > g) { g = v; P.teelichter = [[x, y]]; } } } // unter einer hängenden Wand weg
  const hoch = (x, y) => (T.typ === 'platte' ? hoehe(T.flaechen[0].e, [x, y]) - T.dz : Math.max(T.zB, deckeBei(T, x, y))); P.lichtHoehe = Math.min(...P.teelichter.map(([x, y]) => Math.min(hoch(x, y), hoch(x + 5, y), hoch(x, y + 5), hoch(x - 5, y), hoch(x, y - 5), haengtBei(P, x, y, 6)))) - P.boden + D.teelichtTief;
  if (teil && P.lichtHoehe < 36) { P.teelichter = []; P.lichtHoehe = 0; }
}
/** Schornstein auf dem Dach: an der gewünschten Stelle oder der nächsten, an der er ganz auf einem Dach steht. */
export function kaminEcht(P) {
  const { p, k, L, B } = P; P.kamin = null; if (!p.schornstein.an) return; const { kamin: [kb, kt], kaminHoch: [ueber, frei] } = P.eng, b = Math.max(kb, 0.95 * k), t = Math.max(kt, 0.62 * k), wx = -L / 2 + p.schornstein.x * L, wy = -B / 2 + p.schornstein.y * B; let best = null;
  for (const T of P.echt.teile) { const [x0, y0, x1, y1] = kastenVon([T.ringe[0]]); for (let x = x0 + b / 2 + 2; x <= x1 - b / 2 - 2; x += 2) for (let y = y0 + t / 2 + 2; y <= y1 - t / 2 - 2; y += 2) { const d = Math.hypot(x - wx, y - wy); if (best && d >= best.d) continue; if ([[0, 0], [-1, -1], [1, -1], [1, 1], [-1, 1]].every(([e, g]) => { const q = [x + (e * b) / 2, y + (g * t) / 2]; return drin(q, T.ringe) && zumRand(q, T.ringe) > 2.6 && (T.innen || []).every((w) => zurStrecke(q, w.A, w.B) > 2.6); })) best = { d, x, y, T }; } }
  if (!best) return; const { T, x, y } = best, Z = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([e, g]) => { const q = [x + (e * b) / 2, y + (g * t) / 2], f = T.flaechen.find((c) => drin(q, c.P)); return f ? hoehe(f.e, q) : T.zB; }), hoch = Math.max(...Z), flach = T.typ === 'platte' && T.p < 6;
  P.kamin = { x, y, b, t, T, zu: Math.min(...Z) - 1.2, hoch: flach ? hoch + Math.max(frei, 0.9 * k) : Math.min(T.oben + Math.max(ueber, 0.55 * k), hoch + 2.6 * k) };
}
// ---------------------------------------------------------------------------
// Gauben und Dachfenster
// ---------------------------------------------------------------------------
/** Achsenkreuz einer geneigten Dachfläche wie bei einer Wand: Fußlinie am tiefsten Punkt, u waagerecht, n bergab. Höhe z = z0 + q·t im Abstand q bergauf. */
function dachkreuz(f) {
  const { n, t } = f, u = [-n[1], n[0]], R = f.P[0].map((p) => skal(p, n)), U = f.P[0].map((p) => skal(p, u)), r0 = Math.max(...R), u0 = Math.min(...U); return { r: { o: [n[0] * r0 + u[0] * u0, n[1] * r0 + u[1] * u0], u, n, len: Math.max(...U) - u0 }, tief: r0 - Math.min(...R), z0: f.e[2] - t * r0 };
}
/** Geneigte Flächen, die nach einer Seite des Hauses fallen, die größten zuerst; X → Stelle u auf ihrer Fußlinie. */
function flaechenNach(P, s, tMin) {
  const R = P.R[s], out = []; for (const T of P.echt.teile) for (const f of T.flaechen) { if (f.t < tMin || seiteVon(f.n) !== s) continue; const K = dachkreuz(f), c = skal(K.r.u, R.u), x0 = skal([K.r.o[0] - R.o[0], K.r.o[1] - R.o[1]], R.u); out.push({ T, f, ...K, g: K.r.len * K.tief, zuU: (X) => (X - x0) / c, zuX: (u) => x0 + u * c }); } return out.sort((a, b) => b.g - a.g);
}
/** Liegt das Feld u0…u1 × q0…q1 ganz auf der Fläche, mit Abstand m zu ihrem Rand und mw zu den Hauswänden? */
function aufFlaeche({ T, f, r }, u0, u1, q0, q1, m, mw) { for (const u of [u0, (u0 + u1) / 2, u1]) for (const q of [q0, (q0 + q1) / 2, q1]) { const p = ort(r, u, -q); if (!drin(p, f.P) || zumRand(p, f.P) < m || (mw && zumRand(p, T.ringe) < mw)) return false; } return true; }

/** Gauben und Dachfenster auf Häusern aus der Adresssuche: an der gewünschten Stelle oder der nächsten freien. */
export function aufbautenEcht(P, hinweis) {
  const { p, k } = P, { gaubeB, gaubeH, gaubeVorn, luecke, schritt } = P.eng, K = P.kamin, belegt = []; // belegt: Felder je Fläche
  const frei = (F, u0, u1, q0, q1, l = luecke) => !belegt.some((b) => b.f === F.f && u0 - l < b.u1 && u1 + l > b.u0 && q0 - l < b.q1 && q1 + l > b.q0) && !(K && K.T === F.T && [[0, 0], [-1, -1], [1, -1], [1, 1], [-1, 1]].some(([a, b]) => { const c = [K.x + (a * K.b) / 2 - F.r.o[0], K.y + (b * K.t) / 2 - F.r.o[1]], u = skal(c, F.r.u), q = -skal(c, F.r.n); return u > u0 - 1.4 && u < u1 + 1.4 && q > q0 - 1.4 && q < q1 + 1.4; }));
  p.gauben.forEach((g, i) => {
    const s = g.seite, name = `${GAUBEN[g.art]} ${SEITEN[s].toLowerCase()}`; if (g.art === 'zwerch') { hinweis('Friesengiebel gibt es nur beim Dach aus dem Baukasten. Beim Dach aus den amtlichen Daten sind sie schon enthalten.'); return; }
    const L = flaechenNach(P, s, 0.42).filter((F) => F.T.typ === 'kappe'); let best = null; const X = g.x * P.R[s].len;
    for (const F of L) {
      const { r, tief, z0: zE, f, T } = F, t = f.t, zO = (q) => zE + q * t, rahmenB = 1.2, steg = 1.6, feldMax = 18, wunsch = Math.min(klemm(g.b * k, gaubeB, r.len - 14), g.art === 'sattel' ? 24 : Infinity), qf = Math.max(gaubeVorn, 0.45 * k), z0 = zO(qf), ts = g.art === 'schlepp' ? Math.min(Math.tan(15 * RAD), t * 0.42) : 0;
      for (let bg = wunsch; bg >= gaubeB; bg = bg > gaubeB ? Math.max(gaubeB, bg * 0.85) : 0) {
        const kopf = g.art === 'sattel' ? bg / 2 + 1.7 : 1.6; let gut = null;
        for (let hw = Math.min(1.3, p.haus.gh * 0.52) * k; hw >= gaubeH && !gut; hw -= schritt) { const ende = (hw + kopf) / (t - ts) + qf; if (ende > tief - 1) continue; for (let d = 0; d < r.len && !gut; d += 1.5) for (const e of [1, -1]) { const u = F.zuU(X) + e * d, u0 = u - bg / 2 - 1.6, u1 = u + bg / 2 + 1.6; if (!gut && aufFlaeche(F, u0, u1, qf - 1.4, ende + 1.5, 1.0, 0) && frei(F, u0, u1, qf - 1.4, ende + 1.5)) gut = { hw, ende, u, d }; } }
        if (!gut) continue; const w = gut.d + (wunsch - bg) * 1.5 + (L[0].g - F.g) * 0.002; if (!best || w < best.w) best = { w, F, bg, kopf, qf, z0, ts, ...gut, rahmenB, steg, feldMax, zO }; break;
      }
    }
    if (!best) { hinweis(L.length ? `${name}: Dafür ist das Dach zu flach oder zu klein.` : `${name}: Auf dieser Seite gibt es keine geneigte Dachfläche.`, 'warn'); return; }
    const { F, bg, u, hw, ende, qf, z0 } = best, n = Math.max(1, Math.ceil((bg - 2 * best.rahmenB + best.steg) / (best.feldMax + best.steg))), feld = (bg - 2 * best.rahmenB - (n - 1) * best.steg) / n; let qs = F.tief; for (let m = qf + 2; m < F.tief; m += 0.5) { const c = ort(F.r, u, -m); if (deckeBei(F.T, c[0], c[1]) > z0 + hw) { qs = m + 1; break; } }
    belegt.push({ f: F.f, u0: u - bg / 2 - 1.6, u1: u + bg / 2 + 1.6, q0: qf - 1.8, q1: ende + 1.5 }); P.gauben.push({ art: g.art, i, seite: s, ci: 0, name, T: F.T, r: F.r, tief: F.tief, lin: [{ r0: F.tief, z0: F.z0, t: F.f.t }], u, b: bg, n, feld, steg: best.steg, rahmenB: best.rahmenB, qf, z0, hw, ts: best.ts, ende: ende + 1.5, kopf: best.kopf, qs: Math.min(qs, F.tief), X: F.zuX(u) });
  });
  const { minB, minH, masse } = fensterart(p); p.dachfenster.forEach((q, i) => {
    const s = q.seite, X = q.x * P.R[s].len, name = `Dachfenster ${SEITEN[s].toLowerCase()}`, b = Math.max(minB, q.b * k); let best = null; const L = flaechenNach(P, s, 0.05), flach = P.echt.teile.filter((T) => T.typ === 'platte' && T.p < 3);
    for (const F of L) for (let h = Math.max(minH, q.h * k); h >= minH && !(best && best.F === F); h = h > minH ? Math.max(minH, h - 2) : 0) {
      const M = masse(b, h), c = 1 / Math.hypot(1, F.f.t), lang = F.tief / c, l1 = q.y * lang - M.ho / 2, platte = F.T.typ === 'platte', A = []; for (let a = 0; a <= 40; a++) for (const e of a ? [1, -1] : [1]) for (let d = 0; d <= 24; d++) for (const g of d ? [1, -1] : [1]) A.push([a * 1.5 * e, d * 1.5 * g, a + 1.4 * d]); A.sort((x, y) => x[2] - y[2]);
      for (const [a, d, w0] of A) { const u = F.zuU(X) + a, l0 = l1 + d, u0 = u - b / 2 - 0.4, u1 = u + b / 2 + 0.4, q0 = (l0 - 1.1) * c, q1 = (l0 + M.ho + 1.3) * c, w = w0 + (L[0].g - F.g) * 0.002; if (best && w >= best.w) break; if (q0 < 0 || !aufFlaeche(F, u0, u1, q0, q1, platte ? 1.6 : 2.6, W + (platte ? 0.8 : 1.1)) || !frei(F, u0, u1, q0, q1)) continue; best = { w, F, u, l0, M, h, q0, q1, c, lang }; break; }
    }
    if (!L.length && flach.length) { // Lichtkuppel im Flachdach
      const wx = (q.x - 0.5) * P.L, wy = (q.y - 0.5) * P.B, h = Math.max(minH, q.h * k), M = masse(b, h); for (const T of flach) { const [x0, y0, x1, y1] = kastenVon(T.ringe); for (let x = x0; x <= x1; x += 1.5) for (let y = y0; y <= y1; y += 1.5) { const w = Math.hypot(x - wx, y - wy); if (best && w >= best.w) continue; if ([[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]].every(([a, e]) => { const c = [x + (a * (b + 1)) / 2, y + (e * (h + 1)) / 2]; return drin(c, T.ringe) && zumRand(c, T.ringe) > W + 0.9; }) && !P.dachfenster.some((z) => z.T === T && Math.abs(z.x - x) < (z.b + b) / 2 + 1.6 && Math.abs(z.y - y) < (z.h + h) / 2 + 1.6) && !(K && K.T === T && Math.abs(K.x - x) < (K.b + b) / 2 + 1.6 && Math.abs(K.y - y) < (K.t + h) / 2 + 1.6)) best = { w, T, x, y, M, h }; } }
      if (best) { const m = flaechenmitte(best.T.ringe[0]); P.dachfenster.push({ i, seite: s, ci: 0, platte: true, T: best.T, x: best.x, y: best.y, u: best.x - m[0], v: best.y - m[1], b, h: best.h, lippe: D.dachhaut, M: best.M }); return; }
    }
    if (!best) { hinweis(`${name}: kein freier Platz auf der Dachfläche, es fehlt deshalb.`, 'warn'); return; }
    const { F, u, l0, M, h, q0, q1, c, lang } = best, si = F.f.t * c; belegt.push({ f: F.f, u0: u - b / 2, u1: u + b / 2, q0, q1 }); const o = ort(F.r, u, -l0 * c), Z1 = { i, seite: s, ci: 0, T: F.T, b, h, M, X: F.zuX(u), unten: F.z0 + (l0 - 0.8) * si, oben: F.z0 + (l0 + M.ho + 1) * si, l0, lang, r: F.r, u, c, s: si, n: F.r.n, fuss: F.z0 };
    if (F.T.typ === 'platte') { const m = flaechenmitte(F.T.ringe[0]), mi = ort(F.r, u, -(l0 + M.mitte) * c), d = [mi[0] - m[0], mi[1] - m[1]]; P.dachfenster.push({ ...Z1, platte: true, u: skal(d, F.r.u), v: -skal(d, F.r.n) / c, lippe: D.dachhaut }); } else P.dachfenster.push({ ...Z1, u: F.r.u, lippe: F.T.H, zB: F.T.zB, o: [o[0], o[1], F.z0 + l0 * si] });
  });
}
/** Mitte des Hauptfirsts als Anteil der Hausmaße: dort steht der Schornstein, wenn nichts anderes gewählt ist. */
export function firstlage(H) {
  const N = netzInMm(H, 1), E = dachplanEcht(N, { k: 1, o: 0.4, deckung: 'pfannen' }), G = E.teile.flatMap((T) => (T.grate || []).filter((g) => g.art === 'first' && Math.abs(g.steig) < 0.1).map((g) => ({ g, l: g.len + T.oben }))).sort((a, b) => b.l - a.l)[0]; if (!G) return null; const { A, B, len, u } = G.g, m = len > 4 ? 0.68 : 0.5; return [(A[0] + u[0] * len * m) / H.l + 0.5, (A[1] + u[1] * len * m) / H.b + 0.5];
}
/** Seite des Hauses, zu der eine Dachfläche fällt, und ihre Größe: für Vorschläge der Oberfläche. */
export const dachseiten = (P, tMin) => { const M = new Map(); for (const T of P.echt.teile) for (const f of T.flaechen) if (f.t > tMin && (tMin < 0.4 || T.typ === 'kappe')) { const s = seiteVon(f.n); M.set(s, (M.get(s) || 0) + inhalt(f.P[0])); } return [...M].sort((a, b) => b[1] - a[1]).map((q) => q[0]); };
export { flaechenmitte };

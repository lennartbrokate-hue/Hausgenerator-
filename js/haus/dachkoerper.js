// dachkoerper.js – Dachformen auf beliebigem Grundriss. Ein Dachkörper ist ein Rechteck, von dessen Seiten Dachflächen
// ansteigen: Satteldach, Walm, Krüppelwalm und so weiter. Ein Haus besteht aus einem oder mehreren (Hauptdach, Querhaus,
// Flügel). Liegen sie übereinander, zählt überall der höchste. Daraus entstehen die Dachflächen über dem echten Grundriss.
// Reine Zahlen in Metern; vorn ist −y, rechts +x.
import { NEIGUNG_ECHT, SEITENFOLGE } from '../params.js';
import { hoehe, schl, verkette } from './dachflaechen.js';
import { inhalt, drin, konvex, kastenVon } from './vieleck.js';

const tan = (w) => Math.tan((w * Math.PI) / 180), klemm = (v, a, b) => Math.min(b, Math.max(a, v)), r3 = (v) => Math.round(v * 1e3) / 1e3;
const KW = 0.6; // der Krüppelwalm beginnt auf 60 % der Höhe zwischen Traufe und First
const ENDHOCH = 0.75; // reicht ein Nachbar höher, bleibt dort ein gerader Giebel

// ---------------------------------------------------------------------------
// Dachform → Ebenen z = a·x + b·y + c
// ---------------------------------------------------------------------------
/** Fläche, die von der Seite s des Rechtecks r nach innen ansteigt: Höhe z an der Seite, Steigung t. */
export const vonSeite = ([x0, y0, x1, y1], s, z, t) => ({ v: [0, t, z - t * y0], h: [0, -t, z + t * y1], r: [-t, 0, z + t * x1], l: [t, 0, z - t * x0] })[s];

/**
 * Linien der Hauswände an den vier Seiten des Rechtecks r, damit die Traufe auch bei schiefem Grundriss waagerecht an der Wand
 * entlangläuft: { v: [nx, ny, c], … } mit der Richtung n nach innen; nx·x + ny·y + c ist der Abstand von der Wand.
 */
export function wandlinien(ringe, r) {
  const L = {}; for (const s of SEITENFOLGE) {
    const n = { v: [0, 1], h: [0, -1], r: [-1, 0], l: [1, 0] }[s], quer = s === 'v' || s === 'h' ? 0 : 1, [lo, hi] = quer ? [r[1], r[3]] : [r[0], r[2]], K = [];
    for (const R of ringe) R.forEach((a, i) => { const b = R[(i + 1) % R.length], x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y); if (l < 0.3) return; const m = [-y / l, x / l]; if (m[0] * n[0] + m[1] * n[1] < 0.93) return; const u = Math.min(hi, Math.max(a[quer], b[quer])) - Math.max(lo, Math.min(a[quer], b[quer])); if (u < 0.3) return; const c = -(m[0] * a[0] + m[1] * a[1]), q = [(r[0] + r[2]) / 2, (r[1] + r[3]) / 2], seite = s === 'v' ? [q[0], r[1]] : s === 'h' ? [q[0], r[3]] : s === 'r' ? [r[2], q[1]] : [r[0], q[1]], d = m[0] * seite[0] + m[1] * seite[1] + c; if (Math.abs(d) < 1.3) K.push({ m, c, u, d, w: Math.atan2(m[0] * n[1] - m[1] * n[0], m[0] * n[0] + m[1] * n[1]) }); });
    let best = null; for (const k of K) { const G = K.filter((q) => Math.abs(q.w - k.w) < 0.07 && Math.abs(q.d - k.d) < 0.25), u = G.reduce((z, q) => z + q.u, 0); if (!best || u > best.u) best = { u, G }; } if (!best || best.u < 0.3 * (hi - lo)) continue;
    let w = best.G.reduce((z, q) => z + q.w * q.u, 0) / best.u; const d = best.G.reduce((z, q) => z + q.d * q.u, 0) / best.u; if (Math.abs(w) < 0.02) w = 0; const c = Math.cos(w), z = Math.sin(w), m = [n[0] * c + n[1] * z, n[1] * c - n[0] * z], q = [(r[0] + r[2]) / 2, (r[1] + r[3]) / 2], seite = s === 'v' ? [q[0], r[1]] : s === 'h' ? [q[0], r[3]] : s === 'r' ? [r[2], q[1]] : [r[0], q[1]]; L[s] = [m[0], m[1], d - m[0] * seite[0] - m[1] * seite[1]];
  } return L;
}

/** Seiten eines Körpers: traufen (dorthin fällt das Dach) und enden (Giebel oder Walm). Walm und Zelt richten sich nach der längeren Seite. */
export function seitenVon({ form, dreh = 0 }) {
  if (form === 'pult') return { traufen: [SEITENFOLGE[dreh % 4]], enden: [] };
  return dreh % 2 === 1 ? { traufen: ['r', 'l'], enden: ['v', 'h'] } : { traufen: ['v', 'h'], enden: ['l', 'r'] };
}

/**
 * Ebenen eines Dachkörpers { r, form, neigung, traufe, dreh, zu }. traufe: Höhe der Dachfläche über der Hauswand.
 * zu: Seiten, an denen etwas steht. 'wand' heißt: Das Dach läuft dort gegen eine höhere Wand oder in ein anderes Dach. Eine
 * Zahl ist die Höhe des Nachbarn: Ein Walm beginnt erst darüber, und steht der Nachbar zu hoch, bleibt der Giebel gerade.
 */
export function ebenenVon(K) {
  if (K.E) return K.E; const { form, traufe: T, dreh = 0, zu = {}, L } = K, l = K.r[2] - K.r[0], b = K.r[3] - K.r[1]; if (form === 'flach') return [[0, 0, T]];
  const r = K.r, von = (s, z, t) => (L && L[s] ? [L[s][0] * t, L[s][1] * t, z + L[s][2] * t] : vonSeite(r, s, z, t)), t = tan(K.neigung); if (form === 'pult') return [von(SEITENFOLGE[dreh % 4], T, t)];
  const { traufen, enden } = seitenVon(K), halb = (dreh % 2 ? l : b) / 2, lang = (dreh % 2 ? b : l), H = t * halb, E = traufen.map((s) => von(s, T, t)), frei = enden.filter((s) => zu[s] !== 'wand'), ab = (s) => (typeof zu[s] === 'number' ? zu[s] : -Infinity);
  if (form === 'mansard') { // unten steil, oben flach
    const d = Math.min(2.3 / t, 0.3 * halb), t2 = tan(28), oben = (s, z) => von(s, z + d * t - t2 * d, t2); E.push(...traufen.map((s) => oben(s, T)));
    for (const s of frei) { const z = Math.max(T, ab(s)); if (z <= T + 0.4 * d * t) E.push(von(s, T, t), oben(s, T)); else if (z < T + d * t + ENDHOCH * t2 * (halb - d)) E.push(von(s, Math.max(z, T + d * t), t2)); }
    return E;
  }
  for (const s of frei) {
    const z = Math.max(form === 'krueppel' ? T + KW * H : T, ab(s)); if (form === 'sattel' || z > T + Math.max(form === 'krueppel' ? 0.85 : 0, ENDHOCH) * H) continue;
    // Platz bis zum First: Bei zwei Walmen höchstens die halbe Länge, sonst die ganze. Reicht er nicht, wird der Walm steiler; beim Zelt treffen sich alle Flächen in einem Punkt
    const weit = frei.length > 1 ? lang / 2 : lang - 0.6, te = form === 'zelt' && frei.length > 1 ? H / weit : Math.max(t, (T + H - z) / Math.max(0.5, weit)); E.push(von(s, z, te));
  }
  return E;
}
/** Höhe eines Körpers über dem Punkt p (ohne Rücksicht auf seinen Umfang). */
export const koerperhoehe = (E, p) => { let z = Infinity; for (const e of E) z = Math.min(z, hoehe(e, p)); return z; };

// ---------------------------------------------------------------------------
// Konvexe Vielecke schneiden
// ---------------------------------------------------------------------------
/** Teil von P, in dem a·x + b·y + c ≥ 0 ist; null, wenn nichts bleibt. */
function halb(P, [a, b, c]) {
  const out = [], dazu = (p) => { const v = out[out.length - 1]; if (!v || Math.abs(v[0] - p[0]) + Math.abs(v[1] - p[1]) > 1e-6) out.push(p); }; // ohne doppelte Ecken: Eine Kante ohne Länge hat keine Richtung
  for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length], u = a * p[0] + b * p[1] + c, v = a * q[0] + b * q[1] + c; if (u >= 0) dazu(p); if ((u > 0 && v < 0) || (u < 0 && v > 0)) { const t = u / (u - v); dazu([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]); } }
  while (out.length > 1 && Math.abs(out[0][0] - out[out.length - 1][0]) + Math.abs(out[0][1] - out[out.length - 1][1]) <= 1e-6) out.pop(); return out.length > 2 && inhalt(out) > 1e-6 ? out : null;
}
const linie = (p, q) => { const a = p[1] - q[1], b = q[0] - p[0], l = Math.hypot(a, b) || 1; return [a / l, b / l, -(a * p[0] + b * p[1]) / l]; }; // links von p→q positiv
const gegen = ([a, b, c]) => [-a, -b, -c];
/** Schnitt zweier konvexer Vielecke. */
function schnitt(P, Q) { let R = P; for (let i = 0; i < Q.length && R; i++) R = halb(R, linie(Q[i], Q[(i + 1) % Q.length])); return R; }
/** P ohne Q als konvexe Stücke. */
function minus(P, Q) {
  if (!schnitt(P, Q)) return [P]; const out = []; let R = P; for (let i = 0; i < Q.length && R; i++) { const g = linie(Q[i], Q[(i + 1) % Q.length]), aussen = halb(R, gegen(g)); if (aussen) out.push(aussen); R = halb(R, g); } return out;
}

/** Gebiete der Ebenen eines Körpers: wo jede die niedrigste ist. */
function gebiete({ E, D }) {
  const L = []; E.forEach((e, i) => { let P = D; E.forEach((g, j) => { if (i === j || !P) return; const d = [g[0] - e[0], g[1] - e[1], g[2] - e[2]]; if (Math.hypot(d[0], d[1]) < 1e-7) { if (d[2] < -1e-9 || (Math.abs(d[2]) <= 1e-9 && j < i)) P = null; } else P = halb(P, d); }); if (P) L.push({ e, P }); }); return L;
}
/** Höchster Körper überall: { e: Ebene, k: Nummer des Körpers, S: konvexe Stücke }. ringe: Grundriss; K: [{ E: Ebenen, D: konvexes Gebiet }]. */
function oberste(ringe, K) {
  const teile = konvex(ringe), G = K.map(gebiete), out = [];
  G.forEach((L, i) => { for (const { e, P } of L) {
    let S = teile.map((T) => schnitt(P, T)).filter(Boolean);
    G.forEach((M, j) => { if (j === i || !S.length) return; for (const { e: g, P: Q0 } of M) { const d = [g[0] - e[0], g[1] - e[1], g[2] - e[2]]; let Q = Q0; if (Math.hypot(d[0], d[1]) < 1e-7) { if (d[2] < -1e-6 || (d[2] <= 1e-6 && j > i)) continue; } else Q = halb(Q, d); if (Q) S = S.flatMap((s) => minus(s, Q)); if (!S.length) return; } });
    if (S.length) out.push({ e, k: i, S });
  } }); return out;
}
/** Stücke derselben Ebene zu Flächen vereinen: [{ e, k, P: [Ring, Loch, …] }]. */
function vereint(L) {
  const V = [], fach = new Map(), Z = 0.004, nr = (p) => { const a = Math.round(p[0] / Z), b = Math.round(p[1] / Z); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const v = fach.get(schl(a + i, b + j)); if (v != null && Math.hypot(V[v][0] - p[0], V[v][1] - p[1]) < Z) return v; } V.push(p); fach.set(schl(a, b), V.length - 1); return V.length - 1; };
  const N = L.map((q) => ({ ...q, R: q.S.map((P) => P.map(nr)).map((R) => R.filter((v, i) => v !== R[(i + 1) % R.length])).filter((R) => R.length > 2) })), out = [];
  const teil = (R) => R.flatMap((a, i) => { const b = R[(i + 1) % R.length], A = V[a], B = V[b], x = B[0] - A[0], y = B[1] - A[1], l = Math.hypot(x, y), da = []; V.forEach((p, v) => { if (v === a || v === b) return; const u = ((p[0] - A[0]) * x + (p[1] - A[1]) * y) / l; if (u > Z && u < l - Z && Math.abs((p[0] - A[0]) * y - (p[1] - A[1]) * x) / l < Z) da.push([u, v]); }); return [a, ...da.sort((p, q) => p[0] - q[0]).map((q) => q[1])]; });
  for (const q of N) {
    const M = new Map(); for (const R of q.R.map(teil)) R.forEach((a, i) => { const b = R[(i + 1) % R.length], g = schl(b, a); if (M.has(g)) M.delete(g); else M.set(schl(a, b), [a, b]); }); const R = verkette([...M.values()], V); if (!R) { for (const P of q.S) out.push({ e: q.e, k: q.k, P: [P] }); continue; }
    const P = R.map((r) => r.map((v) => V[v])).filter((r) => Math.abs(inhalt(r)) > 1e-4), aussen = P.filter((r) => inhalt(r) > 0).map((r) => ({ e: q.e, k: q.k, P: [r] })); for (const r of P) if (inhalt(r) < 0) { const o = aussen.filter((f) => drin(r[0], [f.P[0]]) || f.P[0].length === 0).sort((a, b) => inhalt(a.P[0]) - inhalt(b.P[0]))[0]; if (o) o.P.push(r); } out.push(...aussen);
  } return out;
}

/** Grundriss an der Geraden a·x + b·y + c = 0 teilen: [Stücke mit ≥ 0, Stücke mit < 0], jedes Stück aus Außenring und Löchern. null, wenn eine Seite leer ist. */
export function teileRinge(ringe, g) {
  const P = konvex(ringe), seite = (h) => { const S = P.map((q) => halb(q, h)).filter(Boolean); return S.length ? vereint([{ e: [0, 0, 0], k: 0, S }]).map((f) => f.P) : []; }, A = seite(g), B = seite(gegen(g)); return A.length && B.length ? [A, B] : null;
}

/**
 * Dachflächen über einem Grundriss. ringe: Außenring und Löcher; koerper: Dachkörper, der erste ist das Hauptdach und gilt
 * überall, wo kein anderer höher liegt. tief: So hoch ist das Dach mindestens, auch über Vorsprüngen, zu denen die Dachfläche
 * sonst weit herunterliefe. Ergebnis: [{ e, k, P: [Ring, Loch, …] }].
 */
export function dachflaechen(ringe, koerper, tief = null) {
  const [x0, y0, x1, y1] = kastenVon(ringe), alles = [[x0 - 2, y0 - 2], [x1 + 2, y0 - 2], [x1 + 2, y1 + 2], [x0 - 2, y1 + 2]], K = koerper.map((k, i) => { const [a, b, c, d] = k.D || k.r; return { E: ebenenVon(k), D: i ? [[a, b], [c, b], [c, d], [a, d]] : alles }; });
  return vereint(oberste(ringe, tief == null ? K : [...K, { E: [[0, 0, tief]], D: alles }]));
}
/** Höchster Punkt aller Körper über p. */
export function dachhoehe(koerper, p) { let z = -Infinity; koerper.forEach((K, i) => { const [a, b, c, d] = K.D || K.r; if (i && (p[0] < a || p[0] > c || p[1] < b || p[1] > d)) return; z = Math.max(z, koerperhoehe(ebenenVon(K), p)); }); return z; }

/** Sinnvolle Startwerte, wenn ein Körper eine andere Form bekommt: Traufe und First bleiben möglichst, wo sie sind. hoch: seine Dachhöhe. */
export function andereForm(K, form, hoch = null) {
  const std = { sattel: 42, krueppel: 45, walm: 32, zelt: 28, mansard: 68, pult: 12, flach: 0 }[form], l = K.r[2] - K.r[0], b = K.r[3] - K.r[1], fest = SEITENFOLGE.filter((s) => K.zu && (K.zu[s] === 'wand' || K.zu[s] > K.traufe + 0.6)), lr = fest.some((s) => s === 'l' || s === 'r'); let { dreh = 0, traufe: T } = K, H = hoch ?? dachhub(K);
  // Der First bleibt, wie er war. Gab es keinen, läuft er längs, bei einem Anbau quer zur Hauswand: Dann fällt kein Wasser gegen sie
  if (form === 'pult') dreh = fest.length ? { v: 2, h: 0, l: 1, r: 3 }[fest[0]] : K.form === 'pult' ? K.dreh : dreh % 2 ? 1 : 0; else dreh = ['sattel', 'krueppel', 'walm', 'mansard'].includes(K.form) ? dreh % 2 : fest.length ? (lr ? 0 : 1) : l >= b ? 0 : 1;
  const weite = form === 'pult' ? (dreh % 2 ? l : b) : (dreh % 2 ? l : b) / 2, gr = NEIGUNG_ECHT[form]; let w = std;
  if (form === 'flach') { T += K.form === 'flach' ? 0 : Math.min(0.5 * H, 1.2); w = 0; } else if (H > 0.5 && form !== 'mansard' && !(form === 'pult' && H / weite > tan(gr[1]))) w = klemm(Math.round((Math.atan(H / weite) * 180) / Math.PI), form === 'pult' ? 5 : gr[0], gr[1]); else if (K.form === 'flach') T = Math.max(Math.min(T, 2.3), T - 0.35 * tan(w) * weite);
  return { ...K, E: undefined, form, neigung: w, dreh, traufe: r3(T) };
}
/** Höhe zwischen Traufe und First. */
export function dachhub(K) {
  if (K.form === 'flach') return 0; const l = K.r[2] - K.r[0], b = K.r[3] - K.r[1], t = tan(K.neigung); if (K.form === 'pult') return t * (K.dreh % 2 ? l : b); const h = (K.dreh % 2 ? l : b) / 2; if (K.form !== 'mansard') return t * h; const d = Math.min(2.3 / t, 0.3 * h); return d * t + tan(28) * (h - d);
}

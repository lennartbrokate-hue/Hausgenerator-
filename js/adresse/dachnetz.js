// dachnetz.js – aus den amtlichen Dachflächen (LoD2) ein sauberes Netz machen: gemeinsame Ecken, keine Splitter, gerade Wände.
//
// Die amtlichen Daten bestehen aus einzelnen Flächen mit eigenen Ecken. Zum Bauen müssen Nachbarflächen dieselben Ecken
// haben, und Vorsprünge von wenigen Zentimetern müssen weg, die wären im Druck nur Krümel. Reine Zahlen, alle Maße in Metern.
//
// Aufbau des Netzes: siehe haus/dachflaechen.js.
import { hoehe, kanten, schl, kantenkarte, dachteile, verkette } from '../haus/dachflaechen.js';

const NAH = 0.12; // so nah liegende Ecken sind dieselbe
export const STUFE = 0.35; // ab diesem Höhenunterschied sind zwei Nachbarflächen getrennte Dächer
const FLACH = 0.07; // flacher als 4° gilt als Flachdach

const inhalt = (P) => { let s = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };

/** Ausgleichsebene eines Rings mit Punkten [x, y, z]; null bei senkrechten Flächen. */
function ebene(R) {
  const N = [0, 0, 0], m = [0, 0, 0], n = R.length;
  R.forEach((a, i) => { const b = R[(i + 1) % n]; N[0] += (a[1] - b[1]) * (a[2] + b[2]); N[1] += (a[2] - b[2]) * (a[0] + b[0]); N[2] += (a[0] - b[0]) * (a[1] + b[1]); for (let k = 0; k < 3; k++) m[k] += a[k] / n; });
  if (Math.abs(N[2]) < 1e-6) return null; const a = -N[0] / N[2], b = -N[1] / N[2]; return Math.hypot(a, b) > 5 ? null : [a, b, m[2] - a * m[0] - b * m[1]];
}

/** Ring aufräumen: doppelte Ecken und Spitzen ohne Fläche weg; berührt er sich selbst, in einfache Ringe zerlegen. */
function einfach(L) {
  const out = [], st = [L.slice()];
  while (st.length) {
    let R = st.pop(), neu = true;
    while (neu && R.length > 2) { neu = false; for (let i = 0; i < R.length; i++) { const n = R.length, a = R[(i + n - 1) % n], b = R[i], c = R[(i + 1) % n]; if (b === c) { R.splice(i, 1); neu = true; break; } if (a === c) { const j = (i + 1) % n; R = R.filter((_, q) => q !== i && q !== j); neu = true; break; } } }
    if (R.length < 3) continue; const da = new Map(); let t = null; for (let i = 0; i < R.length; i++) { if (da.has(R[i])) { t = [da.get(R[i]), i]; break; } da.set(R[i], i); }
    if (t) st.push(R.slice(t[0], t[1]), [...R.slice(0, t[0]), ...R.slice(t[1])]); else out.push(R);
  }
  return out;
}
const flaeche = (N, f) => f.R.reduce((s, R) => s + inhalt(R.map((i) => N.V[i])), 0);
const laenge = (N, a, b) => Math.hypot(N.V[a][0] - N.V[b][0], N.V[a][1] - N.V[b][1]);

/** Fläche i in Fläche j aufgehen lassen (deren Ebene gilt). */
function vereine(N, i, j) {
  const A = [...kanten(N.F[i]), ...kanten(N.F[j])], da = new Set(A.map(([a, b]) => schl(a, b))), K = A.filter(([a, b]) => !da.has(schl(b, a))), R = verkette(K, N.V); if (!R) return false;
  N.F[j].R = R.flatMap(einfach); N.F[i].R = []; return true;
}
function raeume(N) {
  for (const f of N.F) { // berührt sich eine Fläche längs einer Kante selbst (Loch am Rand, Schlitz), fällt die Kante weg
    const K = kanten(f), da = new Set(K.map(([a, b]) => schl(a, b))), L = K.filter(([a, b]) => !da.has(schl(b, a))); if (L.length === K.length) continue; const R = verkette(L, N.V); if (R) f.R = R;
  }
  for (const f of N.F) { f.R = f.R.flatMap(einfach); f.R = f.R.filter((R) => Math.abs(inhalt(R.map((i) => N.V[i]))) > 1e-3); } N.F = N.F.filter((f) => f.R.length && flaeche(N, f) > 0.01);
}
/** Ecken zusammenlegen: wohin[i] = Nummer der Ecke, die i ersetzt. */
function ersetze(N, wohin) { for (const f of N.F) f.R = f.R.map((R) => R.map((i) => wohin(i))); raeume(N); }

/** Ecken, die auf der Kante einer Nachbarfläche liegen (höchstens weit daneben), dort einfügen. */
function tStellen(N, weit) {
  const da = new Set(N.F.flatMap((f) => f.R.flat())); let neu = 0;
  for (const f of N.F) f.R = f.R.map((R) => R.flatMap((a, q) => {
    const b = R[(q + 1) % R.length], A = N.V[a], B = N.V[b], dx = B[0] - A[0], dy = B[1] - A[1], l = Math.hypot(dx, dy); if (l < 1e-9) return [a]; const L = [];
    for (const i of da) { if (i === a || i === b) continue; const p = N.V[i], t = ((p[0] - A[0]) * dx + (p[1] - A[1]) * dy) / l; if (t > 0.02 && t < l - 0.02 && Math.abs((p[0] - A[0]) * dy - (p[1] - A[1]) * dx) / l < weit) L.push([t, i]); }
    neu += L.length; return [a, ...L.sort((x, y) => x[0] - y[0]).map((x) => x[1])];
  })); return neu;
}

const drinRing = (p, R) => { let c = false; for (let i = 0, j = R.length - 1; i < R.length; j = i++) { const a = R[i], b = R[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const amRing = (p, R) => { let d = 9; for (let i = 0; i < R.length; i++) { const a = R[i], b = R[(i + 1) % R.length], x = b[0] - a[0], y = b[1] - a[1], t = Math.min(1, Math.max(0, ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / (x * x + y * y || 1))); d = Math.min(d, Math.hypot(a[0] + t * x - p[0], a[1] + t * y - p[1])); } return d; };
/** Liegt eine Fläche ganz in einer anderen (Turm auf einem Flachdach), gilt die obere: Die untere bekommt dort ein Loch. */
function uebereinander(N) {
  for (let runde = 0; runde < 30; runde++) {
    let da = false; const P = N.F.map((f) => f.R.map((R) => R.map((i) => N.V[i]))), innen = P.map((r) => { const R = r[0], L = []; for (let i = 0; i < R.length; i++) { const a = R[(i + R.length - 1) % R.length], b = R[i], c = R[(i + 1) % R.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.hypot(c[0] - b[0], c[1] - b[1]), k = Math.min(0.2, l / 3, m / 3), q = [b[0] + ((a[0] - b[0]) / l + (c[0] - b[0]) / m) * k, b[1] + ((a[1] - b[1]) / l + (c[1] - b[1]) / m) * k]; if (drinRing(q, R) && amRing(q, R) > 0.02) L.push(q); } return L; });
    for (let i = 0; i < N.F.length && !da; i++) for (let j = 0; j < N.F.length && !da; j++) {
      if (i === j || !innen[j].length || !innen[j].every((q) => P[i].reduce((v, R) => v !== drinRing(q, R), false)) || !P[j][0].every((q) => drinRing(q, P[i][0]) || amRing(q, P[i][0]) < 0.05)) continue; if (flaeche(N, N.F[j]) > 0.995 * flaeche(N, N.F[i]) && j < i) continue;
      const hoch = hoehe(N.F[j].e, innen[j][0]) - hoehe(N.F[i].e, innen[j][0]); if (hoch < 0.1) { N.F.splice(j, 1); da = true; break; }
      const A = [...kanten(N.F[i]), ...kanten(N.F[j]).map(([a, b]) => [b, a])], M = new Set(A.map(([a, b]) => schl(a, b))), R = verkette(A.filter(([a, b]) => !M.has(schl(b, a))), N.V); if (!R) { N.F.splice(j, 1); da = true; break; }
      N.F[i].R = R.flatMap(einfach); if (!N.F[i].R.length) N.F.splice(i, 1); da = true;
    }
    if (!da) return;
  }
}

/** So weit läge die Fläche i höchstens daneben, wenn dort die Ebene von j gälte. */
const daneben = (N, i, j) => Math.max(...N.F[i].R.flat().map((v) => Math.abs(hoehe(N.F[i].e, N.V[v]) - hoehe(N.F[j].e, N.V[v]))));
/** Winziger Walm am Giebel (Dreieck mit einer Kante am Rand): Die beiden Dachflächen daneben laufen bis zum Rand durch und treffen sich dort am First. */
function spitze(N, i, gegen) {
  const K = kanten(N.F[i]); if (K.length !== 3) return false; const rand = K.filter(([a, b]) => gegen(a, b) == null), nb = K.map(([a, b]) => gegen(a, b)).filter((j) => j != null && j !== i); if (rand.length !== 1 || nb.length !== 2 || nb[0] === nb[1] || laenge(N, ...rand[0]) > 1.6) return false;
  const [a, b] = rand[0], A = N.V[a], B = N.V[b], [e, f] = nb.map((j) => N.F[j].e), d = [e[0] - f[0], e[1] - f[1], e[2] - f[2]], t = -(d[0] * A[0] + d[1] * A[1] + d[2]) / (d[0] * (B[0] - A[0]) + d[1] * (B[1] - A[1])); if (!(t > 0.1 && t < 0.9)) return false;
  N.V[a] = [A[0] + t * (B[0] - A[0]), A[1] + t * (B[1] - A[1])]; ersetze(N, (v) => (v === b ? a : v)); return true;
}
/**
 * Kleine Flächen dem Nachbarn mit der längsten gemeinsamen Kante zuschlagen, dessen Ebene dort auch passt. Schmale Streifen, die zu
 * keinem Nachbarn passen (zwei gleich steile Dächer liegen knapp nebeneinander), bleiben als eigene Fläche stehen.
 */
function kleineWeg(N) {
  for (let runde = 0; runde < 60; runde++) {
    const { gegen } = kantenkarte(N), L = N.F.map((f, i) => { const A = flaeche(N, f), U = kanten(f).reduce((s, [a, b]) => s + laenge(N, a, b), 0); return { i, A, d: (2 * A) / U }; }).filter((q) => q.A < 0.7 || q.d < 0.3).sort((a, b) => a.A - b.A); if (!L.length) return; let weg = false;
    for (const { i, A, d } of L) {
      if (spitze(N, i, gegen)) { weg = true; break; } const nb = new Map(); let glatt = false; for (const [a, b] of kanten(N.F[i])) { const j = gegen(a, b); if (j == null || j === i) continue; nb.set(j, (nb.get(j) || 0) + laenge(N, a, b)); if ([a, b].every((v) => Math.abs(hoehe(N.F[i].e, N.V[v]) - hoehe(N.F[j].e, N.V[v])) < STUFE)) glatt = true; }
      const K = [...nb].sort((a, b) => b[1] - a[1]), passt = K.find(([j]) => daneben(N, i, j) < 0.5), best = passt || K[0]; if (!passt && glatt && A > 0.3 && d > 0.1) continue;
      if (best && vereine(N, i, best[0])) { N.F.splice(i, 1); raeume(N); weg = true; break; } if (!best) { N.F.splice(i, 1); weg = true; break; }
    }
    if (!weg) return;
  }
}
/**
 * Kleiner Versatz a–b am Ende einer Wand: die ganze Wand (samt Ecken, die mitten in ihr liegen) um den Versatz schieben, statt
 * sie schräg zu ziehen. Von zwei Wänden, die daran enden, rückt die kürzere.
 */
function versatz(N, { a, b, l }, nb) {
  const V = N.V, alles = N.F.reduce((s, f) => s + flaeche(N, f), 0), d = [V[b][0] - V[a][0], V[b][1] - V[a][1]], vek = (p, q) => [V[q][0] - V[p][0], V[q][1] - V[p][1]], cos = (u, w) => (u[0] * w[0] + u[1] * w[1]) / (Math.hypot(...u) * Math.hypot(...w) || 1);
  const wand = (e, andere) => { // Wand, die an der Ecke e endet: ihre Ecken und ihre Länge
    if (nb.get(e).size !== 2) return null; const K = [e, [...nb.get(e)].find((i) => i !== andere)]; if (K[1] == null) return null; for (let n = 0; n < 40; n++) { const [p, q] = K.slice(-2), r = [...nb.get(q)].find((i) => i !== p && !K.includes(i) && i !== andere && cos(vek(p, q), vek(q, i)) > 0.995); if (r == null) break; K.push(r); }
    const u = vek(K[0], K[K.length - 1]), L = Math.hypot(...u); return L > 2 * l && L < 30 * l && L * l < 0.03 * alles && Math.abs(cos(u, d)) < 0.4 ? { K, L, n: [-u[1] / L, u[0] / L] } : null; // an langen Wänden fällt die Schräge nicht auf
  };
  const A = wand(a, b), B = wand(b, a); if (!A && !B) return false; const erste = A && (!B || A.L < B.L), { K, n } = erste ? A : B, h = (d[0] * n[0] + d[1] * n[1]) * (erste ? 1 : -1), [geht, bleibt] = erste ? [a, b] : [b, a]; if (K.includes(bleibt)) return false;
  for (const i of K.slice(1)) V[i] = [V[i][0] + n[0] * h, V[i][1] + n[1] * h]; ersetze(N, (i) => (i === geht ? bleibt : i)); return true;
}
/** Ecken weg, an denen nichts abbiegt, und kurze Kanten zusammenziehen. */
function begradige(N, KURZ) {
  for (let runde = 0; runde < 80; runde++) {
    const nb = new Map(); for (const f of N.F) for (const [a, b] of kanten(f)) for (const [p, q] of [[a, b], [b, a]]) { if (!nb.has(p)) nb.set(p, new Set()); nb.get(p).add(q); }
    const weg = new Set(); for (const [v, S] of nb) { if (S.size !== 2) continue; const [p, q] = [...S], A = N.V[p], B = N.V[q], P = N.V[v], l = Math.hypot(B[0] - A[0], B[1] - A[1]); if (weg.has(p) || weg.has(q)) continue; if (l < 0.05) { weg.add(v); continue; } const d = Math.abs((P[0] - A[0]) * (B[1] - A[1]) - (P[1] - A[1]) * (B[0] - A[0])) / l, t = ((P[0] - A[0]) * (B[0] - A[0]) + (P[1] - A[1]) * (B[1] - A[1])) / l; if (d < 0.1) weg.add(v); } // auch Stacheln, an denen der Rand umkehrt
    if (weg.size) { for (const f of N.F) f.R = f.R.map((R) => R.filter((i) => !weg.has(i))); raeume(N); continue; }
    let k = null; for (const f of N.F) for (const [a, b] of kanten(f)) { const l = laenge(N, a, b); if (l < KURZ && (!k || l < k.l)) k = { a, b, l }; } if (!k) return;
    if (versatz(N, k, nb)) { raeume(N); continue; } const ga = nb.get(k.a).size, gb = nb.get(k.b).size, [bleibt, geht] = ga >= gb ? [k.a, k.b] : [k.b, k.a]; if (ga === gb) N.V[bleibt] = [(N.V[k.a][0] + N.V[k.b][0]) / 2, (N.V[k.a][1] + N.V[k.b][1]) / 2]; ersetze(N, (i) => (i === geht ? bleibt : i));
  }
}
/** Kanten, an denen eine Wand steht: außen und an Stufen zwischen zwei Dächern. Jede einmal: [a, b, Länge, außen?]. */
function wandkanten(N) {
  const { gegen } = kantenkarte(N), nr = []; dachteile(N, STUFE).forEach((t, i) => { for (const f of t) nr[f] = i; }); const K = [];
  N.F.forEach((f, i) => { for (const [a, b] of kanten(f)) { const j = gegen(a, b); if (j == null) K.push([a, b, laenge(N, a, b), true]); else if (j > i && nr[j] !== nr[i]) K.push([a, b, laenge(N, a, b), false]); } }); return K.sort((p, q) => q[2] - p[2]);
}
/** Wände, die fast genau längs oder quer laufen, genau ausrichten (höchstens 0,2 m Verschiebung). */
function richteAus(N) {
  const K = wandkanten(N);
  for (const q of [0, 1]) { // q = 0: gleiche x (Wände längs y), q = 1: gleiche y
    const kl = new Map(), von = (i) => { let j = i; while (kl.get(j).p !== j) j = kl.get(j).p; return j; }, neu = (i) => { if (!kl.has(i)) kl.set(i, { p: i, s: 0, g: 0, lo: N.V[i][q], hi: N.V[i][q] }); };
    for (const [a, b, l] of K) { if (l < 0.8 || Math.abs(N.V[a][q] - N.V[b][q]) > 0.035 * l) continue; neu(a); neu(b); const i = von(a), j = von(b), A = kl.get(i), g = l, s = ((N.V[a][q] + N.V[b][q]) / 2) * l; if (i !== j) { const B = kl.get(j), lo = Math.min(A.lo, B.lo), hi = Math.max(A.hi, B.hi); if (hi - lo > 0.3) continue; B.p = i; A.s += B.s; A.g += B.g; A.lo = lo; A.hi = hi; } A.s += s; A.g += g; }
    for (const i of kl.keys()) { const A = kl.get(von(i)); if (A.g > 0) N.V[i][q] = A.s / A.g; }
  }
}
/** Innere Ecken dorthin schieben, wo sich die Dachebenen wirklich schneiden. Außenecken gleiten nur längs ihrer Wand. */
function schneide(N) {
  const { gegen, M } = kantenkarte(N), G = N.V.map(() => []);
  N.F.forEach((f, i) => { for (const [a, b] of kanten(f)) { const j = gegen(a, b), A = N.V[a], B = N.V[b], l = laenge(N, a, b); if (l < 1e-6) continue; if (j == null) { const n = [(B[1] - A[1]) / l, -(B[0] - A[0]) / l], c = -(n[0] * A[0] + n[1] * A[1]); for (const v of [a, b]) G[v].push([n[0], n[1], c, 9]); continue; } if (j < i) continue;
    const e = f.e, g = N.F[j].e, d = [e[0] - g[0], e[1] - g[1], e[2] - g[2]], s = Math.hypot(d[0], d[1]); if (s < 0.08 || Math.max(Math.abs(hoehe(e, A) - hoehe(g, A)), Math.abs(hoehe(e, B) - hoehe(g, B))) > STUFE) continue; for (const v of [a, b]) G[v].push([d[0] / s, d[1] / s, d[2] / s, 1]); } }); void M;
  N.V = N.V.map((p, v) => { if (!G[v].some((g) => g[3] === 1)) return p; let [a, b, c, r, s] = [0.02, 0, 0.02, 0.02 * p[0], 0.02 * p[1]]; for (const [x, y, d, w] of G[v]) { a += w * x * x; b += w * x * y; c += w * y * y; r -= w * x * d; s -= w * y * d; } const D = a * c - b * b; if (D < 1e-9) return p; const q = [(r * c - b * s) / D, (a * s - b * r) / D]; return Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.45 ? q : p; });
}

const mitte = (N, f) => { let A = 0, x = 0, y = 0; for (const R of f.R) for (let i = 0; i < R.length; i++) { const p = N.V[R[i]], q = N.V[R[(i + 1) % R.length]], c = p[0] * q[1] - q[0] * p[1]; A += c; x += (p[0] + q[0]) * c; y += (p[1] + q[1]) * c; } return A ? [x / (3 * A), y / (3 * A)] : N.V[f.R[0][0]]; };
/** Ebene mit der Neigung (a, b) durch die Höhe z am Punkt p. */
const durch = (a, b, p, z) => [a, b, z - a * p[0] - b * p[1]];

/** Flachdächer eben machen und Nachbarflächen in derselben Ebene vereinen. */
function gleicheEbenen(N) {
  for (const f of N.F) if (Math.hypot(f.e[0], f.e[1]) < FLACH) { const m = mitte(N, f); f.e = [0, 0, hoehe(f.e, m)]; }
  for (let runde = 0; runde < 80; runde++) {
    const { gegen } = kantenkarte(N); let best = null;
    N.F.forEach((f, i) => { for (const [a, b] of kanten(f)) { const j = gegen(a, b); if (j == null || j <= i) continue; const g = N.F[j], dg = Math.hypot(f.e[0] - g.e[0], f.e[1] - g.e[1]), dz = Math.max(Math.abs(hoehe(f.e, N.V[a]) - hoehe(g.e, N.V[a])), Math.abs(hoehe(f.e, N.V[b]) - hoehe(g.e, N.V[b]))), eben = !f.e[0] && !f.e[1] && !g.e[0] && !g.e[1]; if (dg < 0.05 && dz < (eben ? STUFE : 0.15)) { const s = dg * 10 + dz; if (!best || s < best.s) best = { s, i, j }; } } });
    if (!best) return; const f = N.F[best.i], g = N.F[best.j], A = flaeche(N, f), B = flaeche(N, g), m = mitte(N, f), n = mitte(N, g), w = A / (A + B), p = [m[0] * w + n[0] * (1 - w), m[1] * w + n[1] * (1 - w)], e = durch(f.e[0] * w + g.e[0] * (1 - w), f.e[1] * w + g.e[1] * (1 - w), p, hoehe(f.e, m) * w + hoehe(g.e, n) * (1 - w));
    if (!vereine(N, best.i, best.j)) return; g.e = e; N.F.splice(best.i, 1); raeume(N);
  }
}
/** Traufen waagerecht legen und in einem Dach auf gemeinsame Höhen bringen (höchstens 0,25 m Verschiebung). */
function traufenWaagerecht(N) {
  for (const T of dachteile(N, STUFE)) {
    const { gegen } = kantenkarte(N), S = new Set(T), E = [];
    for (const i of T) {
      const f = N.F[i], s = Math.hypot(f.e[0], f.e[1]); if (s < FLACH) continue; let best = null;
      for (const [a, b] of kanten(f)) { const l = laenge(N, a, b), j = gegen(a, b), u = [(N.V[b][0] - N.V[a][0]) / l, (N.V[b][1] - N.V[a][1]) / l], innen = -f.e[0] * u[1] + f.e[1] * u[0], quer = Math.abs(f.e[0] * u[0] + f.e[1] * u[1]) / s, rand = j == null || !S.has(j); if (l < 0.5 || quer > 0.13) continue; const g = l * (rand ? 1 : 0.6); if (!best || g > best.g) best = { g, l, u, innen, a, b, rand }; }
      if (!best) continue; const m = mitte(N, f), z = hoehe(f.e, m), v = Math.sign(best.innen) * s; f.e = durch(-best.u[1] * v, best.u[0] * v, m, z); if (best.rand && best.innen > 0) E.push({ f, l: best.l, p: N.V[best.a], z: hoehe(f.e, N.V[best.a]) });
    }
    E.sort((p, q) => p.z - q.z); for (let i = 0; i < E.length;) { let j = i + 1; while (j < E.length && E[j].z - E[j - 1].z < 0.12 && E[j].z - E[i].z < 0.3) j++; const L = E.slice(i, j), z = L.reduce((s, q) => s + q.z * q.l, 0) / L.reduce((s, q) => s + q.l, 0); for (const q of L) q.f.e = [q.f.e[0], q.f.e[1], q.f.e[2] + z - q.z]; i = j; }
  }
}
/** Ecken mitten in einer Wand (dort treffen sich zwei Dachflächen) genau auf die Wandlinie setzen. */
function wandGerade(N) {
  const nb = new Map(); for (const [a, b] of wandkanten(N)) for (const [p, q] of [[a, b], [b, a]]) { if (!nb.has(p)) nb.set(p, []); nb.get(p).push(q); }
  const gerade = (v) => { const L = nb.get(v); for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const P = N.V[v], A = N.V[L[i]], B = N.V[L[j]], x = [A[0] - P[0], A[1] - P[1]], y = [B[0] - P[0], B[1] - P[1]], c = (x[0] * y[0] + x[1] * y[1]) / (Math.hypot(...x) * Math.hypot(...y) || 1); if (c < -0.985) return [L[i], L[j]]; } return null; };
  const fertig = new Set(); for (const v of nb.keys()) {
    if (fertig.has(v)) continue; const g = gerade(v); if (!g) continue; const K = [v], lauf = (von, zu, vorn) => { let a = von, b = zu, n = 0; while (n++ < 99) { vorn ? K.unshift(b) : K.push(b); const h = gerade(b); if (!h || !h.includes(a)) return; const c = h[0] === a ? h[1] : h[0]; if (K.includes(c)) return; a = b; b = c; } }; lauf(v, g[0], true); lauf(v, g[1], false);
    const A = N.V[K[0]], B = N.V[K[K.length - 1]], l = Math.hypot(B[0] - A[0], B[1] - A[1]); if (l < 0.5) continue; for (const w of K.slice(1, -1)) { fertig.add(w); const t = ((N.V[w][0] - A[0]) * (B[0] - A[0]) + (N.V[w][1] - A[1]) * (B[1] - A[1])) / (l * l), p = [A[0] + t * (B[0] - A[0]), A[1] + t * (B[1] - A[1])]; if (t > 0 && t < 1 && Math.hypot(p[0] - N.V[w][0], p[1] - N.V[w][1]) < 0.3) N.V[w] = p; }
  }
}
/** Stufen, an denen mal das eine und mal das andere Dach höher liegt, am Kreuzungspunkt teilen. */
function kreuzungen(N) {
  const { gegen } = kantenkarte(N), neu = new Map(); N.F.forEach((f, i) => { for (const [a, b] of kanten(f)) { const j = gegen(a, b); if (j == null || j < i) continue; const g = N.F[j].e, da = hoehe(f.e, N.V[a]) - hoehe(g, N.V[a]), db = hoehe(f.e, N.V[b]) - hoehe(g, N.V[b]); if (da * db >= 0 || Math.max(Math.abs(da), Math.abs(db)) < STUFE) continue; const t = da / (da - db), l = laenge(N, a, b); if (t * l < 0.3 || (1 - t) * l < 0.3) continue; const v = N.V.push([N.V[a][0] + t * (N.V[b][0] - N.V[a][0]), N.V[a][1] + t * (N.V[b][1] - N.V[a][1])]) - 1; neu.set(schl(a, b), v); neu.set(schl(b, a), v); } });
  if (neu.size) for (const f of N.F) f.R = f.R.map((R) => R.flatMap((a, q) => { const v = neu.get(schl(a, R[(q + 1) % R.length])); return v == null ? [a] : [a, v]; }));
}
/** Nur das größte zusammenhängende Gebäude behalten. */
function groesstes(N) {
  const { gegen } = kantenkarte(N), par = N.F.map((_, i) => i), find = (i) => { while (par[i] !== i) i = par[i]; return i; }; N.F.forEach((f, i) => { for (const [a, b] of kanten(f)) { const j = gegen(a, b); if (j != null) { const u = find(i), v = find(j); if (u !== v) par[v] = u; } } });
  const A = new Map(); N.F.forEach((f, i) => { const r = find(i); A.set(r, (A.get(r) || 0) + flaeche(N, f)); }); if (A.size < 2) return; const best = [...A].sort((a, b) => b[1] - a[1])[0][0]; N.F = N.F.filter((_, i) => find(i) === best);
}

/** Schornsteine, Aufzüge und winzige Vorsprünge: im Druck zu schmal für eigene Wände. */
function winzigeTeile(N, schmal) {
  for (let runde = 0; runde < 20; runde++) {
    const T = dachteile(N, STUFE); if (T.length < 2) return; const { gegen } = kantenkarte(N);
    const L = T.map((t) => { const S = new Set(t), A = t.reduce((s, i) => s + flaeche(N, N.F[i]), 0), rand = t.flatMap((i) => kanten(N.F[i]).filter(([a, b]) => !S.has(gegen(a, b)))), U = rand.reduce((s, [a, b]) => s + laenge(N, a, b), 0); return { t, S, A, rand, d: (4 * A) / U }; }).filter((q) => q.A < 1.7 * schmal || q.d < schmal).sort((a, b) => a.A - b.A)[0]; if (!L) return;
    const nb = new Map(); let frei = 0, h = 0, w = 0; for (const [a, b] of L.rand) { const l = laenge(N, a, b), j = gegen(a, b), i = L.t.find((x) => kanten(N.F[x]).some(([p, q]) => p === a && q === b)); if (j == null) { frei += l; continue; } nb.set(j, (nb.get(j) || 0) + l); h += (hoehe(N.F[i].e, N.V[a]) - hoehe(N.F[j].e, N.V[a])) * l; w += l; }
    const best = [...nb].sort((a, b) => b[1] - a[1])[0];
    if (!best || (frei > 0.8 && h / Math.max(w, 1e-6) < -0.6)) { N.F = N.F.filter((_, i) => !L.S.has(i)); if (!N.F.length) return; continue; } // niedriger Vorsprung am Rand: weglassen
    const ziel = N.F[best[0]]; for (const i of L.t) { const f = N.F[i]; if (!f.R.length) continue; if (!vereine(N, i, N.F.indexOf(ziel))) f.R = []; } raeume(N);
  }
}

/** Kreuzen sich zwei Kanten? Dann überlappen sich zwei Dachflächen, im Modell steckten zwei Dächer ineinander. */
function gekreuzt(N) {
  const K = [...new Map(N.F.flatMap(kanten).map(([a, b]) => [schl(Math.min(a, b), Math.max(a, b)), [a, b]])).values()], ab = (p, q, r) => { const P = N.V[p], Q = N.V[q], R = N.V[r]; return ((Q[0] - P[0]) * (R[1] - P[1]) - (Q[1] - P[1]) * (R[0] - P[0])) / Math.hypot(Q[0] - P[0], Q[1] - P[1]); };
  return K.some(([a, b], i) => K.slice(i + 1).some(([c, d]) => { if (a === c || a === d || b === c || b === d) return false; const x = ab(a, b, c), y = ab(a, b, d), u = ab(c, d, a), v = ab(c, d, b); return x * y < 0 && u * v < 0 && Math.min(...[x, y, u, v].map(Math.abs)) > 0.03; }));
}
/**
 * Netz aus den Dachflächen F = [[Ring, Loch, …], …] mit Punkten [x, y, z]. Ergebnis null, wenn die Daten widersprüchlich
 * sind; dann bleibt es bei der vereinfachten Dachform. Überlappen sich Flächen um ein paar Dezimeter, dürfen Ecken im
 * zweiten Versuch weiter von der Kante der Nachbarfläche weg liegen.
 */
export function dachnetz(F) { for (const weit of [0.1, 0.4]) { const N = netzAus(F, weit); if (N && !gekreuzt(N)) return N; } return null; }
function netzAus(F, weit) {
  const roh = F.map((f) => ({ f: f.map((R) => R.slice()), e: ebene(f[0]) })).filter((q) => q.e && Math.abs(inhalt(q.f[0])) > 0.02); if (!roh.length) return null;
  for (const q of roh) q.f = q.f.map((R, i) => (inhalt(R) > 0 === (i === 0) ? R : R.reverse()));
  // Ecken zusammenfassen
  const V = [], g = [], nr = (p) => { let b = -1, d = NAH; V.forEach((q, i) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < d) { d = l; b = i; } }); if (b < 0) { V.push([p[0], p[1]]); g.push(1); return V.length - 1; } V[b] = [(V[b][0] * g[b] + p[0]) / (g[b] + 1), (V[b][1] * g[b] + p[1]) / (g[b] + 1)]; g[b]++; return b; };
  const N = { V, F: roh.map((q) => ({ R: q.f.map((R) => R.map(nr)), e: q.e })) }; raeume(N); tStellen(N, weit); raeume(N); uebereinander(N); raeume(N);
  // Beanspruchen zwei Flächen dieselbe kurze Kante, sind ihre beiden Ecken dieselbe. Überlappen sie sich wirklich, bleibt die größere
  for (let i = 0; i < 24; i++) {
    const da = new Map(); let k = null; N.F.forEach((f, j) => { for (const [a, b] of kanten(f)) { const s = schl(a, b); if (!da.has(s)) { da.set(s, j); continue; } const l = laenge(N, a, b); if (!k || l < k.l) k = { a, b, l, i: da.get(s), j }; } }); if (!k) break;
    if (k.l < 0.45) { N.V[k.a] = [(N.V[k.a][0] + N.V[k.b][0]) / 2, (N.V[k.a][1] + N.V[k.b][1]) / 2]; ersetze(N, (v) => (v === k.b ? k.a : v)); } else N.F.splice(flaeche(N, N.F[k.i]) < flaeche(N, N.F[k.j]) ? k.i : k.j, 1);
  }
  if (!N.F.length || kantenkarte(N).doppelt.length) return null;
  const X = V.map((p) => p[0]), Y = V.map((p) => p[1]), lang = Math.max(Math.max(...X) - Math.min(...X), Math.max(...Y) - Math.min(...Y)), kurz = Math.max(0.36, 0.028 * lang), schmal = Math.max(1.3, 0.08 * lang); // im Modell (120 mm lang) gut 3 und 9 mm
  if (N.F.some((f) => hoehe(f.e, mitte(N, f)) > 2)) N.F = N.F.filter((f) => hoehe(f.e, mitte(N, f)) > 1.4); // Podeste und Rampen
  kleineWeg(N); begradige(N, kurz); kleineWeg(N); gleicheEbenen(N); winzigeTeile(N, schmal); if (!N.F.length) return null; groesstes(N); begradige(N, kurz); richteAus(N); begradige(N, kurz); wandGerade(N);
  traufenWaagerecht(N); schneide(N); gleicheEbenen(N); raeume(N); kleineWeg(N); begradige(N, kurz); wandGerade(N); schneide(N);
  for (let i = 0; i < 3 && tStellen(N, 0.1); i++) { raeume(N); gleicheEbenen(N); begradige(N, kurz); wandGerade(N); } // durch das Ausrichten liegen manche Ecken erst jetzt auf der Kante daneben
  kreuzungen(N); raeume(N); if (!N.F.length) return null;
  // nur noch benutzte Ecken
  const neu = new Map(); for (const f of N.F) f.R = f.R.map((R) => R.map((i) => { if (!neu.has(i)) neu.set(i, neu.size); return neu.get(i); })); const W = []; for (const [i, j] of neu) W[j] = N.V[i]; N.V = W;
  if (kantenkarte(N).doppelt.length || N.F.some((f) => f.R.some((R) => R.length < 3))) return null; return N;
}

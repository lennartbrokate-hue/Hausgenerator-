// lage.js – Rechtecke und Vielecke auf dem Grundstück: drehen, verschieben, Abstand, Überschneidung. Reine Zahlen, mm.
const RAD = Math.PI / 180;
/** Lage eines Gebäudes: Mitte (x, y) und Drehung w in Grad gegen den Uhrzeigersinn; am Hang dazu z = Höhe seines Rasens. */
export const lage = (x = 0, y = 0, w = 0) => ({ x, y, w, c: Math.cos(w * RAD), s: Math.sin(w * RAD) });
export const OHNE = lage();
export const punkt = (T, [x, y]) => [T.x + x * T.c - y * T.s, T.y + x * T.s + y * T.c];
export const zurueck = (T, [x, y]) => { const a = x - T.x, b = y - T.y; return [a * T.c + b * T.s, -a * T.s + b * T.c]; };
export const drehe = (T, [x, y]) => [x * T.c - y * T.s, x * T.s + y * T.c];
/** Zwei Lagen hintereinander: erst B, dann A. */
export const dann = (A, B) => { const [x, y] = punkt(A, [B.x, B.y]); return lage(x, y, A.w + B.w); };
/** Rechteck [x0, y0, x1, y1] als Viereck (gegen den Uhrzeigersinn), rundum um rand vergrößert. */
export const eckig = (r, T = OHNE, rand = 0) => [[r[0] - rand, r[1] - rand], [r[2] + rand, r[1] - rand], [r[2] + rand, r[3] + rand], [r[0] - rand, r[3] + rand]].map((q) => punkt(T, q));
/** Feld vor einer Wand mit dem Achsenkreuz r: von u0 bis u1 längs, von w0 bis w1 nach außen (gegen den Uhrzeigersinn). */
export const feld = (r, u0, u1, w0, w1, T = OHNE) => [[u0, w1], [u1, w1], [u1, w0], [u0, w0]].map(([u, w]) => punkt(T, [r.o[0] + r.u[0] * u + r.n[0] * w, r.o[1] + r.u[1] * u + r.n[1] * w]));
/** Lage, in der die Wand r längs der x-Achse steht und nach −y schaut. */
export const vorWand = (r, T = OHNE) => dann(T, lage(r.o[0], r.o[1], (Math.atan2(r.u[1], r.u[0]) * 180) / Math.PI));
/** Konvexes Vieleck ringsum um d vergrößern. */
export function weiter(Q, d) {
  const n = Q.length, L = Q.map((a, i) => { const b = Q[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; return { u, n: [u[1], -u[0]] }; });
  return Q.flatMap((p, i) => { const a = L[(i + n - 1) % n], b = L[i], c = 1 + a.n[0] * b.n[0] + a.n[1] * b.n[1]; return c > 0.6 ? [[p[0] + (d * (a.n[0] + b.n[0])) / c, p[1] + (d * (a.n[1] + b.n[1])) / c]] : [[p[0] + d * a.n[0], p[1] + d * a.n[1]], [p[0] + d * b.n[0], p[1] + d * b.n[1]]]; });
}
export const kasten = (Q) => [Math.min(...Q.map((q) => q[0])), Math.min(...Q.map((q) => q[1])), Math.max(...Q.map((q) => q[0])), Math.max(...Q.map((q) => q[1]))];
/** Achsen als Matrix (spaltenweise, 16 Zahlen). */
export const matrixVon = (T) => [T.c, T.s, 0, 0, -T.s, T.c, 0, 0, 0, 0, 1, 0, T.x, T.y, T.z || 0, 1];

const nah = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)) : 0; return [a[0] + t * dx, a[1] + t * dy]; };
/**
 * Lücke zwischen zwei konvexen Vielecken: { d, n } mit dem Abstand d (negativ: so tief stecken sie ineinander) und der
 * Richtung n von A nach B.
 */
export function luecke(A, B) {
  let best = null;
  for (const [P, v] of [[A, 1], [B, -1]]) for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 1e-9) continue; const n = [((b[1] - a[1]) / l), -(b[0] - a[0]) / l], Q = v > 0 ? B : A;
    let m = Infinity; for (const q of Q) m = Math.min(m, (q[0] - a[0]) * n[0] + (q[1] - a[1]) * n[1]); if (!best || m > best.d) best = { d: m, n: [n[0] * v, n[1] * v] };
  }
  if (best.d <= 0) return best;
  let e = Infinity, r = best.n;
  for (const [P, Q, v] of [[A, B, 1], [B, A, -1]]) for (const p of P) for (let i = 0; i < Q.length; i++) { const c = nah(p, Q[i], Q[(i + 1) % Q.length]), dx = c[0] - p[0], dy = c[1] - p[1], d = Math.hypot(dx, dy); if (d < e) { e = d; r = d > 1e-9 ? [(dx / d) * v, (dy / d) * v] : best.n; } }
  return { d: e, n: r };
}
/** Kommen sich zwei Vielecke näher als l? */
export const zuNah = (A, B, l = 0) => { const a = kasten(A), b = kasten(B); if (a[0] > b[2] + l || b[0] > a[2] + l || a[1] > b[3] + l || b[1] > a[3] + l) return false; return luecke(A, B).d < l; };
/** Abstand eines Punktes von einem konvexen Vieleck (innen 0). */
export function punktAbstand(x, y, Q) {
  let innen = true, d = Infinity;
  for (let i = 0; i < Q.length; i++) { const a = Q[i], b = Q[(i + 1) % Q.length]; if ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]) < 0) innen = false; const c = nah([x, y], a, b); d = Math.min(d, Math.hypot(c[0] - x, c[1] - y)); }
  return innen ? 0 : d;
}

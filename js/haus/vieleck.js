// vieleck.js – Vielecke in der Ebene ohne Geometriekern: Fläche, innen oder außen, Abstand, Innerstes, Zerlegung in konvexe
// Stücke. Ringe sind Punktlisten [x, y]; der erste läuft gegen den Uhrzeigersinn, Löcher im Uhrzeigersinn.

export const inhalt = (R) => { let s = 0; for (let i = 0; i < R.length; i++) { const a = R[i], b = R[(i + 1) % R.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
/** Liegt p in der Fläche (gerade-ungerade über alle Ringe)? */
export function drin(p, ringe) {
  let c = false; for (const R of ringe) for (let i = 0, j = R.length - 1; i < R.length; j = i++) { const a = R[i], b = R[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) c = !c; } return c;
}
/** Abstand von p zur Strecke a–b. */
export function zurStrecke(p, a, b) { const x = b[0] - a[0], y = b[1] - a[1], l = x * x + y * y, t = l ? Math.min(1, Math.max(0, ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / l)) : 0; return Math.hypot(a[0] + t * x - p[0], a[1] + t * y - p[1]); }
export function zumRand(p, ringe) { let d = Infinity; for (const R of ringe) for (let i = 0; i < R.length; i++) d = Math.min(d, zurStrecke(p, R[i], R[(i + 1) % R.length])); return d; }
export const kastenVon = (ringe) => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const R of ringe) for (const p of R) { a = Math.min(a, p[0]); b = Math.min(b, p[1]); c = Math.max(c, p[0]); d = Math.max(d, p[1]); } return [a, b, c, d]; };
export const flaechenmitte = (R) => { let A = 0, x = 0, y = 0; for (let i = 0; i < R.length; i++) { const p = R[i], q = R[(i + 1) % R.length], c = p[0] * q[1] - q[0] * p[1]; A += c; x += (p[0] + q[0]) * c; y += (p[1] + q[1]) * c; } return A ? [x / (3 * A), y / (3 * A)] : R[0]; };

/** Größter Kreis in der Fläche: { x, y, r }. gut(x, y) kann Stellen abwerten (Zuschlag auf den Radius). */
export function innerster(ringe, zuschlag = () => 0) {
  const [x0, y0, x1, y1] = kastenVon(ringe), wert = (x, y) => (drin([x, y], ringe) ? zumRand([x, y], ringe) : -1); let best = { x: (x0 + x1) / 2, y: (y0 + y1) / 2, r: -1, g: -Infinity }, s = Math.max(x1 - x0, y1 - y0) / 18;
  const nimm = (x, y) => { const r = wert(x, y); if (r < 0) return; const g = r + zuschlag(x, y); if (g > best.g + 1e-9) best = { x, y, r, g }; };
  for (let x = x0 + s / 2; x < x1; x += s) for (let y = y0 + s / 2; y < y1; y += s) nimm(x, y); for (const R of ringe.slice(0, 1)) nimm(...flaechenmitte(R)); nimm((x0 + x1) / 2, (y0 + y1) / 2);
  for (; s > 0.02; s *= 0.55) { const { x, y } = best; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) nimm(x + a * s, y + b * s); } return best;
}

/** Löcher über einen Steg mit dem Außenring verbinden, damit ein einziger Ring bleibt. */
function einRing(ringe) {
  let R = ringe[0].slice(); const L = ringe.slice(1).sort((a, b) => Math.max(...b.map((p) => p[0])) - Math.max(...a.map((p) => p[0])));
  const quer = (p, q, a, b) => { const d = (u, v, w) => (v[0] - u[0]) * (w[1] - u[1]) - (v[1] - u[1]) * (w[0] - u[0]); return d(p, q, a) * d(p, q, b) < -1e-12 && d(a, b, p) * d(a, b, q) < -1e-12; };
  for (const H of L) { let best = null; const alle = [R, ...L]; H.forEach((h, i) => R.forEach((r, j) => { const d = Math.hypot(h[0] - r[0], h[1] - r[1]); if (best && d >= best.d) return; for (const Q of alle) for (let k = 0; k < Q.length; k++) if (quer(h, r, Q[k], Q[(k + 1) % Q.length])) return; best = { d, i, j }; })); if (!best) continue; R = [...R.slice(0, best.j + 1), ...H.slice(best.i), ...H.slice(0, best.i + 1), ...R.slice(best.j)]; }
  return R;
}
/** Fläche in konvexe Stücke zerlegen: Ohren abschneiden, danach Nachbarn vereinen, solange das Stück konvex bleibt. */
export function konvex(ringe) {
  const R = einRing(ringe), k = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]), I = R.map((_, i) => i), D = [];
  while (I.length > 3) {
    let ohr = -1, gut = -Infinity;
    for (let i = 0; i < I.length; i++) { const a = R[I[(i + I.length - 1) % I.length]], b = R[I[i]], c = R[I[(i + 1) % I.length]], f = k(a, b, c); if (f <= 1e-9) continue; if (I.some((q) => { const p = R[q]; return p !== a && p !== b && p !== c && !(p[0] === a[0] && p[1] === a[1]) && !(p[0] === b[0] && p[1] === b[1]) && !(p[0] === c[0] && p[1] === c[1]) && k(a, b, p) >= -1e-9 && k(b, c, p) >= -1e-9 && k(c, a, p) >= -1e-9; })) continue; const g = f / (Math.hypot(c[0] - a[0], c[1] - a[1]) + 1e-9); if (g > gut) { gut = g; ohr = i; } }
    if (ohr < 0) { let i = I.findIndex((_, i) => Math.abs(k(R[I[(i + I.length - 1) % I.length]], R[I[i]], R[I[(i + 1) % I.length]])) < 1e-6); if (i < 0) i = 0; I.splice(i, 1); continue; }
    D.push([I[(ohr + I.length - 1) % I.length], I[ohr], I[(ohr + 1) % I.length]].map((q) => R[q])); I.splice(ohr, 1);
  }
  if (I.length === 3 && k(...I.map((q) => R[q])) > 1e-9) D.push(I.map((q) => R[q]));
  const gleich = (p, q) => Math.abs(p[0] - q[0]) < 1e-6 && Math.abs(p[1] - q[1]) < 1e-6, istKonvex = (P) => P.every((_, i) => k(P[i], P[(i + 1) % P.length], P[(i + 2) % P.length]) > -1e-6);
  for (let neu = true; neu;) { neu = false; suche: for (let i = 0; i < D.length; i++) for (let j = i + 1; j < D.length; j++) for (let a = 0; a < D[i].length; a++) for (let b = 0; b < D[j].length; b++) { const A = D[i], B = D[j]; if (!gleich(A[a], B[(b + 1) % B.length]) || !gleich(A[(a + 1) % A.length], B[b])) continue; const P = [...A.slice(a + 1), ...A.slice(0, a + 1), ...Array.from({ length: B.length - 2 }, (_, q) => B[(b + 2 + q) % B.length])]; if (!istKonvex(P)) continue; D[i] = P; D.splice(j, 1); neu = true; break suche; } }
  return D;
}

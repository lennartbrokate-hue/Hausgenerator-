// geo.js – 2D/3D-Grundlagen auf Basis von manifold-3d (WASM). Alle Maße in Millimetern, Z = 0 ist das Druckbett
// bzw. die Rasenkante des Hauses. Der 2D-Teil stammt aus dem Generator 3D-Shop (github.com/fbw159/Generator_3D-Shop);
// der 3D-Teil rechnet hier direkt in Millimetern, weil Dächer und Laibungen schräge Flächen haben.
// Manifold-Objekte leben im WASM-Speicher: Jede Hilfsfunktion meldet ihr Ergebnis an, freeAll() gibt alles frei.

let W = null;
const tracked = new Set();

export async function initGeo(ModuleFactory, wasmBinary) {
  if (W) return W;
  W = await ModuleFactory(wasmBinary ? { wasmBinary, locateFile: (f) => f } : {});
  W.setup();
  return W;
}
export function wasm() {
  if (!W) throw new Error('Geometriekern nicht geladen');
  return W;
}
export function track(o) {
  if (o && typeof o.delete === 'function') tracked.add(o);
  return o;
}
export function freeAll(keep = []) {
  const k = new Set(keep);
  for (const o of tracked) if (!k.has(o)) { try { o.delete(); } catch (e) { /* schon frei */ } }
  tracked.clear();
  for (const o of k) if (o) tracked.add(o);
}

// ---------------------------------------------------------------------------
// 2D
// ---------------------------------------------------------------------------
export const leer2 = () => track(wasm().CrossSection.compose([]));

function cleanContour(c) {
  const out = [];
  for (const p of c) {
    const x = p[0], y = p[1];
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    const q = out[out.length - 1];
    if (q && Math.abs(q[0] - x) < 1e-9 && Math.abs(q[1] - y) < 1e-9) continue;
    out.push([x, y]);
  }
  if (out.length > 1) {
    const a = out[0], b = out[out.length - 1];
    if (Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9) out.pop();
  }
  return out;
}
/** Fläche aus Konturen. fill: 'NonZero' (Umlaufsinn egal, solange nichts gegenläufig liegt), 'Positive', 'EvenOdd'. */
export function poly2(contours, fill = 'NonZero') {
  const cs = [];
  for (const c of contours) { const cc = cleanContour(c); if (cc.length >= 3) cs.push(cc); }
  if (!cs.length) return leer2();
  return track(new (wasm().CrossSection)(cs, fill));
}
export const kontur = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
export const rechteck = (x0, y0, x1, y1) => (x1 > x0 && y1 > y0 ? poly2([kontur(x0, y0, x1, y1)]) : leer2());
/** Viele Rechtecke [x0, y0, x1, y1] auf einmal. */
export const rechtecke = (liste) => poly2(liste.filter((r) => r[2] > r[0] && r[3] > r[1]).map((r) => kontur(...r)), 'Positive');
export function rundRechteck(x0, y0, x1, y1, r) {
  const q = Math.min(r, (x1 - x0) / 2, (y1 - y0) / 2);
  if (q <= 0.05) return rechteck(x0, y0, x1, y1);
  const p = [];
  for (const [cx, cy, a] of [[x1 - q, y0 + q, -90], [x1 - q, y1 - q, 0], [x0 + q, y1 - q, 90], [x0 + q, y0 + q, 180]]) for (let i = 0; i <= 8; i++) { const w = ((a + i * 11.25) * Math.PI) / 180; p.push([cx + q * Math.cos(w), cy + q * Math.sin(w)]); }
  return poly2([p]);
}
export function kreis2(r, cx = 0, cy = 0, seg = 48) {
  const c = track(wasm().CrossSection.circle(r, seg));
  return cx || cy ? track(c.translate([cx, cy])) : c;
}
export const istLeer = (c) => !c || c.isEmpty();
export function union2(list) {
  const l = list.filter((c) => !istLeer(c));
  if (!l.length) return leer2();
  return l.length === 1 ? l[0] : track(wasm().CrossSection.union(l));
}
export const diff2 = (a, b) => (istLeer(a) || istLeer(b) ? a : track(a.subtract(b)));
export const inter2 = (a, b) => (istLeer(a) || istLeer(b) ? leer2() : track(a.intersect(b)));
export function offset2(a, d, join = 'Miter', seg = 16) {
  if (istLeer(a) || d === 0) return a;
  const r = track(a.offset(d, join, 2, seg)), A = a.area();
  // Clipper erkennt die Richtung am tiefsten Umriss. Ist das ein Splitter ohne Fläche, läuft der Versatz verkehrt herum
  // (Figurengenerator 2.0): Wächst die Fläche beim Versatz nach außen nicht oder ist sie innen plötzlich weg, sicher nachrechnen.
  return (d > 0 ? r.area() < A : r.area() < A * 0.02) ? versatzSicher(a, d, join, seg) : r;
}
function versatzSicher(a, d, join, seg) {
  const inhalt = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; s += p[i][0] * q[1] - q[0] * p[i][1]; } return s / 2; };
  const P = a.toPolygons().filter((p) => Math.abs(inhalt(p)) > 1e-5); if (!P.length) return leer2();
  let x = Infinity, y = Infinity; for (const p of P) for (const q of p) { if (q[0] < x) x = q[0]; if (q[1] < y) y = q[1]; }
  const w = 1 + 3 * Math.abs(d), o = y - 5 - 2 * Math.abs(d); // Hilfsfläche mit Abstand unter allem
  const h = track(poly2([...P, [[x, o - w], [x + w, o - w], [x + w, o], [x, o]]], 'Positive').offset(d, join, 2, seg)), rest = h.toPolygons().filter((p) => p.some((q) => q[1] > (y + o) / 2));
  return rest.length ? poly2(rest, 'Positive') : leer2();
}
export const schiebe2 = (a, x, y) => (istLeer(a) ? a : track(a.translate([x, y])));
export const drehe2 = (a, grad) => (istLeer(a) ? a : track(a.rotate(grad)));
export const spiegelX2 = (a) => (istLeer(a) ? a : track(a.mirror([1, 0])));
/** Umgebendes Rechteck. Eine leere Fläche hätte sonst Grenzen von ±1,8e308 und ließe Schleifen darüber nie enden. */
export function bounds2(cs) { if (istLeer(cs)) return [0, 0, 0, 0]; const b = cs.bounds(); return [b.min[0], b.min[1], b.max[0], b.max[1]]; }
// Namen, unter denen text.js (aus dem Generator 3D-Shop) die Grundfunktionen erwartet
export { leer2 as empty2, schiebe2 as translate2, drehe2 as rotate2 };
/** Alles entfernen, was schmaler als w ist. */
export function geoeffnet(cs, w) {
  if (istLeer(cs)) return cs;
  return track(offset2(offset2(cs, -w / 2, 'Round', 12), w / 2, 'Round', 12).simplify(0.01));
}

// ---------------------------------------------------------------------------
// 3D
// ---------------------------------------------------------------------------
/** Schnittfläche eines Körpers in der Höhe z. */
export const schnitt3 = (m, z) => track(m.slice(z));
export const leer3 = () => track(wasm().Manifold.compose([]));
/** Prisma aus der Fläche cs von z0 bis z1. */
export function prisma(cs, z0, z1) {
  if (istLeer(cs) || z1 - z0 < 1e-6) return leer3();
  const m = track(cs.extrude(z1 - z0));
  return z0 ? track(m.translate([0, 0, z0])) : m;
}
export function quader(x0, y0, z0, x1, y1, z1) {
  if (!(x1 > x0 && y1 > y0 && z1 > z0)) return leer3();
  return track(track(wasm().Manifold.cube([x1 - x0, y1 - y0, z1 - z0], false)).translate([x0, y0, z0]));
}
/** Konvexe Hülle einer Punktliste. */
export const huelle = (pts) => track(wasm().Manifold.hull(pts));
export const kegel = (h, r0, r1, seg = 24) => track(wasm().Manifold.cylinder(h, r0, r1, seg, false));
export const kugel = (r, seg = 28) => track(wasm().Manifold.sphere(r, seg));
export function union3(list) {
  const l = list.filter((m) => m && !m.isEmpty());
  if (!l.length) return leer3();
  return l.length === 1 ? l[0] : track(wasm().Manifold.union(l));
}
export const diff3 = (a, b) => (a.isEmpty() || !b || b.isEmpty() ? a : track(a.subtract(b)));
export const inter3 = (a, b) => (a.isEmpty() || b.isEmpty() ? leer3() : track(a.intersect(b)));
export const schiebe3 = (m, x, y, z) => track(m.translate([x, y, z]));
export const drehe3 = (m, rx, ry, rz) => track(m.rotate([rx, ry, rz]));
/** Nur die Hälfte behalten, in der n·x ≥ d ist (n muss nicht normiert sein). */
export const halb3 = (m, n, d) => (m.isEmpty() ? m : track(m.trimByPlane(n, d / Math.hypot(...n))));
/** Lage aus drei Achsen und Ursprung (Spalten u, v, w, o). */
export const lege = (m, u, v, w, o) => track(m.transform([...u, 0, ...v, 0, ...w, 0, ...o, 1]));
/**
 * Umrisse kippen: Kanten, über denen Material liegt (Sturz über einer Vertiefung), wandern um d nach oben oder unten.
 * Aus geraden Wänden werden so 45°-Schrägen. Umrisse, die dabei durcheinandergerieten, und solche, die in einem der
 * Kästen fest liegen (Durchbrüche), bleiben gerade. nurGerade: nur Umrisse aus waagerechten und senkrechten Kanten kippen.
 */
export function gekippt(P, d, boden = -Infinity, fest = [], nurGerade = false) {
  return P.map((c) => {
    if (nurGerade && c.some((p, i) => { const q = c[(i + 1) % c.length]; return Math.abs(p[0] - q[0]) > 1e-6 && Math.abs(p[1] - q[1]) > 1e-6; })) return c;
    if (fest.length && fest.some((k) => c.every((p) => p[0] > k[0] - 0.1 && p[0] < k[2] + 0.1 && p[1] > k[1] - 0.1 && p[1] < k[3] + 0.1))) return c;
    const n = c.length, q = c.map((p) => [p[0], p[1]]); let viel = 0;
    for (let i = 0; i < n; i++) { const a = c[i], b = c[(i + 1) % n], dx = b[0] - a[0]; if (dx > 1e-6 && Math.abs(b[1] - a[1]) < 1.2 * dx && !(a[1] <= boden + 1e-3 && b[1] <= boden + 1e-3)) { q[i][1] = a[1] + d; q[(i + 1) % n][1] = b[1] + d; viel++; } }
    if (!viel) return c;
    let f = 0; for (let i = 0; i < n; i++) { const a = q[i], b = q[(i + 1) % n]; f += a[0] * b[1] - b[0] * a[1]; }
    let f0 = 0; for (let i = 0; i < n; i++) { const a = c[i], b = c[(i + 1) % n]; f0 += a[0] * b[1] - b[0] * a[1]; }
    if (Math.sign(f) !== Math.sign(f0) || Math.abs(poly2([q]).area() - Math.abs(f) / 2) > 2e-4) return c;
    return q;
  });
}
/**
 * Stapel aus Platten: ebenen = [{ P0, P1, z0, z1, auf }, …] von unten nach oben mit den Umrissen unten (P0) und oben (P1),
 * gleiche Punktzahl. Benachbarte Flächen müssen streng ineinander liegen; auf = true: die Platte ist kleiner als die
 * darunter. Das Netz entsteht direkt aus den Umrissen, ohne 3D-Schnitt – viel schneller als prisma + union3.
 */
export function stapel3(ebenen) {
  const M = wasm(), V = [], T = [], E = ebenen.filter((e) => e.P0.length);
  if (!E.length) return leer3();
  let n = 0; const ring = (P, z) => P.map((c) => { const a = n; for (const [x, y] of c) V.push(x, y, z); n += c.length; return a; });
  // Dreiecke einer ebenen Fläche; passt die Summe nicht, liegen die Umrisse nicht sauber ineinander (Fehler → wand3 schneidet dann in 3D)
  const zerlegt = (P) => {
    const D = M.triangulate(P, 1e-5), v = P.flat(); let soll = 0, ist = 0;
    for (const c of P) for (let i = 0, m = c.length; i < m; i++) { const a = c[i], b = c[(i + 1) % m]; soll += a[0] * b[1] - b[0] * a[1]; }
    for (const [i, j, k] of D) ist += Math.abs((v[j][0] - v[i][0]) * (v[k][1] - v[i][1]) - (v[k][0] - v[i][0]) * (v[j][1] - v[i][1]));
    if (Math.abs(ist - soll) > 1 + 0.004 * soll) throw new Error('Umrisse nicht geschachtelt'); return D;
  };
  const deckel = (P, start, oben) => { const id = []; P.forEach((c, i) => c.forEach((_, j) => id.push(start[i] + j))); for (const [a, b, c] of zerlegt(P)) oben ? T.push(id[a], id[b], id[c]) : T.push(id[a], id[c], id[b]); };
  const u = [], o = [];
  for (const e of E) {
    const a = ring(e.P0, e.z0), b = ring(e.P1, e.z1); u.push(a); o.push(b);
    e.P0.forEach((c, i) => { const m = c.length; for (let j = 0; j < m; j++) { const k = (j + 1) % m; T.push(a[i] + j, a[i] + k, b[i] + k, a[i] + j, b[i] + k, b[i] + j); } });
  }
  deckel(E[0].P0, u[0], false); deckel(E[E.length - 1].P1, o[o.length - 1], true);
  // Absätze: Fläche der größeren Platte ohne die kleinere, deren Umrisse mit umgekehrtem Umlaufsinn
  for (let i = 0; i + 1 < E.length; i++) {
    const auf = E[i + 1].auf, [Pg, sg, Pk, sk] = auf ? [E[i].P1, o[i], E[i + 1].P0, u[i + 1]] : [E[i + 1].P0, u[i + 1], E[i].P1, o[i]], P = [], id = [];
    Pg.forEach((c, q) => { P.push(c); c.forEach((_, j) => id.push(sg[q] + j)); });
    Pk.forEach((c, q) => { P.push(c.slice().reverse()); for (let j = c.length - 1; j >= 0; j--) id.push(sk[q] + j); });
    for (const [a, b, c] of zerlegt(P)) auf ? T.push(id[a], id[b], id[c]) : T.push(id[a], id[c], id[b]);
  }
  return track(new M.Manifold(new M.Mesh({ numProp: 3, vertProperties: new Float32Array(V), triVerts: new Uint32Array(T) })));
}
export const EPS = 0.012; // Absatz zwischen gestapelten Platten, damit ihre Ränder nie zusammenfallen
export const vol3 = (m) => (m.isEmpty() ? 0 : m.volume());
export function kasten3(m) { const b = m.boundingBox(); return [...b.min, ...b.max]; }
export const stuecke3 = (m) => { const d = m.decompose(); const n = d.length; for (const q of d) q.delete(); return n; };
/** Rechenreste (Splitter und Häutchen dünner als 0,06 mm) entfernen, die beim Schneiden zusammenfallender Flächen übrig bleiben, und kleine geschlossene Hohlräume (negatives Volumen) füllen. */
export function ohneSplitter(m, unter = 0.4) {
  const d = m.decompose(); if (d.length < 2) { for (const q of d) q.delete(); return m; }
  const gut = d.filter((q) => { const v = q.volume(); return (v >= unter && (v > 3 || (2 * v) / q.surfaceArea() > 0.06)) || v < -60; }); if (gut.length === d.length || !gut.length) { for (const q of d) q.delete(); return m; }
  const r = gut.length === 1 ? track(gut[0]) : track(wasm().Manifold.compose(gut)); for (const q of d) if (q !== r) q.delete(); return r;
}
/**
 * Entartete Dreiecke und überzählige Punkte auf ebenen Flächen entfernen. manifold-3d 3.5.5 verzieht dabei manchmal ganze Flächen
 * (Schneedecken, Wände, die sich nur in einer Linie berühren). Deshalb wird nachgemessen und sonst vorsichtiger vereinfacht.
 */
export function putze3(m, eps = 1.5e-3) { // eps = 0: nur überzählige Punkte, für Wände mit tausenden Fugen
  if (m.isEmpty()) return m; const V = m.volume(), A = m.surfaceArea(), fein = 0.3 + 1e-5 * V;
  const gleich = (q) => { const dv = Math.abs(q.volume() - V); if (dv > 3 + 1e-4 * V) return false; if (dv < fein && Math.abs(q.surfaceArea() - A) < 1 + 1e-3 * A) return true; const a = m.subtract(q), b = q.subtract(m), x = a.volume() + b.volume(); a.delete(); b.delete(); return x < 1 + 5e-5 * V; };
  for (const e of eps ? [eps, 0] : [0]) { const q = track(e ? m.simplify(e) : m.simplify()); if (gleich(q)) return q; } return m;
}

/** Netz als typisierte Arrays (Vorschau und Export). */
export function netz(m) {
  const mesh = m.getMesh(), np = mesh.numProp, vp = mesh.vertProperties, nv = vp.length / np, pos = new Float32Array(nv * 3);
  for (let i = 0; i < nv; i++) for (let k = 0; k < 3; k++) pos[i * 3 + k] = Math.round(vp[i * np + k] * 1e5) / 1e5;
  // an Nähten getrennte Punkte wieder zusammenlegen, damit das Netz auch für andere Programme geschlossen ist
  let I = new Uint32Array(mesh.triVerts);
  const mf = mesh.mergeFromVert, mt = mesh.mergeToVert;
  if (mf && mf.length) { const c = new Uint32Array(nv); for (let i = 0; i < nv; i++) c[i] = i; for (let k = 0; k < mf.length; k++) c[mf[k]] = mt[k]; I = I.map((v) => c[v]); }
  return { positions: pos, indices: I };
}

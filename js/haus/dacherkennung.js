// dacherkennung.js – aus Dachflächen oder gemessenen Höhen die Dachkörper lesen: Satteldach mit Querhaus, Walm mit Flügel,
// Anbau mit Pultdach … So lässt sich jedes Teil für sich ändern, und die Suche weiß, was für ein Dach sie vor sich hat.
//
// Weg: Dach in Teile mit einer Stufe dazwischen zerlegen. In jedem Teil das größte Rechteck suchen und fragen, welche Flächen
// von seinen vier Seiten ansteigen. Was dieser Körper nicht erklärt, ist ein weiterer: ein Querhaus, ein Flügel, eine Gaube.
import { hoehe, kanten, kantenkarte, dachteile, verkette } from './dachflaechen.js';
import { inhalt, drin, kastenVon } from './vieleck.js';
import { ebenenVon, koerperhoehe, vonSeite, dachhoehe } from './dachkoerper.js';

const RAD = Math.PI / 180, FLACH = 0.07, S4 = ['v', 'r', 'h', 'l'], klemm = (v, a, b) => Math.min(b, Math.max(a, v));
export const STUFE = 0.35; // ab diesem Höhenunterschied sind zwei Nachbarflächen getrennte Dächer
/** Abstand des Punkts von der Seite s des Rechtecks, nach innen positiv. */
const ab = ([x0, y0, x1, y1], s, x, y) => (s === 'v' ? y - y0 : s === 'h' ? y1 - y : s === 'r' ? x1 - x : x - x0);
/** Steigung von der Seite s nach innen. */
const nachInnen = (s, a, b) => (s === 'v' ? b : s === 'h' ? -b : s === 'r' ? -a : a);
const median = (L, w) => { if (!L.length) return 0; const Q = L.map((v, i) => [v, w ? w[i] : 1]).sort((p, q) => p[0] - q[0]); let s = Q.reduce((q, p) => q + p[1], 0) / 2; for (const [v, g] of Q) if ((s -= g) <= 0) return v; return Q[Q.length - 1][0]; };

/** Umriss einer Gruppe von Flächen: Außenring zuerst, Löcher danach. */
export function umriss(N, T) {
  const { gegen } = kantenkarte(N), S = new Set(T), R = verkette(T.flatMap((i) => kanten(N.F[i]).filter(([a, b]) => { const j = gegen(a, b); return j == null || !S.has(j); })), N.V); return R ? R.map((r) => r.map((v) => N.V[v])).sort((a, b) => inhalt(b) - inhalt(a)) : null;
}

/** Größtes Rechteck in einem Grundriss. Kleine Vor- und Rücksprünge zählen nicht. */
export function kernrechteck(ringe) {
  const lagen = (k) => { const v = ringe.flatMap((r) => r.map((p) => p[k])).sort((a, b) => a - b), out = []; for (const x of v) { const q = out[out.length - 1]; if (q && x - q.s / q.n < 0.35) { q.s += x; q.n++; } else out.push({ s: x, n: 1 }); } const L = out.map((q) => q.s / q.n); L[0] = v[0]; L[L.length - 1] = v[v.length - 1]; return L.length > 24 ? L.filter((_, i) => i % Math.ceil(L.length / 24) === 0 || i === L.length - 1) : L; };
  const X = lagen(0), Y = lagen(1), nx = X.length - 1, ny = Y.length - 1, A = new Float64Array((nx + 1) * (ny + 1)), n = 4; if (nx < 1 || ny < 1) return kastenVon(ringe);
  for (let j = 0; j < ny; j++) { let z = 0; for (let i = 0; i < nx; i++) { let c = 0; for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) if (drin([X[i] + ((X[i + 1] - X[i]) * (a + 0.5)) / n, Y[j] + ((Y[j + 1] - Y[j]) * (b + 0.5)) / n], ringe)) c++; z += (c / (n * n)) * (X[i + 1] - X[i]) * (Y[j + 1] - Y[j]); A[(j + 1) * (nx + 1) + i + 1] = A[j * (nx + 1) + i + 1] + z; } }
  let best = null; for (let a = 0; a < nx; a++) for (let c = a + 1; c <= nx; c++) for (let b = 0; b < ny; b++) for (let d = b + 1; d <= ny; d++) { const F = (X[c] - X[a]) * (Y[d] - Y[b]), D = A[d * (nx + 1) + c] - A[b * (nx + 1) + c] - A[d * (nx + 1) + a] + A[b * (nx + 1) + a], g = D - 5 * (F - D) + 0.15 * Math.min(X[c] - X[a], Y[d] - Y[b]) ** 2; if (!best || g > best.g) best = { g, r: [X[a], Y[b], X[c], Y[d]] }; }
  return best.r;
}

/** Punkte im Raster über Dachflächen: [{ x, y, z, a, b, f }] mit Höhe, Steigung und Nummer der Fläche. */
export function raster(N, T, ringe) {
  const [x0, y0, x1, y1] = kastenVon(ringe), s = klemm(Math.sqrt(Math.abs(inhalt(ringe[0])) / 700), 0.15, 0.6), P = T.map((i) => ({ i, e: N.F[i].e, R: N.F[i].R.map((r) => r.map((v) => N.V[v])) })), Z = [];
  for (let y = y0 + s / 2; y < y1; y += s) for (let x = x0 + s / 2; x < x1; x += s) { const f = P.find((q) => drin([x, y], q.R)); if (f) Z.push({ x, y, z: hoehe(f.e, [x, y]), a: f.e[0], b: f.e[1], f: f.i }); }
  Z.s = s; return Z;
}

/**
 * Welche Flächen steigen von den Seiten des Rechtecks r an? Je Seite: { n: Anteil der Punkte, t: Steigung, z: Höhe an der Seite },
 * getrennt nach steil und flach (Mansarddach), dazu die ebenen Punkte.
 */
function seitenflaechen(Z, r) {
  const G = {}, dazu = (k, q, t, d) => (G[k] ||= []).push([q, t, d]), eben = []; for (const q of Z) { const g = Math.hypot(q.a, q.b); if (g < FLACH) { eben.push(q.z); continue; } const s = Math.abs(q.a) > Math.abs(q.b) ? (q.a > 0 ? 'l' : 'r') : q.b > 0 ? 'v' : 'h', quer = Math.min(Math.abs(q.a), Math.abs(q.b)) / g; if (quer > 0.42) continue; dazu(s, q, nachInnen(s, q.a, q.b), ab(r, s, q.x, q.y)); }
  const werte = (L) => { const t = median(L.map((q) => q[1])), z = median(L.map((q) => q[0].z - t * q[2])); return { n: L.length / Z.length, t, z }; }, out = { eben: { n: eben.length / Z.length, z: median(eben) } };
  for (const s of S4) { const L = G[s] || []; if (!L.length) { out[s] = null; continue; } const steil = L.filter((q) => q[1] > 1.15), sanft = L.filter((q) => q[1] <= 1.15); out[s] = { ...werte(L), steil: steil.length > 0.02 * Z.length ? werte(steil) : null, sanft: sanft.length > 0.02 * Z.length ? werte(sanft) : null }; } return out;
}
/** Anteil der Punkte, die höchstens tol neben dem Körper mit den Ebenen E liegen. */
const trifft = (Z, E, tol) => Z.reduce((n, q) => n + (Math.abs(koerperhoehe(E, [q.x, q.y]) - q.z) < tol ? 1 : 0), 0) / Z.length;

/**
 * Bester Dachkörper für die Punkte Z über dem Rechteck r: { form, neigung, traufe, dreh, enden, E, guete }. zu: Seiten, an denen er
 * in ein anderes Dach oder gegen eine Wand läuft. tol: erlaubte Abweichung in m.
 */
export function koerperIn(Z, r, zu = {}, tol = 0.25) {
  if (Z.length < 3) return null; const F = seitenflaechen(Z, r), L = [], nimm = (K, malus = 0) => { const E = K.E || ebenenVon({ r, ...K }), guete = trifft(Z, E, tol) - malus; L.push({ ...K, E, guete }); }, l = r[2] - r[0], b = r[3] - r[1], neig = (t) => Math.round((Math.atan(t) / RAD) * 10) / 10;
  if (F.eben.n > 0.02) nimm({ form: 'flach', neigung: 0, dreh: 0, traufe: F.eben.z });
  S4.forEach((s, i) => { if (F[s] && F[s].n > 0.1) nimm({ form: 'pult', neigung: neig(F[s].t), dreh: i, traufe: F[s].z, E: [vonSeite(r, s, F[s].z, F[s].t)] }, 0.01); });
  for (const dreh of [0, 1]) {
    const [p, q] = dreh ? ['r', 'l'] : ['v', 'h'], enden = dreh ? ['v', 'h'] : ['l', 'r'], halb = (dreh ? l : b) / 2; if (!F[p] || !F[q] || Math.min(F[p].n, F[q].n) < 0.05) continue;
    const bau = (A, B, malus, mansard) => {
      const E0 = mansard ? [A.steil, A.sanft, B.steil, B.sanft].map((f, i) => vonSeite(r, i < 2 ? p : q, f.z, f.t)) : [vonSeite(r, p, A.z, A.t), vonSeite(r, q, B.z, B.t)], T = mansard ? (A.steil.z + B.steil.z) / 2 : (A.z + B.z) / 2, t = mansard ? (A.steil.t + B.steil.t) / 2 : (A.t + B.t) / 2, first = koerperhoehe(E0, [(r[0] + r[2]) / 2, (r[1] + r[3]) / 2]), hub = Math.max(0.3, first - T), en = {}, E = E0.slice(); let g = trifft(Z, E, tol);
      for (const s of enden) { // Walm oder Krüppelwalm an den Enden: nur, wenn er mehr Punkte erklärt
        en[s] = 'giebel'; const f = F[s]; if (!f || zu[s] === 'wand') continue; const V = [f, f.sanft, f.steil].filter(Boolean).map((w) => ({ w, E: [...E, vonSeite(r, s, w.z, w.t)] })); if (mansard && f.steil && f.sanft) V.push({ w: f.steil, E: [...E, vonSeite(r, s, f.steil.z, f.steil.t), vonSeite(r, s, f.sanft.z, f.sanft.t)] });
        const B0 = V.map((v) => ({ ...v, g: trifft(Z, v.E, tol) })).sort((x, y) => y.g - x.g)[0]; if (B0.g > g + 0.004) { g = B0.g; E.splice(0, E.length, ...B0.E); en[s] = B0.w.z < T + 0.18 * hub ? 'walm' : 'krueppel'; en[`${s}z`] = B0.w.z; }
      }
      const [a, c] = enden.map((s) => en[s]), frei = enden.filter((s) => zu[s] !== 'wand').map((s) => en[s]), form = mansard ? 'mansard' : frei.includes('walm') ? 'walm' : a === 'krueppel' || c === 'krueppel' ? 'krueppel' : 'sattel'; let f2 = form; if (form === 'walm' && a === 'walm' && c === 'walm' && !zu[enden[0]] && !zu[enden[1]]) { const m = [(r[0] + r[2]) / 2, (r[1] + r[3]) / 2], k = dreh ? [0, 0.07 * b] : [0.07 * l, 0]; if ([1, -1].every((e) => koerperhoehe(E, m) - koerperhoehe(E, [m[0] + e * k[0], m[1] + e * k[1]]) > 0.03 * t * halb)) f2 = 'zelt'; }
      const gleich = frei.every((x) => x === frei[0]) && (form !== 'sattel' || frei.length); L.push({ form: f2, neigung: neig(t), dreh, traufe: T, ...(gleich ? {} : { enden: { [enden[0]]: a, [enden[1]]: c } }), E, guete: g - malus });
    };
    bau(F[p], F[q], 0.005); if (F[p].steil && F[p].sanft && F[q].steil && F[q].sanft) bau(F[p], F[q], 0.02, true);
  }
  return L.length ? L.sort((x, y) => y.guete - x.guete)[0] : null;
}

/** Punkte in zusammenhängende Gruppen teilen (Raster mit der Weite s). */
function gruppen(Z, s) {
  const M = new Map(Z.map((q) => [`${Math.round(q.x / s)},${Math.round(q.y / s)}`, q])), da = new Set(), out = []; for (const q of Z) { if (da.has(q)) continue; const G = [], st = [q]; da.add(q); while (st.length) { const p = st.pop(); G.push(p); const i = Math.round(p.x / s), j = Math.round(p.y / s); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = M.get(`${i + a},${j + b}`); if (n && !da.has(n)) { da.add(n); st.push(n); } } } out.push(G); } return out.sort((a, b) => b.length - a.length);
}
/** Rand eines Körpers auf die nächste Ecke des Grundrisses oder der Dachflächen legen (X, Y: deren Lagen), höchstens weit daneben. */
const einrasten = (r, X, Y, weit) => r.map((v, i) => { let b = v, d = weit; for (const x of i % 2 ? Y : X) if (Math.abs(x - v) < d) { d = Math.abs(x - v); b = x; } return b; });
const kasten = (Z, s) => [Math.min(...Z.map((q) => q.x)) - s / 2, Math.min(...Z.map((q) => q.y)) - s / 2, Math.max(...Z.map((q) => q.x)) + s / 2, Math.max(...Z.map((q) => q.y)) + s / 2];

/**
 * Dachkörper eines Dachteils. Z: Punkte mit Höhe und Steigung im Abstand s, ringe: sein Umriss. Ergebnis { K: [Körper], guete:
 * Anteil der Fläche, den sie zusammen auf tol genau beschreiben }.
 */
export function zerlege(Z, ringe, { tol = 0.25, s = Z.s, kleinstes = 1.6, hoechstens = 7, X = ringe.flat().map((p) => p[0]), Y = ringe.flat().map((p) => p[1]) } = {}) {
  const r = kernrechteck(ringe), imKern = Z.filter((q) => q.x > r[0] && q.x < r[2] && q.y > r[1] && q.y < r[3]), haupt = koerperIn(imKern.length > 3 ? imKern : Z, r, {}, tol); if (!haupt) return null;
  const K = [{ r, art: 'haupt', ...haupt }], m = [(r[0] + r[2]) / 2, (r[1] + r[3]) / 2], offen = (L) => L.filter((q) => q.z - dachhoehe(K, [q.x, q.y]) > tol);
  for (let runde = 0; runde < hoechstens - 1; runde++) {
    const G = gruppen(offen(Z), s).find((g) => g.length * s * s >= kleinstes && !g.fertig && !K.some((k) => k.aus && k.aus[0] === g[0].x && k.aus[1] === g[0].y)); if (!G) break;
    const k0 = einrasten(kasten(G, s), X, Y, 0.8 * s), c = [(k0[0] + k0[2]) / 2, (k0[1] + k0[3]) / 2]; let best = null;
    // In welche Richtung ragt der Körper heraus? Auf der Seite gegenüber läuft er bis unter das Hauptdach
    for (const hin of S4) {
      const nach = { v: 'h', h: 'v', l: 'r', r: 'l' }[hin], raus = hin === 'v' ? m[1] - c[1] : hin === 'h' ? c[1] - m[1] : hin === 'r' ? c[0] - m[0] : m[0] - c[0]; if (raus < 0.02) continue; const q = k0.slice(); if (hin === 'v') q[3] = Math.max(q[3], m[1]); if (hin === 'h') q[1] = Math.min(q[1], m[1]); if (hin === 'r') q[0] = Math.min(q[0], m[0]); if (hin === 'l') q[2] = Math.max(q[2], m[0]);
      const x = koerperIn(G, q, { [nach]: 'wand' }, tol); if (!x) continue; const neu = { r: q, art: 'quer', hin, zu: { [nach]: 'wand' }, ...x, aus: [G[0].x, G[0].y] }, w = Z.reduce((n, p) => n + (Math.abs(dachhoehe([...K, neu], [p.x, p.y]) - p.z) < tol ? 1 : 0), 0) + 0.02 * raus; if (!best || w > best.w) best = { w, neu };
    }
    if (!best) break; K.push(best.neu);
  }
  const guete = Z.reduce((n, p) => n + (Math.abs(dachhoehe(K, [p.x, p.y]) - p.z) < tol ? 1 : 0), 0) / Z.length; for (const k of K) delete k.aus; return { K, guete };
}

/**
 * Was steht neben den Seiten eines Körpers? Zahl: Höhe des Dachs nebenan, auch die eines Nachbarhauses (nb wie in echt.nb),
 * 'wand': Das eigene Dach geht dort weiter. Seiten im Freien fehlen.
 */
export function nebenan(N, D, d, r, zu, nb) {
  const [x0, y0, x1, y1] = r, out = { ...zu }, G = D.flatMap((q) => q.T.map((i) => ({ d: q, e: N.F[i].e, R: N.F[i].R.map((R) => R.map((v) => N.V[v])) })));
  for (const s of S4) {
    if (out[s] != null) continue; const H = []; let eigen = 0; const n = 11; for (let i = 0; i < n; i++) {
      // vom Rand nach außen gehen, bis das eigene Dach aufhört; bei schiefem Grundriss liegt die Wand ein Stück weiter draußen
      const f = 0.08 + (0.84 * i) / (n - 1), ort = (w) => (s === 'v' ? [x0 + (x1 - x0) * f, y0 - w] : s === 'h' ? [x0 + (x1 - x0) * f, y1 + w] : s === 'r' ? [x1 + w, y0 + (y1 - y0) * f] : [x0 - w, y0 + (y1 - y0) * f]); let w = 0.4, p = ort(w), g; for (; w < 1.9; w += 0.3) { p = ort(w); g = G.find((q) => drin(p, q.R)); if (!g || g.d !== d) break; }
      if (g && g.d === d) { eigen++; continue; } if (g) { H.push(g.d.neu ? dachhoehe(g.d.K, p) : hoehe(g.e, p)); continue; }
      let z = -1; for (const [ax, ay, bx, by, h0, h1] of nb) { const x = bx - ax, y = by - ay, l = Math.hypot(x, y); if (l < 0.05) continue; const u = ((p[0] - ax) * x + (p[1] - ay) * y) / l, q = Math.abs((p[0] - ax) * y - (p[1] - ay) * x) / l; if (q < 0.9 && u > -0.3 && u < l + 0.3) z = Math.max(z, h0 + ((h1 - h0) * klemm(u, 0, l)) / l); } if (z > 0) H.push(z);
    }
    if (eigen > 0.6 * n) out[s] = 'wand'; else if (H.length > 0.45 * n) out[s] = Math.round(Math.max(...H) * 100) / 100;
  } return out;
}

const WO = { v: 'vorn', r: 'rechts', h: 'hinten', l: 'links' };
/** Namen für die Dachkörper: Hauptdach, Querhaus, Flügel, Gaube, Anbau, jeweils mit der Seite des Hauses. */
function benenne(D) {
  const H = D[0] && D[0].K[0]; if (!H) return; const m = [(H.r[0] + H.r[2]) / 2, (H.r[1] + H.r[3]) / 2], seite = ([x0, y0, x1, y1]) => { const x = (x0 + x1) / 2, y = (y0 + y1) / 2, a = x - klemm(x, H.r[0], H.r[2]), b = y - klemm(y, H.r[1], H.r[3]), [p, q] = Math.abs(a) + Math.abs(b) > 0.05 ? [a, b] : [(x - m[0]) / (H.r[2] - H.r[0]), (y - m[1]) / (H.r[3] - H.r[1])]; return Math.abs(p) > Math.abs(q) ? (p > 0 ? 'r' : 'l') : q > 0 ? 'h' : 'v'; }, da = {};
  D.forEach((d, i) => d.K.forEach((k, j) => {
    let n; if (!i && !j) n = 'Hauptdach'; else if (!j) n = `Anbau ${WO[seite(d.ringe ? kastenVon(d.ringe) : k.r)]}`; else { const b = k.hin === 'v' || k.hin === 'h' ? k.r[2] - k.r[0] : k.r[3] - k.r[1], r0 = d.K[0].r, raus = k.hin === 'v' ? r0[1] - k.r[1] : k.hin === 'h' ? k.r[3] - r0[3] : k.hin === 'r' ? k.r[2] - r0[2] : r0[0] - k.r[0]; n = `${raus > 2 ? 'Flügel' : b < 3.2 ? 'Gaube' : 'Querhaus'} ${WO[k.hin]}`; }
    da[n] = (da[n] || 0) + 1; k.name = da[n] > 1 ? `${n} ${da[n]}` : n; }));
}

/**
 * Alle Dachteile eines Hauses (Netz N in Metern): [{ T: Flächen, ringe, K: Dachkörper, guete, flaeche, hoch }], das Hauptdach
 * zuerst. nb: Nachbarhäuser Wand an Wand.
 */
export function dachkoerperVon(N, nb = []) {
  const D = dachteile(N, STUFE).map((T) => { const ringe = umriss(N, T); if (!ringe) return null; const Z = raster(N, T, ringe), P = T.flatMap((i) => N.F[i].R.flat().map((v) => N.V[v])), q = Z.length > 3 ? zerlege(Z, ringe, { X: P.map((p) => p[0]), Y: P.map((p) => p[1]) }) : null, flaeche = ringe.reduce((s, r) => s + inhalt(r), 0); return { T, ringe, K: [], guete: 0, ...(q || {}), flaeche, hoch: Z.length ? Math.max(...Z.map((p) => p.z)) : 0, tief: Z.length ? Math.min(...Z.map((p) => p.z)) : 0 }; }).filter(Boolean).sort((a, b) => b.flaeche * Math.max(1, b.hoch - 1) - a.flaeche * Math.max(1, a.hoch - 1));
  for (const d of D) for (const k of d.K) k.zu = nebenan(N, D, d, k.r, k.zu, nb); benenne(D); return D;
}

/** Größtes Rechteck aus Punkten im Raster (Weite s): [x0, y0, x1, y1]. */
function punkterechteck(G, s) {
  const k = kasten(G, s), nx = Math.round((k[2] - k[0]) / s), ny = Math.round((k[3] - k[1]) / s), M = new Uint8Array(nx * ny), H = new Int32Array(nx); for (const q of G) M[Math.min(ny - 1, Math.floor((q.y - k[1]) / s)) * nx + Math.min(nx - 1, Math.floor((q.x - k[0]) / s))] = 1; let best = [0, k];
  for (let j = 0; j < ny; j++) { for (let i = 0; i < nx; i++) H[i] = M[j * nx + i] ? H[i] + 1 : 0; for (let i = 0; i < nx; i++) { let h = Infinity; for (let a = i; a >= 0 && H[a]; a--) { h = Math.min(h, H[a]); const A = h * (i - a + 1); if (A > best[0]) best = [A, [k[0] + a * s, k[1] + (j + 1 - h) * s, k[0] + (i + 1) * s, k[1] + (j + 1) * s]]; } } } return best[1];
}
/**
 * Bekommt das Hauptdach eines Teils eine andere Form, brauchen auch die Flügel eine, die bisher unter demselben Dach lagen (etwa
 * bei einem Flachdach über einem Winkel): Rechtecke neben dem Hauptdach, die noch kein Körper deckt.
 */
export function fluegel(d) {
  const H = d.K[0], [x0, y0, x1, y1] = kastenVon(d.ringe), s = klemm(Math.sqrt(d.flaeche / 700), 0.15, 0.6), c = [(H.r[0] + H.r[2]) / 2, (H.r[1] + H.r[3]) / 2], imR = (r, x, y, m) => x > r[0] - m && x < r[2] + m && y > r[1] - m && y < r[3] + m, X = d.ringe.flat().map((p) => p[0]), Y = d.ringe.flat().map((p) => p[1]), out = []; let Z = [];
  for (let y = y0 + s / 2; y < y1; y += s) for (let x = x0 + s / 2; x < x1; x += s) if (drin([x, y], d.ringe) && !imR(H.r, x, y, 0) && !d.K.slice(1).some((k) => imR(k.r, x, y, 0.3))) Z.push({ x, y });
  while (out.length < 4) {
    const G = gruppen(Z, s)[0]; if (!G || G.length * s * s < 4) break; const r = einrasten(punkterechteck(G, s), X, Y, 0.8 * s); Z = Z.filter((q) => !imR(r, q.x, q.y, 0.3 * s)); const raus = { v: H.r[1] - r[1], h: r[3] - H.r[3], r: r[2] - H.r[2], l: H.r[0] - r[0] };
    const hin = S4.filter((q) => (q === 'v' || q === 'h' ? Math.min(r[2], H.r[2]) - Math.max(r[0], H.r[0]) : Math.min(r[3], H.r[3]) - Math.max(r[1], H.r[1])) > 1).sort((a, b) => raus[b] - raus[a])[0]; if (!hin || raus[hin] < 1.2 || Math.min(r[2] - r[0], r[3] - r[1]) < 1.2) continue;
    const breit = hin === 'v' || hin === 'h' ? r[2] - r[0] : r[3] - r[1]; if (breit < 1.8) continue; if (hin === 'v') r[3] = Math.max(r[3], c[1]); if (hin === 'h') r[1] = Math.min(r[1], c[1]); if (hin === 'r') r[0] = Math.min(r[0], c[0]); if (hin === 'l') r[2] = Math.max(r[2], c[0]); out.push({ r, hin, breit });
  } return out;
}

// laserdach.js – die Dachform mit gemessenen Höhen prüfen. Die amtlichen 3D-Gebäude liegen beim Dach in etwa jedem vierten Haus
// daneben (Satteldach statt Walm, fehlender Krüppelwalm, Flachdach über einem Winkel). Die Vermessungsämter einiger Länder geben
// auch die Höhen aus der Laserbefliegung frei, ein Punkt je Quadratmeter. Hier wird ausgerechnet, welche Dachform am besten zu
// ihnen passt. Sie ersetzt das amtliche Dach nur, wenn sie deutlich besser passt.
//
// Jede Dachform ist eine Summe z = T + t·f(x, y): T ist die Traufe, t die Steigung und f der Abstand zur nächsten Dachkante.
// Für jede Form steht f fest, T und t folgen aus einer Ausgleichung, die Ausreißer (Schornstein, Baum) kaum beachtet.
import { hoehe } from '../haus/dachflaechen.js';
import { drin, inhalt, kastenVon, zumRand } from '../haus/vieleck.js';
import { dachflaechen, koerperhoehe, vonSeite, wandlinien, teileRinge } from '../haus/dachkoerper.js';
import { dachkoerperVon, kernrechteck } from '../haus/dacherkennung.js';
import { dachnetz } from './dachnetz.js';
import { richtung, drehen } from './hausform.js';

const KAPPE = 1.2; // mehr als so viele Meter Abweichung zählen nicht: Ein Baum über dem Dach darf nicht alles verziehen
const STRAFE = 0.7; // so viel muss jede weitere Kante im Dach bringen (Meter × Quadratmeter)
const ZEIT = 700; // so lange (ms) wird höchstens nach Stufen in einem Dach gesucht
const RAND = 0.45; // Punkte so nah an der Hauswand treffen oft schon den Boden daneben
const PASST = 0.33; // bis zu dieser mittleren Abweichung (m) gilt eine Form als bestätigt; Messrauschen, Ziegel und Schornstein machen rund 0,2 m
const tan = (w) => Math.tan((w * Math.PI) / 180);
const quantil = (L, f) => { if (!L.length) return NaN; const S = L.slice().sort((a, b) => a - b); return S[Math.min(S.length - 1, Math.floor(f * S.length))]; };

// ---------------------------------------------------------------------------
// Ausgleichung
// ---------------------------------------------------------------------------
/** Lineares Gleichungssystem lösen (höchstens 3 Unbekannte). */
function loese(A, b) {
  const n = b.length; for (let i = 0; i < n; i++) { let p = i; for (let j = i + 1; j < n; j++) if (Math.abs(A[j][i]) > Math.abs(A[p][i])) p = j; if (Math.abs(A[p][i]) < 1e-9) return null; [A[i], A[p]] = [A[p], A[i]]; [b[i], b[p]] = [b[p], b[i]]; for (let j = i + 1; j < n; j++) { const f = A[j][i] / A[i][i]; for (let k = i; k < n; k++) A[j][k] -= f * A[i][k]; b[j] -= f * b[i]; } }
  const x = new Array(n); for (let i = n - 1; i >= 0; i--) { let s = b[i]; for (let k = i + 1; k < n; k++) s -= A[i][k] * x[k]; x[i] = s / A[i][i]; } return x;
}
/** z ≈ x0 + x1·f1 + x2·f2, unempfindlich gegen Ausreißer. F: Liste der Merkmale (je Punkt eine Zahl). Ergebnis { x, c } mit c = Summe der gekappten Abweichungen. */
function gleiche(z, F) {
  const n = z.length, m = F.length + 1, w = new Float64Array(n).fill(1); let x = null;
  for (let runde = 0; runde < 11; runde++) {
    const A = Array.from({ length: m }, () => new Array(m).fill(0)), b = new Array(m).fill(0); for (let i = 0; i < n; i++) { const v = m === 1 ? [1] : m === 2 ? [1, F[0][i]] : [1, F[0][i], F[1][i]]; for (let p = 0; p < m; p++) { b[p] += w[i] * v[p] * z[i]; for (let q = p; q < m; q++) A[p][q] += w[i] * v[p] * v[q]; } }
    for (let p = 0; p < m; p++) for (let q = 0; q < p; q++) A[p][q] = A[q][p]; const neu = loese(A, b); if (!neu) return null; const ruhig = x && neu.every((v, k) => Math.abs(v - x[k]) < 0.002); x = neu; if (ruhig && runde > 7) break;
    for (let i = 0; i < n; i++) { let r = z[i] - x[0]; for (let k = 1; k < m; k++) r -= x[k] * F[k - 1][i]; r = Math.abs(r); w[i] = 1 / Math.max(r, 0.12) / (runde > 5 && r > 1 ? 20 : 1); }
  }
  let c = 0; for (let i = 0; i < n; i++) { let r = z[i] - x[0]; for (let k = 1; k < m; k++) r -= x[k] * F[k - 1][i]; c += Math.min(KAPPE, Math.abs(r)); } return { x, c };
}

// ---------------------------------------------------------------------------
// Dachformen über einem Rechteck
// ---------------------------------------------------------------------------
/**
 * Alle Dachformen für die Punkte Z ([{ x, y, z }]) über dem Rechteck r, die beste zuerst: [{ form, K, c }]. c = Abweichung samt Strafe.
 * L: Hauswände (wandlinien). enden: Seiten, an denen ein Walm sein darf; dreh: nur diese Firstrichtung. schnell: nur die Grundformen.
 */
function formen(Z, r, L, { schnell = false, enden: frei = null, nurDreh = null } = {}) {
  const n = Z.length, z = Float64Array.from(Z, (q) => q.z), d = {}, out = [], l = r[2] - r[0], b = r[3] - r[1]; if (n < 4) return out;
  for (const s of ['v', 'r', 'h', 'l']) { const g = L[s] || vonSeite(r, s, 0, 1); d[s] = Float64Array.from(Z, (q) => Math.max(0, g[0] * q.x + g[1] * q.y + g[2])); }
  const von = (s, h, t) => (L[s] ? [L[s][0] * t, L[s][1] * t, h + L[s][2] * t] : vonSeite(r, s, h, t)), merk = (fn) => { const f = new Float64Array(n); for (let i = 0; i < n; i++) f[i] = fn(i); return f; };
  // Ein Walm muss die Punkte dort auch treffen, und zwar weiter als 1 m vom Giebel: Am Rand mischen sich Dach und Boden, das sieht einem Walm ähnlich
  const belegt = (T, t, first, f, W) => W.every((s) => { let da = 0, gut = 0, weit = 0; for (let i = 0; i < n; i++) { const h = T + t * f[i], g = T + t * first[i]; if (g - h < 0.25 || ['v', 'r', 'h', 'l'].some((q) => q !== s && W.includes(q) && d[q][i] < d[s][i])) continue; const a = Math.abs(z[i] - h), b = Math.abs(z[i] - g); da++; if (a < 0.45) gut++; if (d[s][i] > 1) weit += Math.min(KAPPE, b) - Math.min(KAPPE, a); } return da > 2 && gut > 0.6 * da && weit > 0.8; });
  const nimm = (form, dreh, f, straf, E, grad = [8, 68], mehr = {}, first = null) => { const g = gleiche(z, [f]); if (!g) return; const [T, t] = g.x; if (!(t > tan(grad[0]) && t < tan(grad[1])) || T < 1.5) return; if (first && !belegt(T, t, first, f, mehr.W)) return; out.push({ form, dreh, T, t, c: g.c + STRAFE * straf, roh: g.c, E: () => E(T, t), ...mehr }); };
  { const g = gleiche(z, []); if (g && g.x[0] > 1.5) out.push({ form: 'flach', dreh: 0, T: g.x[0], t: 0, c: g.c + STRAFE, roh: g.c, E: () => [[0, 0, g.x[0]]] }); }
  ['v', 'r', 'h', 'l'].forEach((s, i) => nimm('pult', i, d[s], 2, (T, t) => [von(s, T, t)], [3, 50]));
  for (const dreh of [0, 1]) {
    if (nurDreh != null && dreh !== nurDreh) continue; const [p, q, e0, e1] = dreh ? ['r', 'l', 'v', 'h'] : ['v', 'h', 'l', 'r'], halb = (dreh ? l : b) / 2, lang = dreh ? b : l, da = [e0, e1].filter((s) => !frei || frei.includes(s));
    const first = merk((i) => Math.min(d[p][i], d[q][i])); nimm('sattel', dreh, first, 2, (T, t) => [von(p, T, t), von(q, T, t)]);
    const versatz = schnell ? [] : [0.6, 1.2, 1.9, 2.7, 3.6].filter((o) => o < halb); for (const o of versatz) for (const [op, oq] of [[o, 0], [0, o]]) nimm('sattel', dreh, merk((i) => Math.min(d[p][i] + op, d[q][i] + oq)), 3, (T, t) => [von(p, T + t * op, t), von(q, T + t * oq, t)]);
    const S = da.length > 1 ? [da, [da[0]], [da[1]]] : da.length ? [da] : []; for (const W of S) {
      for (const k of schnell ? [1] : [1, 1.35, 1.8]) { if (W.length * (halb / k) > lang + 0.3) continue; nimm('walm', dreh, merk((i) => { let f = first[i]; for (const s of W) f = Math.min(f, k * d[s][i]); return f; }), 2 + W.length + (k > 1 ? 0.5 : 0), (T, t) => [von(p, T, t), von(q, T, t), ...W.map((s) => von(s, T, t * k))], [8, 62], { W }, schnell ? null : first); }
    }
    if (schnell || halb < 2.2) continue;
    for (const W of da.length > 1 ? [[], da] : [[]]) for (const t1 of [tan(62), tan(70), tan(77)]) for (const k of [1.1, 1.5, 2, 2.6]) { // Mansarddach: unten steil (fest vorgegeben), oben flach. Ist der steile Teil schmaler als ein Meter, sieht ihn das Raster nicht
      if (k > 0.62 * halb) continue; const f = merk((i) => { let v = first[i]; for (const s of W) v = Math.min(v, d[s][i]); return v; }), unten = merk((i) => t1 * Math.min(f[i], k)), z2 = Float64Array.from(z, (v, i) => v - unten[i]), g = gleiche(z2, [merk((i) => Math.max(0, f[i] - k))]); if (!g) continue; const [T, t] = g.x; if (!(t > tan(6) && t < tan(48)) || T < 1.5) continue; let da = 0, gut = 0; for (let i = 0; i < n; i++) if (f[i] < k && f[i] > 0.7) { da++; if (Math.abs(z[i] - T - t1 * f[i]) < 0.6) gut++; } if (da < 4 || gut < 0.6 * da) continue;
      out.push({ form: 'mansard', dreh, T, t: t1, c: g.c + STRAFE * (4 + W.length / 2), roh: g.c, knick: k, E: () => [p, q, ...W].flatMap((s) => [von(s, T, t1), von(s, T + k * (t1 - t), t)]), W });
    }
  }
  if (Math.max(l, b) < 1.35 * Math.min(l, b)) nimm('zelt', 0, merk((i) => Math.min(d.v[i] / b, d.h[i] / b, d.l[i] / l, d.r[i] / l) * 2), 2.5, (T, t) => [von('v', T, (2 * t) / b), von('h', T, (2 * t) / b), von('l', T, (2 * t) / l), von('r', T, (2 * t) / l)], [40, 89]);
  return out.sort((x, y) => x.c - y.c);
}

/**
 * Krüppelwalme an den Giebeln eines Satteldachs (oder am freien Ende eines Walmdachs). Sie sind nur wenige Quadratmeter groß,
 * deshalb zählt hier jeder Punkt bis an die Wand heran (Z), verglichen mit den Punkten weiter innen auf gleicher Höhe des Dachs.
 * Neben dem First müssen sie so tief liegen wie bei einem Krüppelwalm, neben der Traufe nicht: Liegt der ganze Giebelrand
 * tiefer, ist das keine Dachform, sondern Unschärfe der Messung.
 */
function mitKrueppelwalm(f, r, L, Z) {
  if (!['sattel', 'walm'].includes(f.form) || f.t < tan(22)) return null; const quer = f.dreh === 1, l = r[2] - r[0], b = r[3] - r[1], halb = (quer ? l : b) / 2, lang = quer ? b : l; if (halb < 2.4 || lang < 5) return null;
  const von = (s, h, t) => (L[s] ? [L[s][0] * t, L[s][1] * t, h + L[s][2] * t] : vonSeite(r, s, h, t)), E = f.E(), P = Z.map((c) => ({ p: [c.x, c.y], u: quer ? c.x : c.y, z: c.z, h: Math.min(...E.map((e) => hoehe(e, [c.x, c.y]))) })), neu = [];
  for (const s of quer ? ['v', 'h'] : ['l', 'r']) {
    if ((f.W || []).includes(s)) continue; const g = von(s, 0, 1), de = (c) => hoehe(g, c.p), innen = P.filter((c) => de(c) > Math.min(0.8 * halb, 0.35 * lang) && de(c) < 0.75 * lang), nah = P.filter((c) => de(c) > 0.1 && de(c) < 0.72 * halb); if (innen.length < 6 || nah.length < 6) continue;
    const ruhe = (u) => { const V = innen.filter((c) => Math.abs(c.u - u) < 0.8).map((c) => c.z - c.h); return V.length > 2 ? quantil(V, 0.5) : 0; }, D = nah.map((c) => ({ c, r: c.z - c.h - ruhe(c.u), d: de(c) })), mitte = quantil(innen.map((c) => c.z - c.h), 0.5), sig = Math.max(0.12, 1.48 * quantil(innen.map((c) => Math.abs(c.z - c.h - mitte)), 0.5)), summe = (soll) => D.reduce((v, q) => v + Math.min(2.2, (q.r - soll(q)) ** 2), 0), null0 = summe(() => 0);
    let best = null; for (let k = 0.35; k < 0.83; k += 0.05) { const e = von(s, f.T + f.t * k * halb, f.t), soll = (q) => Math.min(0, hoehe(e, q.c.p) - q.c.h), v = summe(soll); if (!best || v < best.v) best = { v, e, soll }; }
    const tief = D.filter((q) => best.soll(q) < -0.25), ecke = D.filter((q) => q.d < 1.35 && best.soll(q) > -0.05); if (tief.length < 2 || ecke.length < 2 || (null0 - best.v) / sig ** 2 < 18 || null0 - best.v < 0.5) continue;
    if (tief.reduce((v, q) => v + Math.abs(q.r - best.soll(q)), 0) / tief.length > 0.45 || tief.reduce((v, q) => v + q.r, 0) / tief.length > -0.25 || ecke.filter((q) => q.r > -0.4).length < 0.65 * ecke.length) continue; neu.push(best.e);
  } return neu.length ? { ...f, form: f.form === 'walm' ? 'walm' : 'krueppel', E: () => [...E, ...neu], c: f.c - 0.3 * neu.length } : null;
}

/** Punkte in Gruppen, die näher als 1,5 m beieinander liegen. */
function gruppen(L) {
  const frei = new Set(L), out = []; for (const q of L) { if (!frei.has(q)) continue; frei.delete(q); const G = [q]; for (let i = 0; i < G.length; i++) for (const p of frei) if (Math.abs(p.x - G[i].x) < 1.5 && Math.abs(p.y - G[i].y) < 1.5) { frei.delete(p); G.push(p); } out.push(G); } return out.sort((a, b) => b.length - a.length);
}
const kasten = (G) => [Math.min(...G.map((q) => q.x)) - 0.5, Math.min(...G.map((q) => q.y)) - 0.5, Math.max(...G.map((q) => q.x)) + 0.5, Math.max(...G.map((q) => q.y)) + 0.5];
const inR = (r, q, m = 0) => q.x > r[0] - m && q.x < r[2] + m && q.y > r[1] - m && q.y < r[3] + m;
export const modell = (K, q) => { let z = koerperhoehe(K[0].E, [q.x, q.y]); for (let i = 1; i < K.length; i++) if (inR(K[i].r, q)) z = Math.max(z, koerperhoehe(K[i].E, [q.x, q.y])); return z; };
const kosten = (Z, h) => { let c = 0; for (const q of Z) c += Math.min(KAPPE, Math.abs(q.z - h(q))); return c; };

/** Ein Dach ohne Stufe: Hauptdach über dem größten Rechteck, dazu Querhäuser und Flügel, wo die Punkte höher liegen. */
function einteilig(ringe, Z, schnell = false) {
  const r = kernrechteck(ringe), L = wandlinien(ringe, r), ZK = Z.filter((q) => inR(r, q)), alle = formen(ZK.length > 5 ? ZK : Z, r, L, { schnell }), wahl = [], da = new Set(); for (const f of alle) { const s = `${f.form}${f.dreh}`; if (da.has(s)) continue; da.add(s); wahl.push(f); if (wahl.length > (schnell ? 1 : 3)) break; }
  if (!schnell) wahl.forEach((f, i) => { const k = mitKrueppelwalm(f, r, L, (Z.alle || Z).filter((q) => inR(r, q))); if (k) wahl[i] = k; });
  let best = null; const [x0, y0, x1, y1] = kastenVon(ringe), m = [(r[0] + r[2]) / 2, (r[1] + r[3]) / 2];
  for (const f of wahl) {
    const K = [{ r, form: f.form, dreh: f.dreh, E: f.E() }]; let straf = f.c - f.roh, c = kosten(Z, (q) => modell(K, q)); const rest = [];
    if (!schnell) for (let runde = 0; runde < 4; runde++) {
      const G = gruppen(Z.filter((q) => q.z - modell(K, q) > 0.45)).find((g) => g.length >= 4 && !rest.some((x) => x[0] === g[0])); if (!G) break; const k0 = kasten(G); let neu = null;
      for (const hin of ['v', 'r', 'h', 'l']) {
        const quer = hin === 'v' || hin === 'h', weg = hin === 'v' ? k0[1] - y0 : hin === 'h' ? y1 - k0[3] : hin === 'r' ? x1 - k0[2] : k0[0] - x0, raus = hin === 'v' ? m[1] - (k0[1] + k0[3]) / 2 : hin === 'h' ? (k0[1] + k0[3]) / 2 - m[1] : hin === 'r' ? (k0[0] + k0[2]) / 2 - m[0] : m[0] - (k0[0] + k0[2]) / 2; if (raus < 0.3) continue;
        for (const zu of [0, 0.6, 1.2]) {
          const q = quer ? [Math.max(x0, k0[0] - zu), k0[1], Math.min(x1, k0[2] + zu), k0[3]] : [k0[0], Math.max(y0, k0[1] - zu), k0[2], Math.min(y1, k0[3] + zu)]; if (weg < 1.3) { if (hin === 'v') q[1] = y0; if (hin === 'h') q[3] = y1; if (hin === 'r') q[2] = x1; if (hin === 'l') q[0] = x0; } else continue; // eine Gaube mitten im Dach ist kein Querhaus
          if ((quer ? q[2] - q[0] : q[3] - q[1]) < 2.2) continue; if (hin === 'v') q[3] = Math.max(q[3], m[1]); if (hin === 'h') q[1] = Math.min(q[1], m[1]); if (hin === 'r') q[0] = Math.min(q[0], m[0]); if (hin === 'l') q[2] = Math.max(q[2], m[0]);
          for (const w of formen(G, q, {}, { schnell: true, enden: [hin], nurDreh: quer ? 1 : 0 }).filter((w) => w.form !== 'pult' || ['v', 'r', 'h', 'l'][w.dreh] === hin).slice(0, 3)) {
            const E = w.E(), gut = G.filter((p) => Math.abs(koerperhoehe(E, [p.x, p.y]) - p.z) < 0.4).length / G.length; if (gut < 0.7) continue; const k = { r: q, form: w.form, dreh: w.dreh, E, hin }, c2 = kosten(Z, (p) => modell([...K, k], p)), s2 = STRAFE * ({ flach: 2, pult: 3, sattel: 3, walm: 4 }[w.form] || 4); if (!neu || c2 + s2 < neu.c + neu.s) neu = { k, c: c2, s: s2 };
          }
        }
      }
      if (neu && neu.c + neu.s < c - 0.8) { K.push(neu.k); c = neu.c; straf += neu.s; } else rest.push(G);
    }
    if (!best || c + straf < best.c) best = { c: c + straf, roh: c, teile: [{ ringe, K }] };
  }
  return best;
}

/** Linien, an denen sich ein Grundriss in ein hohes und ein niedriges Dach teilen könnte: [Achse, Stelle]. */
function schnitte(ringe, Z, grob) {
  const r = kernrechteck(ringe), [x0, y0, x1, y1] = kastenVon(ringe), out = []; if (r[0] - x0 > 1.2) out.push([0, r[0]]); if (x1 - r[2] > 1.2) out.push([0, r[2]]); if (r[1] - y0 > 1.2) out.push([1, r[1]]); if (y1 - r[3] > 1.2) out.push([1, r[3]]);
  if (grob) { // Stufe mitten im Rechteck: beide Seiten mit den Grundformen ausgleichen
    const V = []; for (const a of [0, 1]) for (let s = [x0, y0][a] + 2; s < [x1, y1][a] - 1.9; s += 0.5) { const A = Z.filter((q) => (a ? q.y : q.x) < s), B = Z.filter((q) => (a ? q.y : q.x) >= s); if (A.length < 6 || B.length < 6) continue; const f = (L, k) => { const R = [x0, y0, x1, y1]; R[k] = s; const w = formen(L, R, {}, { schnell: true })[0]; return w ? w.c : 1e9; }; V.push({ a, s, c: f(A, a + 2) + f(B, a) }); }
    V.sort((p, q) => p.c - q.c); for (const q of V) { if (out.length > 5) break; if (!out.some(([a, s]) => a === q.a && Math.abs(s - q.s) < 1.1)) out.push([q.a, q.s]); }
  } return out;
}
/** Bestes Dach für einen Grundriss, notfalls mit Stufen: { c, teile: [{ ringe, K }] }. */
export function bestes(ringe, Z, tiefe = 0, bis = performance.now() + ZEIT) {
  let best = einteilig(ringe, Z); if (!best || tiefe > 1 || Z.length < 14) return best; const schlecht = best.roh > 0.24 * Z.length;
  if (tiefe && !schlecht) return best; for (const [a, s] of schnitte(ringe, Z, schlecht)) {
    if (performance.now() > bis) break;
    const T = teileRinge(ringe, a ? [0, -1, s] : [-1, 0, s]); if (!T) continue; const [A, B] = T, ZA = Z.filter((q) => (a ? q.y : q.x) < s), ZB = Z.filter((q) => (a ? q.y : q.x) >= s); if (Z.alle) { ZA.alle = Z.alle.filter((q) => (a ? q.y : q.x) < s); ZB.alle = Z.alle.filter((q) => (a ? q.y : q.x) >= s); } if (ZA.length < 5 || ZB.length < 5 || [A, B].some((R) => R.length !== 1 || inhalt(R[0][0]) < 5)) continue;
    const p = bestes(A[0], ZA, tiefe + 1, bis), q = bestes(B[0], ZB, tiefe + 1, bis); if (p && q && p.c + q.c + 1.5 < best.c) best = { c: p.c + q.c + 1.5, roh: p.roh + q.roh, teile: [...p.teile, ...q.teile] };
  } return best;
}

// ---------------------------------------------------------------------------
// Messwerte und Gebäude zur Deckung bringen
// ---------------------------------------------------------------------------
/**
 * Manche Höhenraster liegen einen halben Meter neben den Gebäuden (Punkt in der Ecke statt in der Mitte der Zelle). Bei einem
 * Steildach wären das ein halber Meter Höhe und ein verschobener First. Deshalb die Lage suchen, in der die Punkte am besten zu den
 * amtlichen Dächern ringsum passen. Ergebnis: verschobene Punkte.
 */
export function ausrichten(G, punkte) {
  const S = 0.25, H = []; for (const g of G) {
    const E = g.F.map((f) => { const R = f[0], N = [0, 0, 0], m = [0, 0, 0]; R.forEach((a, i) => { const q = R[(i + 1) % R.length]; N[0] += (a[1] - q[1]) * (a[2] + q[2]); N[1] += (a[2] - q[2]) * (a[0] + q[0]); N[2] += (a[0] - q[0]) * (a[1] + q[1]); for (let k = 0; k < 3; k++) m[k] += a[k] / R.length; }); return Math.abs(N[2]) < 1e-6 ? null : { f, a: -N[0] / N[2], b: -N[1] / N[2], m, A: Math.abs(N[2]) / 2 }; }).filter(Boolean), A = E.reduce((v, e) => v + e.A, 0), schraeg = E.reduce((v, e) => v + (Math.hypot(e.a, e.b) > 0.35 ? e.A : 0), 0); if (A < 40 || A > 700 || schraeg < 0.6 * A) continue;
    const [x0, y0, x1, y1] = kastenVon(E.map((e) => e.f[0])); H.push({ E, x0, y0, x1, y1, d: Math.hypot((x0 + x1) / 2, (y0 + y1) / 2) });
  } H.sort((a, b) => a.d - b.d); H.length = Math.min(H.length, 9); if (H.length < 2) return punkte;
  for (const h of H) { // Höhen des amtlichen Dachs in einem feinen Raster, ohne einen Streifen von 0,5 m am Rand
    const nx = Math.ceil((h.x1 - h.x0) / S), ny = Math.ceil((h.y1 - h.y0) / S), Z = new Float32Array(nx * ny).fill(NaN); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const p = [h.x0 + (i + 0.5) * S, h.y0 + (j + 0.5) * S], e = h.E.find((q) => drin(p, q.f)); if (e) Z[j * nx + i] = e.m[2] + e.a * (p[0] - e.m[0]) + e.b * (p[1] - e.m[1]); }
    const da = (i, j) => i >= 0 && j >= 0 && i < nx && j < ny && Z[j * nx + i] === Z[j * nx + i], K = new Float32Array(nx * ny).fill(NaN); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (da(i, j) && da(i - 2, j) && da(i + 2, j) && da(i, j - 2) && da(i, j + 2)) K[j * nx + i] = Z[j * nx + i]; Object.assign(h, { nx, ny, K, P: punkte.filter(([x, y]) => x > h.x0 - 1.5 && x < h.x1 + 1.5 && y > h.y0 - 1.5 && y < h.y1 + 1.5) });
  }
  const wert = (dx, dy) => H.reduce((v, h) => { const r = []; for (const [x, y, z] of h.P) { const i = Math.floor((x + dx - h.x0) / S), j = Math.floor((y + dy - h.y0) / S); if (i < 0 || j < 0 || i >= h.nx || j >= h.ny) continue; const k = h.K[j * h.nx + i]; if (k === k) r.push(z - k); } if (r.length < 12) return v + 0.4; const m = quantil(r, 0.5); return v + Math.min(0.5, r.reduce((q, x) => q + Math.min(1, Math.abs(x - m)), 0) / r.length); }, 0);
  const null0 = wert(0, 0); let best = { v: null0, dx: 0, dy: 0 }; for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) { const v = wert(a * S, b * S) + 0.002 * H.length * Math.hypot(a, b); if (v < best.v) best = { v, dx: a * S, dy: b * S }; }
  return best.v < 0.88 * null0 ? punkte.map(([x, y, z]) => [x + best.dx, y + best.dy, z]) : punkte;
}

// ---------------------------------------------------------------------------
// Ein Gebäude prüfen
// ---------------------------------------------------------------------------
/** Höhe des Bodens rund um das Haus: das untere Fünftel der Punkte, die 1 bis 5 m neben ihm und neben keinem anderen Haus liegen. */
function boden(P, ringe, andere) { const L = P.filter((q) => !drin([q.x, q.y], ringe) && !andere(q.x, q.y) && ((d) => d > 1.2 && d < 5)(zumRand([q.x, q.y], ringe))).map((q) => q.z); return L.length > 9 ? quantil(L, 0.2) : NaN; }

/**
 * Dach eines amtlichen Gebäudes g (Meter, siehe inMeter) an gemessenen Höhen prüfen. punkte: [[x, y, z], …] in derselben Lage,
 * z über Meeresspiegel. nachbarn: übrige Gebäude ringsum. Ergebnis { urteil, F, vorher, nachher }: urteil 'neu' mit neuen
 * Dachflächen F wie in g; 'stimmt', das amtliche Dach trifft die Messwerte; 'unklar', es trifft sie schlecht, eine bessere Form
 * hat sich aber nicht gefunden. vorher, nachher: mittlere Abweichung in Metern. null: zu wenige Messwerte zum Vergleichen.
 */
export function nachmessen(g, punkte, nachbarn = [], sage = null) {
  const t = richtung(g.F), c = Math.cos(t), s = Math.sin(t), N = dachnetz(drehen(g.F, t)); if (!N || N.F.length > 90) return null; const dr = (x, y) => [x * c + y * s, -x * s + y * c], [x0, y0, x1, y1] = kastenVon([N.V]);
  const P = []; for (const [x, y, z] of punkte) { const [a, b] = dr(x, y); if (Number.isFinite(z) && a > x0 - 6 && a < x1 + 6 && b > y0 - 6 && b < y1 + 6) P.push({ x: a, y: b, z }); } if (P.length < 12) return null;
  const D = dachkoerperVon(N), A = nachbarn.map((o) => drehen(o.F, t).map((f) => f[0])), fremd = (x, y) => A.some((L) => L.some((R) => drin([x, y], [R]) || zumRand([x, y], [R]) < 1));
  for (const d of D) { d.E = d.T.map((i) => ({ e: N.F[i].e, R: N.F[i].R.map((R) => R.map((v) => N.V[v])) })); d.nah = P.filter((q) => drin([q.x, q.y], d.ringe)); d.Z = d.nah.filter((q) => zumRand([q.x, q.y], d.ringe) > RAND); d.amt = (q) => { const f = d.E.find((w) => drin([q.x, q.y], w.R)) || d.E[0]; return hoehe(f.e, [q.x, q.y]); }; d.r = d.Z.map((q) => q.z - d.amt(q)); }
  // Bezugshöhe: Wo das amtliche Dach die Form trifft, ist es der übliche Unterschied zu den Messwerten, sonst der Boden daneben
  const eben = boden(P, D.flatMap((d) => d.ringe), fremd), treu = D.filter((d) => d.Z.length > 7 && quantil(d.r, 0.75) - quantil(d.r, 0.25) < 0.45), W = treu.flatMap((d) => d.r); let null0 = W.length ? quantil(W, 0.5) : NaN; if (!Number.isFinite(null0) || (Number.isFinite(eben) && Math.abs(null0 - eben) > 0.8)) null0 = Number.isFinite(eben) ? eben : quantil(D.flatMap((d) => d.r), 0.5); if (!Number.isFinite(null0)) return null;
  let neu = false, vorher = 0, nachher = 0, n = 0, schlecht = 0, alle = 0; for (const d of D) { alle += d.flaeche;
    const Z = d.Z.map((q) => ({ ...q, z: q.z - null0 })); if (Z.length < 7) continue; Z.alle = d.nah.map((q) => ({ ...q, z: q.z - null0 })); const c0 = kosten(Z, d.amt); n += Z.length; vorher += c0; nachher += c0; if (c0 > PASST * Z.length) schlecht += d.flaeche; if (quantil(Z.map((q) => q.z), 0.5) < 1.7) { if (sage) sage('nicht da', d, c0 / Z.length); continue; } // Haus steht (noch) nicht
    const B = c0 < 0.09 * Z.length ? null : bestes(d.ringe, Z); if (sage && B) sage('Vergleich', d, c0 / Z.length, B.roh / Z.length, B);
    if (B && B.roh < 0.42 * Z.length && B.roh < 0.8 * c0 && B.c + Math.max(1.5, 0.04 * Z.length) < c0 + 2 * STRAFE) { d.teile = B.teile; neu = true; nachher += B.roh - c0; continue; }
    // Das amtliche Dach passt im Großen. Fehlen ihm Krüppelwalme? Die machen nur wenige Quadratmeter aus
    const k = d.K[0], W = k && k.enden ? Object.keys(k.enden).filter((e) => k.enden[e] !== 'giebel') : k && k.form !== 'sattel' ? null : []; if (!k || !W || d.guete < 0.85 || c0 > 0.35 * Z.length || !['sattel', 'krueppel', 'walm'].includes(k.form)) continue;
    const f = mitKrueppelwalm({ form: k.form === 'walm' ? 'walm' : 'sattel', dreh: k.dreh || 0, T: k.traufe, t: tan(k.neigung), W, E: () => k.E }, k.r, wandlinien(d.ringe, k.r), Z.alle.filter((q) => inR(k.r, q))); if (!f) continue;
    const K = [{ ...k, E: f.E() }, ...d.K.slice(1)], c1 = kosten(Z, (q) => modell(K, q)); if (sage) sage('Krüppelwalm', d, c0 / Z.length, c1 / Z.length, f); if (c1 > c0 + 0.3) continue; d.teile = [{ ringe: d.ringe, K }]; neu = true; nachher += c1 - c0;
  }
  if (!n) return null; const amtlich = { urteil: schlecht < 0.15 * alle && vorher < PASST * n ? 'stimmt' : 'unklar', F: null, vorher: vorher / n, nachher: vorher / n }; if (!neu) return amtlich;
  const F = D.flatMap((d) => (d.teile ? d.teile.flatMap(({ ringe, K }) => { const z = Math.min(...K.map((k) => Math.min(...ringe[0].map((p) => (inR(k.r, { x: p[0], y: p[1] }, 0.2) ? koerperhoehe(k.E, p) : Infinity))))), tief = Math.max(1.9, (Number.isFinite(z) ? z : 2.8) - 0.4); return dachflaechen(ringe, K, tief).map((f) => f.P.map((R) => R.map((p) => [p[0], p[1], hoehe(f.e, p)]))); }) : d.E.map((w) => w.R.map((R) => R.map((p) => [p[0], p[1], hoehe(w.e, p)])))));
  const M = dachnetz(F); if (!M || M.F.length > 90 || M.V.length > 300) return amtlich; const zurueck = (p, z) => [p[0] * c - p[1] * s, p[0] * s + p[1] * c, z]; return { urteil: 'neu', F: M.F.map((f) => f.R.map((R) => R.map((v) => zurueck(M.V[v], hoehe(f.e, M.V[v]))))), vorher: vorher / n, nachher: nachher / n };
}

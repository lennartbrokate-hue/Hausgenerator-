// hausform.js – aus einem amtlichen 3D-Gebäude (LoD2: Grundriss und Dachflächen) die Angaben für den Baukasten ableiten.
//
// Weg: Hauptrichtung des Grundrisses bestimmen, Dachhöhen auf ein Raster legen, das größte zusammenhängende Rechteck als
// Haupthaus nehmen, Dachform aus den Neigungen lesen, den Rest als Anbauten. Was die Daten nicht enthalten (Fenster,
// Gauben, Dachüberstand, Kniestock), wird nach Erfahrungswerten ergänzt und lässt sich danach ändern. Passt keine Form aus
// dem Baukasten gut genug, gehen Grundriss und Dachflächen unverändert ins Modell (echtDaten).
import { normalize, SEITENFOLGE, NEIGUNG, ANBAUDACH } from '../params.js';
import { bauplan, nebenbau, wert } from '../haus/plan.js';
import { dachAm } from '../haus/nachbarn.js';
import { dachkoerperVon } from '../haus/dacherkennung.js';
import { hoehe, kanten, kantenkarte } from '../haus/dachflaechen.js';
import { drin, kastenVon } from '../haus/vieleck.js';
import { dachnetz } from './dachnetz.js';

const RAD = Math.PI / 180, Z = 0.25; // Rasterweite in m
const klemm = (v, a, b) => Math.min(b, Math.max(a, v)), r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100;

/** Meter je Grad nach Osten und Norden. */
export const meterJeGrad = (lat0) => [111320 * Math.cos(lat0 * RAD), 110574 + 559.8 * (1 - Math.cos(2 * lat0 * RAD))];
/** Gebäude in Meter um einen gemeinsamen Mittelpunkt umrechnen: { P: Dachflächen mit Punkten [x, y, z] }. */
export function inMeter(g, lat0, lon0) {
  const [kx, ky] = meterJeGrad(lat0);
  return { id: g.id, base: g.base, F: g.faces.map((f) => f.map((r) => { const o = []; for (let i = 0; i < r.length; i += 3) o.push([(r[i + 1] - lon0) * kx, (r[i] - lat0) * ky, r[i + 2] - g.base]); return o; })) };
}
/** Hauptrichtung der Wände (Bogenmaß, 0 … 90°), nach Kantenlänge gewichtet. Nur Kanten am Rand des Hauses zählen: Grate laufen schräg dazu. */
export function richtung(F) {
  let s = 0, c = 0, S = 0, C = 0; const innen = (x, y) => F.some((g) => drin([x, y], g));
  for (const f of F) for (const R of f) for (let i = 0; i < R.length; i++) { const a = R[i], b = R[(i + 1) % R.length], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy); if (l < 0.3) continue; const w = 4 * Math.atan2(dy, dx), x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2, nx = (dy / l) * 0.15, ny = (-dx / l) * 0.15; S += Math.sin(w) * l * l; C += Math.cos(w) * l * l; if (innen(x + nx, y + ny) && innen(x - nx, y - ny)) continue; s += Math.sin(w) * l * l; c += Math.cos(w) * l * l; }
  let t = (Math.hypot(s, c) > 1e-6 ? Math.atan2(s, c) : Math.atan2(S, C)) / 4; if (t < 0) t += Math.PI / 2; return t;
}
export const drehen = (F, t) => { const c = Math.cos(t), s = Math.sin(t); return F.map((f) => f.map((R) => R.map(([x, y, z]) => [x * c + y * s, -x * s + y * c, z]))); };

/** Dachhöhen und Neigungen auf ein Raster legen. */
function raster(F) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const f of F) for (const [x, y] of f[0]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const nx = Math.max(1, Math.ceil((x1 - x0) / Z)), ny = Math.max(1, Math.ceil((y1 - y0) / Z)), n = nx * ny, h = new Float32Array(n).fill(-1), gx = new Float32Array(n), gy = new Float32Array(n);
  for (const f of F) {
    const N = [0, 0, 0]; let mx = 0, my = 0, mz = 0; const R = f[0]; for (let i = 0; i < R.length; i++) { const a = R[i], b = R[(i + 1) % R.length]; N[0] += (a[1] - b[1]) * (a[2] + b[2]); N[1] += (a[2] - b[2]) * (a[0] + b[0]); N[2] += (a[0] - b[0]) * (a[1] + b[1]); mx += a[0]; my += a[1]; mz += a[2]; }
    if (Math.abs(N[2]) < 1e-9) continue; mx /= R.length; my /= R.length; mz /= R.length; const a = -N[0] / N[2], b = -N[1] / N[2]; if (Math.hypot(a, b) > 6) continue;
    const ys = R.map((q) => q[1]), j0 = Math.max(0, Math.floor((Math.min(...ys) - y0) / Z)), j1 = Math.min(ny - 1, Math.ceil((Math.max(...ys) - y0) / Z));
    for (let j = j0; j <= j1; j++) { const y = y0 + (j + 0.5) * Z, X = []; for (const Q of f) for (let i = 0; i < Q.length; i++) { const p = Q[i], q = Q[(i + 1) % Q.length]; if ((p[1] > y) !== (q[1] > y)) X.push(p[0] + ((y - p[1]) * (q[0] - p[0])) / (q[1] - p[1])); } X.sort((p, q) => p - q);
      for (let k = 0; k + 1 < X.length; k += 2) for (let i = Math.max(0, Math.ceil((X[k] - x0) / Z - 0.5)); i < nx && x0 + (i + 0.5) * Z < X[k + 1]; i++) { const z = mz + a * (x0 + (i + 0.5) * Z - mx) + b * (y - my), o = j * nx + i; if (z > h[o]) { h[o] = z; gx[o] = a; gy[o] = b; } } }
  }
  return { x0, y0, nx, ny, h, gx, gy };
}

/** Größtes Rechteck, das (fast) ganz Haus ist und keine Höhensprünge enthält. Grenzen: i0, j0, i1, j1 (Zellen). */
function hauptrechteck(R, F) {
  const { nx, ny, h, x0, y0 } = R, S = (fn) => { const A = new Float64Array((nx + 1) * (ny + 1)); for (let j = 0; j < ny; j++) { let z = 0; for (let i = 0; i < nx; i++) { z += fn(i, j); A[(j + 1) * (nx + 1) + i + 1] = A[j * (nx + 1) + i + 1] + z; } } return (a, b, c, d) => A[d * (nx + 1) + c] - A[b * (nx + 1) + c] - A[d * (nx + 1) + a] + A[b * (nx + 1) + a]; };
  const an = (i, j) => (h[j * nx + i] > 0 ? 1 : 0), da = S(an), vol = S((i, j) => Math.max(0, h[j * nx + i])), sprung = S((i, j) => { const z = h[j * nx + i]; if (z <= 0) return 0; let s = 0; if (i + 1 < nx) { const q = h[j * nx + i + 1]; if (q > 0 && Math.abs(q - z) > 0.9) s += Math.abs(q - z); } if (j + 1 < ny) { const q = h[(j + 1) * nx + i]; if (q > 0 && Math.abs(q - z) > 0.9) s += Math.abs(q - z); } return s; });
  // Kandidaten für die Ränder: Lagen der Ecken, zusammengefasst
  const lagen = (k, o, n) => { const v = F.flatMap((f) => f.flatMap((r) => r.map((q) => (q[k] - o) / Z))).sort((a, b) => a - b), out = []; for (const x of v) if (!out.length || x - out[out.length - 1].m > 1.6) out.push({ m: x, s: x, n: 1 }); else { const q = out[out.length - 1]; q.s += x; q.n++; q.m = q.s / q.n; } let L = out.map((q) => ({ x: klemm(Math.round(q.m), 0, n), n: q.n })); if (L.length > 26) { const g = L.slice().sort((a, b) => b.n - a.n)[25].n; L = L.filter((q, i) => q.n >= g || !i || i === L.length - 1).slice(0, 40); } return [...new Set([0, ...L.map((q) => q.x), n])].sort((a, b) => a - b); };
  const X = lagen(0, x0, nx), Y = lagen(1, y0, ny); let best = null;
  for (let a = 0; a < X.length; a++) for (let c = a + 1; c < X.length; c++) for (let b = 0; b < Y.length; b++) for (let d = b + 1; d < Y.length; d++) {
    const w = X[c] - X[a], t = Y[d] - Y[b]; if (w < 12 || t < 12) continue; const n = da(X[a], Y[b], X[c], Y[d]); if (n < 0.93 * w * t) continue;
    const g = vol(X[a], Y[b], X[c], Y[d]) * Z * Z - 5.5 * sprung(X[a], Y[b], X[c], Y[d]) * Z - 12 * (w * t - n) * Z * Z; if (!best || g > best.g) best = { g, r: [X[a], Y[b], X[c], Y[d]] };
  }
  return best ? best.r : [0, 0, nx, ny];
}

/** Dachform, Neigung und Höhen in einem Rechteck des Rasters. */
function dachIn(R, [i0, j0, i1, j1]) {
  const { nx, h, gx, gy } = R, n = { px: 0, mx: 0, py: 0, my: 0, flach: 0, steil: 0, sanft: 0 }, W = []; let da = 0, hoch = 0, hSum = 0; const alle = [];
  for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) { const o = j * nx + i, z = h[o]; if (z <= 0) continue; da++; hSum += z; alle.push(z); hoch = Math.max(hoch, z); const s = Math.hypot(gx[o], gy[o]); if (s < 0.07) { n.flach++; continue; } const w = Math.atan(s) / RAD; W.push(w); if (w > 54) n.steil++; else if (w < 47) n.sanft++; if (Math.abs(gx[o]) > Math.abs(gy[o])) n[gx[o] > 0 ? 'px' : 'mx']++; else n[gy[o] > 0 ? 'py' : 'my']++; }
  alle.sort((a, b) => a - b); W.sort((a, b) => a - b); const q = (L, t) => (L.length ? L[klemm(Math.floor(t * L.length), 0, L.length - 1)] : 0), hang = da - n.flach || 1, lx = (i1 - i0) * Z, ly = (j1 - j0) * Z, fx = (n.px + n.mx) / hang, fy = (n.py + n.my) / hang, first = q(alle, 0.995);
  // Mittlere Höhe am Rand einer Seite (0 = −y, 1 = +x, 2 = +y, 3 = −x)
  const rand = (s) => { const L = []; if (s % 2 === 0) { const j = s ? j1 - 1 : j0; for (let i = i0; i < i1; i++) { const z = h[j * nx + i]; if (z > 0) L.push(z - Math.abs(gy[j * nx + i]) * Z * 0.5 * (s ? (gy[j * nx + i] < 0 ? 1 : -1) : (gy[j * nx + i] > 0 ? 1 : -1))); } } else { const i = s === 1 ? i1 - 1 : i0; for (let j = j0; j < j1; j++) { const z = h[j * nx + i]; if (z > 0) L.push(z - Math.abs(gx[j * nx + i]) * Z * 0.5 * (s === 1 ? (gx[j * nx + i] < 0 ? 1 : -1) : (gx[j * nx + i] > 0 ? 1 : -1))); } } L.sort((a, b) => a - b); return q(L, 0.5); };
  let form, laengsX = lx >= ly, tief = 0, neig = q(W, 0.5), traufe, walm = 0; // walm: Anteil der Walmflächen, 1 = beide Enden ganz abgewalmt
  if (n.flach > 0.72 * da) { form = 'flach'; traufe = q(alle, 0.5); } else {
    const quer = Math.min(fx, fy), lang = Math.max(lx, ly), kurz = Math.min(lx, ly);
    if (n.steil > 0.1 * da && n.sanft > 0.25 * da) { form = 'mansard'; traufe = Math.min(...[0, 1, 2, 3].map(rand)); neig = q(W.filter((w) => w > 54), 0.5); } else if (quer < 0.1) { // Neigung nur in einer Achse
      const [p, m, g] = fy > fx ? [n.py, n.my, 'y'] : [n.px, n.mx, 'x']; laengsX = g === 'y';
      if (Math.min(p, m) < 0.14 * hang) { form = 'pult'; tief = g === 'y' ? (p > m ? 0 : 2) : p > m ? 3 : 1; traufe = rand(tief); } else { form = 'sattel'; traufe = g === 'y' ? (rand(0) + rand(2)) / 2 : (rand(1) + rand(3)) / 2; }
    } else {
      laengsX = fy >= fx; const soll = kurz / (2 * lang), ist = laengsX ? fx : fy; traufe = laengsX ? (rand(0) + rand(2)) / 2 : (rand(1) + rand(3)) / 2;
      walm = ist / soll; if (ist > 0.72 * soll) form = lang / kurz < 1.18 ? 'zelt' : 'walm'; else if (ist > 0.1) form = 'krueppel'; else form = 'sattel';
    }
  }
  // Neigung aus Traufe, First und Breite: So stimmen beide Höhen auch dann, wenn Gauben oder geknickte Flächen den Mittelwert verziehen
  if (['sattel', 'krueppel', 'walm', 'zelt'].includes(form) && first - traufe > 0.4) neig = Math.atan((first - traufe) / ((laengsX ? ly : lx) / 2)) / RAD;
  return { form, walm, laengsX, tief, neig, traufe, first, mittel: hSum / (da || 1), lx, ly, flach: n.flach / (da || 1) };
}

/** Übrige Teile des Grundrisses außerhalb des Hauptrechtecks als eigene Rechtecke. */
function rest(R, H) {
  const { nx, ny, h } = R, frei = new Uint8Array(nx * ny); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (h[j * nx + i] > 0 && !(i >= H[0] && i < H[2] && j >= H[1] && j < H[3])) frei[j * nx + i] = 1;
  const out = [];
  for (let s = 0; s < frei.length; s++) { if (frei[s] !== 1) continue; const st = [s], z = []; frei[s] = 2; while (st.length) { const o = st.pop(); z.push(o); const i = o % nx, j = (o / nx) | 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const p = i + a, q = j + b; if (p >= 0 && q >= 0 && p < nx && q < ny && frei[q * nx + p] === 1) { frei[q * nx + p] = 2; st.push(q * nx + p); } } } if (z.length * Z * Z < 3.5) continue;
    // Bereich mit gutem Füllgrad: Randreihen, die kaum besetzt sind, abschneiden
    let [a, b, c, d] = [nx, ny, 0, 0]; for (const o of z) { const i = o % nx, j = (o / nx) | 0; a = Math.min(a, i); b = Math.min(b, j); c = Math.max(c, i + 1); d = Math.max(d, j + 1); } const drin = new Set(z), sp = (i) => { let k = 0; for (let j = b; j < d; j++) k += drin.has(j * nx + i); return k / (d - b); }, ze = (j) => { let k = 0; for (let i = a; i < c; i++) k += drin.has(j * nx + i); return k / (c - a); };
    while (c - a > 4 && sp(a) < 0.45) a++; while (c - a > 4 && sp(c - 1) < 0.45) c--; while (d - b > 4 && ze(b) < 0.45) b++; while (d - b > 4 && ze(d - 1) < 0.45) d--; if ((c - a) * Z < 1.4 || (d - b) * Z < 1.4) continue; out.push([a, b, c, d]); }
  return out;
}

/**
 * Gebäude auswerten. haupt und dazu in Metern (inMeter), alle um denselben Mittelpunkt. Ergebnis: Rechteck und Dach des
 * Haupthauses, Anbauten, Drehung. Seiten: 0 = −y', 1 = +x', 2 = +y', 3 = −x' im gedrehten Achsenkreuz.
 */
export function auswerten(haupt, dazu = []) {
  const t = richtung(haupt.F), F = drehen(haupt.F, t), R = raster(F), H = hauptrechteck(R, F), dach = dachIn(R, H), ecke = (q, RR) => [RR.x0 + q[0] * Z, RR.y0 + q[1] * Z, RR.x0 + q[2] * Z, RR.y0 + q[3] * Z], h = ecke(H, R), an = [];
  const nimm = (q, RR, eigen) => {
    const b = ecke(q, RR), d = dachIn(RR, q); let best = null;
    [[b[2] > h[0] && b[0] < h[2] && b[1] < h[1] + 1, h[1] - b[1], 0], [b[3] > h[1] && b[1] < h[3] && b[2] > h[2] - 1, b[2] - h[2], 1], [b[2] > h[0] && b[0] < h[2] && b[3] > h[3] - 1, b[3] - h[3], 2], [b[3] > h[1] && b[1] < h[3] && b[0] < h[0] + 1, h[0] - b[0], 3]].forEach(([ok, tief, s]) => { if (ok && tief > 1.2) { const v = s % 2 === 0 ? Math.min(b[2], h[2]) - Math.max(b[0], h[0]) : Math.min(b[3], h[3]) - Math.max(b[1], h[1]), lueck = s === 0 ? h[1] - b[3] : s === 1 ? b[0] - h[2] : s === 2 ? b[1] - h[3] : h[0] - b[2]; if (v > 1 && lueck < 2.5 && (!best || v > best.v)) best = { s, tief, v, lueck: Math.max(0, lueck) }; } });
    if (!best) return; const s = best.s, len = s % 2 === 0 ? h[2] - h[0] : h[3] - h[1], [a, c] = s % 2 === 0 ? [Math.max(b[0], h[0]) - h[0], Math.min(b[2], h[2]) - h[0]] : [Math.max(b[1], h[1]) - h[1], Math.min(b[3], h[3]) - h[1]], m = (a + c) / 2 / len, breit = s % 2 === 0 ? b[2] - b[0] : b[3] - b[1];
    an.push({ s, x: s === 0 || s === 1 ? m : 1 - m, b: Math.min(breit, len), t: best.tief - best.lueck, d, eigen, flaeche: breit * best.tief });
  };
  for (const q of rest(R, H)) nimm(q, R, false);
  for (const g of dazu) { const G = drehen(g.F, t), RR = raster(G), q = hauptrechteck(RR, G); nimm(q, RR, true); }
  return { t, h, dach, an, l: h[2] - h[0], b: h[3] - h[1], R: null };
}

const EBEN = { x: 0, y: 0 };
/** Höhe des Rasens an der Mitte der Vorderseite über der tiefsten Ecke eines Rechtecks l × b am Hang (m). Ab dort zählen die Höhen im Baukasten. */
const rasenhoehe = (l, b, hang) => (Math.abs(hang.x) * l) / 200 + Math.max(0, (-hang.y * b) / 100);
/**
 * Angaben für den Baukasten; vorn = Seite (0…3), die nach vorn zeigt; brand = Seiten (v, r, h, l) mit einem Nachbarhaus Wand an
 * Wand, nachbar: dessen Höhe dort in m; hang: Steigung in % nach rechts und hinten; K: Hauptdach aus hauptkoerper, wenn bekannt.
 */
export function angaben(A, vorn = 0, brand = '', hang = EBEN, { K = null, nachbar = null } = {}) {
  const gerade = vorn % 2 === 0, dach = K ? { ...A.dach, form: K.form, neig: K.neigung, traufe: K.traufe, laengsX: (K.dreh % 2 === 0) === gerade, tief: (K.dreh + vorn) % 4, walm: 1 } : A.dach, l = klemm(r1(gerade ? A.l : A.b), 4, 24), b = klemm(r1(gerade ? A.b : A.l), 4, 24), laengs = dach.laengsX === gerade;
  // Doppelhaushälfte: Der Walm sitzt nur am freien Ende, die Walmfläche ist dann halb so groß wie bei zwei Enden
  const einseitig = (laengs ? ['l', 'r'] : ['v', 'h']).filter((s) => brand.includes(s)).length === 1, form = !K && einseitig && dach.form === 'krueppel' && dach.walm > 0.36 ? 'walm' : dach.form;
  const D = { form, neigung: Math.round(dach.neig), dreh: form === 'pult' ? (dach.tief - vorn + 4) % 4 : laengs ? 0 : 1, ueber: form === 'flach' ? 0.1 : 0.4, deckung: form === 'flach' ? 'glatt' : 'pfannen' };
  // Geschosse: die Aufteilung der Wandhöhe, die am besten zu üblichen Geschosshöhen passt
  // Geht die echte Dachneigung im Baukasten nicht, teilen sich Traufe und First den Fehler
  const tan = (w) => Math.tan((w * Math.PI) / 180), pn = klemm(D.neigung, ...NEIGUNG[form]), spann = (laengs ? b : l) / (form === 'pult' ? 1 : 2), schieb = form === 'flach' || form === 'mansard' ? 0 : ((tan(pn) - tan(dach.neig)) * spann) / 2; D.neigung = pn;
  const tief = rasenhoehe(l, b, hang), he = dach.traufe - schieb - tief, steil = dach.neig >= 32 && !['flach', 'pult'].includes(form), hoch = he - (form === 'flach' ? 0.25 : 0.45) - 0.3, H = { l, b, g: 1, gh: 2.75, sh: 0.3, ks: 0, brand, ...(nachbar ? { nachbar } : {}) }; let gut = Infinity;
  for (let g = 1; g <= 4; g++) for (let ks = 0; ks <= 1.41; ks += 0.1) { const gh = (hoch - ks) / g, c = ((gh - 2.75) / 0.25) ** 2 + ((ks - (steil ? 0.6 : 0.1)) / 0.55) ** 2; if (c < gut) { gut = c; H.g = g; H.gh = Math.round(klemm(gh, 2.3, 4) * 100) / 100; H.ks = Math.round(ks * 100) / 100; } }
  const an = A.an.sort((p, q) => q.flaeche - p.flaeche).slice(0, 4).map((q) => {
    const s = SEITENFOLGE[(q.s - vorn + 4) % 4], gel = (({ v: [q.x - 0.5, 0], h: [0.5 - q.x, 1], r: [0.5, q.x], l: [-0.5, 1 - q.x] })[s]).map((v, i) => (v * (i ? b : l) * (i ? hang.y : hang.x)) / 100), hoch = q.d.traufe - (q.eigen ? 0 : tief + gel[0] + gel[1]), quer = q.d.form === 'sattel' && Math.abs(hoch - he) < 0.9 && !['flach', 'pult'].includes(form) && q.d.laengsX === (q.s % 2 === 1), garage = q.d.first < 3.9 && q.b * q.t < 62 && (q.eigen || q.d.form === 'flach') && q.b * q.t > 10 && Math.min(q.b, q.t) > 2.3;
    return { art: quer ? 'quer' : garage ? 'garage' : 'anbau', seite: s, x: Math.round(q.x * 1000) / 1000, b: r1(q.b), t: r1(q.t), h: r1(klemm(hoch, 2.2, 8)), ...(q.d.form === 'flach' || q.d.neig < 6 ? { dach: 'flach' } : { dach: ANBAUDACH[q.d.form] ? q.d.form : 'walm', neig: Math.round(q.d.neig) }) };
  });
  const achse = (w) => klemm(Math.round(w / 3.2), 1, 7), p = { haus: H, dach: D, anbauten: an, achsen: { v: achse(l), h: achse(l), r: achse(b), l: achse(b) } };
  // Kniestock so wählen, dass die Dachfläche an der Wand so hoch liegt wie beim echten Haus
  for (let i = 0; i < 4; i++) {
    const P = bauplan(normalize({ ...p, seiten: undefined, gauben: [], balkone: [], garten: { hang: EBEN } })), d = P.dach, ist = (P.zT + (d.typ === 'kappe' ? wert(d.aussen, d.b) : d.dick)) / P.k, ab = he - ist; if (Math.abs(ab) < 0.02) break; let ks = H.ks + ab;
    if (ks < 0) { H.gh = klemm(H.gh + ks / H.g, 2.3, 4); ks = 0; } if (ks > 1.4) { H.gh = klemm(H.gh + (ks - 1.4) / H.g, 2.3, 3.4); ks = 1.4; } H.ks = Math.round(ks * 100) / 100; H.gh = Math.round(H.gh * 100) / 100;
  }
  return p;
}

// ---------------------------------------------------------------------------
// Mehrere Gebäude: Garagen, Schuppen und Nachbarhäuser an ihrem echten Platz
// ---------------------------------------------------------------------------
const norm = (w) => { let v = w % 360; if (v > 180) v -= 360; if (v <= -180) v += 360; return v; };
/** Mitte einer Seite (0…3) eines ausgewerteten Gebäudes auf dem Lageplan, raus = Abstand nach außen in m. */
export function seitenmitte(A, s, raus = 0, f = 0.5) {
  const { t, h } = A, m = [[h[0] + (h[2] - h[0]) * f, h[1] - raus], [h[2] + raus, h[1] + (h[3] - h[1]) * f], [h[0] + (h[2] - h[0]) * f, h[3] + raus], [h[0] - raus, h[1] + (h[3] - h[1]) * f]][s], c = Math.cos(t), z = Math.sin(t); return [m[0] * c - m[1] * z, m[0] * z + m[1] * c];
}
/** Richtung der Modellachse x (Grad), wenn die Seite vorn nach vorn zeigt. */
const richtungX = (A, vorn) => A.t / RAD + 90 * vorn;
/** Seite des Gebäudes A, die im Modell des Haupthauses nach vorn zeigt. */
export const gleichVorn = (A, haupt, vorn) => ((Math.round((richtungX(haupt, vorn) - A.t / RAD) / 90) % 4) + 4) % 4;
/** Garage, Schuppen oder Haus? Nach Grundfläche und Höhe. */
export function gebaeudeart(A) { const f = A.l * A.b, hoch = A.dach.first; return f < 70 && hoch < 4.8 ? (f < 11 || Math.min(A.l, A.b) < 2.2 ? 'schuppen' : 'garage') : 'haus'; }

/**
 * Freistehendes Gebäude als Angaben für den Baukasten. A = seine Auswertung, vorn = seine Vorderseite, haupt und hauptVorn:
 * das Haupthaus. an: Seite des Haupthauses (v, r, h, l), an der es Wand an Wand steht, sonst ''. brand: seine eigenen Seiten
 * mit einem Nachbarhaus.
 */
export function nebenAngaben(A, vorn, haupt, hauptVorn, an = '', brand = '', { hang = EBEN, mitteA = null, mitteH = null, echt = null, K = null, nachbar = null } = {}) {
  const w1 = norm(richtungX(A, vorn) - richtungX(haupt, hauptVorn)) * RAD, eigen = { x: hang.x * Math.cos(w1) + hang.y * Math.sin(w1), y: -hang.x * Math.sin(w1) + hang.y * Math.cos(w1) }, q = angaben(A, vorn, brand, eigen, { K, nachbar }), art = gebaeudeart(A), mitte = (X) => { const c = Math.cos(X.t), s = Math.sin(X.t), x = (X.h[0] + X.h[2]) / 2, y = (X.h[1] + X.h[3]) / 2; return [x * c - y * s, x * s + y * c]; };
  const [gx, gy] = mitteA || mitte(A), [hx, hy] = mitteH || mitte(haupt), w0 = richtungX(haupt, hauptVorn), c = Math.cos(w0 * RAD), s = Math.sin(w0 * RAD), dx = gx - hx, dy = gy - hy; let w = norm(richtungX(A, vorn) - w0); const g90 = Math.round(w / 90) * 90; if (Math.abs(w - g90) < 2.5 || an) w = norm(g90);
  const o = { art, an, x: Math.round((dx * c + dy * s) * 100) / 100, y: Math.round((-dx * s + dy * c) * 100) / 100, w: Math.round(w * 10) / 10, brand, ...(nachbar ? { nachbar } : {}), l: r1(vorn % 2 ? A.b : A.l), b: r1(vorn % 2 ? A.l : A.b) };
  if (echt) Object.assign(o, { l: r2(echt.l), b: r2(echt.b), echt: { ...echt.echt, hang: eigen } });
  if (art === 'haus') return { ...o, g: q.haus.g, gh: q.haus.gh, sh: q.haus.sh, ks: q.haus.ks, dach: q.dach, n: q.achsen, tuer: 'v', anbauten: echt ? [] : q.anbauten };
  const d = q.dach, { form } = d; return { ...o, h: r1(klemm((K ? K.traufe : A.dach.traufe) - rasenhoehe(o.l, o.b, eigen) - (form === 'flach' ? 0.25 : 0.1), 1.9, 5)), dach: { ...d, ueber: form === 'flach' ? 0.1 : 0.15, deckung: form === 'flach' ? 'glatt' : d.deckung } };
}

/** Das Hauptdach eines Gebäudes mit echten Dachflächen (E aus echtDaten) als Dachkörper, wenn es sich so gut beschreiben lässt und über dem Haupthaus A liegt. Sonst null. */
export function hauptkoerper(E, A, vorn) {
  const d = E && dachkoerperVon(E.echt, E.echt.nb || [])[0], K = d && d.K[0]; if (!K || d.guete < 0.85) return null; const [l, b] = vorn % 2 ? [A.b, A.l] : [A.l, A.b]; return Math.abs(K.r[2] - K.r[0] - l) < 0.8 && Math.abs(K.r[3] - K.r[1] - b) < 0.8 ? K : null;
}
/** Höhe der Dachflächen F (Punkte [x, y, z]) am Punkt (x, y); 0 daneben. */
export function hoeheAn(F, x, y) {
  let z = 0; for (const f of F) { if (!drin([x, y], f)) continue; const R = f[0], N = [0, 0, 0]; let m = [0, 0, 0]; R.forEach((a, i) => { const q = R[(i + 1) % R.length]; N[0] += (a[1] - q[1]) * (a[2] + q[2]); N[1] += (a[2] - q[2]) * (a[0] + q[0]); N[2] += (a[0] - q[0]) * (a[1] + q[1]); m = m.map((v, k) => v + a[k] / R.length); }); if (Math.abs(N[2]) > 1e-6) z = Math.max(z, m[2] - (N[0] * (x - m[0]) + N[1] * (y - m[1])) / N[2]); } return z;
}

/**
 * Haustüren dorthin setzen, wo auf der Vorderseite wirklich Platz ist; hat sie nirgends Platz (Garage über die ganze Breite,
 * Dach bis auf den Boden), kommt sie an die nächste Seite. p: geprüfte Angaben, nur die Häuser bekommen eine Tür.
 */
export function mitHaustuer(p) {
  const q = JSON.parse(JSON.stringify(p)), setze = (S, baue) => {
    for (const [s, x] of [['v', 0.5], ['r', 0.15], ['l', 0.85], ['h', 0.5]]) {
      for (const t of SEITENFOLGE) S[t].tuer = t === s ? x : null;
      for (let i = 0; i < 2; i++) { const P = baue(), o = P.auto(s).find((t) => t.a === 'tuer'); if (!o) break; S[s].tuer = o.x; if (P.waende.some((w) => w.haupt && w.seite === s && w.oeffnungen.some((t) => t.a === 'tuer'))) return; } // am Hang zählt die Höhe vor der Tür, deshalb an der neuen Stelle noch einmal
    } for (const t of SEITENFOLGE) S[t].tuer = t === 'v' ? 0.5 : null;
  }, f = q.fassung, leer = { ...q, neben: [], fassung: undefined, gauben: [], dachfenster: [], balkone: [] };
  setze(q.seiten, () => bauplan({ ...leer, seiten: q.seiten })); if (f) setze(f.seiten, () => bauplan({ ...leer, haus: f.haus, dach: f.dach, anbauten: f.anbauten, seiten: f.seiten }));
  if (q.neben.some((n) => n.art === 'haus')) { const { k } = bauplan(q); q.neben.forEach((n, i) => { if (n.art === 'haus') setze(n.seiten, () => nebenbau(q, n, k, i, '')); }); } return normalize(q);
}

// ---------------------------------------------------------------------------
// Grundriss und Dachflächen unverändert übernehmen
// ---------------------------------------------------------------------------
const GROESSTES = 45; // längste Seite eines Hauses, das noch als Ganzes übernommen wird (m)
/**
 * Netz des Gebäudes g in der Lage des Modells: vorn zeigt nach −y, die Mitte des umgebenden Rechtecks ist 0. andere: die
 * übrigen Gebäude ringsum; wo eines Wand an Wand steht, merkt sich nb die Strecke und seine Höhe an beiden Enden. Ergebnis { echt, l, b, mitte }
 * mit der Mitte auf dem Lageplan, oder null, wenn die Daten nicht zusammenpassen.
 */
export function echtDaten(g, t, vorn, andere = []) {
  const w = t + (vorn * Math.PI) / 2, N = dachnetz(drehen(g.F, w)); if (!N || N.F.length > 90 || N.V.length > 300) return null;
  const [x0, y0, x1, y1] = kastenVon([N.V]), l = x1 - x0, b = y1 - y0, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; if (Math.max(l, b) > GROESSTES || Math.min(l, b) < 1.8 || !N.F.some((f) => f.R[0].some((i) => hoehe(f.e, N.V[i]) > 1.7))) return null;
  const nah = andere.map((o) => ({ F: drehen(o.F, w), dz: (o.base || 0) - (g.base || 0) })).filter((o) => o.F.some((f) => f[0].some(([x, y]) => x > x0 - 2 && x < x1 + 2 && y > y0 - 2 && y < y1 + 2))).map((o) => ({ ...o, E: o.F.map((f) => { const R = f[0], M = [0, 0, 0]; let m = [0, 0, 0]; R.forEach((a, i) => { const q = R[(i + 1) % R.length]; M[0] += (a[1] - q[1]) * (a[2] + q[2]); M[1] += (a[2] - q[2]) * (a[0] + q[0]); M[2] += (a[0] - q[0]) * (a[1] + q[1]); m = m.map((v, k) => v + a[k] / R.length); }); return [M, m]; }) }));
  const hoch = (x, y) => { let z = 0; for (const o of nah) o.F.forEach((f, i) => { if (!drin([x, y], f)) return; const [M, m] = o.E[i]; if (Math.abs(M[2]) < 1e-6) return; z = Math.max(z, m[2] - (M[0] * (x - m[0]) + M[1] * (y - m[1])) / M[2] + o.dz); }); return z; }, nb = [];
  if (nah.length) {
    const { gegen } = kantenkarte(N); for (const f of N.F) for (const [a, c] of kanten(f)) {
      if (gegen(a, c) != null) continue; const A = N.V[a], B = N.V[c], L = Math.hypot(B[0] - A[0], B[1] - A[1]), u = [(B[0] - A[0]) / L, (B[1] - A[1]) / L], n = Math.max(2, Math.round(L / 0.5)), d = L / n, H = Array.from({ length: n }, (_, i) => hoch(A[0] + u[0] * (i + 0.5) * d + u[1] * 0.35, A[1] + u[1] * (i + 0.5) * d - u[0] * 0.35));
      for (let i = 0; i < n; i++) { // Strecken, auf denen die Höhe des Nachbarn geradlinig verläuft
        if (H[i] <= 1.8) continue; let j = i; while (j + 1 < n && H[j + 1] > 1.8 && H.slice(i, j + 2).every((h, q) => Math.abs(h - H[i] - ((H[j + 1] - H[i]) * q) / (j + 1 - i)) < 0.3)) j++; const st = j > i ? (H[j] - H[i]) / (j - i) / 2 : 0, von = i * d, bis = (j + 1) * d;
        if (bis - von > 0.3) nb.push([A[0] + u[0] * von - cx, A[1] + u[1] * von - cy, A[0] + u[0] * bis - cx, A[1] + u[1] * bis - cy, H[i] - st, H[j] + st].map(r2)); i = j;
      }
    }
  }
  const r3 = (v) => Math.round(v * 1e3) / 1e3, r5 = (v) => Math.round(v * 1e5) / 1e5, c = Math.cos(w), s = Math.sin(w);
  return { l, b, mitte: [cx * c - cy * s, cx * s + cy * c], echt: { V: N.V.map(([x, y]) => [r3(x - cx), r3(y - cy)]), F: N.F.map((f) => ({ R: f.R, e: [r5(f.e[0]), r5(f.e[1]), r3(f.e[2] + f.e[0] * cx + f.e[1] * cy)] })), ...(nb.length ? { nb } : {}) } };
}

/** Höhe einer Dachkappe aus dem Baukasten über ihrer Traufe, (x, y) in ihrer eigenen Lage. */
function kappenhoehe(d, x, y) {
  let z = wert(d.aussen, Math.abs(y)); for (const i of [0, 1]) { const r = i ? x : -x; if (d.ende[i] === 'walm') z = Math.min(z, wert(d.xaussen, r)); else if (d.ende[i] === 'krueppel') z = Math.min(z, d.kw[i].z + (d.a + d.kw[i].og - r) * d.kw[i].t); } return z;
}
/** Höhe des Baukastenhauses P (Millimeter) über einem Punkt; −1 außerhalb. */
function baukastenhoehe(P, x, y) {
  const d = P.dach; let z = -1;
  if (Math.abs(x) <= P.L / 2 && Math.abs(y) <= P.B / 2) { const [cx, cy] = [[x, y], [y, -x], [-x, -y], [-y, x]][d.dreh % 4]; z = P.zT + (d.typ === 'platte' ? (cy + d.b) * d.t + d.dick / Math.cos(d.p * RAD) : kappenhoehe(d, cx, cy)); }
  for (const A of P.anbauten) { const r = A.r, u = (x - r.o[0]) * r.u[0] + (y - r.o[1]) * r.u[1], w = (x - r.o[0]) * r.n[0] + (y - r.o[1]) * r.n[1]; if (u < A.u0 || u > A.u1 || w > A.tief) continue; const q = u - (A.u0 + A.u1) / 2; if (A.form === 'quer') { if (w > -40) z = Math.max(z, w > 0 || z > 0 ? A.z + wert(A.d.aussen, Math.abs(q)) : z); continue; } if (w < 0) continue; z = Math.max(z, A.z + (A.form === 'flach' ? 3 : A.form === 'pult' ? (A.tief - w) * A.d.t + 3 : kappenhoehe(A.d, w - A.tief / 2, q))); } return z;
}
/** Dasselbe für Garagen und Schuppen: n = Angaben aus nebenAngaben. */
export function abweichungKlein(n, A, vorn, E) {
  const { l, b, h, dach } = n, haus = { l, b, g: 1, gh: h, sh: 0, ks: 0 }, w = A.t + (vorn * Math.PI) / 2, c = Math.cos(w), s = Math.sin(w), welt = seitenmitte(A, 0, -(A.h[3] - A.h[1]) / 2), dx = E.mitte[0] - welt[0], dy = E.mitte[1] - welt[1], ox = dx * c + dy * s, oy = -dx * s + dy * c;
  return anteil(E, (x, y) => { const z = dachAm({ haus, dach }, x + ox, y + oy); return z < 0 ? -1 : z + (dach.form === 'flach' ? 0.25 : 0.1); }, 0.2);
}
/** Anteil der Fläche, auf dem die Höhen modell(x, y) mehr als 0,45 m neben den echten Dachflächen liegen (Raster mit der Weite s). 1, wenn eine ganze Dachfläche ab 1,2 m² fehlt, etwa ein Krüppelwalm. */
function anteil(E, modell, s) {
  const { V, F } = E.echt, R = F.map((f) => f.R.map((r) => r.map((i) => V[i]))), je = F.map(() => [0, 0]); let alle = 0, falsch = 0;
  for (let x = -E.l / 2 - 1 + s / 2; x < E.l / 2 + 1; x += s) for (let y = -E.b / 2 - 1 + s / 2; y < E.b / 2 + 1; y += s) { let z = -1, nr = -1; R.forEach((r, i) => { if (!drin([x, y], r)) return; const h = hoehe(F[i].e, [x, y]); if (h > z) { z = h; nr = i; } }); const q = modell(x, y); if (z <= 0 && q <= 0) continue; const f = (z <= 0) !== (q <= 0) || Math.abs(z - q) > 0.45; alle++; if (f) falsch++; if (nr >= 0) { je[nr][0]++; if (f) je[nr][1]++; } }
  return !alle || je.some(([n, f]) => n * s * s >= 1.2 && f > 0.5 * n) ? 1 : falsch / alle;
}
/** Anteil der Grundfläche, auf dem das Haus aus dem Baukasten (Angaben p) von den echten Dachflächen mehr als 0,45 m abweicht. */
export function abweichung(p, A, vorn, E) {
  const P = bauplan(normalize({ ...p, seiten: undefined, gauben: [], balkone: [], dachfenster: [], neben: [], garten: { hang: EBEN } })), { k } = P, w = A.t + (vorn * Math.PI) / 2, c = Math.cos(w), s = Math.sin(w), welt = seitenmitte(A, 0, -(A.h[3] - A.h[1]) / 2), dx = E.mitte[0] - welt[0], dy = E.mitte[1] - welt[1], ox = dx * c + dy * s, oy = -dx * s + dy * c; return anteil(E, (x, y) => baukastenhoehe(P, (x + ox) * k, (y + oy) * k) / k, Math.max(0.3, Math.max(E.l, E.b) / 60));
}

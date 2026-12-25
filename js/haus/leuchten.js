// leuchten.js – wie hell leuchtet die Wand an welcher Stelle? Aus den Flächen des Reliefs wird die Wanddicke gerastert,
// daraus mit dem Lichtdurchgang (Beer-Lambert, Werte aus dem Lithophanie-Generator) das Bild für die Vorschau.
// Die Helligkeit ist ein Richtwert für die Anzeige, keine Messung.
import { DRUCK as D } from '../params.js';
import { wert, ort } from './plan.js';
import { hellBei } from './echtplan.js';

const ABS = [1.30, 1.52, 1.80], WARM = [1.0, 0.60, 0.27]; // Absorption je mm und Lichtfarbe (R, G, B)
const W0 = D.wand + 0.3, REICH = 62; // Abklinglänge im weißen Innenraum (mm)
const SRGB = (() => { const t = new Uint8Array(4096); for (let i = 0; i < 4096; i++) { const v = i / 4095, s = v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055; t[i] = Math.max(0, Math.min(255, Math.round(s * 255))); } return t; })();

/** Fläche (Polygone, gerade-ungerade) mit dem Wert dv auf das Raster addieren; Zeile 0 = Unterkante. */
export function rastern(bild, w, h, x0, y0, px, polygone, dv) {
  const kanten = [];
  for (const P of polygone) for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length]; let ax = (a[0] - x0) * px, ay = (a[1] - y0) * px, bx = (b[0] - x0) * px, by = (b[1] - y0) * px;
    if (ay === by) continue; if (ay > by) [ax, ay, bx, by] = [bx, by, ax, ay];
    if (by <= 0 || ay >= h) continue; kanten.push([ay, by, ax, (bx - ax) / (by - ay)]);
  }
  if (!kanten.length) return;
  kanten.sort((p, q) => p[0] - q[0]);
  const SUB = 2, v = dv / SUB; let i0 = 0, aktiv = [];
  for (let j = 0; j < h * SUB; j++) {
    const y = (j + 0.5) / SUB;
    while (i0 < kanten.length && kanten[i0][0] <= y) aktiv.push(kanten[i0++]);
    aktiv = aktiv.filter((k) => k[1] > y); if (!aktiv.length) { if (i0 >= kanten.length) break; continue; }
    const xs = aktiv.map((k) => k[2] + (y - k[0]) * k[3]).sort((p, q) => p - q), z = ((j / SUB) | 0) * w;
    for (let s = 0; s + 1 < xs.length; s += 2) {
      const a = Math.max(0, xs[s]), b = Math.min(w, xs[s + 1]); if (b <= a) continue;
      const ia = Math.floor(a), ib = Math.min(w - 1, Math.floor(b));
      if (ia === ib) { bild[z + ia] += v * (b - a); continue; }
      bild[z + ia] += v * (ia + 1 - a); for (let i = ia + 1; i < ib; i++) bild[z + i] += v; bild[z + ib] += v * (b - ib);
    }
  }
}

/** Lichtstärke im Raum an einer Stelle der Hauswand (0…1), ohne die Wand selbst. */
function lichtfeld(P) {
  if (P.dunkel) return () => 0; // Nebengebäude ohne Teelicht
  const L = (P.teelichter.length ? P.teelichter : [[0, 0]]).map(([x, y]) => [x, y, P.boden + D.rasen + 20]);
  return (x, y, z) => { let e = 0; for (const l of L) { const q = (x - l[0]) ** 2 + (y - l[1]) ** 2 + (z - l[2]) ** 2; e = Math.max(e, (REICH * REICH) / (q + REICH * REICH)); } return 0.1 + 0.98 * e; };
}
/** Wie viel Tageslicht wirft die Stelle zurück? Dünne Scheiben lassen einen Teil nach innen durch (Alphakanal, 0…255). anteil: 0 = Scheibe, 1 = Wand. */
const tag = (anteil) => Math.round(255 * (0.58 + 0.42 * Math.min(1, Math.max(0, anteil))));
const weich = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

/** Leuchtbild einer Wand: { data (RGBA), w, h, x0, y0, px, mittel }. */
export function leuchtbild(P, flaeche, px = 4) {
  const { w, f } = flaeche, zs = [...w.umriss, ...(w.zusatz || []).flat()].map((q) => q[1]), y0 = Math.min(...zs), y1 = Math.max(...zs), W = Math.max(4, Math.ceil(w.len * px)), H = Math.max(4, Math.ceil((y1 - y0) * px)), T = new Float32Array(W * H).fill(D.wand);
  for (const S of f.A) rastern(T, W, H, 0, y0, px, S.toPolygons(), -D.stufe);
  for (const S of f.E) rastern(T, W, H, 0, y0, px, S.toPolygons(), D.stufe);
  const aussen = T.slice(); for (const S of f.I) rastern(T, W, H, 0, y0, px, S.toPolygons(), -D.stufe); // Vorhänge und Figuren liegen innen: bei Tag nicht zu sehen
  const feld = lichtfeld(P), data = new Uint8Array(W * H * 4), d = P.dach, hell = w.echt ? Array.from({ length: W }, (_, i) => hellBei(P, w, Math.min(w.len - W0, Math.max(W0, (i + 0.5) / px)))) : null, ci = w.haupt && !w.echt ? P.eigen(w.id) : -1, giebel = w.haupt && d.typ === 'kappe' && (ci === 1 || ci === 3) && ['ueber', 'buendig', 'krueppel', 'glatt'].includes(d.ende[ci === 1 ? 1 : 0]);
  const zw = P.gauben.filter((g) => g.art === 'zwerch' && g.seite === w.id && w.haupt); let summe = 0, unten = 0, nu = 0;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const u = (i + 0.5) / px, z = y0 + (j + 0.5) / px, q = ort(w.r, u, -D.wand - 1), idx = j * W + i; let e = feld(q[0], q[1], z);
    if (hell) e *= Math.max(weich((hell[i] - z + 0.4) / 1.6), 0); else
    if (w.haupt && z > P.zT - 0.5) { // im Dach nur, wo der Lichtraum bis an die Wand reicht
      const h = z - P.zT; let frei = d.typ === 'platte' ? 1 : 0;
      if (giebel) frei = weich((wert(d.licht, Math.abs(u - w.len / 2)) - h + 0.4) / 1.6);
      for (const g of zw) frei = Math.max(frei, weich((wert(g.d.licht, Math.abs(u - g.u)) - h + 0.4) / 1.6));
      e *= Math.max(frei, h < 0.5 ? 0.6 : 0);
    } else if (w.anbau && w.anbau.art === 'quer') { const A = w.anbau, h = z - P.zT; if (h > -0.5) e *= w.lage === 'a' ? Math.max(weich((wert(A.d.licht, Math.abs(u - w.len / 2)) - h + 0.4) / 1.6), h < 0.5 ? 0.6 : 0) : h < 0.5 ? 0.6 : 0; } else if (w.anbau) { const A = w.anbau; e = (0.2 + e * 0.72) * weich((A.z + (A.form === 'pult' ? A.tief * Math.tan((A.neig * Math.PI) / 180) : w.lage === 'a' && ['sattel', 'krueppel'].includes(A.form) ? 40 : 0) - z + 1) / 2); if (['sattel', 'krueppel'].includes(A.form) && w.lage === 'a' && z > A.z) e *= weich((wert(A.d.licht, Math.abs(u - w.len / 2)) - (z - A.z) + 0.4) / 1.6); }
    const dt = Math.max(0, T[idx] - D.scheibe); let s = 0;
    for (let c = 0; c < 3; c++) { const v = 1 - Math.exp(-2.4 * e * WARM[c] * Math.exp(-ABS[c] * dt)); s += v; data[idx * 4 + c] = SRGB[Math.min(4095, (v * 4095) | 0)]; }
    data[idx * 4 + 3] = tag(1 - (D.wand - aussen[idx]) / 0.8); summe += s; if (z < 34) { unten += s; nu++; }
  }
  return { data, w: W, h: H, x0: 0, y0, px, mittel: nu ? unten / nu / 3 : summe / (W * H * 3) };
}

/** Bild einer Wand im Modellbau: Fugen von Klinker und Brettern als feine dunkle Linien. Im Netz der Vorschau fehlen sie, weil es sonst zu groß würde. */
export function wandbild({ w, f }) {
  const zs = [...w.umriss, ...(w.zusatz || []).flat()].map((q) => q[1]), y0 = Math.min(...zs), y1 = Math.max(...zs), leer = !f.fugen || f.fugen.isEmpty(), px = leer ? 0.25 : Math.min(6, 2400 / Math.max(w.len, y1 - y0)), W = Math.max(2, Math.ceil(w.len * px)), H = Math.max(2, Math.ceil((y1 - y0) * px)), data = new Uint8Array(W * H * 4).fill(255);
  if (!leer) { const T = new Float32Array(W * H); rastern(T, W, H, 0, y0, px, f.fugen.toPolygons(), 1); for (let i = 0; i < W * H; i++) { const v = 255 * (1 - 0.42 * Math.min(1, Math.max(0, T[i]))); data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = v; } }
  return { data, w: W, h: H, x0: 0, y0, px };
}

/** Leuchtbild einer Gaubenfront (liegende Scheibe). */
export function frontbild(P, teil, px = 5) {
  const g = teil.front, b = g.F.bounds(), x0 = b.min[0], yy0 = b.min[1], W = Math.ceil((b.max[0] - x0) * px), H = Math.ceil((b.max[1] - yy0) * px), T = new Float32Array(W * H).fill(g.dick), data = new Uint8Array(W * H * 4);
  if (g.S) rastern(T, W, H, x0, yy0, px, g.S.toPolygons(), -0.4); rastern(T, W, H, x0, yy0, px, g.Q.toPolygons(), -(g.tief ?? g.dick - 0.8 - 0.4));
  const O = teil.lage, feld = lichtfeld(P), e = feld(O[12], O[13], O[14] + H / px / 2) * 0.9;
  for (let i = 0; i < W * H; i++) { const x = (i % W) / W, rand = Math.min(1, Math.min(x, 1 - x) * W / px / 1.2); for (let c = 0; c < 3; c++) { const v = 1 - Math.exp(-2.4 * e * (0.35 + 0.65 * rand) * WARM[c] * Math.exp(-ABS[c] * Math.max(0, T[i] - D.scheibe))); data[i * 4 + c] = SRGB[Math.min(4095, (v * 4095) | 0)]; } data[i * 4 + 3] = tag((T[i] - D.scheibe) / 1.0); }
  return { data, w: W, h: H, x0, y0: yy0 - g.z0, px };
}

/**
 * Netz des Hauses nach Wänden aufteilen. netz in Hauslage; je Wand Punkte und Bildkoordinaten, der Rest bleibt dunkel.
 */
export function teileNachWand(netz, flaechen, bilder) {
  const { positions: p, indices: I } = netz, n = I.length / 3, out = flaechen.map(() => ({ pos: [], uv: [] })), rest = [];
  const F = flaechen.map(({ w }, i) => ({ o: w.r.o, u: w.r.u, n: w.r.n, len: w.len, b: bilder[i] }));
  for (let t = 0; t < n; t++) {
    const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3, V = [a, b, c];
    const e1 = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]], e2 = [p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]];
    const N = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], l = Math.hypot(...N) || 1;
    let best = -1, gut = -0.2;
    F.forEach((f, i) => {
      const nn = (N[0] * f.n[0] + N[1] * f.n[1]) / l; if (nn < gut) return;
      for (const v of V) { const x = p[v] - f.o[0], y = p[v + 1] - f.o[1], ww = x * f.n[0] + y * f.n[1], uu = x * f.u[0] + y * f.u[1]; if (ww < -0.95 || ww > 0.95 || uu < -0.6 || uu > f.len + 0.6 || p[v + 2] > f.b.y0 + f.b.h / f.b.px + 8) return; }
      best = i; gut = Math.max(nn, gut + 1e-6);
    });
    if (best < 0) { rest.push(I[t * 3], I[t * 3 + 1], I[t * 3 + 2]); continue; }
    const f = F[best], o = out[best];
    for (const v of V) { const uu = (p[v] - f.o[0]) * f.u[0] + (p[v + 1] - f.o[1]) * f.u[1]; o.pos.push(p[v], p[v + 1], p[v + 2]); o.uv.push((uu * f.b.px) / f.b.w, ((p[v + 2] - f.b.y0) * f.b.px) / f.b.h); }
  }
  return { waende: out.map((o) => ({ positions: new Float32Array(o.pos), uv: new Float32Array(o.uv) })), rest: new Uint32Array(rest) };
}

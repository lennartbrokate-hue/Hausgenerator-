// plan.js – aus den Angaben (Meter) wird der Bauplan des Modells (Millimeter): Maßstab, Wände, Dach, Fenster, Gauben,
// Anbauten. Reine Zahlen ohne Geometriekern, damit auch Oberfläche und Tests den Plan lesen können.
//
// Lage: Vorn ist −y, rechts +x, oben +z; z = 0 ist die Rasenkante. Jede Wand hat ein eigenes Achsenkreuz:
// u läuft von außen gesehen von links nach rechts, v nach oben (= z), w nach außen.
import { DRUCK as D, SEITENFOLGE, OEFFNUNGEN, SEITEN, GAUBEN, ANBAUTEN, ANBAUNEIGUNG, NEBEN } from '../params.js';
import { fensterart } from './fenstermasse.js';
import { stelle, angelehnt, MAX_PLATTE, dachrand as dachueberstand } from './grundstueck.js';
import { kontakt, mitNachbarhoehen } from './nachbarn.js';
import { feld, zuNah, lage, punkt, zurueck } from './lage.js';
import { gelaende, hangEbene, hangGedreht, tiefe, vorDerWand, fussboden, kellerdecke, amHang, terrasseGeht, kellerfenster, nebenStufen, einstand } from './hang.js';
import { rohbauEcht, traufeEcht, aufbautenEcht, oeffnungenEcht, lichtEcht, kaminEcht, wandBei, platzFuerLicht, netzInMm, aussenwaende, hausTiefe, dachrand } from './echtplan.js';

const RAD = Math.PI / 180, W0 = D.wand;
export const HANG = 40; // flachste Neigung (Grad), unter der Decken im Dach ohne Stützen frei gedruckt werden
const klemm = (v, lo, hi) => Math.min(Math.max(v, lo), Math.max(lo, hi));

/** Achsenkreuze der vier Seiten eines Rechtecks. */
export function rahmen(x0, y0, x1, y1) {
  return {
    v: { o: [x0, y0], u: [1, 0], n: [0, -1], len: x1 - x0 }, r: { o: [x1, y0], u: [0, 1], n: [1, 0], len: y1 - y0 },
    h: { o: [x1, y1], u: [-1, 0], n: [0, 1], len: x1 - x0 }, l: { o: [x0, y1], u: [0, -1], n: [-1, 0], len: y1 - y0 },
  };
}
export const ort = (r, u, w = 0) => [r.o[0] + r.u[0] * u + r.n[0] * w, r.o[1] + r.u[1] * u + r.n[1] * w];

// ---------------------------------------------------------------------------
// Geraden z = z0 − (r − r0) · t; die Dachhaut und der Lichtraum sind untere Einhüllende solcher Geraden
// ---------------------------------------------------------------------------
export const wert = (linien, r) => Math.min(...linien.map((g) => g.z0 - (r - g.r0) * g.t));
/** Untere Einhüllende auf [r0, r1] als Punkte [r, z], r aufsteigend. */
export function einhuellende(linien, r0, r1) {
  const R = [r0, r1];
  for (let i = 0; i < linien.length; i++) for (let j = i + 1; j < linien.length; j++) {
    const a = linien[i], b = linien[j];
    if (Math.abs(a.t - b.t) < 1e-9) continue;
    const r = (a.z0 + a.r0 * a.t - b.z0 - b.r0 * b.t) / (a.t - b.t);
    if (r > r0 + 1e-6 && r < r1 - 1e-6) R.push(r);
  }
  return R.sort((p, q) => p - q).map((r) => [r, wert(linien, r)]).filter((p, i, a) => i === 0 || p[0] - a[i - 1][0] > 1e-6);
}

// ---------------------------------------------------------------------------
// Dach: Querschnitt über dem Traufrand (z = 0 ist die Oberkante der Traufwand, r der Abstand von der Mitte)
// ---------------------------------------------------------------------------
/**
 * Dach mit First längs x über dem Rechteck 2a × 2b. enden: je Ende (links, rechts) 'giebel', 'walm', 'krueppel' oder 'wand'.
 * Liefert Querschnitte für außen (aussen), Unterseite der Dachhaut (unten) und Lichtraum (licht).
 * brand: Enden, an denen ein Nachbarhaus Wand an Wand steht. Eine Zahl ist die Höhe seines Dachs über der Traufe: Ein Walm
 * beginnt dort erst darüber. true oder zu hoch: Der Giebel bleibt gerade.
 */
export function dachplan({ form, neigung, a, b, ueber, enden, deckung, k, brand = [false, false] }) {
  if (brand.some(Boolean) && form === 'zelt') form = 'walm';
  if (form === 'flach' || form === 'pult') {
    const p = form === 'flach' ? 0 : neigung, t = Math.tan(p * RAD), dick = 3.0;
    return { typ: 'platte', form, p, t, a, b, o: ueber, dick, hoch: 2 * b * t, hf: 2 * (b + ueber) * t + dick / Math.cos(p * RAD), deckung };
  }
  const H = deckung === 'reet' ? D.dachhaut + 0.8 : D.dachhaut, q = Math.tan(HANG * RAD);
  let p = neigung, o = ueber;
  if (form === 'zelt') p = neigung;
  const t = Math.tan(p * RAD);
  const ende = (enden || (form === 'walm' || form === 'zelt' || form === 'mansard' ? ['walm', 'walm'] : form === 'krueppel' ? ['krueppel', 'krueppel'] : ['giebel', 'giebel'])).map((e, i) => (!brand[i] ? e : typeof brand[i] === 'number' && (e === 'walm' || e === 'krueppel') && form !== 'mansard' && p >= 22 ? 'krueppel' : 'giebel'));
  // Traufkante so hoch, dass die Nut für die Feder der Hauswand in das Dach passt
  const c0 = Math.min(3.2, Math.max(deckung === 'reet' ? 2.4 : D.traufkante, D.federHoehe + 0.3 + 1.2 - (o + 0.7) * t));
  const linie = (r0, z0, tt) => ({ r0, z0, t: tt });
  // Linie unter der Dachhaut; flacher als HANG wird sie durch eine steilere vom höchsten Punkt aus ersetzt
  const tiefer = (g) => ({ ...g, z0: g.z0 - H * Math.hypot(1, g.t) });
  const steiler = (g, rOben) => { const u = tiefer(g); return u.t >= q - 1e-9 ? u : linie(rOben, u.z0 - (rOben - u.r0) * u.t, q); };
  let ya, xa = null, hf, fx = a, y2 = null;
  if (form === 'mansard') {
    const h1 = Math.min(2.35 * k, 0.75 * (b + o) * t), r1 = b + o - h1 / t, t2 = Math.tan(28 * RAD);
    ya = [linie(b + o, c0, t), linie(r1, c0 + h1, t2)]; hf = c0 + h1 + r1 * t2; y2 = { r: r1, z: c0 + h1 };
    if (ende.includes('walm')) { xa = [linie(a + o, c0, t), linie(a + o - h1 / t, c0 + h1, t2)]; fx = a - b; }
  } else {
    hf = c0 + (Math.min(form === 'zelt' ? a : Infinity, b) + o) * t;
    // Über dem Nachbarn lohnt sich ein Walm nur, wenn er tief genug beginnt und oben noch ein Stück First bleibt
    ende.forEach((e, i) => { if (e !== 'krueppel' || typeof brand[i] !== 'number') return; const z = Math.max(brand[i] + 1.2, hf - 18 * t), first = a - (hf - z) / t + (ende[1 - i] === 'walm' ? a - b : a - (ende[1 - i] === 'krueppel' ? 0.38 * b : 0)); if (z > c0 + 0.85 * (hf - c0) || first < 2) ende[i] = 'giebel'; });
    ya = [linie(b + o, c0, (hf - c0) / (b + o))];
    if (form === 'zelt') { xa = [linie(a + o, c0, (hf - c0) / (a + o))]; fx = 0; }
    else if (ende.includes('walm')) { xa = [linie(a + o, c0, t)]; fx = a - b; }
  }
  const einseitig = brand.some(Boolean) || (ende.includes('wand') && ende.some((e) => e === 'walm' || e === 'krueppel')); // Walm nur an einem Ende: Er darf über die Mitte reichen
  const D0 = { typ: 'kappe', form, p, t, a, b, o, c0, hf, H, deckung, enden: ende, schief: einseitig, fx: einseitig ? fx : Math.max(0, fx), knick: y2, aussen: ya, unten: ya.map(tiefer), licht: ya.map((g, i) => steiler(g, i === ya.length - 1 ? 0 : 0)) };
  if (form === 'mansard') D0.licht = [tiefer(ya[0]), steiler(ya[1], 0)];
  if (xa) { D0.xaussen = xa; D0.xlicht = form === 'mansard' ? [tiefer(xa[0]), steiler(xa[1], D0.fx)] : xa.map((g) => steiler(g, D0.fx)); }
  // Überstand am Giebel nur bei steilen Dächern, flacher hinge er beim Drucken in der Luft. 'glatt': Das Dach geht über der Wand bis
  // an ihre Außenseite durch, so auch am Nachbarhaus. Erst unter 22° steht die Giebelwand bündig bis über die Ziegel
  const steil = p >= D.giebelAb;
  if (brand.some(Boolean) && xa) D0.deckel = p >= 22 ? wert(xa.map(tiefer), W0 - a) - 0.1 : wert(xa, -a) + 0.6; // schmales Haus: Der Walm erreicht die gemeinsame Wand vor dem First
  D0.ende = ende.map((e, i) => (e === 'giebel' ? (steil && o > 0.4 && !brand[i] ? 'ueber' : p >= 22 ? 'glatt' : 'buendig') : e === 'krueppel' && p < 22 ? 'buendig' : e));
  D0.og = steil ? Math.max(1.2, o) : 0;
  // Krüppelwalm: oberes Drittel des Giebels abgewalmt; seine Unterkante steigt unter 45° nach außen
  // und höchstens so breit, dass die Düse die Strecke über der Giebelwand frei überbrücken kann (36 mm)
  // Über einem niedrigeren Nachbarhaus beginnt er so tief wie möglich und steht nicht über
  D0.kw = D0.ende.map((e, i) => { if (e !== 'krueppel') return null; const nb = typeof brand[i] === 'number', og = nb ? 0 : D0.og, z = Math.max(c0 + (hf - c0) * (form === 'krueppel' ? 0.62 : 0.1), hf - 18 * t, nb ? brand[i] + 1.2 : 0); return { z, t, og, wand: z - og }; }); // Traufe des Walms, Oberkante der Giebelwand
  return D0;
}
/** So weit steht das Dach am Ende i über die Giebelwand. */
export const vorsprung = (d, i) => (d.ende[i] === 'krueppel' ? d.kw[i].og : d.og);
const rBei = (linien, z) => Math.min(...linien.map((g) => g.r0 + (g.z0 - z) / g.t));
/** Halbe Breite einer Dachfläche in der Höhe z: Zwischen Walmen läuft sie nach oben zu. xSeite: die Walmfläche selbst. */
export function flaechenBreite(d, xSeite, z) {
  if (xSeite) return rBei(d.aussen, z);
  return Math.min(...[0, 1].map((i) => (d.ende[i] === 'walm' ? rBei(d.xaussen, z) : d.ende[i] === 'krueppel' && z > d.kw[i].z ? d.a + d.kw[i].og - (z - d.kw[i].z) / d.kw[i].t : d.a)));
}
/** Höhe der Giebelwand über der Traufe beim Abstand r von der Giebelmitte. */
export function giebelHoehe(d, r, i = 0) {
  if (d.ende[i] === 'buendig') return Math.max(0, Math.min(d.deckel ?? Infinity, wert(d.aussen, r) + 0.6));
  let z = wert(d.unten, r);
  if (d.ende[i] === 'krueppel') z = Math.min(z, d.kw[i].wand); if (d.deckel) z = Math.min(z, d.deckel);
  return Math.max(0, z);
}
/** Umriss der Giebelfläche als Punkte [r, z] für r von −b bis b (ohne Unterkante). */
export function giebelUmriss(d, i = 0) {
  const L = d.ende[i] === 'buendig' ? d.aussen.map((g) => ({ ...g, z0: g.z0 + 0.6 })) : [...d.unten];
  if (d.ende[i] === 'krueppel') L.push({ r0: 0, z0: d.kw[i].wand, t: 0 }); if (d.deckel) L.push({ r0: 0, z0: d.deckel, t: 0 });
  const halb = einhuellende(L, 0, d.b).map(([r, z]) => [r, z]);
  // wo die Linie unter die Traufe fällt, endet der Giebel
  const pts = [];
  for (let j = 0; j < halb.length; j++) {
    if (halb[j][1] > 0) { pts.push(halb[j]); continue; }
    const v = halb[j - 1];
    if (v && v[1] > 0) pts.push([v[0] + ((halb[j][0] - v[0]) * v[1]) / (v[1] - halb[j][1]), 0]);
    break;
  }
  return [...pts.slice().reverse().map(([r, z]) => [-r, z]), ...pts.filter((q) => q[0] > 1e-6)].filter((q, j, A) => j === 0 || Math.abs(q[0] - A[j - 1][0]) > 1e-6);
}

// ---------------------------------------------------------------------------
// Bauplan
// ---------------------------------------------------------------------------
const MAX_HOCH = 240; // höchste Hauswand (Druckraum 250 mm)
const WMIN = 47; // kleinste Hausbreite, in die ein Teelicht passt

/** Fenster und Türen nach Regel verteilen (Angaben in Metern, Lage als Anteil der Wandbreite). */
export function autoOeffnungen(p, s, ctx) {
  const e = p.seiten[s], out = [], H = p.haus, W = s === 'v' || s === 'h' ? H.l : H.b, modern = p.fassade.fenster === 'eins', n = e.n;
  const achse = n ? W / n : W, b = modern ? Math.min(2.2, Math.max(0.9, achse * 0.58)) : Math.min(p.fassade.fenster === 'zwei' ? 1.3 : 1.2, Math.max(0.8, achse * 0.52)), h = modern ? 1.55 : 1.35, br = modern ? 0.7 : 0.9;
  const belegt = ctx.belegt[s] || [], bal = p.balkone.filter((x) => x.seite === s);
  const frei = (x, bb, g) => !belegt.some((q) => g <= q.g && g >= (q.g0 || 0) && x * W + bb / 2 > q.x0 && x * W - bb / 2 < q.x1);
  for (let g = 0; g < H.g; g++) {
    const fest = [];
    if (g === 0 && e.tuer != null) { // steht dort ein Anbau, rückt die Haustür an die nächste freie Stelle
      const o = { a: 'tuer', g, x: e.tuer, b: 1.1, h: 2.15, br: 0 }, geht = (x) => x * W > 0.95 && x * W < W - 0.95 && frei(x, o.b + 0.5, 0);
      if (!frei(o.x, o.b, 0)) { let x = null; for (let d = 0.02; d < 1 && x == null; d += 0.02) for (const q of [o.x - d, o.x + d]) if (x == null && geht(q)) x = q; o.x = x; } if (o.x != null) fest.push(o);
    }
    for (const q of bal) if (q.g === g) fest.push({ a: 'terrasse', g, x: q.x, b: Math.min(2, q.b * 0.62), h: 2.1, br: 0 });
    const xs = []; for (let i = 0; i < n; i++) xs.push((i + 0.5) / n);
    if (g === 0 && s === 'h' && p.garten.terrasse && n) { const i = Math.floor(n / 2), o = { a: 'terrasse', g, x: xs[i], b: Math.min(2.2, Math.max(1.4, achse * 0.72)), h: 2.15, br: 0 }; if (frei(o.x, o.b, 0)) { fest.push(o); xs.splice(i, 1); } }
    for (const x of xs) if (frei(x, b, g) && !fest.some((f) => Math.abs(f.x - x) * W < (f.b + b) / 2 + 0.45)) out.push({ a: 'fenster', g, x, b, h, br });
    out.push(...fest);
  }
  // Giebel: ein oder zwei Fenster unter dem Dach
  const gi = ctx.giebel[s];
  if (gi && n) {
    const bg = bal.find((q) => q.g === H.g), passt = (x, bb, hh, brr) => ctx.imLicht(s, x * W, bb, (H.sh + H.g * H.gh + brr), hh);
    if (bg) { const o = { a: 'terrasse', g: H.g, x: bg.x, b: Math.min(1.8, bg.b * 0.5), h: 1.95, br: 0 }; while (o.b > 0.8 && !passt(o.x, o.b, o.h, 0)) o.b -= 0.1; if (o.b > 0.8) out.push(o); }
    else {
      const m = gi.x; let done = false;
      for (const [d, bb, hh, brr] of [[0.95, 1.1, 1.3, 0.85], [0.85, 1.0, 1.2, 0.8], [0.8, 0.9, 1.05, 0.7]]) if (passt(m - d / W, bb, hh, brr) && passt(m + d / W, bb, hh, brr)) { out.push({ a: 'fenster', g: H.g, x: m - d / W, b: bb, h: hh, br: brr }, { a: 'fenster', g: H.g, x: m + d / W, b: bb, h: hh, br: brr }); done = true; break; }
      if (!done) for (const [bb, hh, brr] of [[1.2, 1.3, 0.8], [1.0, 1.1, 0.6], [0.9, 0.9, 0.4]]) if (passt(m, bb, hh, brr)) { out.push({ a: 'fenster', g: H.g, x: m, b: bb, h: hh, br: brr }); done = true; break; }
      if (!done) for (const [r, brr] of [[0.8, 0.5], [0.7, 0.3], [0.65, 0.1], [0.65, -0.2]]) if (passt(m, r, r, brr)) { out.push({ a: 'rund', g: H.g, x: m, b: r, h: r, br: Math.max(0, brr) }); break; }
      else if (H.g && brr < 0) break;
    }
  }
  for (const z of ctx.zwerch[s] || []) { // Friesengiebel: ein Fenster im Giebeldreieck
    for (const [bb, hh, brr] of [[1.2, 1.25, 0.75], [1.0, 1.1, 0.6], [0.8, 0.9, 0.5]]) if (z.passt(bb, hh, brr)) { out.push({ a: 'fenster', g: H.g, x: z.x, b: bb, h: hh, br: brr }); break; }
  }
  return out.map((o) => ({ ...o, x: Math.round(o.x * 1e4) / 1e4, b: Math.round(o.b * 100) / 100 }));
}

/** Verteilte Fenster an den Hang anpassen: Terrassentüren nur, wo sie ins Freie führen, dazu Fenster im Untergeschoss. */
function amHangVerteilt(P, s, L, belegt) {
  if (!P.hang) return L; const { p, k } = P, r = P.R[s], n = p.seiten[s].n, out = [];
  for (const o of L) { const u = o.x * r.len; if (o.a === 'terrasse' && o.g === 0 && !p.balkone.some((b) => b.seite === s && b.g === 0) && !terrasseGeht(P, r, u)) { const m = p.fassade.fenster === 'eins'; out.push({ a: 'fenster', g: 0, x: o.x, b: Math.min(o.b, m ? 2 : 1.2), h: m ? 1.55 : 1.35, br: m ? 0.7 : 0.9 }); } else out.push(o); }
  const X = Array.from({ length: n }, (_, i) => (r.len * (i + 0.5)) / n).sort((a, b) => Math.abs(a - r.len / 2) - Math.abs(b - r.len / 2)), { ecke } = P.eng, frei = (u, b) => u - b / 2 > ecke && u + b / 2 < r.len - ecke && !out.some((t) => t.g === 0 && (t.a === 'tuer' || t.a === 'terrasse') && Math.abs(t.x * r.len - u) < (t.b * k + b) / 2 + 2.4) && !belegt.some((q) => (q.g0 || 0) === 0 && u + b / 2 > q.x0 * k && u - b / 2 < q.x1 * k);
  for (const o of kellerfenster(P, r, X, s === 'h' && p.garten.terrasse && !out.some((q) => q.a === 'terrasse' && q.g === 0), frei)) out.push({ a: o.a, g: -1, x: Math.round((o.u / r.len) * 1e4) / 1e4, b: Math.round((o.b / k) * 100) / 100, h: Math.round((o.h / k) * 100) / 100, br: Math.round(o.br * 100) / 100 });
  return out.filter((o) => { if (o.g !== 0) return true; const v0 = P.zF[0] + (o.a === 'fenster' ? o.br * k : 0), X1 = { a: o.a, u: o.x * r.len, b: o.b * k, v0, v1: v0 + o.h * k, h: o.h * k }; return amHang(P, { r }, X1); });
}

/**
 * Wie steil darf der Hang im Modell sein? Auf der Bergseite soll an jedem Gebäude noch gut ein halber Meter Wand unter der
 * Traufe zu sehen sein. Ergebnis: Anteil (0 … 1), auf den die Steigung sinkt.
 */
function hangAnteil(p) {
  const { hang } = p.garten; let s = 1; if (!hang.x && !hang.y) return s;
  const dazu = (q, h) => { const P = { p: q, k: 1, echt: !!q.haus.echt }, L = q.haus.l, B = q.haus.b; P.R = rahmen(-L / 2, -B / 2, L / 2, B / 2); const N = P.echt ? netzInMm(q.haus, 1, 0) : null; if (N) P.waende = aussenwaende(N); const t = tuerpunkt(P, 0.3), o = q.dach.ueber + 0.1, E = hangEbene(h, t), g = ([x, y]) => gelaende({ hang: E }, x + Math.sign(x) * o, y + Math.sign(y) * o); // Gelände unter dem Dachrand
    if (N) { const tief = hausTiefe(N, q.haus, q.dach.ueber, t, 1); for (const { p: R, z } of dachrand(N, q.dach.ueber, 1, Math.max(p.haus.l, p.haus.b) / p.groesse)) { const d = gelaende({ hang: E }, ...R) + tief; if (d > z) s = Math.min(s, Math.max(0.1, z / d)); } return; }
    const z = q.haus.sh + q.haus.g * q.haus.gh + q.haus.ks - 0.75; for (const c of [[-L / 2, -B / 2], [L / 2, -B / 2], [L / 2, B / 2], [-L / 2, B / 2]]) { const d = g(c); if (d > z) s = Math.min(s, Math.max(0.1, z / d)); } };
  dazu(p, hang); p.neben.forEach((q, i) => { if (q.art !== 'carport') { const n = nebenAngaben(p, q, 1e3, i); dazu(n, n.garten.hang); } }); return s;
}

/** Warum eine Öffnung fehlt, die im Modell zu niedrig wäre. */
export const ZU_KLEIN = 'ist in dieser Größe zu klein zum Drucken und fehlt deshalb.';
/**
 * Kleinste Öffnungen und Gauben und ihre Abstände in mm. Im Lichthaus sind das feste Maße. Im Modellbau sind es Abstände in echt,
 * solange der Drucker sie schafft: So sitzen in N dieselben Fenster an derselben Stelle wie in H0.
 */
export function engstes(p, k) {
  const m = p.modus === 'modell', v = (mm, echt, mind) => (m ? Math.min(mm, Math.max(echt * k, mind)) : mm);
  return {
    b: m ? 4.2 : 5.5, h: m ? 3 : 5, wand: v(13, 1.13, 10), // Öffnung: Breite und Höhe; kürzere Wände bekommen keine
    ecke: v(3.6, 0.31, 2.7), luecke: v(1.6, 0.14, 1), // Abstand zur Hausecke und zur nächsten Öffnung
    sturz: v(1.8, 0.157, 0.9), seite: v(1.2, 0.105, 0.6), // so viel Wand bleibt darüber, gemessen so weit neben der Öffnung
    giebel: v(1.6, 0.14, 0.9), schraeg: v(1.4, 0.12, 0.8), // dasselbe unter den Dachschrägen
    kurz: v(14, 1.22, 9.6), lang: v(26, 2.26, 14), fach: v(8.5, 0.74, 5.6), // Anbauten: ab dieser Wandlänge ein Fenster, neben der Garage und im Erker
    tor: v(3.7, 0.12, 1.4), // Garagentor bis zur Ecke: Im Modellbau liegt es in einer flachen Tasche, dahinter ist die Wand geschlossen
    gaubeB: m ? 7 : 11, gaubeH: m ? 5.4 : 7.5, gaubeVorn: m ? 1.1 : 1.6, // stehende Gaube: Breite, Höhe der Front und wie weit sie hinter der Hauswand steht
    gaubeLuft: v(2.4, 0.21, 1.6), grat: v(4, 0.35, 1.8), first: v(1.2, 0.105, 0.6), schritt: m ? 0.044 * k : 0.5, // Abstand zur nächsten Gaube, zum Grat und zum First; so genau wird ihre Höhe gesucht
    kamin: m ? [4.4, 3.8] : [6.4, 5.4], kaminHoch: m ? [2.4, 3.4] : [4, 6], // Schornstein: Breite und Tiefe, Höhe über First und Flachdach
  };
}

/** Was es im Modellbau nicht gibt, fällt vor dem Planen weg: Teelicht, Kabel und Figuren, ohne Grundplatte auch alles, was auf ihr steht. */
function fuerModell(p) {
  const { platte, massstab } = p.modell, ohne = { rand: 0, weg: false, grenze: 'keine', auto: 'kein', baeume: 'keine' };
  return { ...p, groesse: (Math.max(p.haus.l, p.haus.b) * 1000) / massstab, licht: { ...p.licht, teelicht: false, kabel: false, gardinen: false }, winter: { schnee: p.winter.schnee, fenster: false, kette: false }, text: platte ? { ...p.text, nummer: '' } : { vorn: '', nummer: '', unten1: '', unten2: '' }, garten: platte ? p.garten : { ...p.garten, ...ohne } };
}
const BETTMASS = [[228, 233], [240, 218]], MAX_TEIL = 240; // so lang und breit darf ein Teil auf dem Druckbett sein (vorn links ist eine Ecke gesperrt), so hoch höchstens
/** Größte Maße der Gebäude auf dem Druckbett: Hauskörper samt Anbauten und Stufen, Dächer mit Überstand, je [Name, Länge, Breite, Höhe]. */
export function druckmasse(P) {
  return [P, ...P.neben].filter((B) => B.dach).flatMap((B) => {
    const E = [...B.waende.flatMap((w) => [w.r.o, ort(w.r, w.len)]), ...B.stufen.flatMap((s) => [ort(s.r, s.u0, s.t), ort(s.r, s.u1, s.t)])], X = E.map((c) => c[0]), Y = E.map((c) => c[1]), hoch = Math.max(...B.waende.flatMap((w) => [...w.umriss, ...(w.zusatz || []).flat()].map((c) => c[1]))) - B.boden + D.federHoehe, wer = B === P ? 'Das Haus' : B.name, oben = B === P ? 'Das Dach' : `${B.name}: Das Dach`, um = [wer, Math.max(...X) - Math.min(...X) + 1.1, Math.max(...Y) - Math.min(...Y) + 1.1, hoch];
    const o = dachueberstand(B), grat = 1.7, spanne = (a) => Math.max(...a) - Math.min(...a); // grat: So weit stehen die Gratziegel an den Ecken eines Walms zusammen vor
    if (B.echt) return [um, ...B.echt.teile.map((T) => {
      const Q = [...T.ringe.flat(), ...T.rand.flatMap((e) => [e.A, e.B].map((q) => [q[0] + e.n[0] * Math.max(0, e.d || 0), q[1] + e.n[1] * Math.max(0, e.d || 0)]))]; if (T.typ === 'kappe') return [oben, spanne(Q.map((c) => c[0])) + grat + 0.5, spanne(Q.map((c) => c[1])) + grat + 0.5, T.oben - T.zB];
      const f = T.flaechen[0], n = f.t < 1e-6 ? [0, -1] : f.n; return [oben, spanne(Q.map((c) => c[1] * n[0] - c[0] * n[1])) + 1.5, spanne(Q.map((c) => c[0] * n[0] + c[1] * n[1])) * Math.hypot(1, f.t) + 1.5, 10]; // eine Platte liegt mit ihrer Schräge auf dem Druckbett
    })];
    if (B.dach.typ === 'platte') return [um, [oben, 2 * (B.dach.a + B.dach.o), (2 * B.dach.b) / Math.cos(B.dach.p * RAD) + 2 * B.dach.o, 10]];
    const Q = B.anbauten.filter((A) => A.art === 'quer'), g = B.dach.form === 'sattel' ? 0.5 : grat + 0.5; // ein Querbau hat sein Dach gemeinsam mit dem Haus
    return [um, [oben, spanne([-B.L / 2 - o.l, B.L / 2 + o.r, ...Q.flatMap((A) => [A.x0 - A.ue, A.x1 + A.ue])]) + g, spanne([-B.B / 2 - o.v, B.B / 2 + o.h, ...Q.flatMap((A) => [A.y0 - A.ue, A.y1 + A.ue])]) + g, B.dach.hf]];
  });
}
/**
 * Bauplan im Modellbau: Maßstab genau wie gewählt, echte Abstände. Es wird nichts still verkleinert: Passt ein Teil nicht auf das
 * Druckbett, steht das in den Hinweisen und der größte Maßstab, der geht, in zuGross.
 */
function modellplan(p, hin, sag) {
  let L = hin.slice(), P = stelle(baue(p, p.groesse, L), 1, sag(L)), { platte } = p.modell; const kante = () => Math.max(P.platte.x1 - P.platte.x0, P.platte.y1 - P.platte.y0), M = p.modell.massstab, ganz = (v) => Math.round(v);
  if (platte && kante() > MAX_PLATTE) for (const rand of [1.6, 1.2, 0.8]) if (kante() > MAX_PLATTE && rand < p.garten.rand) { L = hin.slice(); P = stelle(baue({ ...p, garten: { ...p.garten, rand } }, p.groesse, L), 1, sag(L)); if (kante() <= MAX_PLATTE) sag(L)('Der Garten ist schmaler als gewünscht, damit die Grundplatte auf das Druckbett passt.'); }
  const f = ([, l, b, h]) => Math.max(Math.min(...BETTMASS.flatMap(([x, y]) => [Math.max(l / x, b / y), Math.max(b / x, l / y)])), h / MAX_TEIL), dickste = (Q) => druckmasse(Q).reduce((a, q) => (!a || f(q) > f(a) ? q : a), null), last = (Q) => Math.max(f(dickste(Q) || ['', 0, 0, 0]), platte ? Math.max(Q.platte.x1 - Q.platte.x0, Q.platte.y1 - Q.platte.y0) / MAX_PLATTE : 0);
  if (last(P) > 1) {
    // Größter Maßstab, in dem alles passt. Überstände und Mindestmaße wachsen nicht im gleichen Verhältnis mit, deshalb nachrechnen
    let ab = Math.ceil(M * last(P)); for (let i = 0; i < 12; i++) { const Q = { ...p, groesse: (p.groesse * M) / ab, modell: { ...p.modell, massstab: ab }, garten: platte ? { ...p.garten, rand: Math.min(0.8, p.garten.rand) } : p.garten }, x = last(stelle(baue(Q, Q.groesse, []), 1)); if (x <= 1) break; ab = Math.max(ab + 1, Math.floor(ab * x)); }
    const [wer, l, b, h] = dickste(P), zahl = String(M).replace('.', ','), bett = f(dickste(P)) >= (platte ? kante() / MAX_PLATTE : 0);
    P.zuGross = { ab }; sag(L)(`${bett ? `${wer} ist in 1:${zahl} ${ganz(Math.max(l, b))} × ${ganz(Math.min(l, b))} mm groß${h > MAX_TEIL ? ` und ${ganz(h)} mm hoch` : ''}` : `Die Grundplatte ist in 1:${zahl} ${ganz(kante())} mm lang`}. So große Teile druckt der P1S nicht. Ab 1:${ab} passt alles auf das Druckbett.`, 'warn');
  }
  const mehr = vergroessert(P); if (mehr) sag(L)(`In 1:${String(M).replace('.', ',')} ist manches größer als in echt, kleiner schafft es der Drucker nicht: ${mehr}.`); const n = [P, ...P.neben].reduce((a, B) => a + (B.winzig || 0), 0); if (n) sag(L)(`${n > 1 ? `${n} kleine Fenster fehlen` : 'Ein kleines Fenster fehlt'}: In 1:${String(M).replace('.', ',')} ${n > 1 ? 'wären sie' : 'wäre es'} zu niedrig zum Drucken.`, 'warn'); P.hinweise = L; return P;
}
/** Teile, die im Modellbau über 8 % größer sind als im gewählten Maßstab, weil sie sonst nicht druckbar wären: „Garage, Schornstein und kleine Fenster“. */
function vergroessert(P) {
  const { k } = P, W = [], pruef = (was, ...L) => { if (L.some(([ist, soll]) => ist > soll * k * 1.08 + 0.05) && !W.includes(was)) W.push(was); }, seite = (q) => SEITEN[q.seite].toLowerCase();
  for (const B of [P, ...P.neben]) {
    const nm = B === P ? '' : `${B.name}, `, { p } = B, frei = B !== P && B.q.haus; if (frei && B.dach) pruef(B.name, [B.L, frei.l], [B.B, frei.b], ...(B.klein ? [[p.haus.gh * k, frei.gh]] : []));
    if (!B.dach) { const [A] = B.carports; pruef(B.name, [A.x1 - A.x0, frei.l], [A.y1 - A.y0, frei.b], [A.z, frei.gh]); continue; }
    for (const A of [...B.anbauten, ...B.carports]) { const q = p.anbauten[A.i]; if (q) pruef(`${nm}${A.art === 'quer' ? 'Querbau' : ANBAUTEN[A.art]} ${seite(A)}`, [A.u1 - A.u0, q.b], [A.tief ?? 0, q.t]); }
    for (const g of B.gauben) if (g.art !== 'quer' && p.gauben[g.i]) pruef(`${nm}${GAUBEN[g.art]} ${seite(g)}`, [g.b, p.gauben[g.i].b]); for (const q of B.balkone) pruef(`${nm}Balkon ${seite(q)}`, [q.b, p.balkone[q.i].b], [q.t, p.balkone[q.i].t]);
    for (const f of B.dachfenster) pruef('Dachfenster', [f.b, p.dachfenster[f.i].b], [f.h, p.dachfenster[f.i].h]); if (B.kamin) pruef('Schornstein', [Math.max(B.kamin.b, B.kamin.t), 0.95], [Math.min(B.kamin.b, B.kamin.t), 0.62]);
  }
  if ([P, ...P.neben].some((B) => B.waende.some((w) => w.oeffnungen.some((o) => o.breiter)))) W.push('kleine Fenster'); const L = W.length > 5 ? [...W.slice(0, 4), `${W.length - 4} weitere Teile`] : W; return L.length < 2 ? L.join('') : `${L.slice(0, -1).join(', ')} und ${L[L.length - 1]}`;
}

/** Bauplan des ganzen Modells. Hinweise stehen in plan.hinweise (Texte für die Oberfläche). */
export function bauplan(p) {
  if (p.modus === 'modell') p = fuerModell(p); p = mitNachbarhoehen(p); const flacher = hangAnteil(p); if (flacher < 0.995) { const r = (v) => Math.round(v * flacher * 10) / 10, { x, y } = p.garten.hang, zahl = (a, b) => Math.hypot(a, b).toFixed(0); const mit = (q) => (q.echt && q.echt.hang ? { ...q, echt: { ...q.echt, hang: { x: r(q.echt.hang.x), y: r(q.echt.hang.y) } } } : q); p = { ...p, haus: mit(p.haus), neben: p.neben.map((q) => ({ ...q, haus: mit(q.haus) })), garten: { ...p.garten, hang: { x: r(x), y: r(y) } }, hangHinweis: `Der Hang ist im Modell flacher, ${zahl(r(x), r(y))} statt ${zahl(x, y)} %. Sonst läge die Dachkante auf der Bergseite im Boden.` }; }
  const hin = p.hangHinweis ? [{ art: 'info', text: p.hangHinweis }] : [], H = p.haus, lang = Math.max(H.l, H.b), kurz = H.echt ? platzFuerLicht(H) : Math.min(H.l, H.b), noetig = (WMIN * lang) / kurz, sag = (L) => (text, art = 'info') => { if (!L.some((h) => h.text === text)) L.push({ art, text }); };
  if (p.modus === 'modell') return modellplan(p, hin, sag);
  let groesse = p.groesse, eng = 1;
  if (p.licht.teelicht && groesse < noetig) { groesse = Math.min(180, Math.ceil(noetig)); hin.push({ art: 'info', text: `Das Haus wird ${groesse} mm lang gedruckt, damit das Teelicht hineinpasst.` }); }
  const kante = (P) => Math.max(P.platte.x1 - P.platte.x0, P.platte.y1 - P.platte.y0);
  if (p.neben.length) { // Freistehende Gebäude rücken zusammen, wenn das Haupthaus sonst unter 80 % der gewünschten Größe schrumpft
    const P = baue(p, groesse, []), G = [1, 0.75, 0.5, 0.3, 0.15, 0].map((e) => ({ e, g: Math.min(groesse, (groesse * MAX_PLATTE) / kante(stelle(P, e))) })), mind = Math.max(p.licht.teelicht ? Math.min(groesse, noetig) : 0, groesse * 0.8);
    eng = (G.find((x) => x.g >= mind - 0.5) || G.reduce((a, b) => (b.g > a.g + 0.5 ? b : a))).e;
    if (eng < 1) hin.push({ art: 'info', text: 'Die Gebäude stehen im Modell näher beieinander als in echt, sonst würde dein Haus zu klein.' });
  }
  // Grundplatte muss aufs Druckbett: bei großen Anbauten entsprechend kleiner
  // und die Wände dürfen nicht höher werden, als der Drucker druckt
  let eng1 = null;
  for (let runde = 0; runde < 7; runde++) {
    const L = hin.slice(), P = stelle(baue(p, groesse, L), eng, sag(L)), m = kante(P), h = Math.max(...[P, ...P.neben].flatMap((B) => B.waende).flatMap((w) => [...w.umriss, ...(w.zusatz || []).flat()].map((q) => q[1]))) - P.boden + D.federHoehe;
    if (m <= MAX_PLATTE + 0.01 && h <= MAX_HOCH) return P;
    if (!eng1) hin.push((eng1 = { art: 'info', text: '' })); const breit = MAX_PLATTE / m, hoch = MAX_HOCH / h; groesse = Math.floor(groesse * Math.min(0.985, breit, hoch));
    eng1.text = breit < hoch ? `Mit ${p.neben.length ? 'allen Gebäuden' : 'Anbauten'} und Garten passt das Haus nur mit ${groesse} mm Länge auf eine Druckplatte und wird deshalb kleiner gedruckt.` : `Das Haus ist so hoch, dass es nur mit ${groesse} mm Länge in den Drucker passt, und wird deshalb kleiner gedruckt.`;
  }
  return stelle(baue(p, groesse, hin), eng, sag(hin));
}

/** Rasen vor der Haustür (oder dem Tor, sonst vor der Mitte der Vorderseite): Dort ist das Gelände auf Höhe 0. */
function tuerpunkt(P, vor = 3) {
  const stellen = (a) => SEITENFOLGE.flatMap((s) => { const e = P.p.seiten[s], o = e.auto ? (a === 'tuer' && e.tuer != null ? { x: e.tuer } : null) : (e.liste || []).find((q) => q.a === a && !(q.g > 0)); return o ? [[s, o.x]] : []; }), [s, x] = [...stellen('tuer'), ...stellen('tor'), ['v', 0.5]][0];
  if (P.echt) { const q = wandBei(P, s, x) || wandBei(P, 'v', 0.5); return ort(q.w.r, q.u, vor); } return ort(P.R[s], x * P.R[s].len, vor);
}
/** Gelände festlegen und das Haus so tief gründen, dass keine Ecke (auch der Anbauten) über dem Boden hängt. */
function amHangStehen(P, tuer, ecken) {
  const { p, k, R } = P; P.tuer = tuer; P.hang = hangEbene(p.garten.hang, tuer); if (!P.hang) return;
  const an = p.anbauten.filter((q) => q.art !== 'erker' || !q.g).flatMap((q) => { const r = R[q.seite], b = Math.max(q.b * k, 16), t = Math.max(q.t * k, 14); return [-1, 1].map((e) => ort(r, q.x * r.len + (e * b) / 2, t)); }); P.boden = -einstand(p) - tiefe(P, [...ecken, ...an]);
}

/** Dach eines Anbaus mit geneigten Flächen: First quer zur Hauswand, außen Giebel oder Walm. */
const anbaudach = (form, neigung, tief, breit, ueber, deckung, k) => dachplan({ form, neigung, a: tief / 2, b: breit / 2, ueber, deckung, k, enden: ['wand', { sattel: 'giebel', krueppel: 'krueppel' }[form] || 'walm'] });
const firsthoehe = (d) => (d.xaussen ? Math.min(d.hf, wert(d.xaussen, -d.a)) : d.hf); // an einem breiten, kurzen Anbau erreicht der Walm die Hauswand vor dem First
/** Querschnitt eines solchen Dachs an der Hauswand: Punkte [Abstand von der Mitte, Höhe über der Traufe] von der Mitte nach außen. */
export const dachprofil = (d) => einhuellende(d.xaussen ? [...d.aussen, { r0: 0, z0: wert(d.xaussen, -d.a), t: 0 }] : d.aussen, 0, d.b + d.o);

/** Anbauten und Carports an ihre Wand setzen und unter die Traufe bringen. */
function anbautenPlan(P, hinweis) {
  const { p, k, R, dach, zT, zF, brand, eigen } = P, H = p.haus, nachbar = { v: ['l', 'r'], r: ['v', 'h'], h: ['r', 'l'], l: ['h', 'v'] }; // Seiten am linken und rechten Ende einer Wand
  // Häuser aus der Adresssuche: Steht dort schon ein anderer Teil des Hauses?
  const besetzt = (r, u, bb, tt, ue, z) => { const Q = feld(r, u - ue, u + bb + ue, 0.4, tt + ue); return P.stuecke.some((x) => zuNah(x.Q, Q, 0.3)) || P.raender.some((x) => x.z0 < z + 0.3 && zuNah(x.Q, Q, 0.2)); }; // auch unter tieferen Dachkanten daneben ist kein Platz
  // Platz neben den schon gesetzten Anbauten, samt Dachüberständen (ue). Ein Querbau trägt sein Dach höher, dort zählt nur die Wand
  const frei = (x0, y0, x1, y1, ue, quer = false) => !P.anbauten.concat(P.carports).some((z) => { const g = (quer === (z.art === 'quer') ? ue + z.ue : quer ? z.ue : ue) + 0.35; return z.x0 < x1 + g && z.x1 > x0 - g && z.y0 < y1 + g && z.y1 > y0 - g; });
  // Lage längs der Wand: wie gewünscht oder ein kleines Stück daneben, wenn es dort am Nachbarn klemmt
  const platz = (s, r, u, bb, tt, w0, ue, quer, oben = 0) => {
    const lo = brand.has(nachbar[s][0]) ? ue + 0.6 : 0, hi = brand.has(nachbar[s][1]) ? r.len - ue - 0.6 : r.len; // neben einem Nachbarhaus bleibt sein Dach vor der eigenen Wand
    u = klemm(u, lo, hi - bb);
    for (const d of [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6]) {
      const u0 = u + d; if (u0 < lo - 1e-6 || u0 + bb > hi + 1e-6) continue;
      const c = ort(r, u0, w0), e = ort(r, u0 + bb, tt), x0 = Math.min(c[0], e[0]), x1 = Math.max(c[0], e[0]), y0 = Math.min(c[1], e[1]), y1 = Math.max(c[1], e[1]);
      if (frei(x0, y0, x1, y1, ue, quer) && !(P.echt && besetzt(r, u0, bb, tt, ue, oben))) return { u0, u1: u0 + bb, x0, y0, x1, y1 };
    }
    return null;
  };
  p.anbauten.forEach((q0, i) => {
    let q = q0; const s = q.seite, o0 = P.echt ? wandBei(P, s, q.x) : null, w = o0 && o0.w, r = w ? w.r : R[s], um = o0 ? o0.u : q.x * r.len; if (w && Math.min(Math.abs(r.u[0]), Math.abs(r.u[1])) > 0.01) { hinweis(`${ANBAUTEN[q.art]} ${SEITEN[s].toLowerCase()}: Das geht nur an Wänden, die gerade zum Haus stehen.`, 'warn'); return; }
    if (w ? w.brand : brand.has(s)) { hinweis(`${ANBAUTEN[q.art]} ${SEITEN[s].toLowerCase()}: Dort steht das Nachbarhaus.`, 'warn'); return; }
    const traufe = w ? traufeEcht(P, w, um, q.b * k) - 0.8 : zT - 0.8 - (dach.typ === 'platte' ? dach.o * dach.t : 0); // tiefster Punkt des Hauptdachs
    if (q.art === 'quer') { // Querbau: gleiche Traufe, eigener Giebel, sein Dach geht ins Hauptdach über
      const ci = eigen(s), xSeite = ci % 2 === 1, name = `Querbau ${SEITEN[s].toLowerCase()}`;
      if (w || dach.typ === 'platte' || (xSeite && dach.enden[ci === 1 ? 1 : 0] !== 'walm')) { hinweis(`${name}: Er braucht eine Dachfläche über sich. Hier wird daraus ein einfacher Anbau.`); q = { ...q, art: 'anbau', dach: 'flach', h: Math.min(q.h, 3) }; } else {
        const lin = xSeite ? dach.xaussen : dach.aussen, lic = xSeite ? dach.xlicht : dach.licht, tief = xSeite ? dach.a : dach.b, bb = klemm(q.b * k, 18, r.len), tt = Math.max(6, q.t * k), u0 = klemm(q.x * r.len - bb / 2, 0, r.len - bb);
        const hoch = (g) => dach.c0 + (bb / 2 + dach.o) * Math.tan(g * RAD); let pq = Math.min(dach.form === 'mansard' ? 45 : dach.p, 55); while (hoch(pq) > dach.hf + 0.01 && pq > 20) pq -= 0.5;
        if (hoch(pq) > dach.hf + 0.01) { hinweis(`${name}: zu breit für die Höhe des Dachs, er fehlt deshalb.`, 'warn'); return; }
        const d = dachplan({ form: 'sattel', neigung: pq, a: 30, b: bb / 2, ueber: dach.o, deckung: dach.deckung, enden: ['wand', 'giebel'], k }), t = Math.tan(pq * RAD), H1 = dach.H * Math.hypot(1, t); d.c0 = dach.c0; d.hf = hoch(pq); d.H = dach.H; d.aussen = [{ r0: bb / 2 + dach.o, z0: dach.c0, t }]; d.unten = [{ r0: bb / 2 + dach.o, z0: dach.c0 - H1, t }];
        const q40 = Math.tan(HANG * RAD); d.licht = t >= q40 ? d.unten.slice() : [{ r0: 0, z0: d.hf - H1, t: q40 }];
        const X = platz(s, r, u0, bb, tt, 0, dach.o, true);
        if (!X) { hinweis(`${name}: überschneidet sich mit einem anderen Anbau und fehlt deshalb.`, 'warn'); return; }
        P.anbauten.push({ art: 'quer', i, seite: s, r, ...X, tief: tt, z: zT, form: 'quer', neig: pq, d, ue: dach.o }); P.gauben.push({ art: 'quer', i: 100 + i, seite: s, ci, name, tief, lin, lic, u: X.u0 + bb / 2, b: bb, z: 0, d, vor: tt }); return;
      }
    }
    const carport = q.art === 'carport', erker = q.art === 'erker', stock = erker ? Math.min(q.g || 0, H.g - 1) : 0, unten = stock ? zF[stock] + 1.8 : P.boden; // Erker im Obergeschoss: unten eine Schräge von 45°
    let bb = Math.min(q.b * k, r.len), tt = q.t * k; const zA = stock || !P.hang ? 0 : ((z) => (carport || q.art === 'garage' ? z : Math.max(0, z)))(gelaende(P, ...ort(r, um, Math.max(tt, 14) / 2))); let hh = q.h * k + (stock ? zF[stock] : zA); // zA: Gelände am Anbau
    const bmin = carport ? 14 : 16; bb = Math.min(r.len, Math.max(bmin, bb)); tt = Math.max(erker ? 8.6 : 14, tt);
    let form = carport ? 'flach' : q.dach, neig = form === 'flach' ? 0 : q.neig;
    // Der Anbau bleibt unter der Traufe des Haupthauses: Sein Dach wird dafür flacher, dann einfacher
    const ueber = (f) => (carport ? 0 : f === 'flach' ? 1.0 : f === 'pult' ? 1.4 : Math.min(2.4, Math.max(1.2, dach.o || 1.2)));
    const dachHoch = (f, ng) => (f === 'flach' ? 3.0 : f === 'pult' ? tt * Math.tan(ng * RAD) + 3.7 : firsthoehe(anbaudach(f, ng, tt, bb, ueber(f), p.dach.deckung, k)) + (p.dach.deckung === 'reet' ? 1.6 : 0.9));
    const flacher = () => { while (neig > ANBAUNEIGUNG[form][0] && hh + dachHoch(form, neig) > traufe) neig -= 1; return hh + dachHoch(form, neig) <= traufe; };
    if (!flacher() && (form === 'krueppel' || form === 'mansard')) { form = form === 'krueppel' ? 'sattel' : 'walm'; neig = ANBAUNEIGUNG[form][1]; flacher(); }
    if (hh + dachHoch(form, neig) > traufe) {
      const neu = traufe - dachHoch(form, neig);
      if (neu - Math.max(0, unten) < 14 && form !== 'flach') { form = 'flach'; neig = 0; }
      hh = traufe - dachHoch(form, neig);
      if (hh - Math.max(0, unten) < 9) { hinweis(`${ANBAUTEN[q.art]} ${SEITEN[s].toLowerCase()}: Dafür ist die Hauswand zu niedrig.`, 'warn'); return; }
      if (!erker) hinweis(`${ANBAUTEN[q.art]}: Höhe auf ${(hh / k).toFixed(1).replace('.', ',')} m begrenzt, damit das Dach unter die Traufe passt.`);
    }
    const ue = ueber(form), X = platz(s, r, klemm(um - bb / 2, 0, r.len - bb), bb, tt, carport ? 0.25 : 0, ue, false, hh + dachHoch(form, neig)); // ein Carport steht mit etwas Luft vor der Wand
    if (!X) { hinweis(`${ANBAUTEN[q.art]} ${SEITEN[s].toLowerCase()}: überschneidet sich mit einem anderen Anbau und fehlt deshalb.`, 'warn'); return; }
    if (P.hang && Math.max(...[[X.x0 - ue, X.y0 - ue], [X.x1 + ue, X.y0 - ue], [X.x1 + ue, X.y1 + ue], [X.x0 - ue, X.y1 + ue]].map(([x, y]) => gelaende(P, x, y))) > (stock ? unten - tt - 1 : hh - 2.2)) { hinweis(`${ANBAUTEN[q.art]} ${SEITEN[s].toLowerCase()}: Dort steigt der Hang bis ans Dach, er fehlt deshalb.`, 'warn'); return; }
    const A = { art: q.art, i, seite: s, r, w, ...X, tief: tt, z: hh, form, neig, hub: dachHoch(form, neig), ue, stock, unten, zA, k0: stock ? unten - tt : unten }; // k0: hier beginnt die Schräge unter dem Erker
    if (carport) A.zb = P.hang ? Math.min(...pfosten((A.x1 - A.x0) / 2, (A.y1 - A.y0) / 2).map(([x, y]) => gelaende(P, x + (A.x0 + A.x1) / 2, y + (A.y0 + A.y1) / 2))) - (einstand(p) ? 2.6 : 0) : einstand(p) ? -2.6 : 0; // Unterkante der Pfosten
    (carport ? P.carports : P.anbauten).push(A);
  });
}

/** Außenwände der Anbauten, ihr Dach und der Durchgang fürs Licht in der Hauswand. */
function anbauWaende(P) {
  const W = D.wand;
  const { p, k } = P;
  for (const A of P.anbauten) {
    const r0 = A.r, U = r0.u, N = r0.n, o3 = (u, w) => ort(r0, u, w);
    // drei Außenwände: links, außen, rechts (von außen gesehen)
    const wl = { o: o3(A.u0, 0), u: [N[0], N[1]], n: [-U[0], -U[1]], len: A.tief }, wa = { o: o3(A.u0, A.tief), u: [U[0], U[1]], n: [N[0], N[1]], len: A.u1 - A.u0 }, wr = { o: o3(A.u1, A.tief), u: [-N[0], -N[1]], n: [U[0], U[1]], len: A.tief };
    const T = Math.tan(A.neig * RAD), bb = A.u1 - A.u0;
    let ob = { l: [[0, 0], [A.tief, 0]], a: [[0, 0], [bb, 0]], r: [[0, 0], [A.tief, 0]] };
    if (A.form === 'quer') { const g = giebelUmriss(A.d, 1).map(([q, z]) => [q + bb / 2, z]); ob.a = [...(g[0][0] > 1e-6 ? [[0, 0]] : []), ...g, ...(g[g.length - 1][0] < bb - 1e-6 ? [[bb, 0]] : [])]; }
    else if (A.form === 'pult') { A.d = { typ: 'platte', form: 'pult', p: A.neig, t: T, a: bb / 2, b: A.tief / 2, o: A.ue, dick: 3.0, hoch: A.tief * T, deckung: p.dach.deckung === 'reet' ? 'pfannen' : p.dach.deckung, wand: true }; ob.l = [[0, A.tief * T], [A.tief, 0]]; ob.r = [[0, 0], [A.tief, A.tief * T]]; }
    else if (A.form !== 'flach') { A.d = anbaudach(A.form, A.neig, A.tief, bb, A.ue, p.dach.deckung, k); const g = A.d.ende[1] === 'walm' ? [[0, 0], [bb, 0]] : giebelUmriss(A.d, 1).map(([q, z]) => [q + bb / 2, z]); ob.a = [...(g[0][0] > 1e-6 ? [[0, 0]] : []), ...g, ...(g[g.length - 1][0] < bb - 1e-6 ? [[bb, 0]] : [])]; }
    else A.d = { typ: 'platte', form: 'flach', p: 0, t: 0, a: bb / 2, b: A.tief / 2, o: A.ue, dick: 3.0, hoch: 0, deckung: 'glatt', wand: true };
    A.winter = A.art === 'winter';
    for (const [id, r] of [['l', wl], ['a', wa], ['r', wr]]) {
      const O = ob[id], w = { id: `A${A.i}${id}`, r, len: r.len, oben: O, anbau: A, lage: id, ...(A.stock ? {} : { boden: P.boden }), umriss: [[0, A.stock ? A.unten : P.boden], [r.len, A.stock ? A.unten : P.boden], ...O.slice().reverse().map(([u, z]) => [u, A.z + z])], oeffnungen: [] };
      anbauOeffnungen(P, A, w, id); if (P.hang) w.oeffnungen = w.oeffnungen.filter((o) => { if (o.a === 'tor') { const z = vorDerWand(P, r, o.u - o.b / 2, o.u + o.b / 2)[1] + 0.4; o.v1 += z - o.v0; o.v0 = z; if (o.v1 > A.z - 1.6) o.v1 = A.z - 1.6; o.h = o.v1 - o.v0; return o.h > 1.5 * k; } return amHang(P, w, o); }); P.waende.push(w);
    }
    // Durchgang fürs Licht in der Hauptwand
    const { w } = A;
    if (A.art === 'quer') { (w.durchgang ||= []).push([[A.u0 + W + 0.5, P.boden + 3.4], [A.u1 - W - 0.5, P.boden + 3.4], [A.u1 - W - 0.5, 900], [A.u0 + W + 0.5, 900]]); (w.maske ||= []).push([A.u0, A.u1, 900]); continue; }
    const m = (A.u0 + A.u1) / 2, vu = A.stock ? A.unten + 1.4 : P.boden + 3.4, top = A.z - 1.6, br = Math.min(A.u1 - A.u0 - 2 * W - 2.8, 7 + 2 * Math.max(0, top - vu - 3.4)), i0 = m - br / 2, i1 = m + br / 2, spitz = Math.min((br - 7) / 2, top - vu - 3.4);
    if (br > 5) { const e = Math.max(0, spitz); (w.durchgang ||= []).push([[i0, vu], [i1, vu], [i1, top - e], [i1 - e, top], [i0 + e, top], [i0, top - e]]); }
    (w.maske ||= []).push([A.u0, A.u1, A.z + (A.form === 'flach' ? 3.2 : 0.2), A.stock ? A.k0 - 0.3 : -5]);
    // Wo das Dach des Anbaus an der Hauswand liegt, bleibt sie glatt: kein Gesims, keine Fensterbank, kein Laden
    const e = A.ue + 0.4, x0 = A.u0 - e, x1 = A.u1 + e, z = A.z - 0.3; A.oben = A.z + (A.d.typ === 'platte' ? A.d.hoch + 3.8 : firsthoehe(A.d) + (A.d.deckung === 'reet' ? 1.7 : 1.0));
    const Q = A.d.typ === 'kappe' ? dachprofil(A.d).map(([r, h], i) => [i ? Math.min(r + 0.4, e + bb / 2) : 1.8, A.z + h + (i ? 0.7 : 1.3) + (A.d.deckung === 'reet' ? 0.7 : 0)]) : null;
    (w.frei ||= []).push(Q ? [[x0, z], [x1, z], ...Q.slice().reverse().map(([r, h]) => [m + r, h]), ...Q.map(([r, h]) => [m - r, h])] : [[x0, z + A.d.hoch - 0.4], [x1, z + A.d.hoch - 0.4], [x1, A.oben], [x0, A.oben]]);
  }
  for (const A of P.carports) (A.w.frei ||= []).push([[A.u0 - 0.4, A.z - 1.2], [A.u1 + 0.4, A.z - 1.2], [A.u1 + 0.4, A.z + 2.3], [A.u0 - 0.4, A.z + 2.3]]);
}

/** Angaben eines freistehenden Gebäudes als vollständiger Datensatz wie beim Haupthaus. Kleine Gebäude haben keinen Sockel; Tor, Tür und Fenster sitzen bei ihnen nach Regel, solange niemand sie ändert. */
export function nebenAngaben(p, q, k, nr) {
  const kl = q.art !== 'haus', F = q.fassade || p.fassade, H = q.haus, stoff = (m) => (kl && m === 'fachwerk' ? 'putz' : m), min = (v, m) => Math.max(v, m / k), l = min(H.l, kl ? 15 : 24), b = min(H.b, kl ? 15 : 24), haus = { ...H, l, b, ...(kl ? { gh: min(H.gh, 13) } : {}), brand: H.brand + (GEGENUEBER[q.an] || '') }; let { seiten } = q;
  if (!seiten) {
    const leer = { auto: false, n: 0, tuer: null, liste: [] }, dazu = (s, a, x, bb, h, br = 0) => { seiten[s].liste = [...seiten[s].liste, { a, g: 0, x, b: bb, h, br }]; }; seiten = { v: { ...leer }, r: { ...leer }, h: { ...leer }, l: { ...leer } };
    if (q.art === 'garage') { // Tor vorn, hinten ein kleines Fenster
      const lm = l * k, zwei = 2 * engstes(p, k).tor + 0.2, weit = (n) => (lm - zwei - (n - 1) * 2.2) / n, n = H.l >= 5.2 && weit(2) > 13 ? 2 : 1, bt = Math.min((n === 1 && H.l > 3.8 ? 3 : 2.5) * k, weit(n)), sp = Math.min(0.55 * k, n > 1 ? lm - zwei - n * bt : 0);
      for (let i = 0; i < n; i++) dazu('v', 'tor', 0.5 + ((i - (n - 1) / 2) * (bt + sp)) / lm, bt / k, Math.min(2.15, H.gh - 0.35)); if (H.l > 2.6 && H.gh > 2.2) dazu('h', 'fenster', 0.5, 1, 0.6, Math.min(1.3, H.gh - 1.2));
    } else if (q.art === 'schuppen') { const beide = H.l > 2.4 && 0.41 * l * k > (Math.max(0.95 * k, 5.5) + Math.max(0.8 * k, 5.5)) / 2 + 1.7; dazu('v', 'tuer', beide ? 0.32 : 0.5, 0.95, Math.min(1.95, H.gh - 0.25)); if (beide) dazu('v', 'fenster', 0.73, 0.8, 0.7, Math.min(1, H.gh - 1)); }
  }
  if (q.an) { const s = GEGENUEBER[q.an], B = { L: l * k, B: b * k }, M = { L: p.haus.l * k, B: p.haus.b * k, k }, T = p.haus.echt || H.echt ? lage(q.x * k, q.y * k, q.w) : angelehnt(M, B, q), c = kontakt(rahmen(-B.L / 2, -B.B / 2, B.L / 2, B.B / 2)[s], p, k, q.dach.ueber * k + 1, (o) => punkt(T, o)); haus.nachbar = { ...(H.nachbar || {}), [s]: c ? (c.z - 3.4) / k : 99 }; } // so hoch reicht dein Haus an der gemeinsamen Wand
  return { ...p, haus, dach: q.dach, gauben: q.gauben, dachfenster: q.dachfenster, anbauten: q.anbauten, balkone: q.balkone, neben: [], vordach: q.vordach, seiten, schornstein: q.schornstein, fassade: { ...F, unten: stoff(F.unten), oben: stoff(F.oben), laeden: F.laeden && (!kl || !!q.fassade) }, garten: { ...p.garten, terrasse: false, hang: hangGedreht(p.garten.hang, q.an ? 0 : q.w) }, text: { vorn: '', nummer: '', unten1: '', unten2: '' }, licht: { ...p.licht, wuerfel: p.licht.wuerfel + 100 * (nr + 1) } };
}
/** Seite gegenüber. */
export const GEGENUEBER = { v: 'h', h: 'v', r: 'l', l: 'r' };
/** Plan eines freistehenden Gebäudes in eigener Lage: Mitte bei 0, vorn −y. */
export function nebenbau(p, q, k, nr, name) {
  let B; const kl = q.art !== 'haus', X = [];
  if (q.art === 'carport') {
    const l = Math.max(q.haus.l * k, 14), b = Math.max(q.haus.b * k, 14), A = { art: 'carport', i: 0, seite: 'v', x0: -l / 2, y0: -b / 2, x1: l / 2, y1: b / 2, z: Math.max(q.haus.gh * k, 12), form: 'flach', neig: 0, ue: 0, zb: einstand(p) ? -2.6 : 0 };
    B = { p, k, L: l, B: b, brand: new Set(), dach: null, waende: [], anbauten: [], carports: [A], gauben: [], dachfenster: [], balkone: [], vordaecher: [], stufen: [], teelichter: [], pfosten: pfosten(l / 2, b / 2), kabel: null, boden: -einstand(p), tuer: [0, 0] };
    B.hang = hangEbene(hangGedreht(p.garten.hang, q.w), [0, 0]); if (B.hang) A.zb = Math.min(...B.pfosten.map(([x, y]) => gelaende(B, x, y))) - (einstand(p) ? 2.6 : 0);
  } else { const pn = nebenAngaben(p, q, k, nr); B = baue(pn, k * Math.max(pn.haus.l, pn.haus.b), X, true); B.dunkel = !B.teelichter.length && !B.kabel; }
  // Fenster, die an Garage oder Schuppen nach Regel keinen Platz finden, sind keine Meldung wert, der Kabelausgang gehört zum Haupthaus
  return Object.assign(B, { q, nr, name, klein: kl, meldungen: X.filter((h) => (h.art === 'warn' && !/Kabelausgang/.test(h.text) && (q.seiten || !/^Fenster /.test(h.text))) || /Teelichtplatz/.test(h.text)), kasten: [-B.L / 2, -B.B / 2, B.L / 2, B.B / 2] });
}

/**
 * Nachbarhäuser Wand an Wand, je Seite { u0, u1, z, oben } wie bei kontakt(): die Nebengebäude mit an, dazu Häuser, die nicht mit
 * aufs Modell kommen (haus.brand). Deren Höhe steht in haus.nachbar (m über dem Rasen), sonst gelten sie als hoch.
 */
function nachbarn(P) {
  const { p, k, R } = P, out = {}, dazu = (s, c) => { const q = out[s]; out[s] = q ? { u0: Math.min(q.u0, c.u0), u1: Math.max(q.u1, c.u1), z: Math.max(q.z, c.z), oben: Math.max(q.oben, c.oben) } : c; }, ganz = (s, z) => ({ u0: 0, u1: R[s].len, z, oben: z });
  for (const s of p.haus.brand || '') { const m = (p.haus.nachbar || {})[s]; dazu(s, ganz(s, Number.isFinite(m) && m < 90 ? m * k + 3.4 : Infinity)); }
  p.neben.forEach((q, i) => { if (!q.an) return; const n = nebenAngaben(p, q, k, i), T = n.haus.echt ? lage(q.x * k, q.y * k, q.w) : angelehnt(P, { L: n.haus.l * k, B: n.haus.b * k }, q); dazu(q.an, kontakt(R[q.an], n, k, p.dach.ueber * k + 1, (o) => zurueck(T, o), gelaende(P, ...punkt(T, [0, (-n.haus.b * k) / 2]))) || ganz(q.an, Infinity)); });
  return out;
}

/** Plan eines Gebäudes in eigener Lage. teil: freistehendes Gebäude neben dem Haupthaus. */
function baue(p, groesse, hin, teil = false) {
  if (p.haus.echt) return baueEcht(p, groesse, hin, teil); const H = p.haus, k = groesse / Math.max(H.l, H.b), W = D.wand, L = H.l * k, B = H.b * k;
  const zF = []; for (let g = 0; g <= H.g + 1; g++) zF.push((H.sh + g * H.gh) * k); // Fußböden
  const F = p.dach.form, zT = (H.sh + H.g * H.gh + H.ks) * k; // Traufe
  const brand = new Set([...(H.brand || ''), ...p.neben.map((q) => q.an).filter(Boolean)]), R = rahmen(-L / 2, -B / 2, L / 2, B / 2); // brand: Seiten, an denen ein Nachbarhaus Wand an Wand steht
  const P = { p, k, groesse, L, B, W, zF, zT, dach: null, R, eigen: null, brand, eng: engstes(p, k), hinweise: hin, waende: [], anbauten: [], carports: [], gauben: [], dachfenster: [], balkone: [], vordaecher: [], stufen: [], boden: -einstand(p), kasten: [-L / 2, -B / 2, L / 2, B / 2] };
  const hinweis = (text, art = 'info') => { if (!hin.some((h) => h.text === text)) hin.push({ art, text }); };
  amHangStehen(P, tuerpunkt(P), [[-L / 2, -B / 2], [L / 2, -B / 2], [L / 2, B / 2], [-L / 2, B / 2]]); P.nachbarn = nachbarn(P);
  // Reicht der Nachbar nicht bis an die Traufe, bleibt das Dach auf dieser Seite, wie es ohne ihn wäre
  const rand = p.dach.ueber * k, fall = F === 'pult' ? rand * Math.tan(p.dach.neigung * RAD) : 0, stoert = (s) => brand.has(s) && P.nachbarn[s].oben + 2.8 > zT - fall;
  // Dach in eigener Lage (First längs x); dreh: Vierteldrehungen gegen den Uhrzeigersinn
  let dreh = p.dach.dreh; if (['walm', 'zelt', 'mansard'].includes(F)) { const lr = stoert('l') || stoert('r'), vh = stoert('v') || stoert('h'); dreh = lr !== vh ? (lr ? 0 : 1) : L >= B ? 0 : 1; }
  const quer = dreh % 2 === 1, a = (quer ? B : L) / 2, b = (quer ? L : B) / 2, idx = (s) => SEITENFOLGE.indexOf(s), eigen = (P.eigen = (s) => (idx(s) - dreh + 4) % 4); // Seite im Achsenkreuz des Dachs
  const an = (c) => SEITENFOLGE.find((s) => eigen(s) === c && stoert(s)), zu = (c) => { const s = an(c), z = s && P.nachbarn[s].z; return s ? (Number.isFinite(z) ? z - zT : true) : false; }, ohneRand = an(0) || an(2) || (['flach', 'pult'].includes(F) && SEITENFOLGE.some(stoert)); // an der gemeinsamen Wand steht kein Dach über
  const dach = (P.dach = dachplan({ form: F, neigung: p.dach.neigung, a, b, ueber: ohneRand ? 0 : rand, deckung: p.dach.deckung, k, brand: [zu(3), zu(1)] }));
  dach.dreh = dreh; dach.z = zT; dach.senkrecht = !!ohneRand; // Pultdach neben einem Nachbarhaus: untere Kante senkrecht abgeschnitten

  anbautenPlan(P, hinweis);

  // ------------------------------------------------------------------ Wandumrisse des Haupthauses
  const giebel = {}, zwerch = {};
  for (const s of SEITENFOLGE) {
    const r = R[s], ci = eigen(s);
    let oben = [[0, 0], [r.len, 0]]; // [u, z über Traufe]
    if (dach.typ === 'platte') {
      const hoch = dach.hoch;
      if (ci === 2) oben = [[0, hoch], [r.len, hoch]]; else if (ci === 1) oben = [[0, 0], [r.len, hoch]]; else if (ci === 3) oben = [[0, hoch], [r.len, 0]];
    } else if ((ci === 1 || ci === 3) && ['ueber', 'buendig', 'krueppel', 'glatt'].includes(dach.ende[ci === 1 ? 1 : 0])) {
      const g = giebelUmriss(dach, ci === 1 ? 1 : 0).map(([q, z]) => [q + dach.b, z]);
      oben = [...(g[0][0] > 1e-6 ? [[0, 0]] : []), ...g, ...(g[g.length - 1][0] < r.len - 1e-6 ? [[r.len, 0]] : [])];
      if (Math.max(...g.map((q) => q[1])) > 6) giebel[s] = { x: 0.5 };
    }
    P.waende.push({ id: s, seite: s, r, len: r.len, oben, haupt: true, boden: P.boden, umriss: [[0, P.boden], [r.len, P.boden], ...oben.slice().reverse().map(([u, z]) => [u, zT + z])] });
  }

  // ------------------------------------------------------------------ Schornstein, in der Lage des Dachs
  P.kamin = null;
  if (p.schornstein.an) {
    const d = dach, wx = -L / 2 + p.schornstein.x * L, wy = -B / 2 + p.schornstein.y * B, [cx, cy] = [[wx, wy], [wy, -wx], [-wx, -wy], [-wy, wx]][dreh], sb = Math.max(P.eng.kamin[0], 0.95 * k), st = Math.max(P.eng.kamin[1], 0.62 * k), [ueber, frei] = P.eng.kaminHoch;
    const kb = quer ? st : sb, kt = quer ? sb : st, first = d.typ === 'kappe' ? d.hf : (cy + d.b) * d.t + d.dick;
    const lx = d.typ === 'kappe' ? Math.max(4, (d.xaussen ? d.a - (d.hf - d.c0) / d.t * 0.35 : d.a - W - 2) - kb / 2) : d.a - 4 - kb / 2, x = Math.min(Math.max(cx, -lx), lx), y = Math.min(Math.max(cy, -d.b + kt / 2 + 3), d.b - kt / 2 - 3);
    const hoch = d.typ === 'kappe' ? Math.min(d.hf + Math.max(ueber, 0.55 * k), Math.min(...d.aussen.map((g) => g.z0 - (Math.max(0, Math.abs(y) - kt / 2) - g.r0) * g.t)) + 2.6 * k) : first + Math.max(frei, 0.9 * k);
    P.kamin = { x, y, b: kb, t: kt, hoch };
  }

  // ------------------------------------------------------------------ Gauben und Friesengiebel
  p.gauben.forEach((q, i) => {
    const s = q.seite, ci = eigen(s), r = R[s], name = `${GAUBEN[q.art]} ${SEITEN[s].toLowerCase()}`;
    if (dach.typ === 'platte') { hinweis('Gauben gibt es nur auf geneigten Dächern mit Dachraum, hier fehlen sie.', 'warn'); return; }
    const xSeite = ci === 1 || ci === 3, flaeche = !xSeite || dach.enden[ci === 1 ? 1 : 0] === 'walm';
    if (!flaeche) { hinweis(`${name}: Dort ist der Giebel, Gauben sitzen auf den Dachflächen.`, 'warn'); return; }
    const lin = xSeite ? dach.xaussen : dach.aussen, lic = xSeite ? dach.xlicht : dach.licht, tief = xSeite ? dach.a : dach.b;
    // q = Abstand nach innen von der Außenkante der Wand
    const zO = (qq) => wert(lin, tief - qq), zL = (qq) => wert(lic, tief - qq);
    const G = { art: q.art, i, seite: s, ci, name, tief, lin, lic, u: q.x * r.len };
    if (q.art === 'zwerch') {
      if (brand.has(s)) { hinweis(`${name}: Dort steht das Nachbarhaus.`, 'warn'); return; } // seine Wand steht bündig in der Hauswand
      let bz = klemm(q.b * k, 18, r.len - 16), pz = Math.max(45, dach.p), oz = Math.min(dach.o, 3.5);
      const hoch = () => dach.c0 + (bz / 2 + oz) * Math.tan(pz * RAD);
      while (hoch() > dach.hf - 1.5 && pz > 42) pz -= 1;
      while (hoch() > dach.hf - 1.5 && bz > 18) bz -= 1;
      if (hoch() > dach.hf - 1.5) { hinweis(`${name}: Dafür ist das Dach zu flach.`, 'warn'); return; }
      const rand = Math.max((xSeite || dach.enden.includes('walm') ? 10 : 5) + bz / 2, r.len / 2 - flaechenBreite(dach, xSeite, hoch()) + 5);
      if (r.len < 2 * rand) { hinweis(`${name}: kein Platz auf der Dachfläche, sie fehlt deshalb.`, 'warn'); return; }
      G.b = bz; G.u = klemm(G.u, rand, r.len - rand); G.z = 0;
      G.d = dachplan({ form: 'sattel', neigung: pz, a: 30, b: bz / 2, ueber: oz, deckung: dach.deckung, enden: ['giebel', 'giebel'], k });
      G.d.c0 = dach.c0; G.d.hf = hoch();
      G.d.aussen = [{ r0: bz / 2 + oz, z0: dach.c0, t: Math.tan(pz * RAD) }]; const H0 = dach.H * Math.hypot(1, Math.tan(pz * RAD));
      G.d.unten = G.d.aussen.map((g) => ({ ...g, z0: g.z0 - H0 })); G.d.licht = G.d.unten.slice(); G.d.ende = ['ueber', 'ueber']; G.d.og = Math.max(1.2, Math.min(oz, dach.o || 1.2)); G.d.H = dach.H;
      if (P.gauben.some((z) => z.seite === s && Math.abs(z.u - G.u) < (z.b + G.b) / 2 + 3)) { hinweis(`${name}: zu dicht an der nächsten Gaube und fehlt deshalb.`, 'warn'); return; }
      const w = P.waende.find((x) => x.id === s), gu = giebelUmriss(G.d).map(([rr, z]) => [G.u + rr, z]);
      w.zusatz = (w.zusatz || []).concat([[[gu[0][0], zT - 4], [gu[gu.length - 1][0], zT - 4], ...gu.slice().reverse().map(([u, z]) => [u, zT + z])]]);
      (zwerch[s] ||= []).push({ x: G.u / r.len, passt: (bb, hh, brr) => { const v1 = (H.sh + H.g * H.gh + brr + hh) * k - zT, rr = (bb * k) / 2; return (H.g * H.gh + H.sh + brr) * k > zT - H.gh * k * 0.7 && v1 + P.eng.sturz <= giebelHoehe(G.d, rr + P.eng.giebel) && v1 <= wert(G.d.licht, rr) + 0.3; } });
      P.gauben.push(G); return;
    }
    // Stehende Gaube: Front aus Jadeweiß in Feldern bis 18 mm, dahinter ein Schacht zum Lichtraum
    const rahmenB = 1.2, steg = 1.6, feldMax = 18, { gaubeB, gaubeH, gaubeLuft, grat: gratLuft, first, schritt } = P.eng, wunsch = Math.min(klemm(q.b * k, gaubeB, r.len - 14), q.art === 'sattel' ? 24 : Infinity);
    const qf = Math.max(P.eng.gaubeVorn, (dach.form === 'mansard' ? 0.18 : 0.45) * k), z0 = zO(qf), ts = q.art === 'schlepp' ? Math.min(Math.tan(15 * RAD), dach.t * 0.42) : 0;
    let passt = null, bg = wunsch;
    // so hoch wie möglich, dabei vollständig auf der Dachfläche: An Walmen läuft sie nach oben zu, notfalls wird die Gaube schmaler
    for (; !passt && bg >= gaubeB; bg = bg > gaubeB ? Math.max(gaubeB, bg * 0.85) : 0) {
      const kopf = q.art === 'sattel' ? bg / 2 + 1.7 : 1.6;
      const tiefe = (h) => { // wo trifft das Gaubendach auf das Hauptdach?
        const z1 = z0 + h + kopf; let lo = qf, hi = tief; if (zO(hi) < z1 + (hi - qf) * ts) return null;
        for (let j = 0; j < 40; j++) { const m = (lo + hi) / 2; if (zO(m) < z1 + (m - qf) * ts) lo = m; else hi = m; } return hi;
      };
      for (let hw = Math.min(1.3, H.gh * 0.52) * k; hw >= gaubeH && !passt; hw -= schritt) {
        const ende = tiefe(hw); if (ende == null || zO(ende) > dach.hf - first) continue;
        const grat = Math.max(1.25 * gratLuft, r.len / 2 - flaechenBreite(dach, xSeite, zO(ende)) + gratLuft); if (r.len - 2 * grat >= bg) passt = { hw, ende, grat, kopf, bg };
      }
    }
    if (!passt) { hinweis(`${name}: Dafür ist das Dach zu flach oder zu klein.`, 'warn'); return; }
    const { hw, ende, grat, kopf } = passt; bg = passt.bg; const n = Math.max(1, Math.ceil((bg - 2 * rahmenB + steg) / (feldMax + steg))), feld = (bg - 2 * rahmenB - (n - 1) * steg) / n;
    const u0 = G.u; G.u = klemm(G.u, grat + bg / 2, r.len - grat - bg / 2); if (p.modus === 'modell' && Math.abs(G.u - u0) > bg) { hinweis(`${name}: So nah am Dachrand ist kein Platz für sie, sie fehlt deshalb.`, 'warn'); return; }
    if (P.gauben.some((z) => z.seite === s && Math.abs(z.u - G.u) < (z.b + bg) / 2 + gaubeLuft)) { hinweis(`${name}: zu dicht an der nächsten Gaube und fehlt deshalb.`, 'warn'); return; }
    // Schacht bis zum Lichtraum: dort, wo er so hoch ist wie die Gaube
    let qs = tief; for (let m = qf + 2; m < tief; m += 0.5) if (zL(m) > z0 + hw) { qs = m + 1; break; }
    Object.assign(G, { b: bg, n, feld, steg, rahmenB, qf, z0, hw, ts, ende: ende + 1.5, kopf, qs: Math.min(qs, tief) });
    P.gauben.push(G);
  });

  // ------------------------------------------------------------------ Dachfenster
  p.dachfenster.forEach((q, i) => dachfensterPlan(P, q, i, hinweis));

  // ------------------------------------------------------------------ Fenster und Türen
  const belegt = {}, dicht = (s) => brand.has(s) && P.nachbarn[s].z > zT - 1.1 * k && P.nachbarn[s].u1 - P.nachbarn[s].u0 > 0.85 * R[s].len; // dicht: Der Nachbar deckt die ganze Wand zu
  for (const s of brand) if (!dicht(s)) { const n = P.nachbarn[s], g = zF.findIndex((z, i) => i > 0 && z + 0.9 * k > n.z + 1.5) - 1; (belegt[s] ||= []).push({ x0: n.u0 / k - 0.2, x1: n.u1 / k + 0.2, g: g < 0 ? 9 : g, g0: 0 }); }
  for (const A of P.anbauten) { const gmax = A.art === 'quer' ? 9 : Math.max(0, zF.findIndex((z, g) => g > 0 && z + 0.9 * k > A.z + A.hub) - 1); (belegt[A.seite] ||= []).push({ x0: A.u0 / k - 0.2, x1: A.u1 / k + 0.2, g: gmax, g0: A.stock || 0 }); }
  // liegt ein Giebelfenster ganz vor dem Lichtraum? (x in m, Unterkante und Höhe in m über Boden)
  const imLicht = (s, xm, bb, zu, hh) => {
    const ci = eigen(s), i = ci === 1 ? 1 : 0, um = xm * k - R[s].len / 2, v1 = (zu + hh) * k - zT;
    if (zu * k < 1) return false;
    for (const e of [-1, 1]) { const rr = Math.abs(um + (e * bb * k) / 2); if (v1 + P.eng.giebel > giebelHoehe(dach, rr + P.eng.schraeg, i) || v1 > wert(dach.licht, rr) + 0.2) return false; }
    return true;
  };
  const ctx = { belegt, giebel, zwerch, imLicht }, { eng } = P;
  P.auto = (s) => amHangVerteilt(P, s, autoOeffnungen(p, s, ctx), belegt[s] || []);
  for (const w of P.waende) {
    const s = w.id, liste = dicht(s) ? [] : p.seiten[s].auto ? P.auto(s) : p.seiten[s].liste || [], fertig = [];
    const nb = brand.has(s) && !dicht(s) ? P.nachbarn[s] : null; if (nb) { w.nachbar = nb; const z = Math.min(nb.z, 999) + 0.6; (w.frei ||= []).push([[nb.u0 - 0.8, P.boden - 1], [nb.u1 + 0.8, P.boden - 1], [nb.u1 + 0.8, z], [nb.u0 - 0.8, z]]); }
    if (dicht(s)) { w.brand = true; (w.frei ||= []).push([[-1, P.boden - 1], [w.len + 1, P.boden - 1], [w.len + 1, 999], [-1, 999]]); if (!p.seiten[s].auto && (p.seiten[s].liste || []).length) hinweis('An der Wand zum Nachbarhaus gibt es keine Fenster.'); }
    const hoeheBei = (u) => { let z = wandhoehe(w.oben, u); for (const c of w.zusatz || []) z = Math.max(z, hoeheKontur(c, u) - zT); return zT + z; };
    for (const [nr, o] of liste.entries()) {
      const ecke = o.a === 'tor' ? Math.min(eng.tor, eng.ecke) : eng.ecke, bb = klemm(o.b * k, eng.b, w.len - 2 * ecke + 0.2), boden = o.a === 'tuer' || o.a === 'tor' || o.a === 'terrasse', u = klemm(o.x * w.len, bb / 2 + ecke, w.len - bb / 2 - ecke);
      const v0 = o.g < 0 ? fussboden(P, -1) + Math.max(0, o.br) * k : zF[o.g] + (boden ? (o.g ? 0.6 : 0) : Math.max(o.br * k, 1.4)); let v1 = v0 + o.h * k;
      const decke = Math.min(o.g < 0 ? kellerdecke(P) : o.g < H.g - 1 ? zF[o.g + 1] - eng.sturz : Infinity, Math.min(hoeheBei(u - bb / 2 - eng.seite), hoeheBei(u), hoeheBei(u + bb / 2 + eng.seite)) - eng.sturz);
      v1 = Math.min(v1, decke); for (const A of P.anbauten) if (A.stock && A.seite === s && u + bb / 2 > A.u0 - 0.8 && u - bb / 2 < A.u1 + 0.8 && v0 < A.k0 - 6.2) v1 = Math.min(v1, A.k0 - 1.2); // unter einem Erker
      const X = { ...o, nr, u, b: bb, v0, v1, h: v1 - v0, ...(bb > o.b * k * 1.08 ? { breiter: true } : {}) };
      if (P.hang && X.h >= eng.h && !amHang(P, w, X)) { if (!p.seiten[s].auto) hinweis(`${OEFFNUNGEN[o.a].label} ${SEITEN[s].toLowerCase()}: liegt dort im Hang und fehlt deshalb.`, 'warn'); continue; }
      if (X.h < eng.h) { if (!p.seiten[s].auto) hinweis(`${OEFFNUNGEN[o.a].label} ${SEITEN[s].toLowerCase()}: ${o.h * k < eng.h ? ZU_KLEIN : 'passt dort nicht unter das Dach und fehlt deshalb.'}`, 'warn'); else if (o.h * k < eng.h) P.winzig = (P.winzig || 0) + 1; continue; }
      if (o.a === 'rund') { const d = Math.min(X.b, X.h); X.b = d; X.h = d; X.v1 = X.v0 + d; }
      if (nb && u + bb / 2 > nb.u0 - 1.4 && u - bb / 2 < nb.u1 + 1.4 && v0 < nb.z + 1.6) { if (!p.seiten[s].auto) hinweis(`${OEFFNUNGEN[o.a].label} ${SEITEN[s].toLowerCase()}: Dort steht das Nachbarhaus, es fehlt deshalb.`); continue; }
      const an = P.anbauten.find((A) => A.seite === s && u + bb / 2 > A.u0 - 0.8 && u - bb / 2 < A.u1 + 0.8 && !(A.stock && v1 <= A.k0 - 1.1) && v0 < A.z + (A.form === 'quer' ? 99 : A.hub));
      if (an) { if (!p.seiten[s].auto) hinweis(`${OEFFNUNGEN[o.a].label} ${SEITEN[s].toLowerCase()}: verdeckt vom Anbau und fehlt deshalb.`); continue; }
      if (fertig.some((q) => Math.abs(q.u - u) < (q.b + bb) / 2 + eng.luecke && v0 < q.v1 + eng.luecke && v1 > q.v0 - eng.luecke)) { if (!p.seiten[s].auto) hinweis(`${SEITEN[s]}: Zwei Öffnungen liegen übereinander, eine davon fehlt deshalb.`, 'warn'); continue; }
      fertig.push(X);
    }
    w.oeffnungen = P.hang ? nebenStufen(fertig) : fertig;
  }

  for (const A of [...P.anbauten, ...P.carports]) A.w = P.waende.find((x) => x.id === A.seite); anbauWaende(P);

  balkonPlan(P, hinweis, giebel);
  if (p.vordach !== 'kein') vordachPlan(P, hinweis);
  zapfen(P);

  // ------------------------------------------------------------------ Licht: Teelichtplätze und Höhe über dem Teelicht
  const iL = L - 2 * W, iB = B - 2 * W, lx = iL >= iB, langI = Math.max(iL, iB), nT = p.licht.teelicht ? (langI >= 104 && langI / Math.min(iL, iB) > 1.45 ? 2 : 1) : 0;
  P.teelichter = nT === 2 ? [-1, 1].map((e) => (lx ? [(e * iL) / 4, 0] : [0, (e * iB) / 4])) : nT ? [[0, 0]] : [];
  if (nT && Math.min(iL, iB) < D.teelicht + 1) { P.teelichter = []; if (!teil) hinweis('Für ein Teelicht ist das Haus zu schmal.', 'warn'); }
  const lichtOben = (x, y) => { // Unterkante des Dachs über einem Punkt (Haupthaus)
    if (dach.typ === 'platte') { const [cx, cy] = [[x, y], [y, -x], [-x, -y], [-y, x]][dreh]; return zT + (cy + dach.b) * dach.t; }
    const [cx, cy] = quer ? [y, -x] : [x, y]; let z = wert(dach.licht, Math.abs(cy)); if (dach.xlicht) z = Math.min(z, wert(dach.xlicht, Math.max(0, Math.abs(cx)))); return zT + Math.max(0, z);
  };
  P.lichtHoehe = P.teelichter.length ? Math.min(...P.teelichter.map(([x, y]) => Math.min(lichtOben(x, y), lichtOben(x + 5, y), lichtOben(x, y + 5)))) - P.boden + D.teelichtTief : 0;
  if (teil && P.lichtHoehe < 36) { P.teelichter = []; P.lichtHoehe = 0; } // Nebengebäude, in die kein übliches LED-Teelicht passt, bleiben dunkel
  if (P.teelichter.length && P.lichtHoehe < 47) hinweis(flach(P.lichtHoehe), 'warn');

  kabelPlan(P, hinweis);
  P.pfosten = carportPfosten(P);
  P.stufen = stufenPlan(P);
  if (!teil) nebenPlan(P);
  return P;
}
/** Freistehende Gebäude in eigener Lage planen. */
function nebenPlan(P) { const zahl = {}; P.nebenBau = P.p.neben.map((q, i) => { const n = (zahl[q.art] = (zahl[q.art] || (q.art === 'haus' ? 1 : 0)) + 1); return nebenbau(P.p, q, P.k, i, n > 1 ? `${NEBEN[q.art]} ${n}` : NEBEN[q.art]); }); }

/** Plan eines Hauses aus der Adresssuche: Grundriss und Dach Fläche für Fläche (echtplan.js), Zubehör wie im Baukasten. */
function baueEcht(p, groesse, hin, teil) {
  const P = rohbauEcht(p, groesse, hin, amHangStehen, tuerpunkt), hinweis = (text, art = 'info') => { if (!hin.some((h) => h.text === text)) hin.push({ art, text }); };
  kaminEcht(P); aufbautenEcht(P, hinweis); anbautenPlan(P, hinweis); for (const A of P.anbauten) A.w.zu.push([A.u0 - 0.8, A.u1 + 0.8, A.stock ? A.k0 - 1 : -199, A.z + A.hub + 0.6]);
  oeffnungenEcht(P, hinweis); anbauWaende(P); balkonPlan(P, hinweis, null); if (p.vordach !== 'kein') vordachPlan(P, hinweis); zapfen(P);
  lichtEcht(P, hinweis, teil); if (P.teelichter.length && P.lichtHoehe < 47) hinweis(flach(P.lichtHoehe), 'warn'); kabelPlan(P, hinweis);
  P.pfosten = carportPfosten(P); P.stufen = stufenPlan(P); if (!teil) nebenPlan(P); return P;
}
const flach = (h) => (h < 36 ? `Über dem Teelichtplatz sind nur ${Math.floor(h - 1)} mm Platz, dafür sind übliche LED-Teelichter zu hoch. Druck das Haus größer oder nimm eine Lichterkette mit dem Kabelausgang (beides in Schritt 7).` : `Über dem Teelichtplatz sind ${Math.floor(h - 1)} mm Platz. Übliche LED-Teelichter sind mit Flamme etwa 45 mm hoch, hier passt nur ein flacheres.`);
/** Löcher für die Zapfen der Balkone. */
function zapfen(P) { for (const q of P.balkone) (q.w.zapfen ||= []).push(...[-1, 1].map((e) => [q.u + e * (q.b / 2 - 4.5), q.z - 1.5])); }

function balkonPlan(P, hinweis, giebel) {
  const { p, k, zF, zT, dach, eigen } = P, H = p.haus;
  p.balkone.forEach((q, i) => {
    const s = q.seite, o = wandBei(P, s, q.x), w = o.w, z = zF[q.g], tt = Math.max(7, q.t * k); let bb = klemm(q.b * k, 14, w.len - 6); const u = klemm(o.u, bb / 2 + 3, w.len - bb / 2 - 3);
    if (w.nachbar && u + bb / 2 + 1 > w.nachbar.u0 && u - bb / 2 - 1 < w.nachbar.u1 && z - 4 < w.nachbar.z) { hinweis(`Balkon ${SEITEN[s].toLowerCase()}: Dort steht das Nachbarhaus.`, 'warn'); return; }
    if (w.len < 20 || z + 6 > zT + wandhoehe(w.oben, u) || (giebel && q.g >= H.g && !giebel[s] && dach.typ === 'kappe')) { hinweis(`Balkon ${SEITEN[s].toLowerCase()}: In dieser Höhe ist dort keine Wand.`, 'warn'); return; }
    if (P.anbauten.concat(P.carports).some((A) => A.w === w && u + bb / 2 > A.u0 - A.ue - 0.6 && u - bb / 2 < A.u1 + A.ue + 0.6 && (A.art === 'quer' ? Infinity : A.oben ?? A.z + 2.0) + 2.8 > z) || (w.zu || []).some(([a, c, y0, y1]) => u + bb / 2 + 1 > a && u - bb / 2 - 1 < c && z - 3.5 < y1 && z + 10 > y0)) { hinweis(`Balkon ${SEITEN[s].toLowerCase()}: Dort steht ein Anbau oder Carport.`, 'warn'); return; }
    if (P.balkone.some((x) => x.w === w && x.g === q.g && Math.abs(x.u - u) < (x.b + bb) / 2 + 1)) return;
    if (P.hang && Math.max(vorDerWand(P, w.r, u - bb / 2, u + bb / 2)[1], vorDerWand(P, w.r, u - bb / 2, u + bb / 2, tt)[1]) > z - 4) { hinweis(`Balkon ${SEITEN[s].toLowerCase()}: Dort reicht der Hang bis an den Balkon.`, 'warn'); return; }
    // das Geländer bleibt unter dem Dachüberstand, im Giebel wird der Balkon dafür notfalls schmaler
    const oben = z - 0.4 + Math.max(8, 0.95 * k) + 0.6 + (dach.typ === 'platte' && eigen(s) === 0 ? dach.o * dach.t : 0), unterDach = (b2) => [-1, 1].every((e) => oben < zT + wandhoehe(w.oben, u + (e * b2) / 2));
    while (bb > 14 && !unterDach(bb)) bb -= 1;
    if (!unterDach(bb)) { hinweis(`Balkon ${SEITEN[s].toLowerCase()}: Dort ist er dem Dach im Weg.`, 'warn'); return; }
    P.balkone.push({ i, seite: s, g: q.g, u, b: bb, t: tt, z, w }); (w.frei ||= []).push([[u - bb / 2 - 0.4, z - 2.8], [u + bb / 2 + 0.4, z - 2.8], [u + bb / 2 + 0.4, z - 0.1], [u - bb / 2 - 0.4, z - 0.1]]);
  });
}

/** Kabelausgang für Lichterkette oder USB-LED, am liebsten hinten nahe einer Ecke. */
function kabelPlan(P, hinweis) {
  P.kabel = null; if (!P.p.licht.kabel) return; const halb = D.kabel / 2 + 3;
  for (const s of ['h', 'l', 'r', 'v']) for (const w of P.waende.filter((x) => x.haupt && x.seite === s)) {
    if (P.kabel || P.brand.has(s) || (P.echt && !w.segmente.every((g) => g.T === P.lichtteil))) continue; const zu = [...P.anbauten.concat(P.carports).filter((A) => A.w === w && !A.stock).map((A) => [A.u0 - 2, A.u1 + 2]), ...(w.zu || []).filter((q) => q[2] < 9 && q[3] > P.boden).map((q) => [q[0] - 1, q[1] + 1]), ...w.oeffnungen.filter((o) => o.v0 < (P.hang ? vorDerWand(P, w.r, o.u - o.b / 2 - 5, o.u + o.b / 2 + 5)[1] : 0) + 9).map((o) => [o.u - o.b / 2 - 2.5, o.u + o.b / 2 + 2.5])];
    for (let d = 12; d <= w.len / 2 && !P.kabel; d += 2) for (const u of [w.len - d, d]) if (!P.kabel && !zu.some(([a, c]) => u + halb > a && u - halb < c)) P.kabel = { seite: s, u, r: w.r, z: vorDerWand(P, w.r, u - halb, u + halb)[1] };
  }
  if (!P.kabel) hinweis('Für den Kabelausgang ist an keiner Wand Platz.', 'warn');
}

/**
 * Dachfenster: Die Öffnung steht senkrecht zur Dachfläche. Lage u längs der Wand, l0 = untere Kante der Öffnung auf der
 * Schräge ab der Traufe (oder dem Knick). Auf flachen Dächern (Platte) stehen u und v im Achsenkreuz der Platte.
 */
function dachfensterPlan(P, q, i, hinweis) {
  const { dach: d, k } = P, { minB: MIN_B, minH: MIN_H, masse: fensterMasse } = fensterart(P.p), s = q.seite, ci = P.eigen(s), r = P.R[s], name = d.typ === 'platte' ? 'Dachfenster' : `Dachfenster ${SEITEN[s].toLowerCase()}`, b = Math.max(MIN_B, q.b * k); let h = Math.max(MIN_H, q.h * k);
  // nächste freie Stelle: erst wie gewünscht, dann in kleinen Schritten daneben
  const suche = (u, l, ur, lr, frei) => { const A = []; for (let a = -16; a <= 16; a++) for (let c = -8; c <= 8; c++) A.push([a * 1.5, c * 1.5, Math.abs(a) + 1.4 * Math.abs(c)]); A.sort((x, y) => x[2] - y[2]); for (const [a, c] of A) { const uu = klemm(u + a, ur[0], ur[1]), ll = klemm(l + c, lr[0], lr[1]); if (frei(uu, ll)) return [uu, ll]; } return null; };
  if (d.typ === 'platte') { // Lichtkuppel im Flachdach oder Fenster im Pultdach
    const lang = (2 * d.b) / Math.cos(d.p * RAD), rand = d.form === 'flach' ? D.wand + 0.7 : D.wand + 0.5, um = d.a - rand - b / 2, v0 = rand, v1 = lang - rand; h = Math.min(h, v1 - v0); if (um < 0 || h < MIN_H) { hinweis(`${name}: Dafür ist das Dach zu klein.`, 'warn'); return; }
    const wx = (q.x - 0.5) * P.L, wy = (q.y - 0.5) * P.B, [cx, cy] = [[wx, wy], [wy, -wx], [-wx, -wy], [-wy, wx]][d.dreh], K = P.kamin;
    const o = suche(cx, (cy + d.b) / Math.cos(d.p * RAD), [-um, um], [v0 + h / 2, v1 - h / 2], (u, v) => !(K && Math.abs(u - K.x) < (b + K.b) / 2 + 1.6 && Math.abs(v - (K.y + d.b) / Math.cos(d.p * RAD)) < h / 2 + K.t / 2 / Math.cos(d.p * RAD) + 1.6) && !P.dachfenster.some((x) => Math.abs(x.u - u) < (x.b + b) / 2 + 1.6 && Math.abs(x.v - v) < (x.h + h) / 2 + 1.6));
    if (!o) { hinweis(`${name}: kein freier Platz auf dem Dach, es fehlt deshalb.`, 'warn'); return; }
    P.dachfenster.push({ i, seite: s, ci, platte: true, u: o[0], v: o[1], b, h, lippe: D.dachhaut, M: fensterMasse(b, h) }); return;
  }
  const xSeite = ci % 2 === 1; if (xSeite && d.enden[ci === 1 ? 1 : 0] !== 'walm') { hinweis(`${name}: Dort ist der Giebel, Dachfenster sitzen auf den Dachflächen.`, 'warn'); return; }
  const lin = xSeite ? d.xaussen : d.aussen, tief = xSeite ? d.a : d.b, F = (d.knick ? [[d.c0, d.knick.z, lin[0]], [d.knick.z, d.hf, lin[1]]] : [[d.c0, d.hf, lin[0]]]).map(([z0, z1, g]) => { const s0 = Math.sin(Math.atan(g.t)); return { z0, z1, s: s0, c: Math.cos(Math.atan(g.t)), r0: rBei([g], z0), lang: (z1 - z0) / s0, first: z1 === d.hf }; });
  const summe = F.reduce((x, f) => x + f.lang, 0); let l = q.y * summe, f = F[0]; if (F.length > 1 && l > F[0].lang) { l -= F[0].lang; f = F[1]; }
  // Spielraum auf der Schräge: unten über der Wand frei in den Lichtraum, oben Abstand zum First oder Knick
  const grenzen = (g) => { const u = Math.max(2.3, (g.r0 - (tief - D.wand - 0.9)) / g.c + 0.9), n = d.H + 2.4, o1 = g.lang - (g.first ? (d.deckung === 'reet' ? 6 : 3.4) : 2.4), o2 = g.first ? (g.r0 - rBei(lin, d.hf - 1e-6) - 0.8 - n * g.s) / g.c - 0.9 + 1 : o1; return [u, Math.min(o1, o2)]; };
  let G = grenzen(f); if (G[1] - G[0] < MIN_H - 0.8) { f = F.find((g) => { const x = grenzen(g); return x[1] - x[0] >= MIN_H - 0.8; }); if (f) { G = grenzen(f); l = (G[0] + G[1]) / 2; } }
  if (!f) { hinweis(`${name}: Dafür ist die Dachfläche zu klein.`, 'warn'); return; }
  h = Math.min(h, G[1] - G[0] + 0.8); const M = fensterMasse(b, h), z = (x) => f.z0 + x * f.s, ab = (x) => tief - f.r0 + x * f.c; // ab: Abstand nach innen von der Wand
  const seitlich = (l0) => { const zo = z(l0 + M.ho + 1.3); return Math.min(flaechenBreite(d, xSeite, zo) - (d.ende.some((e) => e === 'walm' || e === 'krueppel') || xSeite ? 2.8 : 0), (xSeite ? d.b : d.a) - D.wand - 1) - b / 2 - 0.3; };
  const K = P.kamin && [[P.kamin.x + d.a, P.kamin.y + d.b, 0], [P.kamin.y + d.b, d.a - P.kamin.x, 1], [d.a - P.kamin.x, d.b - P.kamin.y, 0], [d.b - P.kamin.y, P.kamin.x + d.a, 1]][ci], kb = K && (K[2] ? P.kamin.t : P.kamin.b), kt = K && (K[2] ? P.kamin.b : P.kamin.t);
  const frei = (u, l0) => {
    const se = seitlich(l0); if (se < 0 || Math.abs(u - r.len / 2) > se) return false; const q0 = ab(l0 - 1.1), q1 = ab(l0 + M.ho + 1.3), nah = (x, bb) => Math.abs(x - u) < (bb + b) / 2 + 1.4; if (xSeite && q1 > 2 * d.a - D.wand - 2.4) return false; // schmales Haus: gegenüber steht schon die Wand zum Nachbarn
    if (K && nah(K[0], kb) && q0 < K[1] + kt / 2 + 1.2 && q1 > K[1] - kt / 2 - 1.2) return false;
    for (const x of P.dachfenster) if (x.seite === s && nah(x.u, x.b) && q0 < x.q1 + 1 && q1 > x.q0 - 1) return false;
    for (const x of P.gauben) if (x.seite === s) { if (x.art !== 'zwerch' && x.art !== 'quer') { if (nah(x.u, x.b + 1.6) && q0 < x.ende + 0.8 && q1 > x.qf - 1.8) return false; continue; } let qt = 0; while (qt < tief && wert(lin, tief - qt) < x.d.hf) qt += 0.5; const w = (x.d.b + x.d.o) * Math.max(0, 1 - Math.max(0, q0) / Math.max(1, qt)); if (q0 < qt + 1 && nah(x.u, 2 * w)) return false; }
    return true;
  };
  const m = Math.max(0, seitlich(G[0])), o = suche(q.x * r.len, l - M.ho / 2, [r.len / 2 - m, r.len / 2 + m], [G[0], G[1] - M.ho - 1 + 0.8], frei);
  if (!o) { hinweis(`${name}: kein freier Platz auf der Dachfläche, es fehlt deshalb.`, 'warn'); return; }
  const [u, l0] = o; P.dachfenster.push({ i, seite: s, ci, u, l0, r0: f.r0, z0: f.z0, s: f.s, c: f.c, b, h, lippe: d.H, M, tief, q0: ab(l0 - 1.1), q1: ab(l0 + M.ho + 1.3), unten: z(l0 - 0.8), oben: z(l0 + M.ho + 1), basis: f === F[0] ? 0 : F[0].lang, summe }); // basis, summe: für das Ziehen in der Fassadenansicht
}

/** Vordach über jeder Haustür: eigenes Teil, das mit zwei Zapfen in der Wand steckt. z = Unterkante an der Traufe. */
function vordachPlan(P, hinweis) {
  const { p, k, dach: d } = P; let da = false;
  for (const w of P.waende.filter((x) => x.haupt)) for (const o of w.oeffnungen.filter((x) => x.a === 'tuer' && x.g === 0)) {
    da = true; const z = o.v1 + 1.9, t = klemm(1.15 * k, 8.5, 15), tr = P.eigen(w.id) === 0 && d.typ === 'platte' ? d.o * d.t : 0, st = 0.5 * t, name = `Vordach ${SEITEN[w.seite].toLowerCase()}`;
    // Breite: bis zum nächsten Fenster, das so hoch reicht wie die Stützwinkel
    let halb = Math.max(o.b / 2 + 3.4, 1.05 * k); for (const x of w.oeffnungen) if (x !== o && x.v1 + 1.6 > z - st && x.v0 - 1.6 < z + 2) halb = Math.min(halb, Math.abs(x.u - o.u) - x.b / 2 - 1.8); halb = Math.min(halb, o.u - 1.6, w.len - o.u - 1.6); // die Zapfen bleiben neben der Seitenwand
    for (const A of P.anbauten.concat(P.carports)) if (A.w === w) halb = Math.min(halb, Math.max(A.u0 - o.u, o.u - A.u1) - A.ue - 1); for (const q of P.balkone) if (q.w === w && q.z - 3.4 < z + 2.6) halb = Math.min(halb, Math.abs(q.u - o.u) - q.b / 2 - 1);
    if (P.echt) { const eng = (h) => { const Q = feld(w.r, o.u - h, o.u + h, 0.4, t); return P.stuecke.some((x) => zuNah(x.Q, Q, 0.3)) || P.raender.some((x) => x.z0 < z + 4 && x.z1 > z - st && zuNah(x.Q, Q, 0.3)) || P.anbauten.concat(P.carports).some((A) => A.w !== w && (A.oben ?? A.z + 3) > z - st && zuNah([[A.x0 - A.ue, A.y0 - A.ue], [A.x1 + A.ue, A.y0 - A.ue], [A.x1 + A.ue, A.y1 + A.ue], [A.x0 - A.ue, A.y1 + A.ue]], Q, 0.3)); }; while (halb > 5 && eng(halb)) halb -= 0.5; } // andere Dachteile daneben, Anbauten und Carports an der Wand nebenan
    if (halb < o.b / 2 + 2.2 || halb < 5.6) { hinweis(`${name}: neben der Haustür ist dafür zu wenig Platz.`, 'warn'); continue; }
    // Höhe: bis zur Traufe, zum nächsten Fenster oder Balkon darüber
    let frei = P.zT + Math.min(wandhoehe(w.oben, o.u - halb), wandhoehe(w.oben, o.u), wandhoehe(w.oben, o.u + halb)) - tr - z - 0.8; for (const x of w.oeffnungen) if (x !== o && Math.abs(x.u - o.u) < x.b / 2 + halb + 1 && x.v0 > z) frei = Math.min(frei, x.v0 - 1.7 - z); for (const q of P.balkone) if (q.w === w && Math.abs(q.u - o.u) < q.b / 2 + halb + 1) frei = Math.min(frei, q.z - 3.2 - z);
    let art = p.vordach, neig = art === 'giebel' ? 42 : art === 'pult' ? 20 : 0; const hoch = () => 1.8 / Math.cos(neig * RAD) + (art === 'giebel' ? halb : art === 'pult' ? t : 0) * Math.tan(neig * RAD) + (art === 'giebel' ? 0.4 : 0);
    while (neig > (art === 'giebel' ? 24 : 8) && hoch() > frei) neig -= 1; if (hoch() > frei) { art = 'flach'; neig = 0; }
    if (hoch() > frei) { hinweis(`${name}: über der Haustür ist dafür zu wenig Platz.`, 'warn'); continue; }
    const tan = Math.tan(neig * RAD), cos = Math.cos(neig * RAD), zu = halb - 3.2, V = { seite: w.seite, w, u: o.u, b: 2 * halb, t, z, art, neig, hoch: hoch(), st }; V.zapfen = art === 'giebel' ? 3.2 * tan + 0.9 / cos : art === 'pult' ? t * tan + 0.9 : 0.9;
    P.vordaecher.push(V); (w.zapfen ||= []).push([o.u - zu, z + V.zapfen], [o.u + zu, z + V.zapfen]);
    (w.frei ||= []).push([[o.u - halb - 0.4, z - 0.4], [o.u + halb + 0.4, z - 0.4], [o.u + halb + 0.4, z + V.hoch + 0.4], [o.u - halb - 0.4, z + V.hoch + 0.4]], ...[-1, 1].map((e) => { const a = o.u + e * (halb + 0.4), c = o.u + e * (halb - 2.2); return [[Math.min(a, c), z - st - 0.4], [Math.max(a, c), z - st - 0.4], [Math.max(a, c), z], [Math.min(a, c), z]]; }));
  }
  if (!da) hinweis('Das Vordach sitzt über der Haustür, hier fehlt aber eine Haustür.', 'warn');
}

/** Stufen vor Türen, die über dem Rasen liegen. Sie gehören zum Hauskörper. */
function stufenPlan(P) {
  const out = [];
  for (const w of P.waende) for (const f of w.oeffnungen) {
    if (f.g > 0 || (f.a !== 'tuer' && f.a !== 'terrasse')) continue; const [zt] = vorDerWand(P, w.r, f.u - f.b / 2, f.u + f.b / 2, 2.5), hoch = f.v0 - zt; if (hoch < 1) continue; // zt: Gelände vor der Tür
    const mo = P.p.modus === 'modell', n = mo ? Math.min(14, Math.max(1, Math.round(hoch / Math.max(0.8, 0.18 * P.k)))) : P.hang && hoch > 6.6 ? Math.min(9, Math.ceil(hoch / 3.2)) : f.a === 'tuer' && hoch > 3.4 ? 2 : 1, t = mo ? Math.max(2.2, 0.36 * P.k) : 4, tritt = mo ? Math.max(1.4, 0.28 * P.k) : 3.4; let u0 = f.u - f.b / 2 - 1.6, u1 = f.u + f.b / 2 + 1.6;
    // Pfosten eines Carports: Stufe daneben enden lassen; steht er mitten davor, bekommt sie ein Loch (bau.js)
    for (const [x, y] of P.pfosten) { const dx = x - w.r.o[0], dy = y - w.r.o[1], pu = dx * w.r.u[0] + dy * w.r.u[1], pw = dx * w.r.n[0] + dy * w.r.n[1]; if (pw < 0 || pw > 10 || pu + 2.2 < u0 || pu - 2.2 > u1) continue; if (pu > f.u + f.b * 0.25) u1 = pu - 2.2; else if (pu < f.u - f.b * 0.25) u0 = pu + 2.2; }
    for (let i = 0; i < n; i++) out.push({ r: w.r, u0, u1, t: t + tritt * i, z: f.v0 - 0.2 - (i * (hoch - 0.2)) / n });
  }
  return out;
}

const carportPfosten = (P) => P.carports.flatMap((A) => pfosten((A.x1 - A.x0) / 2, (A.y1 - A.y0) / 2).map(([x, y]) => [x + (A.x0 + A.x1) / 2, y + (A.y0 + A.y1) / 2]));
/** Pfosten eines Carports mit den halben Maßen b × t, von der Mitte aus. */
export const pfosten = (b, t) => [[-b + 2.6, -t + 2.6], [b - 2.6, -t + 2.6], [-b + 2.6, t - 2.6], [b - 2.6, t - 2.6]];

/** Höhe der Wandoberkante (über der Traufe) an der Stelle u; oben = Punkte [u, z]. */
export function wandhoehe(oben, u) {
  if (u <= oben[0][0]) return oben[0][1];
  for (let i = 1; i < oben.length; i++) if (u <= oben[i][0]) { const [a, za] = oben[i - 1], [b, zb] = oben[i]; return b - a < 1e-9 ? Math.max(za, zb) : za + ((zb - za) * (u - a)) / (b - a); }
  return oben[oben.length - 1][1];
}
function hoeheKontur(c, u) {
  let z = -Infinity;
  for (let i = 0; i < c.length; i++) { const [a, za] = c[i], [b, zb] = c[(i + 1) % c.length]; if ((u >= a && u <= b) || (u >= b && u <= a)) z = Math.max(z, Math.abs(b - a) < 1e-9 ? Math.max(za, zb) : za + ((zb - za) * (u - a)) / (b - a)); }
  return z;
}

/** Fenster, Türen und Tore der Anbauten nach Regel. */
function anbauOeffnungen(P, A, w, lage) {
  if (A.art === 'quer') { // Querbau: Fenster in jedem Geschoss, im Giebel eines, wenn es passt
    const { k } = P, H = P.p.haus, modern = P.p.fassade.fenster === 'eins', len = w.len, { eng } = P, frei = len - 2 * eng.ecke - 0.2, n = frei < eng.b + 0.5 ? 0 : Math.max(1, Math.round(len / (3.1 * k))), b = Math.min((modern ? 1.7 : 1.2) * k, (frei / n) * 0.72), h = (modern ? 1.55 : 1.35) * k, br = (modern ? 0.7 : 0.9) * k;
    for (let g = 0; g < H.g; g++) for (let i = 0; i < n; i++) { const v0 = P.zF[g] + br, v1 = Math.min(v0 + h, (g < H.g - 1 ? P.zF[g + 1] : A.z) - eng.sturz); if (b >= eng.b - 0.5 && v1 - v0 >= eng.h) w.oeffnungen.push({ a: 'fenster', g, u: (len * (i + 0.5)) / n, b, v0, v1, h: v1 - v0 }); }
    if (lage === 'a') for (const [bb, hh, zz] of [[1.2, 1.3, 0.8], [1, 1.1, 0.6], [0.8, 0.9, 0.4]]) { const v0 = Math.max(P.zF[H.g] + zz * k, A.z - (P.zF[H.g] < A.z - 3 * k ? 0 : 99)), v1 = v0 + hh * k, r = (bb * k) / 2; if (v1 - A.z + eng.sturz <= giebelHoehe(A.d, r + eng.giebel, 1) && v1 - A.z <= wert(A.d.licht, r) + 0.3) { w.oeffnungen.push({ a: 'fenster', g: H.g, u: len / 2, b: bb * k, v0, v1, h: hh * k }); break; } }
    return;
  }
  const { k, eng } = P, len = w.len, vorn = w.r.n[1] < -0.5, z0 = A.zA + 0.4, hoch = A.z;
  const dazu = (a, u, b, v0, h) => { const v1 = Math.min(v0 + h, hoch - eng.sturz); if (b >= eng.b - 0.5 && v1 - v0 >= eng.h) w.oeffnungen.push({ a, g: 0, u, b, v0, v1, h: v1 - v0 }); };
  if (A.art === 'garage') {
    // Tor nach vorn, bei Garagen hinter dem Haus nach außen
    const torSeite = A.seite === 'v' || A.seite === 'h' ? 'a' : vorn ? lage : null;
    if (lage === torSeite) { const doppelt = len / k > 5.2, b = Math.min(len - 2 * eng.tor, (doppelt ? 4.8 : 2.5) * k); dazu('tor', len / 2, b, z0, 2.15 * k); w.tor = true; }
    else if (len > eng.lang) dazu('fenster', len / 2, Math.min(1.1 * k, len - 2 * eng.ecke - 1.8), A.zA + 1.35 * k, 0.7 * k);
    return;
  }
  if (A.art === 'winter') { w.glas = true; return; }
  if (A.art === 'erker') { // vorn große Fenster nebeneinander, an den Seiten je ein schmales, wenn die Tiefe reicht
    const v0 = P.zF[A.stock] + A.zA + 0.7 * k, h = Math.min(1.6 * k, hoch - eng.sturz - 0.2 - v0), rand = Math.min(lage === 'a' ? 3.0 : 3.4, eng.ecke), frei = len - rand - (lage === 'a' ? rand : 1.5), n = lage === 'a' ? Math.max(1, Math.round(frei / Math.max(eng.fach, 1.05 * k))) : 1, b = (frei - (n - 1) * 1.8) / n, m = lage === 'l' ? (1.5 + len - rand) / 2 : lage === 'r' ? (rand + len - 1.5) / 2 : len / 2;
    if (b >= Math.min(4.4, eng.b) && h >= eng.h) for (let i = 0; i < n; i++) w.oeffnungen.push({ a: 'fenster', g: A.stock, u: m + (i - (n - 1) / 2) * (b + 1.8), b, v0, v1: v0 + h, h });
    return;
  }
  const n = Math.max(0, Math.floor((len - 2 * eng.ecke + 2.2) / (2.5 * k))) || (len > eng.kurz ? 1 : 0), b = Math.min(1.2 * k, len - 2 * eng.ecke - 1.8), zF = P.zF[0] + A.zA;
  for (let i = 0; i < n; i++) dazu('fenster', (len * (i + 0.5)) / n, b, zF + 0.85 * k, 1.25 * k);
}

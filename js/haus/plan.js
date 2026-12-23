// plan.js – aus den Angaben (Meter) wird der Bauplan des Modells (Millimeter): Maßstab, Wände, Dach, Fenster, Gauben,
// Anbauten. Reine Zahlen ohne Geometriekern, damit auch Oberfläche und Tests den Plan lesen können.
//
// Lage: Vorn ist −y, rechts +x, oben +z; z = 0 ist die Rasenkante. Jede Wand hat ein eigenes Achsenkreuz:
// u läuft von außen gesehen von links nach rechts, v nach oben (= z), w nach außen.
import { DRUCK as D, SEITENFOLGE, OEFFNUNGEN, SEITEN, GAUBEN, ANBAUTEN, zufall } from '../params.js';

const RAD = Math.PI / 180;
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
 */
export function dachplan({ form, neigung, a, b, ueber, enden, deckung, k }) {
  if (form === 'flach' || form === 'pult') {
    const p = form === 'flach' ? 0 : neigung, t = Math.tan(p * RAD), dick = 3.0;
    return { typ: 'platte', form, p, t, a, b, o: ueber, dick, hoch: 2 * b * t, hf: 2 * (b + ueber) * t + dick / Math.cos(p * RAD), deckung };
  }
  const H = deckung === 'reet' ? D.dachhaut + 0.8 : D.dachhaut, q = Math.tan(HANG * RAD);
  let p = neigung, o = ueber;
  if (form === 'zelt') p = neigung;
  const t = Math.tan(p * RAD);
  const ende = enden || (form === 'walm' || form === 'zelt' || form === 'mansard' ? ['walm', 'walm'] : form === 'krueppel' ? ['krueppel', 'krueppel'] : ['giebel', 'giebel']);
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
    xa = [linie(a + o, c0, t), linie(a + o - h1 / t, c0 + h1, t2)]; fx = a - b;
  } else {
    hf = c0 + (Math.min(form === 'zelt' ? a : Infinity, b) + o) * t;
    ya = [linie(b + o, c0, (hf - c0) / (b + o))];
    if (form === 'zelt') { xa = [linie(a + o, c0, (hf - c0) / (a + o))]; fx = 0; }
    else if (ende.includes('walm')) { xa = [linie(a + o, c0, t)]; fx = a - b; }
  }
  const D0 = { typ: 'kappe', form, p, t, a, b, o, c0, hf, H, deckung, enden: ende, fx: Math.max(0, fx), knick: y2, aussen: ya, unten: ya.map(tiefer), licht: ya.map((g, i) => steiler(g, i === ya.length - 1 ? 0 : 0)) };
  if (form === 'mansard') D0.licht = [tiefer(ya[0]), steiler(ya[1], 0)];
  if (xa) { D0.xaussen = xa; D0.xlicht = form === 'mansard' ? [tiefer(xa[0]), steiler(xa[1], D0.fx)] : xa.map((g) => steiler(g, D0.fx)); }
  // Überstand am Giebel nur bei steilen Dächern, sonst steht die Giebelwand bündig bis über die Ziegel
  const steil = p >= D.giebelAb;
  D0.ende = ende.map((e) => (e === 'giebel' ? (steil && o > 0.4 ? 'ueber' : 'buendig') : e === 'krueppel' && !steil ? 'buendig' : e));
  D0.og = steil ? Math.max(1.2, o) : 0;
  if (D0.ende.includes('krueppel')) {
    // Krüppelwalm: oberes Drittel des Giebels abgewalmt; seine Unterkante steigt unter 45° nach außen
    // und höchstens so breit, dass die Düse die Strecke über der Giebelwand frei überbrücken kann (36 mm)
    const zk = Math.max(c0 + (hf - c0) * 0.62, hf - 18 * t);
    D0.kw = { z: zk, t, wand: zk - D0.og }; // Traufe des Walms, Oberkante der Giebelwand
  }
  return D0;
}
const rBei = (linien, z) => Math.min(...linien.map((g) => g.r0 + (g.z0 - z) / g.t));
/** Halbe Breite einer Dachfläche in der Höhe z: Zwischen Walmen läuft sie nach oben zu. xSeite: die Walmfläche selbst. */
export function flaechenBreite(d, xSeite, z) {
  if (xSeite) return rBei(d.aussen, z);
  return Math.min(...[0, 1].map((i) => (d.ende[i] === 'walm' ? rBei(d.xaussen, z) : d.ende[i] === 'krueppel' && z > d.kw.z ? d.a + d.og - (z - d.kw.z) / d.kw.t : d.a)));
}
/** Höhe der Giebelwand über der Traufe beim Abstand r von der Giebelmitte. */
export function giebelHoehe(d, r, i = 0) {
  if (d.ende[i] === 'buendig') return Math.max(0, wert(d.aussen, r) + 0.6);
  let z = wert(d.unten, r);
  if (d.ende[i] === 'krueppel') z = Math.min(z, d.kw.wand);
  return Math.max(0, z);
}
/** Umriss der Giebelfläche als Punkte [r, z] für r von −b bis b (ohne Unterkante). */
export function giebelUmriss(d, i = 0) {
  const L = d.ende[i] === 'buendig' ? d.aussen.map((g) => ({ ...g, z0: g.z0 + 0.6 })) : [...d.unten];
  if (d.ende[i] === 'krueppel') L.push({ r0: 0, z0: d.kw.wand, t: 0 });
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
const MAX_PLATTE = 232; // größte Kante der Grundplatte (Druckbett 256 mm mit Rand)
const MAX_HOCH = 240; // höchste Hauswand (Druckraum 250 mm)
const WMIN = 47; // kleinste Hausbreite, in die ein Teelicht passt

/** Fenster und Türen nach Regel verteilen (Angaben in Metern, Lage als Anteil der Wandbreite). */
export function autoOeffnungen(p, s, ctx) {
  const e = p.seiten[s], out = [], H = p.haus, W = s === 'v' || s === 'h' ? H.l : H.b, modern = p.fassade.fenster === 'eins', n = e.n;
  const achse = n ? W / n : W, b = modern ? Math.min(2.2, Math.max(0.9, achse * 0.58)) : Math.min(p.fassade.fenster === 'zwei' ? 1.3 : 1.2, Math.max(0.8, achse * 0.52)), h = modern ? 1.55 : 1.35, br = modern ? 0.7 : 0.9;
  const belegt = ctx.belegt[s] || [], bal = p.balkone.filter((x) => x.seite === s);
  const frei = (x, bb, g) => !belegt.some((q) => g <= q.g && x * W + bb / 2 > q.x0 && x * W - bb / 2 < q.x1);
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

/** Bauplan des ganzen Modells. Hinweise stehen in plan.hinweise (Texte für die Oberfläche). */
export function bauplan(p) {
  const hin = [], H = p.haus, lang = Math.max(H.l, H.b), kurz = Math.min(H.l, H.b);
  let groesse = p.groesse;
  const noetig = (WMIN * lang) / kurz;
  if (p.licht.teelicht && groesse < noetig) { groesse = Math.min(180, Math.ceil(noetig)); hin.push({ art: 'info', text: `Das Haus wird ${groesse} mm lang gedruckt, damit das Teelicht hineinpasst.` }); }
  // Grundplatte muss aufs Druckbett: bei großen Anbauten entsprechend kleiner
  // und die Wände dürfen nicht höher werden, als der Drucker druckt
  let eng = null;
  for (let runde = 0; runde < 7; runde++) {
    const P = baue(p, groesse, hin.slice()), m = Math.max(P.platte.x1 - P.platte.x0, P.platte.y1 - P.platte.y0), h = Math.max(...P.waende.flatMap((w) => [...w.umriss, ...(w.zusatz || []).flat()].map((q) => q[1]))) - P.boden + D.federHoehe;
    if (m <= MAX_PLATTE + 0.01 && h <= MAX_HOCH) return P;
    if (!eng) hin.push((eng = { art: 'info', text: '' })); const breit = MAX_PLATTE / m, hoch = MAX_HOCH / h; groesse = Math.floor(groesse * Math.min(0.985, breit, hoch));
    eng.text = breit < hoch ? `Mit Anbauten und Garten passt das Haus nur mit ${groesse} mm Länge auf eine Druckplatte und wird deshalb kleiner gedruckt.` : `Das Haus ist so hoch, dass es nur mit ${groesse} mm Länge in den Drucker passt, und wird deshalb kleiner gedruckt.`;
  }
  return baue(p, groesse, hin);
}

function baue(p, groesse, hin) {
  const H = p.haus, k = groesse / Math.max(H.l, H.b), W = D.wand, L = H.l * k, B = H.b * k;
  const zF = []; for (let g = 0; g <= H.g + 1; g++) zF.push((H.sh + g * H.gh) * k); // Fußböden
  const F = p.dach.form, zT = (H.sh + H.g * H.gh + H.ks) * k; // Traufe
  // Dach in eigener Lage (First längs x); dreh: Vierteldrehungen gegen den Uhrzeigersinn
  let dreh = p.dach.dreh;
  if (['walm', 'zelt', 'mansard'].includes(F)) dreh = L >= B ? 0 : 1;
  const quer = dreh % 2 === 1, a = (quer ? B : L) / 2, b = (quer ? L : B) / 2;
  const dach = dachplan({ form: F, neigung: p.dach.neigung, a, b, ueber: p.dach.ueber * k, deckung: p.dach.deckung, k });
  dach.dreh = dreh; dach.z = zT;
  const R = rahmen(-L / 2, -B / 2, L / 2, B / 2), idx = (s) => SEITENFOLGE.indexOf(s), eigen = (s) => (idx(s) - dreh + 4) % 4; // Seite im Achsenkreuz des Dachs
  const P = { p, k, groesse, L, B, W, zF, zT, dach, R, eigen, hinweise: hin, waende: [], anbauten: [], carports: [], gauben: [], balkone: [], boden: -D.rasen };
  const hinweis = (text, art = 'info') => { if (!hin.some((h) => h.text === text)) hin.push({ art, text }); };

  // ------------------------------------------------------------------ Anbauten
  // Platz neben den schon gesetzten Anbauten, samt Dachüberständen (ue). Ein Querbau trägt sein Dach höher, dort zählt nur die Wand
  const frei = (x0, y0, x1, y1, ue, quer = false) => !P.anbauten.concat(P.carports).some((z) => { const g = (quer === (z.art === 'quer') ? ue + z.ue : quer ? z.ue : ue) + 0.35; return z.x0 < x1 + g && z.x1 > x0 - g && z.y0 < y1 + g && z.y1 > y0 - g; });
  // Lage längs der Wand: wie gewünscht oder ein kleines Stück daneben, wenn es dort am Nachbarn klemmt
  const platz = (r, u, bb, tt, w0, ue, quer) => {
    for (const d of [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6]) {
      const u0 = u + d; if (u0 < -1e-6 || u0 + bb > r.len + 1e-6) continue;
      const c = ort(r, u0, w0), e = ort(r, u0 + bb, tt), x0 = Math.min(c[0], e[0]), x1 = Math.max(c[0], e[0]), y0 = Math.min(c[1], e[1]), y1 = Math.max(c[1], e[1]);
      if (frei(x0, y0, x1, y1, ue, quer)) return { u0, u1: u0 + bb, x0, y0, x1, y1 };
    }
    return null;
  };
  p.anbauten.forEach((q0, i) => {
    let q = q0; const s = q.seite, r = R[s], traufe = zT - 0.8 - (dach.typ === 'platte' ? dach.o * dach.t : 0); // tiefster Punkt des Hauptdachs
    if (q.art === 'quer') { // Querbau: gleiche Traufe, eigener Giebel, sein Dach geht ins Hauptdach über
      const ci = eigen(s), xSeite = ci % 2 === 1, name = `Querbau ${SEITEN[s].toLowerCase()}`;
      if (dach.typ === 'platte' || (xSeite && dach.enden[ci === 1 ? 1 : 0] !== 'walm')) { hinweis(`${name}: Er braucht eine Dachfläche über sich. Hier wird daraus ein einfacher Anbau.`); q = { ...q, art: 'anbau', dach: 'flach', h: Math.min(q.h, 3) }; } else {
        const lin = xSeite ? dach.xaussen : dach.aussen, lic = xSeite ? dach.xlicht : dach.licht, tief = xSeite ? dach.a : dach.b, bb = klemm(q.b * k, 18, r.len), tt = Math.max(6, q.t * k), u0 = klemm(q.x * r.len - bb / 2, 0, r.len - bb);
        const hoch = (g) => dach.c0 + (bb / 2 + dach.o) * Math.tan(g * RAD); let pq = Math.min(dach.form === 'mansard' ? 45 : dach.p, 55); while (hoch(pq) > dach.hf + 0.01 && pq > 20) pq -= 0.5;
        if (hoch(pq) > dach.hf + 0.01) { hinweis(`${name}: zu breit für die Höhe des Dachs, er fehlt deshalb.`, 'warn'); return; }
        const d = dachplan({ form: 'sattel', neigung: pq, a: 30, b: bb / 2, ueber: dach.o, deckung: dach.deckung, enden: ['wand', 'giebel'], k }), t = Math.tan(pq * RAD), H1 = dach.H * Math.hypot(1, t); d.c0 = dach.c0; d.hf = hoch(pq); d.H = dach.H; d.aussen = [{ r0: bb / 2 + dach.o, z0: dach.c0, t }]; d.unten = [{ r0: bb / 2 + dach.o, z0: dach.c0 - H1, t }];
        const q40 = Math.tan(HANG * RAD); d.licht = t >= q40 ? d.unten.slice() : [{ r0: 0, z0: d.hf - H1, t: q40 }];
        const X = platz(r, u0, bb, tt, 0, dach.o, true);
        if (!X) { hinweis(`${name}: überschneidet sich mit einem anderen Anbau und fehlt deshalb.`, 'warn'); return; }
        P.anbauten.push({ art: 'quer', i, seite: s, ...X, tief: tt, z: zT, form: 'quer', neig: pq, d, ue: dach.o }); P.gauben.push({ art: 'quer', i: 100 + i, seite: s, ci, name, tief, lin, lic, u: X.u0 + bb / 2, b: bb, z: 0, d, vor: tt }); return;
      }
    }
    const carport = q.art === 'carport';
    let bb = Math.min(q.b * k, r.len), tt = q.t * k, hh = q.h * k + (carport ? 0 : 0);
    const bmin = carport ? 14 : 16; bb = Math.max(bmin, bb); tt = Math.max(carport ? 14 : 14, tt);
    let form = carport ? 'flach' : q.dach, neig = form === 'sattel' ? 40 : form === 'pult' ? 14 : 0;
    // Der Anbau bleibt unter der Traufe des Haupthauses
    const ueber = (f) => (carport ? 0 : f === 'flach' ? 1.0 : f === 'pult' ? 1.4 : Math.min(2.4, Math.max(1.2, dach.o || 1.2)));
    const dachHoch = (f, ng) => (f === 'flach' ? 3.0 : f === 'pult' ? tt * Math.tan(ng * RAD) + 3.7 : dachplan({ form: 'sattel', neigung: ng, a: tt / 2, b: bb / 2, ueber: ueber(f), enden: ['wand', 'giebel'], deckung: p.dach.deckung, k }).hf + (p.dach.deckung === 'reet' ? 1.6 : 0.9));
    if (form === 'sattel' && hh + dachHoch(form, neig) > traufe) { while (neig > 24 && hh + dachHoch(form, neig) > traufe) neig -= 2; }
    if (form === 'pult' && hh + dachHoch(form, neig) > traufe) { while (neig > 6 && hh + dachHoch(form, neig) > traufe) neig -= 1; }
    if (hh + dachHoch(form, neig) > traufe) {
      const neu = traufe - dachHoch(form, neig);
      if (neu < 14 && form !== 'flach') { form = 'flach'; neig = 0; }
      hh = traufe - dachHoch(form, neig);
      if (hh < 9) { hinweis(`${ANBAUTEN[q.art]} ${SEITEN[s].toLowerCase()}: Dafür ist die Hauswand zu niedrig.`, 'warn'); return; }
      hinweis(`${ANBAUTEN[q.art]}: Höhe auf ${(hh / k).toFixed(1).replace('.', ',')} m begrenzt, damit das Dach unter die Traufe passt.`);
    }
    const ue = ueber(form), X = platz(r, klemm(q.x * r.len - bb / 2, 0, r.len - bb), bb, tt, carport ? 0.25 : 0, ue, false); // ein Carport steht mit etwas Luft vor der Wand
    if (!X) { hinweis(`${ANBAUTEN[q.art]} ${SEITEN[s].toLowerCase()}: überschneidet sich mit einem anderen Anbau und fehlt deshalb.`, 'warn'); return; }
    const A = { art: q.art, i, seite: s, ...X, tief: tt, z: hh, form, neig, ue };
    (carport ? P.carports : P.anbauten).push(A);
  });

  // ------------------------------------------------------------------ Wandumrisse des Haupthauses
  const giebel = {}, zwerch = {};
  for (const s of SEITENFOLGE) {
    const r = R[s], ci = eigen(s);
    let oben = [[0, 0], [r.len, 0]]; // [u, z über Traufe]
    if (dach.typ === 'platte') {
      const hoch = dach.hoch;
      if (ci === 2) oben = [[0, hoch], [r.len, hoch]]; else if (ci === 1) oben = [[0, 0], [r.len, hoch]]; else if (ci === 3) oben = [[0, hoch], [r.len, 0]];
    } else if ((ci === 1 || ci === 3) && ['ueber', 'buendig', 'krueppel'].includes(dach.ende[ci === 1 ? 1 : 0])) {
      const g = giebelUmriss(dach, ci === 1 ? 1 : 0).map(([q, z]) => [q + dach.b, z]);
      oben = [...(g[0][0] > 1e-6 ? [[0, 0]] : []), ...g, ...(g[g.length - 1][0] < r.len - 1e-6 ? [[r.len, 0]] : [])];
      if (Math.max(...g.map((q) => q[1])) > 6) giebel[s] = { x: 0.5 };
    }
    P.waende.push({ id: s, seite: s, r, len: r.len, oben, haupt: true, umriss: [[0, P.boden], [r.len, P.boden], ...oben.slice().reverse().map(([u, z]) => [u, zT + z])] });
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
      (zwerch[s] ||= []).push({ x: G.u / r.len, passt: (bb, hh, brr) => { const v1 = (H.sh + H.g * H.gh + brr + hh) * k - zT, rr = (bb * k) / 2; return (H.g * H.gh + H.sh + brr) * k > zT - H.gh * k * 0.7 && v1 + 1.8 <= giebelHoehe(G.d, rr + 1.6) && v1 <= wert(G.d.licht, rr) + 0.3; } });
      P.gauben.push(G); return;
    }
    // Stehende Gaube: Front aus Jadeweiß in Feldern bis 18 mm, dahinter ein Schacht zum Lichtraum
    const rahmenB = 1.2, steg = 1.6, feldMax = 18, wunsch = Math.min(klemm(q.b * k, 11, r.len - 14), q.art === 'sattel' ? 24 : Infinity);
    const qf = Math.max(1.6, (dach.form === 'mansard' ? 0.18 : 0.45) * k), z0 = zO(qf), ts = q.art === 'schlepp' ? Math.min(Math.tan(15 * RAD), dach.t * 0.42) : 0;
    let passt = null, bg = wunsch;
    // so hoch wie möglich, dabei vollständig auf der Dachfläche: An Walmen läuft sie nach oben zu, notfalls wird die Gaube schmaler
    for (; !passt && bg >= 11; bg = bg > 11 ? Math.max(11, bg * 0.85) : 0) {
      const kopf = q.art === 'sattel' ? bg / 2 + 1.7 : 1.6;
      const tiefe = (h) => { // wo trifft das Gaubendach auf das Hauptdach?
        const z1 = z0 + h + kopf; let lo = qf, hi = tief; if (zO(hi) < z1 + (hi - qf) * ts) return null;
        for (let j = 0; j < 40; j++) { const m = (lo + hi) / 2; if (zO(m) < z1 + (m - qf) * ts) lo = m; else hi = m; } return hi;
      };
      for (let hw = Math.min(1.3, H.gh * 0.52) * k; hw >= 7.5 && !passt; hw -= 0.5) {
        const ende = tiefe(hw); if (ende == null || zO(ende) > dach.hf - 1.2) continue;
        const grat = Math.max(5, r.len / 2 - flaechenBreite(dach, xSeite, zO(ende)) + 4); if (r.len - 2 * grat >= bg) passt = { hw, ende, grat, kopf, bg };
      }
    }
    if (!passt) { hinweis(`${name}: Dafür ist das Dach zu flach oder zu klein.`, 'warn'); return; }
    const { hw, ende, grat, kopf } = passt; bg = passt.bg; const n = Math.max(1, Math.ceil((bg - 2 * rahmenB + steg) / (feldMax + steg))), feld = (bg - 2 * rahmenB - (n - 1) * steg) / n;
    G.u = klemm(G.u, grat + bg / 2, r.len - grat - bg / 2);
    if (P.gauben.some((z) => z.seite === s && Math.abs(z.u - G.u) < (z.b + bg) / 2 + 2.4)) { hinweis(`${name}: zu dicht an der nächsten Gaube und fehlt deshalb.`, 'warn'); return; }
    // Schacht bis zum Lichtraum: dort, wo er so hoch ist wie die Gaube
    let qs = tief; for (let m = qf + 2; m < tief; m += 0.5) if (zL(m) > z0 + hw) { qs = m + 1; break; }
    Object.assign(G, { b: bg, n, feld, steg, rahmenB, qf, z0, hw, ts, ende: ende + 1.5, kopf, qs: Math.min(qs, tief) });
    P.gauben.push(G);
  });

  // ------------------------------------------------------------------ Fenster und Türen
  const belegt = {};
  for (const A of P.anbauten) { const gmax = A.art === 'quer' ? 9 : Math.max(0, zF.findIndex((z, g) => g > 0 && z + 0.9 * k > A.z + (A.form === 'flach' ? 3.0 : A.form === 'pult' ? A.tief * Math.tan(A.neig * RAD) + 3 : 10)) - 1); (belegt[A.seite] ||= []).push({ x0: A.u0 / k - 0.2, x1: A.u1 / k + 0.2, g: gmax }); }
  // liegt ein Giebelfenster ganz vor dem Lichtraum? (x in m, Unterkante und Höhe in m über Boden)
  const imLicht = (s, xm, bb, zu, hh) => {
    const ci = eigen(s), i = ci === 1 ? 1 : 0, um = xm * k - R[s].len / 2, v1 = (zu + hh) * k - zT;
    if (zu * k < 1) return false;
    for (const e of [-1, 1]) { const rr = Math.abs(um + (e * bb * k) / 2); if (v1 + 1.6 > giebelHoehe(dach, rr + 1.4, i) || v1 > wert(dach.licht, rr) + 0.2) return false; }
    return true;
  };
  const ctx = { belegt, giebel, zwerch, imLicht };
  P.auto = (s) => autoOeffnungen(p, s, ctx);
  for (const w of P.waende) {
    const s = w.id, liste = p.seiten[s].auto ? P.auto(s) : p.seiten[s].liste || [], fertig = [];
    const hoeheBei = (u) => { let z = wandhoehe(w.oben, u); for (const c of w.zusatz || []) z = Math.max(z, hoeheKontur(c, u) - zT); return zT + z; };
    for (const [nr, o] of liste.entries()) {
      const bb = klemm(o.b * k, 5.5, w.len - 7), boden = o.a === 'tuer' || o.a === 'tor' || o.a === 'terrasse', u = klemm(o.x * w.len, bb / 2 + 3.6, w.len - bb / 2 - 3.6);
      const v0 = zF[o.g] + (boden ? (o.g ? 0.6 : 0) : Math.max(o.br * k, 1.4)); let v1 = v0 + o.h * k;
      const decke = Math.min(o.g < H.g - 1 ? zF[o.g + 1] - 1.8 : Infinity, Math.min(hoeheBei(u - bb / 2 - 1.2), hoeheBei(u), hoeheBei(u + bb / 2 + 1.2)) - 1.8);
      v1 = Math.min(v1, decke);
      const X = { ...o, nr, u, b: bb, v0, v1, h: v1 - v0 };
      if (X.h < 5) { if (!p.seiten[s].auto) hinweis(`${OEFFNUNGEN[o.a].label} ${SEITEN[s].toLowerCase()}: passt dort nicht unter das Dach und fehlt deshalb.`, 'warn'); continue; }
      if (o.a === 'rund') { const d = Math.min(X.b, X.h); X.b = d; X.h = d; X.v1 = X.v0 + d; }
      const an = P.anbauten.find((A) => A.seite === s && u + bb / 2 > A.u0 - 0.8 && u - bb / 2 < A.u1 + 0.8 && v0 < A.z + (A.form === 'quer' ? 99 : A.form === 'flach' ? 3 : A.form === 'pult' ? A.tief * Math.tan(A.neig * RAD) + 3.4 : (A.u1 - A.u0) / 2 * Math.tan(A.neig * RAD) + 3));
      if (an) { if (!p.seiten[s].auto) hinweis(`${OEFFNUNGEN[o.a].label} ${SEITEN[s].toLowerCase()}: verdeckt vom Anbau und fehlt deshalb.`); continue; }
      if (fertig.some((q) => Math.abs(q.u - u) < (q.b + bb) / 2 + 1.6 && v0 < q.v1 + 1.6 && v1 > q.v0 - 1.6)) { if (!p.seiten[s].auto) hinweis(`${SEITEN[s]}: Zwei Öffnungen liegen übereinander, eine davon fehlt deshalb.`, 'warn'); continue; }
      fertig.push(X);
    }
    w.oeffnungen = fertig;
  }

  // ------------------------------------------------------------------ Wände der Anbauten
  for (const A of P.anbauten) {
    const r0 = R[A.seite], U = r0.u, N = r0.n, o3 = (u, w) => ort(r0, u, w);
    // drei Außenwände: links, außen, rechts (von außen gesehen)
    const wl = { o: o3(A.u0, 0), u: [N[0], N[1]], n: [-U[0], -U[1]], len: A.tief }, wa = { o: o3(A.u0, A.tief), u: [U[0], U[1]], n: [N[0], N[1]], len: A.u1 - A.u0 }, wr = { o: o3(A.u1, A.tief), u: [-N[0], -N[1]], n: [U[0], U[1]], len: A.tief };
    const T = Math.tan(A.neig * RAD), bb = A.u1 - A.u0;
    let ob = { l: [[0, 0], [A.tief, 0]], a: [[0, 0], [bb, 0]], r: [[0, 0], [A.tief, 0]] };
    if (A.form === 'quer') { const g = giebelUmriss(A.d, 1).map(([q, z]) => [q + bb / 2, z]); ob.a = [...(g[0][0] > 1e-6 ? [[0, 0]] : []), ...g, ...(g[g.length - 1][0] < bb - 1e-6 ? [[bb, 0]] : [])]; }
    else if (A.form === 'pult') { A.d = { typ: 'platte', form: 'pult', p: A.neig, t: T, a: bb / 2, b: A.tief / 2, o: A.ue, dick: 3.0, hoch: A.tief * T, deckung: p.dach.deckung === 'reet' ? 'pfannen' : p.dach.deckung, wand: true }; ob.l = [[0, A.tief * T], [A.tief, 0]]; ob.r = [[0, 0], [A.tief, A.tief * T]]; }
    else if (A.form === 'sattel') { A.d = dachplan({ form: 'sattel', neigung: A.neig, a: A.tief / 2, b: bb / 2, ueber: A.ue, enden: ['wand', 'giebel'], deckung: p.dach.deckung, k }); const g = giebelUmriss(A.d, 1).map(([q, z]) => [q + bb / 2, z]); ob.a = [...(g[0][0] > 1e-6 ? [[0, 0]] : []), ...g, ...(g[g.length - 1][0] < bb - 1e-6 ? [[bb, 0]] : [])]; }
    else A.d = { typ: 'platte', form: 'flach', p: 0, t: 0, a: bb / 2, b: A.tief / 2, o: A.ue, dick: 3.0, hoch: 0, deckung: 'glatt', wand: true };
    A.winter = A.art === 'winter';
    for (const [id, r] of [['l', wl], ['a', wa], ['r', wr]]) {
      const O = ob[id], w = { id: `A${A.i}${id}`, r, len: r.len, oben: O, anbau: A, lage: id, umriss: [[0, P.boden], [r.len, P.boden], ...O.slice().reverse().map(([u, z]) => [u, A.z + z])], oeffnungen: [] };
      anbauOeffnungen(P, A, w, id); P.waende.push(w);
    }
    // Durchgang fürs Licht in der Hauptwand
    const w = P.waende.find((x) => x.id === A.seite);
    if (A.art === 'quer') { (w.durchgang ||= []).push([[A.u0 + W + 0.5, P.boden + 3.4], [A.u1 - W - 0.5, P.boden + 3.4], [A.u1 - W - 0.5, 900], [A.u0 + W + 0.5, 900]]); (w.maske ||= []).push([A.u0, A.u1, 900]); continue; }
    const m = (A.u0 + A.u1) / 2, top = A.z - 1.6, br = Math.min(A.u1 - A.u0 - 2 * W - 2.8, 7 + 2 * Math.max(0, top - 6)), i0 = m - br / 2, i1 = m + br / 2, spitz = Math.min((br - 7) / 2, top - 6);
    if (br > 5) { const e = Math.max(0, spitz); (w.durchgang ||= []).push([[i0, P.boden + 3.4], [i1, P.boden + 3.4], [i1, top - e], [i1 - e, top], [i0 + e, top], [i0, top - e]]); }
    (w.maske ||= []).push([A.u0, A.u1, A.z + (A.form === 'flach' ? 3.2 : 0.2)]);
    // Wo das Dach des Anbaus an der Hauswand liegt, bleibt sie glatt: kein Gesims, keine Fensterbank, kein Laden
    const e = A.ue + 0.4, x0 = A.u0 - e, x1 = A.u1 + e, z = A.z - 0.3; A.oben = A.z + (A.d.typ === 'platte' ? A.d.hoch + 3.8 : A.d.hf + (A.d.deckung === 'reet' ? 1.7 : 1.0));
    (w.frei ||= []).push(A.form === 'sattel' ? [[x0, z], [x1, z], [x1, z + A.d.c0 + 0.9], [m + 1.8, A.oben + 0.3], [m - 1.8, A.oben + 0.3], [x0, z + A.d.c0 + 0.9]] : [[x0, z + A.d.hoch - 0.4], [x1, z + A.d.hoch - 0.4], [x1, A.oben], [x0, A.oben]]);
  }
  for (const A of P.carports) (P.waende.find((x) => x.id === A.seite).frei ||= []).push([[A.u0 - 0.4, A.z - 1.2], [A.u1 + 0.4, A.z - 1.2], [A.u1 + 0.4, A.z + 2.3], [A.u0 - 0.4, A.z + 2.3]]);

  // ------------------------------------------------------------------ Balkone
  p.balkone.forEach((q) => {
    const s = q.seite, w = P.waende.find((x) => x.id === s), z = zF[q.g], tt = Math.max(7, q.t * k); let bb = klemm(q.b * k, 14, w.len - 6); const u = klemm(q.x * w.len, bb / 2 + 3, w.len - bb / 2 - 3);
    if (z + 6 > zT + wandhoehe(w.oben, u) || (q.g >= H.g && !giebel[s] && dach.typ === 'kappe')) { hinweis(`Balkon ${SEITEN[s].toLowerCase()}: In dieser Höhe ist dort keine Wand.`, 'warn'); return; }
    if (P.anbauten.concat(P.carports).some((A) => A.seite === s && u + bb / 2 > A.u0 - A.ue - 0.6 && u - bb / 2 < A.u1 + A.ue + 0.6 && (A.art === 'quer' ? Infinity : A.oben ?? A.z + 2.0) + 2.8 > z)) { hinweis(`Balkon ${SEITEN[s].toLowerCase()}: Dort steht ein Anbau oder Carport.`, 'warn'); return; }
    if (P.balkone.some((x) => x.seite === s && x.g === q.g && Math.abs(x.u - u) < (x.b + bb) / 2 + 1)) return;
    // das Geländer bleibt unter dem Dachüberstand, im Giebel wird der Balkon dafür notfalls schmaler
    const oben = z - 0.4 + Math.max(8, 0.95 * k) + 0.6 + (dach.typ === 'platte' && eigen(s) === 0 ? dach.o * dach.t : 0), unterDach = (b2) => [-1, 1].every((e) => oben < zT + wandhoehe(w.oben, u + (e * b2) / 2));
    while (bb > 14 && !unterDach(bb)) bb -= 1;
    if (!unterDach(bb)) { hinweis(`Balkon ${SEITEN[s].toLowerCase()}: Dort ist er dem Dach im Weg.`, 'warn'); return; }
    P.balkone.push({ seite: s, g: q.g, u, b: bb, t: tt, z, w }); (w.frei ||= []).push([[u - bb / 2 - 0.4, z - 2.8], [u + bb / 2 + 0.4, z - 2.8], [u + bb / 2 + 0.4, z - 0.1], [u - bb / 2 - 0.4, z - 0.1]]);
  });
  for (const w of P.waende.filter((x) => x.haupt)) for (const q of P.balkone.filter((x) => x.seite === w.id)) (w.zapfen ||= []).push(...[-1, 1].map((e) => [q.u + e * (q.b / 2 - 4.5), q.z - 1.5]));

  // ------------------------------------------------------------------ Licht: Teelichtplätze und Höhe über dem Teelicht
  const iL = L - 2 * W, iB = B - 2 * W, lx = iL >= iB, langI = Math.max(iL, iB), nT = p.licht.teelicht ? (langI >= 104 && langI / Math.min(iL, iB) > 1.45 ? 2 : 1) : 0;
  P.teelichter = nT === 2 ? [-1, 1].map((e) => (lx ? [(e * iL) / 4, 0] : [0, (e * iB) / 4])) : nT ? [[0, 0]] : [];
  if (nT && Math.min(iL, iB) < D.teelicht + 1) { P.teelichter = []; hinweis('Für ein Teelicht ist das Haus zu schmal.', 'warn'); }
  const lichtOben = (x, y) => { // Unterkante des Dachs über einem Punkt (Haupthaus)
    if (dach.typ === 'platte') { const [cx, cy] = [[x, y], [y, -x], [-x, -y], [-y, x]][dreh]; return zT + (cy + dach.b) * dach.t; }
    const [cx, cy] = quer ? [y, -x] : [x, y]; let z = wert(dach.licht, Math.abs(cy)); if (dach.xlicht) z = Math.min(z, wert(dach.xlicht, Math.max(0, Math.abs(cx)))); return zT + Math.max(0, z);
  };
  P.lichtHoehe = P.teelichter.length ? Math.min(...P.teelichter.map(([x, y]) => Math.min(lichtOben(x, y), lichtOben(x + 5, y), lichtOben(x, y + 5)))) + D.rasen + D.teelichtTief : 0;
  if (P.teelichter.length && P.lichtHoehe < 47) hinweis(`Über dem Teelichtplatz sind ${Math.floor(P.lichtHoehe - 1)} mm Platz. Übliche LED-Teelichter sind mit Flamme etwa 45 mm hoch, hier passt nur ein flacheres.`, 'warn');

  // ------------------------------------------------------------------ Kabelausgang für Lichterkette oder USB-LED, am liebsten hinten nahe einer Ecke
  P.kabel = null;
  if (p.licht.kabel) {
    const halb = D.kabel / 2 + 3;
    for (const s of ['h', 'l', 'r', 'v']) {
      const w = P.waende.find((x) => x.id === s), zu = [...P.anbauten.concat(P.carports).filter((A) => A.seite === s).map((A) => [A.u0 - 2, A.u1 + 2]), ...w.oeffnungen.filter((o) => o.v0 < 9).map((o) => [o.u - o.b / 2 - 2.5, o.u + o.b / 2 + 2.5])];
      for (let d = 12; d <= w.len / 2 && !P.kabel; d += 2) for (const u of [w.len - d, d]) if (!P.kabel && !zu.some(([a, c]) => u + halb > a && u - halb < c)) P.kabel = { seite: s, u };
      if (P.kabel) break;
    }
    if (!P.kabel) hinweis('Für den Kabelausgang ist an keiner Wand Platz.', 'warn');
  }

  // ------------------------------------------------------------------ Grundplatte: Hausumrisse, Überstände, Garten
  const kasten = [-L / 2, -B / 2, L / 2, B / 2], dazu = (x0, y0, x1, y1) => { kasten[0] = Math.min(kasten[0], x0); kasten[1] = Math.min(kasten[1], y0); kasten[2] = Math.max(kasten[2], x1); kasten[3] = Math.max(kasten[3], y1); };
  for (const A of [...P.anbauten, ...P.carports]) dazu(A.x0, A.y0, A.x1, A.y1);
  for (const q of P.balkone) { const c = ort(q.w.r, q.u - q.b / 2, 0), e = ort(q.w.r, q.u + q.b / 2, q.t * 0.6); dazu(Math.min(c[0], e[0]), Math.min(c[1], e[1]), Math.max(c[0], e[0]), Math.max(c[1], e[1])); }
  const rand = Math.max(p.garten.rand * k, dach.o + 3.5, 8), vorn = Math.max(rand, 10) + (p.text.vorn.trim() ? 9 : 0);
  P.kasten = kasten; P.rand = rand;
  P.platte = { x0: kasten[0] - rand, y0: kasten[1] - vorn, x1: kasten[2] + rand, y1: kasten[3] + rand, schrift: p.text.vorn.trim() ? 9 : 0 };
  P.pfosten = P.carports.flatMap((A) => pfosten((A.x1 - A.x0) / 2, (A.y1 - A.y0) / 2).map(([x, y]) => [x + (A.x0 + A.x1) / 2, y + (A.y0 + A.y1) / 2]));
  P.wuerfel = zufall;
  return P;
}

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
    const { k } = P, H = P.p.haus, modern = P.p.fassade.fenster === 'eins', len = w.len, frei = len - 7.4, n = frei < 6 ? 0 : Math.max(1, Math.round(len / (3.1 * k))), b = Math.min((modern ? 1.7 : 1.2) * k, (frei / n) * 0.72), h = (modern ? 1.55 : 1.35) * k, br = (modern ? 0.7 : 0.9) * k;
    for (let g = 0; g < H.g; g++) for (let i = 0; i < n; i++) { const v0 = P.zF[g] + br, v1 = Math.min(v0 + h, (g < H.g - 1 ? P.zF[g + 1] : A.z) - 1.8); if (b >= 5 && v1 - v0 >= 5) w.oeffnungen.push({ a: 'fenster', g, u: (len * (i + 0.5)) / n, b, v0, v1, h: v1 - v0 }); }
    if (lage === 'a') for (const [bb, hh, zz] of [[1.2, 1.3, 0.8], [1, 1.1, 0.6], [0.8, 0.9, 0.4]]) { const v0 = Math.max(P.zF[H.g] + zz * k, A.z - (P.zF[H.g] < A.z - 3 * k ? 0 : 99)), v1 = v0 + hh * k, r = (bb * k) / 2; if (v1 - A.z + 1.8 <= giebelHoehe(A.d, r + 1.6, 1) && v1 - A.z <= wert(A.d.licht, r) + 0.3) { w.oeffnungen.push({ a: 'fenster', g: H.g, u: len / 2, b: bb * k, v0, v1, h: hh * k }); break; } }
    return;
  }
  const { k } = P, len = w.len, vorn = w.r.n[1] < -0.5, z0 = 0.4, hoch = A.z;
  const dazu = (a, u, b, v0, h) => { const v1 = Math.min(v0 + h, hoch - 1.8 + (lage === 'a' ? 0 : 0)); if (b >= 5 && v1 - v0 >= 5) w.oeffnungen.push({ a, g: 0, u, b, v0, v1, h: v1 - v0 }); };
  if (A.art === 'garage') {
    // Tor nach vorn, bei Garagen hinter dem Haus nach außen
    const torSeite = A.seite === 'v' || A.seite === 'h' ? 'a' : vorn ? lage : null;
    if (lage === torSeite) { const doppelt = len / k > 5.2, b = Math.min(len - 7.4, (doppelt ? 4.8 : 2.5) * k); dazu('tor', len / 2, b, z0, 2.15 * k); w.tor = true; }
    else if (len > 26) dazu('fenster', len / 2, Math.min(1.1 * k, len - 9), 1.35 * k, 0.7 * k);
    return;
  }
  if (A.art === 'winter') { w.glas = true; return; }
  const n = Math.max(0, Math.floor((len - 5) / (2.5 * k))) || (len > 14 ? 1 : 0), b = Math.min(1.2 * k, len - 9), zF = P.zF[0];
  for (let i = 0; i < n; i++) dazu('fenster', (len * (i + 0.5)) / n, b, zF + 0.85 * k, 1.25 * k);
}

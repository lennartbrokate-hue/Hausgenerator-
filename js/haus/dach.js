// dach.js – Dächer als abnehmbare Kappen: Ziegelreihen außen, innen ein Lichtraum bis zu Giebeln und Gauben.
//
// Achsenkreuz des Dachs: First längs x, Mitte bei 0, z = 0 ist die Oberkante der Traufwand. So liegt die Kappe auch auf
// dem Druckbett; alle Decken im Inneren steigen mit mindestens 40° und brauchen keine Stützen.
import { DRUCK as D, zufall } from '../params.js';
import { poly2, rechteck, rechtecke, union2, diff2, inter2, offset2, istLeer, leer2, prisma, quader, huelle, union3, diff3, inter3, lege, schiebe3, leer3 } from '../lib/geo.js';
import { wert, einhuellende, giebelUmriss, rahmen, ort } from './plan.js';

const W = D.wand, S = D.dachSpiel, BRUECKE = 0.8;
const Z = [0, 0, 1];
/** Prisma aus einer Fläche (y, z), längs x von x0 bis x1. */
const laengsX = (cs, x0, x1) => lege(prisma(cs, x0, x1), [0, 1, 0], Z, [1, 0, 0], [0, 0, 0]);
/** Prisma aus einer Fläche (x, z), längs y von y0 bis y1. */
const laengsY = (cs, y0, y1) => lege(prisma(cs, -y1, -y0), [1, 0, 0], Z, [0, -1, 0], [0, 0, 0]);

export const REIHE = { pfannen: 3.2, schiefer: 3.1, reet: 0, blech: 0, glatt: 0 };
const STUFE = { pfannen: 0.4, schiefer: 0.3 };

/** Höhen der Ziegelreihen von der Traufe bis zum First. */
function hoehen(d) {
  const reihe = REIHE[d.deckung] || 0, H = [[d.c0, d.knick ? d.knick.z : d.hf, d.aussen[0].t], ...(d.knick ? [[d.knick.z, d.hf, d.aussen[1].t]] : [])], out = [d.c0];
  for (const [z0, z1, t] of H) { const n = reihe ? Math.max(1, Math.round(((z1 - z0) * Math.hypot(1, t)) / t / reihe)) : 1; for (let i = 1; i <= n; i++) out.push(z0 + ((z1 - z0) * i) / n); }
  return out;
}
/** Abstand r der Dachfläche von der Mitte in der Höhe z (Umkehrung der Einhüllenden). */
const rBei = (linien, z) => Math.min(...linien.map((g) => g.r0 + (g.z0 - z) / g.t));
/** Sägezahnprofil der Ziegelreihen: Punkte [r, z] von der Traufe zum First. */
function zacken(linien, lv, st) {
  const out = [];
  for (let i = 0; i + 1 < lv.length; i++) {
    const r0 = rBei(linien, lv[i] + 1e-7), r1 = rBei(linien, lv[i + 1] - 1e-7), l = Math.hypot(r0 - r1, lv[i + 1] - lv[i]), s = (lv[i + 1] - lv[i]) / l, c = (r0 - r1) / l;
    out.push([r0, lv[i]]);
    if (st) { const e = Math.max(0, (st * (s - c)) / (s + c)) + 0.02; out.push([r0 + st * s - e * c, lv[i] + st * c + e * s]); }
  }
  const zt = lv[lv.length - 1]; out.push([rBei(linien, zt - 1e-7), zt]);
  return out;
}

/** Wie weit reicht die Dachfläche in der Höhe z nach links (i = 0) oder rechts (i = 1)? */
function xEnde(d, i, z) {
  const e = d.ende[i];
  if (e === 'walm') return rBei(d.xaussen, z);
  if (e === 'ueber') return d.a + d.og;
  if (e === 'krueppel') return z <= d.kw.z ? d.a + d.og : d.a + d.og - (z - d.kw.z) / d.kw.t;
  if (e === 'buendig') return d.a - W - S;
  return d.a - 0.3; // Anschluss an eine Wand
}

/** Muster der Deckung auf einer Dachfläche; liefert { weg, dazu } als Flächen in (u, v). */
function muster(d, F, lv0, breit, start) {
  const rnd = zufall(start), in1 = offset2(F, -0.5, 'Miter'), art = d.deckung, weg = [], dazu = [], u1 = breit + 2, lang = lv0[lv0.length - 1];
  if (art === 'pfannen') { const B = 3.2; for (let u = 0; u < u1; u += B) for (const e of u ? [-1, 1] : [1]) weg.push([e * u - 0.3, -1, e * u + 0.3, lang + 1]); }
  else if (art === 'schiefer') { const B = 4.2; lv0.slice(0, -1).forEach((v, i) => { for (let u = i & 1 ? B / 2 : 0; u < u1; u += B) for (const e of u ? [-1, 1] : [1]) weg.push([e * u - 0.25, v - 0.15, e * u + 0.25, lv0[i + 1] + 0.15]); }); }
  else if (art === 'blech') { const B = 6.4; for (let u = B / 2; u < u1; u += B) for (const e of [-1, 1]) dazu.push([e * u - 0.45, 0.6, e * u + 0.45, lang - 0.4]); }
  else if (art === 'reet') { for (let u = -u1; u < u1; u += 1.7) for (let v = 1 + rnd() * 4; v < lang - 2; v += 2.2 + rnd() * 3) { const l = 3 + rnd() * 5; weg.push([u - 0.25, v, u + 0.25, Math.min(lang - 1, v + l)]); v += l; } }
  return { weg: weg.length ? inter2(rechtecke(weg), in1) : leer2(), dazu: dazu.length ? inter2(rechtecke(dazu), F) : leer2() };
}

/** Balken auf Grat und First: Dreiecksprofil längs der Strecke p→q; seite = waagerechte Querrichtung, fall = Gefälle quer. */
function gratbalken(p, q, seite, fall, b, h) {
  const pts = [];
  for (const E of [p, q]) for (const e of [-1, 1]) { const x = E[0] + e * seite[0] * b, y = E[1] + e * seite[1] * b, z = E[2] - fall * b; pts.push([x, y, z + h * 0.7], [x, y, z - 0.9]); }
  for (const E of [p, q]) pts.push([E[0], E[1], E[2] + h], [E[0] + seite[0] * b * 0.45, E[1] + seite[1] * b * 0.45, E[2] + h * 0.98 - fall * b * 0.16], [E[0] - seite[0] * b * 0.45, E[1] - seite[1] * b * 0.45, E[2] + h * 0.98 - fall * b * 0.16]);
  return huelle(pts);
}

/** Äußerer Dachkörper mit Reihen, Fugen und First, ohne Hohlräume. x0/x1 begrenzen das Dach zusätzlich. */
export function dachkoerper(d, x0 = -Infinity, x1 = Infinity, start = 5) {
  const lv = hoehen(d), st = STUFE[d.deckung] || 0, Y = zacken(d.aussen, lv, st), yb = d.b + d.o;
  const profY = poly2([[[-yb, 0], [yb, 0], ...Y, ...Y.slice().reverse().map(([r, z]) => [-r, z])]]);
  const X = [0, 1].map((i) => (d.ende[i] === 'buendig' ? d.a : d.ende[i] === 'walm' ? d.a + d.o + 1 : xEnde(d, i, 0)));
  const xl = Math.max(x0, -X[0]), xr = Math.min(x1, X[1]);
  let K = laengsX(profY, xl, xr);
  // Walme: Profil quer dazu, gleiche Reihen
  const walmPkt = (i) => {
    if (d.ende[i] === 'walm') return [[d.a + d.o, 0], ...zacken(d.xaussen, lv, st)];
    if (d.ende[i] === 'krueppel') { const l2 = [d.kw.z, ...lv.filter((z) => z > d.kw.z + 0.3)], r0 = d.a + d.og; return [[r0, 0], ...zacken([{ r0, z0: d.kw.z, t: d.kw.t }], l2, st)]; }
    return null;
  };
  const wl = walmPkt(0), wr = walmPkt(1);
  if (wl || wr) {
    const hoch = d.hf + 2, re = wr ? [...wr, [wr[wr.length - 1][0], hoch]] : [[xr + 2, 0], [xr + 2, hoch]], li = wl ? [...wl, [wl[wl.length - 1][0], hoch]] : [[-xl + 2, 0], [-xl + 2, hoch]];
    // spitze Enden (Zelt) dürfen sich in der Mitte treffen
    K = inter3(K, laengsY(poly2([[...re, ...li.reverse().map(([r, z]) => [-r, z])]], 'NonZero'), -yb - 2, yb + 2));
  }
  // Fugen je Dachfläche
  const weg = [], dazu = [];
  const flaeche = (n, u, linien, breite, zVon = d.c0, zBis = d.hf) => {
    const seg = d.knick && linien.length > 1 ? [[d.c0, d.knick.z], [d.knick.z, d.hf]] : [[zVon, zBis]];
    for (const [z0, z1] of seg) {
      const r0 = rBei(linien, z0 + 1e-6), r1 = rBei(linien, z1 - 1e-6), l = Math.hypot(r0 - r1, z1 - z0), s = (z1 - z0) / l, c = (r0 - r1) / l;
      const zs = [z0, ...(d.kw && z0 < d.kw.z && z1 > d.kw.z ? [d.kw.z] : []), z1], re = zs.map((z) => [breite(1, z), (z - z0) / s]), li = zs.map((z) => [-breite(0, z), (z - z0) / s]);
      const F = poly2([[...re, ...li.reverse()]]); if (istLeer(F)) continue;
      const m = muster(d, F, lv.filter((z) => z >= z0 - 1e-6 && z <= z1 + 1e-6).map((z) => (z - z0) / s), Math.max(...re.map((q) => q[0]), 1), start + Math.round(n[0] * 3 + n[1] * 7));
      const V = [-n[0] * c, -n[1] * c, s], N = [n[0] * s, n[1] * s, c], o = [n[0] * r0, n[1] * r0, z0];
      if (!istLeer(m.weg)) weg.push(lege(prisma(m.weg, -0.35, 1.4), [u[0], u[1], 0], V, N, o));
      if (!istLeer(m.dazu)) dazu.push(lege(prisma(m.dazu, -0.4, 0.6), [u[0], u[1], 0], V, N, o));
    }
  };
  const breitX = (i, z) => Math.min(xEnde(d, i, z), i ? xr : -xl);
  flaeche([0, -1], [1, 0], d.aussen, breitX);
  flaeche([0, 1], [-1, 0], d.aussen, (i, z) => breitX(1 - i, z));
  for (const i of [0, 1]) {
    const n = i ? [1, 0] : [-1, 0], u = i ? [0, 1] : [0, -1];
    if (d.ende[i] === 'walm') flaeche(n, u, d.xaussen, (j, z) => rBei(d.aussen, z));
    else if (d.ende[i] === 'krueppel') { const g = [{ r0: d.a + d.og, z0: d.kw.z, t: d.kw.t }]; flaeche(n, u, g, (j, z) => rBei(d.aussen, z), d.kw.z, d.hf); }
  }
  if (weg.length) K = diff3(K, union3(weg));
  // First und Grate
  const reet = d.deckung === 'reet', fb = reet ? 4.2 : 1.5, fh = reet ? 1.5 : 0.75, tf = d.aussen[d.aussen.length - 1].t, balken = [];
  const f0 = Math.max(x0, -Math.max(0, xEnde(d, 0, d.hf - 1e-4))), f1 = Math.min(x1, Math.max(0, xEnde(d, 1, d.hf - 1e-4)));
  if (f1 - f0 > 0.4) balken.push(gratbalken([f0, 0, d.hf], [f1, 0, d.hf], [0, 1], tf, fb, fh));
  if (!reet) for (const i of [0, 1]) {
    if (d.ende[i] !== 'walm' && d.ende[i] !== 'krueppel') continue;
    const e = i ? 1 : -1, zs = d.ende[i] === 'krueppel' ? [d.kw.z, d.hf] : [d.c0, ...(d.knick ? [d.knick.z] : []), d.hf];
    for (let j = 0; j + 1 < zs.length; j++) for (const g of [-1, 1]) {
      const P = [zs[j], zs[j + 1]].map((z, q) => [e * Math.max(0, xEnde(d, i, z + (q ? -1e-5 : 1e-5))), g * rBei(d.aussen, z + (q ? -1e-5 : 1e-5)), z]), dx = P[0][0] - P[1][0], dy = P[0][1] - P[1][1], l = Math.hypot(dx, dy);
      if (l < 0.5) continue;
      const q = [-dy / l, dx / l], t1 = d.knick ? d.aussen[j].t : d.aussen[0].t; balken.push(gratbalken(P[0], P[1], q, t1 * Math.abs(q[1]), 1.2, 0.7));
    }
  }
  if (!dazu.length && !balken.length) return K;
  return inter3(union3([K, ...dazu, ...balken]), quader(-999, -999, 0, 999, 999, 999));
}

/** Lichtraum unter dem Dach (nach unten offen). */
export function lichtraum(d, x0 = -Infinity, x1 = Infinity) {
  let r1 = d.b - W - 0.3; const pr = einhuellende(d.licht, 0, r1).filter((q) => q[1] > 0.05);
  if (pr.length < 2) return leer3();
  const l = pr[pr.length - 1]; if (l[0] < r1 - 1e-6) { const g = d.licht.reduce((a, b) => (b.z0 - (l[0] - b.r0) * b.t < a.z0 - (l[0] - a.r0) * a.t ? b : a)); pr.push([Math.min(r1, g.r0 + g.z0 / g.t), 0]); }
  const re = pr.map(([r, z]) => [r, z]), P = [[-re[re.length - 1][0], -1], [re[re.length - 1][0], -1], ...re.slice().reverse(), ...re.filter((q) => q[0] > 1e-6).map(([r, z]) => [-r, z])];
  const X = [0, 1].map((i) => (d.ende[i] === 'wand' ? d.a + 1 : d.ende[i] === 'walm' ? d.a - W - 0.3 : d.a - W - 0.1));
  let K = laengsX(poly2([P]), Math.max(x0, -X[0]), Math.min(x1, X[1]));
  const grenze = [];
  for (const i of [0, 1]) {
    let L = null;
    if (d.ende[i] === 'walm') L = d.xlicht;
    else if (d.ende[i] === 'krueppel') { const t = Math.max(d.kw.t, 0.84); const z0 = d.kw.z - d.H * Math.hypot(1, d.kw.t), rTop = d.a + d.og - (d.hf - d.kw.z) / d.kw.t; L = d.kw.t >= 0.84 ? [{ r0: d.a + d.og, z0, t }] : [{ r0: rTop, z0: z0 + (d.a + d.og - rTop) * d.kw.t, t }]; }
    if (!L) { grenze.push(null); continue; }
    const pts = einhuellende(L, d.ende[i] === 'walm' ? d.fx : 0, X[i] + 2).filter((q) => q[1] > -3); grenze.push(pts);
  }
  if (grenze[0] || grenze[1]) {
    const h = d.hf + 5, seite = (g, X0) => (g ? [[g[g.length - 1][0], -3], ...g.slice().reverse(), [g[0][0], h]] : [[X0 + 3, -3], [X0 + 3, h]]);
    K = inter3(K, laengsY(poly2([[...seite(grenze[1], X[1]), ...seite(grenze[0], X[0]).reverse().map(([r, z]) => [-r, z])]]), -d.b, d.b));
  }
  return K;
}

/** Schlitz für die Giebelwand und Freiraum unter dem Dachüberstand am Ende i. */
function giebelschlitz(d, i) {
  const e = d.ende[i];
  if (e === 'buendig') return i ? quader(d.a - W - S, -d.b - S, -1, d.a + 1, d.b + S, d.hf + 9) : quader(-d.a - 1, -d.b - S, -1, -d.a + W + S, d.b + S, d.hf + 9);
  const g = giebelUmriss(d, i); if (g.length < 2) return null;
  const rand = Math.max(...g.map((q) => q[0])), breit = rand >= d.b - 1e-6 ? d.b + S : rand;
  // Über der flachen Wandkrone beim Krüppelwalm muss die Düse bis 36 mm frei überbrücken: dort mehr Luft, falls die Brücke durchhängt
  const luft = (z) => (e === 'krueppel' && z > d.kw.wand - 1e-6 ? BRUECKE : 0.25);
  const P = [[-breit, -1], [breit, -1], ...g.slice().reverse().map(([r, z]) => [Math.abs(r) >= rand - 1e-6 ? Math.sign(r) * breit : r, z + luft(z)])];
  let K = laengsX(poly2([P]), i ? d.a - W - S : -d.a - d.og - 2, i ? d.a + d.og + 2 : -d.a + W + S);
  if (e === 'krueppel') { // unter dem Krüppelwalm steigt der Freiraum nach außen unter 45°
    const s = i ? 1 : -1, z = d.kw.wand + BRUECKE, gg = giebelUmriss({ ...d, ende: ['ueber', 'ueber'] }, i), P2 = [[-breit, -1], [breit, -1], ...gg.slice().reverse().map(([r, zz]) => [Math.abs(r) >= rand - 1e-6 ? Math.sign(r) * breit : r, zz + 0.25])];
    const x0 = d.a + S, schraeg = poly2([[[x0 - 0.05, -2], [d.a + d.og + 3, -2], [d.a + d.og + 3, z + d.og + 3 - S], [x0 - 0.05, z - 0.05]].map(([x, zz]) => [s * x, zz])]);
    K = union3([inter3(K, quader(Math.min(s * (d.a - W - S), s * x0), -999, -9, Math.max(s * (d.a - W - S), s * x0), 999, 999)), inter3(laengsX(poly2([P2]), i ? x0 - 0.05 : -d.a - d.og - 2, i ? d.a + d.og + 2 : -x0 + 0.05), laengsY(schraeg, -d.b - 3, d.b + 3))]);
  }
  return K;
}
/** Feder auf den Traufwänden (spiel = 0) oder die Nut dafür. Die Nut läuft oben spitz zu und kommt so ohne Brücke aus. */
export function federn(d, spiel) {
  const h = spiel ? D.federHoehe + 0.3 : D.federHoehe, zu = spiel ? -1 : -0.6, r0 = d.b - 0.7 - D.feder - spiel, r1 = d.b - 0.7 + spiel, m = [], rand = (i) => (d.ende[i] === 'walm' ? 0.7 : d.ende[i] === 'wand' ? 1.5 : W + 3) - spiel;
  const profil = (a, b, e) => poly2([[[a, zu], [b, zu], [b, h], ...(spiel ? [[(a + b) / 2, h + (b - a) / 2]] : []), [a, h]].map(([r, z]) => [e * r, z])]);
  for (const e of [-1, 1]) m.push(laengsX(profil(r0, r1, e), -d.a + rand(0), d.a - rand(1)));
  const x0 = d.a - 0.7 - D.feder - spiel, x1 = d.a - 0.7 + spiel;
  for (const i of [0, 1]) if (d.ende[i] === 'walm') m.push(laengsY(profil(x0, x1, i ? 1 : -1), -d.b + 0.7 - spiel, d.b - 0.7 + spiel));
  return union3(m);
}

// ---------------------------------------------------------------------------
// Gauben
// ---------------------------------------------------------------------------
/** Umriss einer Gaubenfront um u = 0 (Höhen über der Traufe). */
export function frontUmriss(G, spiel = 0) {
  const h = G.feld / 2 + spiel, z0 = G.z0 - 0.4, z1 = G.z0 + G.hw + spiel;
  return G.art === 'sattel' ? [[-h, z0], [h, z0], [h, z1], [0, z1 + h], [-h, z1]] : [[-h, z0], [h, z0], [h, z1], [-h, z1]];
}
export const feldMitten = (G) => Array.from({ length: G.n }, (_, j) => G.u - G.b / 2 + G.rahmenB + G.feld / 2 + j * (G.feld + G.steg));

function gaube(G, r) {
  const U = [r.u[0], r.u[1], 0], N = [r.n[0], r.n[1], 0], I = [-r.n[0], -r.n[1], 0], O = [r.o[0], r.o[1], 0];
  const quer = (cs, q0, q1) => lege(prisma(cs, -q1, -q0), U, Z, N, O), laengs = (cs, u0, u1) => lege(prisma(cs, u0, u1), I, Z, U, O);
  const at = (u, q, z) => [O[0] + U[0] * u + I[0] * q, O[1] + U[1] * u + I[1] * q, z];
  const zO = (q) => wert(G.lin, G.tief - q), { u, b, qf, z0, hw, ts, ende } = G, u0 = u - b / 2, u1 = u + b / 2, dazu = [], weg = [];
  const brueche = [qf, ...G.lin.slice(1).map((g) => G.tief - g.r0).filter((q) => q > qf + 0.2 && q < ende - 0.2), ende];
  const unter = brueche.map((q) => [q, zO(q) - 1.0]); // Unterseite steckt in der Dachhaut
  if (G.art === 'sattel') {
    const zt = z0 + hw + 1.7, P = [[u0, -40], [u1, -40], [u1, zt - 1.6], [u1 + 0.8, zt - 0.8], [u, zt + b / 2], [u0 - 0.8, zt - 0.8], [u0, zt - 1.6]];
    dazu.push(inter3(quer(poly2([P]), qf, ende), laengs(poly2([[...unter, [ende, 200], [qf, 200]]]), u0 - 3, u1 + 3)));
    const haut = diff2(poly2([P]), poly2([[[u0 + 0.6, -50], [u1 - 0.6, -50], [u1 - 0.6, zt - 1.7], [u, zt - 1.7 + b / 2 - 0.6], [u0 + 0.6, zt - 1.7]]])), oben = inter2(haut, rechteck(u0 - 3, zt - 1.6, u1 + 3, 400));
    dazu.push(inter3(quer(oben, qf - 1.0, qf + 0.5), laengs(poly2([[[qf + 1, zt - 2], [qf + 1, 400], [qf - 1.0, 400], [qf - 1.0, zt - 0.6], [qf, zt - 1.6]]]), u0 - 3, u1 + 3)));
    const zf = zt + b / 2; dazu.push(huelle([-1, 1].flatMap((e) => [[qf - 1.0, 1], [ende - 0.8, 1]].flatMap(([q]) => [at(u + e * 1.1, q, zf - 0.45), at(u + e * 1.1, q, zf - 1.6), at(u + e * 0.4, q, zf + 0.6)]))));
  } else {
    const zv = z0 + hw, dz = (ende - qf) * ts;
    dazu.push(laengs(poly2([[...unter, [ende, zv + 0.4 + dz], [qf, zv + 0.4]]]), u0, u1));
    const pts = []; for (const [q, d1, z] of [[qf, 0, 0], [ende, 0, dz]]) for (const e of [-1, 1]) pts.push(at(u + (e * b) / 2, q, zv + z)); // Unterkante
    for (const e of [-1, 1]) { const uu = u + e * (b / 2 + 0.8); pts.push(at(uu, qf - 1.0, zv + 1.0), at(uu, qf - 1.0, zv + 1.7), at(uu, ende, zv + dz + 0.9), at(uu, ende, zv + dz + 1.7)); }
    dazu.push(huelle(pts));
  }
  for (const m of feldMitten(G)) {
    // Tasche für die Front. Ihr Sturz steigt nach vorn unter 45°, die Front ist oben passend abgeschrägt
    if (G.art === 'sattel') weg.push(quer(poly2([frontUmriss(G, 0.15).map(([x, z]) => [x + m, z])]), qf - 2.5, qf + 2.1));
    else weg.push(laengs(poly2([[[qf - 2.5, z0 - 0.4], [qf + 2.1, z0 - 0.4], [qf + 2.1, z0 + hw - 1.95], [qf - 2.5, z0 + hw + 2.65]]]), m - G.feld / 2 - 0.15, m + G.feld / 2 + 0.15));
    const h = G.feld / 2 - 0.9, zs = z0 + hw - (G.art === 'sattel' ? 0.9 : 2.8), ch = G.art === 'sattel' ? h : Math.max(0, h - 4);
    const P = G.art === 'sattel' ? [[-h, -1], [h, -1], [h, zs], [0, zs + h], [-h, zs]] : [[-h, -1], [h, -1], [h, zs - ch], [h - ch, zs], [ch - h, zs], [-h, zs - ch]];
    weg.push(quer(poly2([P.map(([x, z]) => [x + m, z])]), qf + 2.0, Math.max(G.qs, qf + 4.4)));
  }
  return { dazu, weg };
}

// ---------------------------------------------------------------------------
// Kappe mit allem Zubehör
// ---------------------------------------------------------------------------
/** Schornstein: Kopfplatte mit 45°-Schräge und Zug. (x, y) in der Lage des Dachs. */
function schornstein(x, y, bx, by, zu, zo) {
  const h = bx / 2, g = by / 2, e = 0.7, box = (f, z) => [[x - h - f, y - g - f, z], [x + h + f, y - g - f, z], [x + h + f, y + g + f, z], [x - h - f, y + g + f, z]];
  return diff3(union3([quader(x - h, y - g, zu, x + h, y + g, zo), huelle([...box(0, zo - 2.2), ...box(e, zo - 2.2 + e), ...box(e, zo - 0.6)])]), quader(x - h + 1.3, y - g + 1.3, zo - 1.8, x + h - 1.3, y + g - 1.3, zo + 1));
}

/**
 * Dachkappe in eigener Lage (z = 0 liegt auf dem Druckbett). gauben: nur beim Haupthaus. kamin = { x, y, b, t, hoch }.
 */
export function kappe(d, { gauben = [], kamin = null, start = 5 } = {}) {
  const r = rahmen(-d.a, -d.b, d.a, d.b), RK = [r.v, r.r, r.h, r.l], dazu = [dachkoerper(d, -Infinity, Infinity, start)], weg = [lichtraum(d), federn(d, 0.25)];
  for (const i of [0, 1]) if (['ueber', 'buendig', 'krueppel'].includes(d.ende[i])) { const s = giebelschlitz(d, i); if (s) weg.push(s); }
  if (kamin) { const zmin = wert(d.aussen, Math.abs(kamin.y) + kamin.t / 2), z2 = d.xaussen ? Math.min(zmin, wert(d.xaussen, Math.abs(kamin.x) + kamin.b / 2)) : zmin; dazu.push(schornstein(kamin.x, kamin.y, kamin.b, kamin.t, Math.max(0, z2 - 1.2), kamin.hoch)); }
  for (const G of gauben) {
    const q = RK[G.ci];
    if (G.art !== 'zwerch' && G.art !== 'quer') { const g = gaube(G, q); dazu.push(...g.dazu); weg.push(...g.weg); continue; }
    // Friesengiebel und Querbau: Querdach mit First nach außen; x' nach außen (Hauswand bei 0, Giebel bei vor), y' längs der Wand
    const c = ort(q, G.u, 0), lage = (m) => lege(m, [q.n[0], q.n[1], 0], [q.u[0], q.u[1], 0], Z, [c[0], c[1], 0]);
    let lo = 0, hi = G.tief; for (let j = 0; j < 40; j++) { const m = (lo + hi) / 2; if (wert(G.lin, G.tief - m) < G.d.hf) lo = m; else hi = m; }
    const vor = G.vor || 0, bis = hi + 1.5, H = { ...G.d, a: bis + vor, ende: ['wand', G.d.ende[1]] }, ver = (m) => lage(schiebe3(m, -bis, 0, 0));
    dazu.push(ver(dachkoerper(H, 0, Infinity, start + 3))); if (vor > 9) weg.push(ver(schiebe3(federn({ ...G.d, a: vor / 2, ende: ['wand', G.d.ende[1]] }, 0.25), bis + vor / 2, 0, 0)));
    weg.push(ver(giebelschlitz(H, 1)));
    // der Lichtraum darf das Hauptdach nicht durchstoßen: nur so weit nach innen, bis dessen Lichtraum hoch genug ist
    let ql = bis; for (let m = 0; m < bis; m += 0.4) if (wert(G.lic, G.tief - m) >= wert(G.d.licht, 0) - 0.05) { ql = m + 1; break; }
    weg.push(ver(lichtraum(H, bis - ql)));
  }
  return diff3(union3(dazu), union3(weg.filter((m) => m && !m.isEmpty())));
}

// ---------------------------------------------------------------------------
// Dachplatten (Flachdach, Pultdach): werden flach liegend gedruckt
// ---------------------------------------------------------------------------
/** Lage der Platte im Achsenkreuz des Dachs: u längs der Traufe, v die Schräge hinauf, w senkrecht dazu. */
export function plattenlage(d) { const c = Math.cos((d.p * Math.PI) / 180), s = Math.sin((d.p * Math.PI) / 180); return { U: [1, 0, 0], V: [0, c, s], N: [0, -s, c], O: [0, -d.b, 0], lang: (2 * d.b) / c, c, s }; }
export function dachplatte(d, { kamin = null, glas = false } = {}) {
  const Lg = plattenlage(d), o = d.o, x = d.a + o, v0 = -o, v1 = Lg.lang + (d.wand ? -0.3 : o), F = rechteck(-x, v0, x, v1), h = d.dick;
  let K = prisma(F, 0, h); const weg = [], dazu = [];
  if (glas) { // Wintergarten: Glasfelder zwischen Sparren
    const n = Math.max(1, Math.round((2 * d.a) / 9)), f = (2 * d.a - 2 * 1.6 - (n - 1) * 1.4) / n, r = []; for (let i = 0; i < n; i++) { const a = -d.a + 1.6 + i * (f + 1.4); r.push([a, 2.6, a + f, Lg.lang - 1.6]); }
    weg.push(prisma(rechtecke(r), 1.0, h + 1)); d.glasfelder = { F, Q: rechtecke(r), dick: h, tief: h - 1.0 };
  } else if (d.form === 'flach') weg.push(prisma(offset2(F, -(o + W + 0.2)), h - 0.8, h + 1)); // Randaufkantung über den Wänden
  else {
    const art = d.deckung, r = [];
    if (art === 'blech') { for (let u = 3.2; u < x; u += 6.4) for (const e of [-1, 1]) dazu.push(prisma(rechteck(e * u - 0.45, v0 + 0.6, e * u + 0.45, v1 - 0.6), h - 0.4, h + 0.6)); }
    else if (art === 'pfannen' || art === 'schiefer') {
      const R = REIHE[art], B = art === 'pfannen' ? 3.2 : 4.2, n = Math.round((v1 - v0) / R), s = (v1 - v0) / n;
      for (let i = 0; i < n; i++) { if (i) r.push([-x - 1, v0 + i * s - 0.25, x + 1, v0 + i * s + 0.25]); for (let u = art === 'schiefer' && i & 1 ? B / 2 : 0; u < x; u += B) for (const e of u ? [-1, 1] : [1]) r.push([e * u - 0.25, v0 + i * s - 0.02, e * u + 0.25, v0 + (i + 1) * s + 0.02]); }
      weg.push(prisma(inter2(rechtecke(r), offset2(F, -0.6)), h - 0.4, h + 1));
    }
  }
  // Nut ringsum, oben spitz zulaufend
  weg.push(prisma(federring(d, 0.25), -1, D.plattenFeder + 0.2)); for (let i = 1; i < 8; i++) weg.push(prisma(federring(d, 0.25 - i * 0.1), -1, D.plattenFeder + 0.2 + i * 0.1));
  K = diff3(union3([K, ...dazu]), union3(weg));
  if (kamin) { // steht senkrecht, die Platte liegt beim Drucken schräg dazu
    const z = (kamin.y - kamin.t / 2 + d.b) * d.t, M = schornstein(kamin.x, kamin.y, kamin.b, kamin.t, z + 0.4, kamin.hoch), inv = lege(schiebe3(M, 0, d.b, 0), [1, 0, 0], [0, Lg.c, -Lg.s], [0, Lg.s, Lg.c], [0, 0, 0]);
    K = union3([K, inter3(inv, prisma(rechteck(-999, -999, 999, 999), 1.2, 400))]);
  }
  return K;
}
/** Ring auf den Wandkronen in der Plattenebene: Feder (spiel = 0) oder Nut. */
export function federring(d, spiel) {
  const Lg = plattenlage(d), i0 = 0.7 - spiel, i1 = 0.7 + D.feder + spiel, a = d.a, l = Lg.lang;
  const aussen = rechteck(-a + i0, i0, a - i0, d.wand ? l + 5 : l - i0), innen = rechteck(-a + i1, i1, a - i1, d.wand ? l + 9 : l - i1), R = diff2(aussen, innen);
  return d.wand ? inter2(R, rechteck(-a - 9, -9, a + 9, l - (spiel ? 0.6 : 1.0))) : R;
}
export { schornstein };

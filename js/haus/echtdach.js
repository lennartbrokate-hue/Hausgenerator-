// echtdach.js – Dächer nach den amtlichen Dachflächen: Kappen aus beliebig vielen Flächen und Platten mit beliebigem Umriss.
//
// Eine Kappe entsteht aus senkrechten Säulen über jeder Dachfläche, oben mit den Ziegelreihen abgeschnitten. Innen bleibt
// ein Lichtraum aus Zelten: Unter jedem First und Grat steigt die Decke mit 40° an. Am Ende prüft eine Schichtkontrolle, dass
// beim Drucken nirgends Material in der Luft beginnt; was übrig bleibt, bekommt innen eine Säule oder fällt außen weg.
import { DRUCK as D } from '../params.js';
import { poly2, rechteck, rechtecke, union2, diff2, inter2, offset2, geoeffnet, istLeer, leer2, bounds2, prisma, quader, huelle, union3, diff3, inter3, lege, schiebe3, leer3, schnitt3, halb3 } from '../lib/geo.js';
import { hoehe } from './dachflaechen.js';
import { kastenVon, flaechenmitte } from './vieleck.js';
import { ort } from './plan.js';
import { Q40, PLATTE } from './echtplan.js';
import { REIHE, STUFE, muster, schornstein, gaube, SCHNEE } from './dach.js';
import { KLICK } from './fenstermasse.js';

const W = D.wand, S = D.dachSpiel, LUFT = 0.3, SCHUERZE = 2.4, Z = [0, 0, 1];
const plus = (p, a, u, b = 0, v = [0, 0]) => [p[0] + a * u[0] + b * v[0], p[1] + a * u[1] + b * v[1]], kreuz = (a, b) => a[0] * b[1] - a[1] * b[0], skal = (a, b) => a[0] * b[0] + a[1] * b[1];
const tiefer = (H, t) => H * Math.hypot(1, t);
/** Streifen längs der Kante e von Abstand w0 bis w1 (außen positiv), an den Enden um a und b verlängert. */
const streifen = (e, w0, w1, a = 0, b = 0) => [plus(e.A, -a, e.u, w0, e.n), plus(e.A, -a, e.u, w1, e.n), plus(e.B, b, e.u, w1, e.n), plus(e.B, b, e.u, w0, e.n)];
/** Prisma aus einer Fläche (w nach außen, z) längs der Kante e von u0 bis u1. */
const laengs = (cs, e, u0, u1) => lege(prisma(cs, -u1, -u0), [e.n[0], e.n[1], 0], Z, [-e.u[0], -e.u[1], 0], [e.A[0], e.A[1], 0]);
/** Prisma aus einer Fläche (u, z) in der Wandebene von r, von Abstand w0 bis w1. */
const wand = (cs, r, w0, w1) => lege(prisma(cs, w0, w1), [r.u[0], r.u[1], 0], Z, [r.n[0], r.n[1], 0], [r.o[0], r.o[1], 0]);
/** Körper unter der Ebene e, um dz angehoben. */
const unter = (m, e, dz = 0) => halb3(m, [e[0], e[1], -1], -(e[2] + dz));

/** Ecke zwischen zwei Randkanten außen: Schnittpunkt der beiden um d versetzten Linien. */
function eckpunkt(e, g) { const c = 1 + skal(e.n, g.n), s = kreuz(e.u, g.u); if (Math.abs(s) < 0.05 || c < 0.15) return null; const x = (g.d - e.d * skal(e.n, g.n)) / skal(e.u, g.n); return plus(e.B, e.d, e.n, x, e.u); }

/**
 * Dachflächen von oben: F = ganze Fläche mit Überständen (für die Deckung), stuecke = { Q, f, g, z0 }: Säulen über dem Haus
 * ab dem Druckbett, Überstände ab ihrer Unterseite; g ist die zweite Fläche in Zwickeln an Graten.
 */
function grundflaechen(T) {
  const F = new Map(T.flaechen.map((f) => [f, [poly2(f.P)]])), stuecke = [], unten = (e) => (e.hebt ? Math.max(T.zB, e.zs - e.d * Q40 - 0.5) : T.zB), dazu = (P, f, z0, g = null) => { const Q = poly2([P]); if (istLeer(Q)) return; F.get(f).push(Q); stuecke.push({ Q, f, g, z0 }); };
  for (const q of T.decken || []) F.get(q.f).push(poly2([q.Q]));
  for (const f of T.flaechen) stuecke.push({ Q: union2(F.get(f)), f, g: null, z0: T.zB });
  for (const e of [...T.rand, ...(T.virtuell || [])]) {
    if (e.d > 0) dazu(streifen(e, -0.05, e.d, e.vor ? 0 : 0.02, e.nach ? 0 : 0.02), e.f, unten(e)); const g = e.nach || (T.virtuell && T.virtuell.includes(e) ? T.virtuell.find((q) => q !== e && Math.hypot(q.A[0] - e.B[0], q.A[1] - e.B[1]) < 0.01) : null);
    if (!g || kreuz(e.u, g.u) < 0.05 || !(e.d >= 0) || !(g.d >= 0) || !(e.d > 0 || g.d > 0)) continue; const p = eckpunkt(e, g); if (!p) continue;
    const Q = [e.B, ...(e.d > 0 ? [plus(e.B, e.d, e.n)] : []), p, ...(g.d > 0 ? [plus(e.B, g.d, g.n)] : [])], z0 = Math.max(e.d > 0 ? unten(e) : T.zB, g.d > 0 ? unten(g) : T.zB);
    if (e.f === g.f || !(g.d > 0)) dazu(Q, e.d > 0 ? e.f : g.f, z0); else if (!(e.d > 0)) dazu(Q, g.f, z0); else { stuecke.push({ Q: poly2([Q]), f: e.f, g: g.f, z0 }); }
  }
  return { F: new Map([...F].map(([f, L]) => [f, union2(L)])), stuecke };
}

/** Raum unter einer Dachfläche, oben mit den Zacken der Ziegelreihen. */
function saegezahn(T, f, FP, zu, { hub = 0, glatt = false, ab = null } = {}) {
  const c = f.e[2] + tiefer(hub, f.t), R = 420, { n } = f, u = [-n[1], n[0]]; if (f.t < 0.02) return quader(-R, -R, zu, R, R, c + 1e-4);
  const P = FP.toPolygons().flat(), r = P.map((p) => skal(p, n)), r1 = Math.max(...r), r0 = Math.min(...r), z = (x) => c - f.t * x, st = glatt ? 0 : STUFE[T.deckung] || 0, reihe = REIHE[T.deckung] || 0, tr = [...T.rand, ...(T.virtuell || [])].filter((e) => e.f === f && e.art === 'traufe' && !e.schief).map((e) => z(skal(e.A, n) + e.d)), zl = tr.length ? Math.min(...tr) : z(r1), zo = z(r0), l = Math.hypot(1, f.t), s = f.t / l, k = 1 / l;
  const m = reihe && st ? Math.max(1, Math.round(((zo - zl) / s) / reihe)) : 1, pr = [[r1 + 9, zu], [r1 + 9, zl - (r1 + 9 - (c - zl) / f.t) * f.t]]; f.reihen = { zl, zo, m };
  for (let i = 0; i < m; i++) { const zi = zl + ((zo - zl) * i) / m, ri = (c - zi) / f.t; pr.push([ri, zi]); if (st) { const e = Math.max(0, (st * (s - k)) / (s + k)) + 0.02; pr.push([ri + st * s - e * k, zi + st * k + e * s]); } }
  pr.push([r0, zo], [r0 - 1, zo + 1e-3], [r0 - 1, zu]);
  if (ab != null) { // Schnee: unten eine Schräge von 45° aus der Ziegelfläche heraus
    const ra = (f.e[2] - ab) / f.t, x = (tiefer(hub, f.t)) / (1 + f.t); if (ab > zo) return leer3(); pr.length = 0; pr.push(...(ra > r1 ? [[r1 + 9, ab], [r1 + 9, z(r1 + 9)]] : [[ra, ab], [ra + x, ab + x]]), [r0, zo], [r0 - 1, zo + 1e-3], [r0 - 1, ab]);
  }
  return lege(prisma(poly2([pr]), -R, R), [n[0], n[1], 0], Z, [-u[0], -u[1], 0], [0, 0, 0]);
}

/** Äußerer Körper einer Kappe ohne Fugen. */
function huellkoerper(T, G, opt = {}) {
  const zu = opt.ab ?? T.zB, hoch = T.oben + 8, M = new Map(); const sz = (f) => { if (!M.has(f)) M.set(f, saegezahn(T, f, G.F.get(f), zu - 1, opt.hub && f.t < 0.03 && f.P[0].some((p) => hoehe(f.e, p) + opt.hub < zu + 0.15) ? { ...opt, hub: -9 } : opt)); return M.get(f); }; // eine hauchdünne Schneeschicht entfällt
  return union3(G.stuecke.map((q) => { const m = inter3(prisma(offset2(q.Q, 0.02), Math.max(zu, q.z0), hoch), sz(q.f)); return q.g ? inter3(m, sz(q.g)) : m; }));
}

/** Fugen und Leisten der Deckung auf einer Dachfläche. */
function deckung(T, f, FP, start) {
  if (f.t < 0.02 || !f.reihen) return null; const l = Math.hypot(1, f.t), s = f.t / l, c = 1 / l, { n } = f, u = [-n[1], n[0]], m0 = flaechenmitte(f.P[0]), { zl, zo, m } = f.reihen, rl = (f.e[2] - zl) / f.t, o = [m0[0] + n[0] * (rl - skal(m0, n)), m0[1] + n[1] * (rl - skal(m0, n)), zl];
  const lokal = poly2(FP.toPolygons().map((R) => R.map((p) => { const d = [p[0] - o[0], p[1] - o[1]]; return [skal(d, u), -skal(d, n) / c]; })), 'NonZero'), B = bounds2(lokal), lv = Array.from({ length: m + 1 }, (_, i) => ((zo - zl) * i) / m / s); if (lv[lv.length - 1] < 1.5) return null;
  if (!STUFE[T.deckung] && ['reet', 'blech'].includes(T.deckung)) lv.splice(0, lv.length, 0, (zo - zl) / s);
  const mu = muster({ deckung: T.deckung }, lokal, lv, Math.max(Math.abs(B[0]), Math.abs(B[2])), start), V = [-n[0] * c, -n[1] * c, s], N = [n[0] * s, n[1] * s, c], leg = (cs, a, b) => (istLeer(cs) ? null : lege(prisma(cs, a, b), [u[0], u[1], 0], V, N, o));
  return { weg: leg(mu.weg, -0.35, 0.62), dazu: leg(mu.dazu, -0.4, 0.6) };
}

/** Balken auf First oder Grat zwischen den Flächen f und g. */
function balken(T, k) {
  const reet = T.deckung === 'reet'; if (reet && Math.abs(k.steig) > 0.15) return null; const flach = Math.abs(k.steig) < 0.05, b = reet ? 4.2 : flach ? 1.5 : 1.2, h = reet ? 1.5 : flach ? 0.75 : 0.7, z = (p) => Math.min(hoehe(k.f.e, p), hoehe(k.g.e, p));
  // An den Enden bis an den Dachrand verlängern; an einer bündigen Giebelwand vorher aufhören
  const ende = (v, P, dir) => { let x = Infinity; for (const e of T.rand) if (e.a === v || e.b === v) { const c = skal(dir, e.n); if (c < 0.05) continue; const d = e.art === 'wand' ? -0.4 : e.d > 0 ? e.d : -(W + S + 0.4); x = Math.min(x, d / c); } return x === Infinity ? P : plus(P, Math.max(-k.len * 0.45, x), dir); };
  const A = ende(k.a, k.A, [-k.u[0], -k.u[1]]), B = ende(k.b, k.B, k.u), l = Math.hypot(B[0] - A[0], B[1] - A[1]); if (l < 0.6) return null; const n = k.n, pts = [], fall = (f, e) => Math.max(-0.4, -(f.e[0] * n[0] + f.e[1] * n[1]) * e), fg = fall(k.g, 1), ff = fall(k.f, -1); // Gefälle quer zum Balken: g liegt rechts (n), f links
  for (const E of [A, B]) { const zz = z(E); for (const [e, fa] of [[1, fg], [-1, ff]]) { const at = (x) => plus(E, e * x, n); pts.push([...at(b), zz - fa * b + h * 0.7], [...at(b), zz - fa * b - 0.9], [...at(b * 0.45), zz + h * 0.98 - fa * b * 0.16]); } pts.push([...E, zz + h]); }
  return huelle(pts);
}

/** Ecken zwischen Randkanten: Verlängerung einer Leiste längs e an den Enden, damit Wände und Nuten ineinandergreifen. */
const basisTraufe = (e) => e && (e.art === 'unter' || (e.art === 'traufe' && !e.hebt));
/** Feder auf den Traufwänden (spiel = 0) oder die Nut dafür, in Hauslage. */
export function federnEcht(T, spiel) {
  const h = spiel ? D.federHoehe + 0.3 : D.federHoehe, zu = spiel ? -1 : -0.6, w0 = -0.7 - D.feder - spiel, w1 = -0.7 + spiel, cs = poly2([[[w0, zu], [w1, zu], [w1, h], ...(spiel ? [[(w0 + w1) / 2, h + (w1 - w0) / 2]] : []), [w0, h]].map(([x, z]) => [x, z + T.zB])]);
  const rand = (e, q) => { if (!basisTraufe(q)) return W + 1.6; const s = e === q.nach ? kreuz(q.u, e.u) : kreuz(e.u, q.u); return Math.abs(s) < 0.1 ? 0 : s > 0 ? 0.7 : -0.2; };
  return union3(T.rand.filter(basisTraufe).flatMap((e) => { const a = rand(e, e.vor) - spiel, b = rand(e, e.nach) - spiel; return e.len - a - b < 3 ? [] : [laengs(cs, e, a, e.len - b)]; }));
}

/** Zelt mit 40° unter der Strecke p–q als Körper. */
function zeltkoerper({ p, q, zp, zq }, zu) {
  if (Math.max(zp, zq) <= zu + 0.5) return null; const P = [[p, zp], [q, zq]].sort((a, b) => b[1] - a[1]); if (P[1][1] < zu + 0.2) { const t = (P[0][1] - zu - 0.2) / (P[0][1] - P[1][1]); P[1] = [[P[0][0][0] + (P[1][0][0] - P[0][0][0]) * t, P[0][0][1] + (P[1][0][1] - P[0][0][1]) * t], zu + 0.2]; }
  const pts = []; for (const [c, z] of Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.01 ? [P[0]] : P) { pts.push([c[0], c[1], z]); const r = (z - zu) / Q40; for (let i = 0; i < 28; i++) { const w = (i * Math.PI) / 14; pts.push([c[0] + r * Math.cos(w), c[1] + r * Math.sin(w), zu]); } } return huelle(pts);
}
/** Lichtraum einer Kappe: unter steilen Flächen bis an die Dachhaut, unter flachen als Zelte. */
function lichtraum(T, innen) {
  const zu = T.zB - 1, stufen = T.grate.filter((g) => g.art === 'stufe'), U = (f) => { let F = inter2(poly2(f.P), innen); const weg = stufen.filter((g) => g.hoch === f).map((g) => poly2([g.f === f ? streifen(g, -D.dachhaut, 0.1, 2, 2) : streifen(g, -0.1, D.dachhaut, 2, 2)])); if (weg.length) F = diff2(F, union2(weg)); return istLeer(F) ? leer3() : unter(prisma(offset2(F, 0.02), zu, T.oben + 5), f.e, -tiefer(T.H, f.t)); };
  const R = T.flaechen.filter((f) => f.gruppe < 0).map(U); for (const g of new Set(T.flaechen.map((f) => f.gruppe))) { if (g < 0) continue; const Z1 = T.zelte.filter((z) => z.gruppe === g).map((z) => zeltkoerper(z, zu)).filter(Boolean); if (Z1.length) R.push(inter3(union3(Z1), union3(T.flaechen.filter((f) => f.gruppe === g).map(U)))); }
  return union3(R);
}
/** Innenraum einer Kappe von oben: Abstand von den Wänden je nach Kante. */
function innenraum(T, schuerze) {
  const weg = [], dazu = []; for (const e of T.rand) { if (e.art === 'wand') { dazu.push(poly2([streifen(e, -0.1, 1)])); continue; } const i = e.art === 'traufe' || e.art === 'unter' ? W + LUFT + (schuerze && e.hebt ? SCHUERZE : 0) : W + 0.1; weg.push(poly2([streifen(e, -i, 0.5, i + 0.3, i + 0.3)])); }
  return diff2(union2([poly2(T.ringe), ...dazu]), union2(weg));
}

/** Schlitze für die Wände, die in das Dach hineinragen, und Freiräume unter den Überständen am Giebel. */
function schlitze(T, P) {
  const out = [], hoch = T.oben + 9, [kx0, ky0, kx1, ky1] = kastenVon(T.ringe), m = T.o + 2;
  for (const w of P.waende) { if (!w.echt) continue; for (const g of w.segmente) {
    const eigen = g.T === T; if (eigen && (g.e.art === 'traufe' || g.e.art === 'unter')) continue; const a = ort(w.r, g.u0), b = ort(w.r, g.u1); if (Math.max(a[0], b[0]) < kx0 - m || Math.min(a[0], b[0]) > kx1 + m || Math.max(a[1], b[1]) < ky0 - m || Math.min(a[1], b[1]) > ky1 + m) continue;
    const e = g.e, l = g.u1 - g.u0, za = e.oa, zb = e.ob; if (Math.max(za, zb) < T.zB + 0.05) continue; const auf = 0.25, zk = e.knick != null ? [[g.u0 + l * e.knick, g.T.zB + auf]] : [], f = l > 0.1 ? (zb - za) / l : 0, seite = eigen ? S : LUFT;
    out.push(wand(poly2([[[g.u0 - seite, T.zB - 1], [g.u1 + seite, T.zB - 1], [g.u1 + seite, zb + auf + (zk.length ? 0 : Math.min(0, f * seite))], ...zk.slice().reverse(), [g.u0 - seite, za + auf - (zk.length ? 0 : Math.max(0, f * seite))]]]), w.r, -W - S, eigen ? (e.ueber ? 0.03 : e.d > 0 ? 0.03 : 1.2) : LUFT + 0.02));
  } }
  for (const q of P.pflock) if (q.z > T.zB + 0.05 && q.Q.some(([x, y]) => x > kx0 - 3 && x < kx1 + 3 && y > ky0 - 3 && y < ky1 + 3)) out.push(prisma(offset2(poly2([q.Q]), 0.25), T.zB - 1, q.z + 0.25)); // Pflöcke in einspringenden Ecken
  for (const e of T.rand) if (e.ueber && e.d > 0) { const ks = (q) => (q && q.ueber && Math.abs(kreuz(q.u, e.u)) < 0.1 ? 0.02 : S); out.push(unter(prisma(poly2([streifen(e, 0, e.d + 2, ks(e.vor), ks(e.nach))]), T.zB - 1, hoch), e.f.e, -tiefer(T.H, e.f.t) + 0.25)); }
  return out;
}
/** Höher liegende Traufen: Darunter ist Platz für die Wand, die Unterseite steigt mit 40° nach außen und trägt sich beim Drucken selbst. */
function hohlkehlen(T) {
  return T.rand.filter((e) => e.hebt).map((e) => { const i = W + LUFT, z = (w) => e.zs - (e.d - w) * Q40, ext = (q, vor) => { if (!q) return S; const s = vor ? kreuz(q.u, e.u) : kreuz(e.u, q.u); return q.hebt && s > 0.1 ? T.o + 2 : q.hebt && s < -0.1 ? i : Math.abs(s) < 0.1 ? 0.08 : S; }; return laengs(poly2([[[-i, T.zB - 1], [e.d + 2, T.zB - 1], [e.d + 2, Math.max(T.zB - 0.5, z(e.d + 2))], [-i, Math.max(T.zB - 0.5, z(-i))]]]), e, -ext(e.vor, true), e.len + ext(e.nach, false)); });
}
/** Öffnungen in der Schürze unter hohen Traufen: Licht für die Wand dahinter, dazwischen Pfosten neben den Fenstern. */
function schuerzenfenster(T, P) {
  const out = []; for (const w of P.waende) { if (!w.echt) continue; for (const g of w.segmente) {
    if (g.T !== T || !g.e.hebt) continue; const e = g.e, zo = e.zs - (e.d + W + LUFT) * Q40 - 0.5; if (zo < T.zB + 2.5) continue; const pf = 2.6, F = w.oeffnungen.filter((o) => o.v1 > T.zB - 1 && o.u > g.u0 && o.u < g.u1).map((o) => [o.u - o.b / 2 - 1.2, o.u + o.b / 2 + 1.2]).sort((a, b) => a[0] - b[0]), M = [g.u0 + W + LUFT + pf / 2 + 0.6];
    const teilen = (a, b) => { const n = Math.max(1, Math.ceil((b - a) / 14)); for (let i = 1; i < n; i++) M.push(a + ((b - a) * i) / n); }; let von = M[0]; const enden = g.u1 - W - LUFT - pf / 2 - 0.6; if (enden - von < 8) continue;
    for (const [a, b] of F) { const l = a - pf / 2, r = b + pf / 2; if (l > von + pf) { teilen(von, l); M.push(l); von = l; } else if (l > von) von = Math.max(von, l); M.push(r); von = r; } if (enden > von + pf) { teilen(von, enden); M.push(enden); } else M.push(Math.max(enden, von));
    const X = M.sort((a, b) => a - b); for (let i = 0; i + 1 < X.length; i++) { const a = X[i] + pf / 2, b = X[i + 1] - pf / 2; if (b - a > 1.5) out.push(wand(rechteck(a, T.zB - 1, b, zo), w.r, -(W + LUFT + SCHUERZE + 0.6), -(W + LUFT) + 0.3)); }
  } } return out;
}

/** Schichtkontrolle: Was beim Drucken in der Luft beginnt, bekommt innen eine Säule vom Druckbett, außen fällt es weg. */
function freitragend(M, innen, hoch) {
  const dz = 0.5, r = dz / Q40 + 0.14, saeulen = [], weg = []; let vor = schnitt3(M, 0.06), stumm = 0;
  for (let z = 0.06 + dz; z < hoch; z += dz) {
    let A = schnitt3(M, z); if (saeulen.length) A = union2([A, ...saeulen.filter((q) => q.z >= z).map((q) => q.F)]); if (istLeer(A)) { if (++stumm > 3) break; continue; }
    let frei = diff2(A, offset2(vor, r, 'Round', 12)); if (!istLeer(frei) && frei.area() > 0.25) frei = geoeffnet(frei, 0.5); else frei = null;
    if (frei && !istLeer(frei) && frei.area() > 0.12) {
      const drin = inter2(frei, innen), drau = diff2(frei, innen);
      if (!istLeer(drin) && drin.area() > 0.12) { const F = inter2(offset2(drin, 0.45), innen); saeulen.push({ F, z }); }
      if (!istLeer(drau) && drau.area() > 0.12) { const F = offset2(drau, 0.06); weg.push(prisma(F, z - dz + 0.01, z + 0.01)); A = diff2(A, F); }
    }
    vor = A;
  }
  return { saeulen: saeulen.map((q) => prisma(q.F, 0, q.z)), weg };
}

/** Öffnung für ein Dachfenster in einer Kappe (Hauslage). */
function fensterloch(F) {
  const { M, c, s, lippe, n, u } = F, U = [u[0], u[1], 0], V = [-n[0] * c, -n[1] * c, s], N = [n[0] * s, n[1] * s, c], O = F.o, h = M.bo / 2, dd = lippe + 2.4, an = (y, z) => [-y * c + z * s, O[2] + y * s + z * c], [a0, za] = an(-0.9, -dd + 0.1), [a1, zb] = an(M.ho + 0.9, -dd + 0.1);
  return [
    lege(union3([prisma(rechteck(-F.b / 2 - 0.25, -KLICK.unten - 0.25, F.b / 2 + 0.25, M.ho + KLICK.ueber + 0.25), 0, 4), prisma(rechteck(-h, 0, h, M.ho), -lippe - 0.3, 1), prisma(rechteck(-h, -0.9, h, M.ho + 0.9), -dd, -lippe)]), U, V, N, O),
    lege(prisma(poly2([[[a1, F.zB - 1], [a0, F.zB - 1], [a0, za], [a1, zb]]]), -h, h), [n[0], n[1], 0], Z, [-u[0], -u[1], 0], [O[0], O[1], 0]),
  ];
}

/**
 * Kappe eines Dachteils: { m } oder mit Schnee { unten, schnee }. x und y wie am Haus, z = 0 ist das Druckbett (T.zB am Haus).
 */
export function kappeEcht(T, P, { schnee = 0, start = 5, kamin = null, fenster = [], gauben = [] } = {}) {
  const G = grundflaechen(T), innen = innenraum(T, true), hoch = T.oben - T.zB + 12, runter = (m) => schiebe3(m, 0, 0, -T.zB), raus = [...schlitze(T, P), ...hohlkehlen(T)].filter((m) => !m.isEmpty()), licht = lichtraum(T, innen), nut = federnEcht(T, 0.25);
  // Form ohne Ziegel: hier zeigt sich, was beim Drucken in der Luft hinge
  const roh = diff3(huellkoerper(T, G, { glatt: true }), union3([...raus, licht])), K = freitragend(runter(roh), innen, hoch), saeulen = K.saeulen.map((m) => schiebe3(m, 0, 0, T.zB)), zuviel = K.weg.map((m) => schiebe3(m, 0, 0, T.zB));
  const weg = [...raus, licht, nut, ...zuviel, ...schuerzenfenster(T, P), ...fenster.flatMap(fensterloch)].filter((m) => !m.isEmpty()), dazu = []; if (kamin) dazu.push(schornstein(kamin.x, kamin.y, kamin.b, kamin.t, Math.max(T.zB, kamin.zu), kamin.hoch)); for (const g of gauben) { const q = gaube(g, g.r); dazu.push(...q.dazu); weg.push(...q.weg); }
  let M = huellkoerper(T, G); const fugen = [], leisten = T.grate.filter((g) => g.art === 'first').map((g) => balken(T, g)).filter(Boolean);
  T.flaechen.forEach((f, i) => { const q = deckung(T, f, G.F.get(f), start + i * 7); if (!q) return; if (q.weg) fugen.push(q.weg); if (q.dazu) leisten.push(q.dazu); });
  if (fugen.length) M = diff3(M, union3(fugen)); const unten = (m) => inter3(m, quader(-900, -900, T.zB, 900, 900, 900)), ab = union3(weg);
  const ganz = runter(union3([diff3(unten(union3([M, ...leisten, ...dazu])), ab), ...saeulen.map((m) => diff3(m, union3(raus)))])); if (!schnee) return { m: ganz };
  const oben = huellkoerper(T, G, { glatt: true, hub: SCHNEE.dick, ab: T.zB + schnee }), schneeteil = runter(diff3(union3([inter3(roh, quader(-900, -900, T.zB + schnee, 900, 900, 900)), oben, ...dazu]), ab)), G9 = 900;
  // Wo der Schnee über flachen Flächen erst über dem Farbwechsel beginnt, wächst das Dach darunter bis zu ihm hinauf
  const Q = schnitt3(oben, T.zB + schnee + 0.02), stuetze = istLeer(Q) ? ganz : union3([ganz, runter(diff3(prisma(Q, T.zB, T.zB + schnee + 0.01), ab))]);
  return { unten: inter3(stuetze, quader(-G9, -G9, -1, G9, G9, schnee)), schnee: inter3(union3([schneeteil, inter3(ganz, quader(-G9, -G9, schnee, G9, G9, G9))]), quader(-G9, -G9, schnee, G9, G9, G9)) };
}

/** Nur Stücke behalten, die auf dem Druckbett stehen; Splitter fallen weg. Ergebnis { m, n } mit der Zahl der Stücke. */
export function aufDemBett(m) {
  const d = m.decompose(), gut = d.filter((q) => q.boundingBox().min[2] < 0.1 && q.volume() > 12), n = gut.length; if (n === d.length || !n) { for (const q of d) q.delete(); return { m, n: d.length }; } const r = union3(gut.map((q) => schiebe3(q, 0, 0, 0))); for (const q of d) q.delete(); return { m: r, n };
}

// ---------------------------------------------------------------------------
// Platten
// ---------------------------------------------------------------------------
/** Achsen einer Dachplatte am Haus: u waagerecht, v die Schräge hinauf, w senkrecht dazu. */
export function plattenachsen(T) {
  const f = T.flaechen[0], l = Math.hypot(1, f.t), s = f.t / l, c = 1 / l, n = f.t < 1e-6 ? [0, -1] : f.n, m = flaechenmitte(T.ringe[0]); return { U: [-n[1], n[0], 0], V: [-n[0] * c, -n[1] * c, s], N: [n[0] * s, n[1] * s, c], O: [m[0], m[1], hoehe(f.e, m) - T.dz], c, s, n, m };
}
const aufPlatte = (L, cs) => (istLeer(cs) ? cs : poly2(cs.toPolygons().map((R) => R.map((p) => { const d = [p[0] - L.m[0], p[1] - L.m[1]]; return [d[0] * L.U[0] + d[1] * L.U[1], -skal(d, L.n) / L.c]; })), 'NonZero'));
/** Umriss einer Platte von oben mit Überständen. */
function plattenumriss(T) {
  const L = [poly2(T.ringe)], weg = []; for (const e of T.rand) {
    if (e.d > 0) { L.push(poly2([streifen(e, -0.05, e.d)])); const g = e.nach; if (g && g.d >= 0 && kreuz(e.u, g.u) > 0.05) { const p = eckpunkt(e, g); if (p) L.push(poly2([[e.B, plus(e.B, e.d, e.n), p, ...(g.d > 0 ? [plus(e.B, g.d, g.n)] : [])]])); } }
    else if (e.d < 0) weg.push(poly2([streifen(e, e.d, 1, T.o + 1.5, T.o + 1.5)]));
  }
  return diff2(union2(L), union2(weg));
}
/** Ring auf den Wandkronen in der Plattenebene: Feder (spiel = 0) oder Nut; an fremden Wänden fehlt er. */
export function federringEcht(T, spiel) {
  const F = poly2(T.ringe), R = diff2(offset2(F, -(0.7 - spiel)), offset2(F, -(0.7 + D.feder + spiel))), weg = T.rand.filter((e) => e.art === 'wand').map((e) => { const x = (q) => (q && q.art === 'wand' ? W + 1.4 : 0); return poly2([streifen(e, -(W + 1.4) + spiel, 1, x(e.vor), x(e.nach))]); }); return aufPlatte(plattenachsen(T), weg.length ? diff2(R, union2(weg)) : R);
}
export function platteEcht(T, { schnee = false, kamin = null, fenster = [] } = {}) {
  const L = plattenachsen(T), F = aufPlatte(L, plattenumriss(T)), h = PLATTE, weg = [], dazu = [], flach = T.p < 0.1, [x0, y0, x1, y1] = bounds2(F); let K = prisma(F, 0, h);
  if (schnee) { const z = SCHNEE.platte + SCHNEE.aufPlatte; K = union3([prisma(F, 0, z - 0.6), prisma(offset2(F, -0.3), z - 0.7, z - 0.3), prisma(offset2(F, -0.6), z - 0.4, z)]); }
  else if (flach) weg.push(prisma(offset2(aufPlatte(L, poly2(T.ringe)), -(W + 0.2)), h - 0.8, h + 1)); // Randaufkantung über den Wänden
  else {
    const art = T.deckung, r = [];
    if (art === 'blech') { const q = []; for (let u = 3.2; u < Math.max(-x0, x1); u += 6.4) for (const e of [-1, 1]) q.push([e * u - 0.45, y0, e * u + 0.45, y1]); dazu.push(prisma(inter2(rechtecke(q), offset2(F, -0.6)), h - 0.4, h + 0.6)); }
    else if (art === 'pfannen' || art === 'schiefer') {
      const R = REIHE[art], B = art === 'pfannen' ? 3.2 : 4.2, n = Math.max(1, Math.round((y1 - y0) / R)), s = (y1 - y0) / n; for (let i = 0; i < n; i++) { if (i) r.push([x0 - 1, y0 + i * s - 0.25, x1 + 1, y0 + i * s + 0.25]); for (let u = art === 'schiefer' && i & 1 ? B / 2 : 0; u < Math.max(-x0, x1); u += B) for (const e of u ? [-1, 1] : [1]) r.push([e * u - 0.25, y0 + i * s - 0.02, e * u + 0.25, y0 + (i + 1) * s + 0.02]); }
      weg.push(prisma(inter2(rechtecke(r), offset2(F, -0.6)), h - 0.4, h + 1));
    }
  }
  weg.push(prisma(federringEcht(T, 0.25), -1, D.plattenFeder + 0.2)); for (let i = 1; i < 8; i++) weg.push(prisma(federringEcht(T, 0.25 - i * 0.1), -1, D.plattenFeder + 0.2 + i * 0.1));
  for (const f of fenster) { const y = f.v - f.M.mitte, q = f.M.bo / 2, zo = flach ? h - 0.8 : h; weg.push(prisma(rechteck(f.u - q, y, f.u + q, y + f.M.ho), -1, h + 3), prisma(rechteck(f.u - f.b / 2 - 0.25, y - KLICK.unten - 0.25, f.u + f.b / 2 + 0.25, y + f.M.ho + KLICK.ueber + 0.25), zo, h + 3)); if (zo - f.lippe > 0.05) weg.push(prisma(rechteck(f.u - q, y - 0.9, f.u + q, y + f.M.ho + 0.9), -1, zo - f.lippe)); }
  K = diff3(union3([K, ...dazu]), union3(weg.filter((m) => !m.isEmpty())));
  if (kamin) { const { U, V, N, O } = L, M = schornstein(kamin.x, kamin.y, kamin.b, kamin.t, kamin.zu, kamin.hoch), d = (a) => -(a[0] * O[0] + a[1] * O[1] + a[2] * O[2]), inv = lege(M, [U[0], V[0], N[0]], [U[1], V[1], N[1]], [U[2], V[2], N[2]], [d(U), d(V), d(N)]); K = union3([K, inter3(inv, prisma(rechteck(-999, -999, 999, 999), 1.2, 400))]); }
  if (schnee) return { unten: inter3(K, quader(-999, -999, -1, 999, 999, SCHNEE.platte)), schnee: inter3(K, quader(-999, -999, SCHNEE.platte, 999, 999, 999)) }; return { m: K };
}
/** Lage eines Dachfensters am Haus (Achsen X, Y, Z und Ursprung des liegend gedruckten Teils). */
export function fensterlageEcht(F) {
  if (F.platte) { const L = plattenachsen(F.T), y = F.v - F.M.mitte, h = (F.T.p < 0.1 ? PLATTE - 0.8 : PLATTE) + KLICK.rand; return [L.U.map((v) => -v), L.V, L.N.map((v) => -v), [0, 1, 2].map((i) => L.U[i] * F.u + L.V[i] * y + L.N[i] * h + L.O[i])]; }
  const { u, n, c, s, o } = F, N = [n[0] * s, n[1] * s, c]; return [[-u[0], -u[1], 0], [-n[0] * c, -n[1] * c, s], N.map((v) => -v), o.map((v, i) => v + N[i] * KLICK.rand)];
}
/** Was an den Hauswänden für die Dachteile noch fehlt: Schrägschnitte unter Platten, Abschrägung unter hohen Traufen, Federn. */
export function wandkronen(P) {
  const weg = [], fest = [];
  for (const T of P.echt.teile) {
    if (T.typ === 'platte') {
      const L = plattenachsen(T), f = T.flaechen[0]; if (f.t > 0) { const hoeher = P.echt.teile.filter((q) => q !== T && T.rand.some((e) => e.art === 'wand' && e.nb === q.nr)).map((q) => poly2(q.ringe)); let F = offset2(poly2(T.ringe), 0.6); if (hoeher.length) F = diff2(F, union2(hoeher)); weg.push(halb3(prisma(F, T.zB - 2, T.oben + 60), [-f.e[0], -f.e[1], 1], f.e[2] - T.dz)); }
      const ring = federringEcht(T, 0); if (!istLeer(ring)) fest.push(lege(prisma(ring, -0.8, D.plattenFeder), L.U, L.V, L.N, L.O)); continue;
    }
    fest.push(federnEcht(T, 0));
    for (const e of T.rand) if (e.schraeg) { // an einer Hausecke bleibt der Klotz stehen, wenn die Wand um die Ecke höher ist, sonst läuft die Schräge bis ans Ende
      const z = e.oa - 0.12, a = (q) => { if (!q) return 0; if (q.hebt) return -W - 1; const c = q === e.nach ? kreuz(e.u, q.u) : kreuz(q.u, e.u); return c > 0.1 && q.art !== 'wand' ? ((q === e.nach ? q.oa : q.ob) > e.oa - 0.3 ? W + 0.15 : -1) : -0.02; }; weg.push(laengs(poly2([[[0.6, z + 0.6 * Q40], [0.6, z + 60], [-W - 0.6, z + 60], [-W - 0.6, z - (W + 0.6) * Q40]]]), e, a(e.vor), e.len - a(e.nach))); }
  }
  return { weg: weg.filter((m) => !m.isEmpty()), fest: fest.filter((m) => !m.isEmpty()) };
}
export { leer2 };

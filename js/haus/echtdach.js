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
import { Q40, PLATTE, deckeBei } from './echtplan.js';
import { REIHE, STUFE, BREITE, FUGE, muster, schornstein, gaube, SCHNEE } from './dach.js';
import { KLICK } from './fenstermasse.js';

const W = D.wand, S = D.dachSpiel, LUFT = 0.3, SCHUERZE = 2.4, Z = [0, 0, 1];
const plus = (p, a, u, b = 0, v = [0, 0]) => [p[0] + a * u[0] + b * v[0], p[1] + a * u[1] + b * v[1]], kreuz = (a, b) => a[0] * b[1] - a[1] * b[0], skal = (a, b) => a[0] * b[0] + a[1] * b[1];
const tiefer = (H, t) => H * Math.hypot(1, t);
/** Streifen längs der Kante e von Abstand w0 bis w1 (außen positiv), an den Enden um a und b verlängert. */
const streifen = (e, w0, w1, a = 0, b = 0) => [plus(e.A, -a, e.u, w0, e.n), plus(e.A, -a, e.u, w1, e.n), plus(e.B, b, e.u, w1, e.n), plus(e.B, b, e.u, w0, e.n)];
/** Prisma aus einer Fläche (w nach außen, z) längs der Kante e von u0 bis u1, auf Wunsch mit der Steigung m. */
const laengs = (cs, e, u0, u1, m = 0) => lege(prisma(cs, -u1, -u0), [e.n[0], e.n[1], 0], Z, [-e.u[0], -e.u[1], -m], [e.A[0], e.A[1], 0]);
/** Prisma aus einer Fläche (u, z) in der Wandebene von r, von Abstand w0 bis w1. */
const wand = (cs, r, w0, w1) => lege(prisma(cs, w0, w1), [r.u[0], r.u[1], 0], Z, [r.n[0], r.n[1], 0], [r.o[0], r.o[1], 0]);
/** Körper unter der Ebene e, um dz angehoben. */
const unter = (m, e, dz = 0) => halb3(m, [e[0], e[1], -1], -(e[2] + dz));

/** Ecke zwischen zwei Randkanten außen: Schnittpunkt der beiden um d versetzten Linien. An einem leichten Knick mit verschiedenen Überständen läge er weit weg, dort bleibt die Ecke offen. */
function eckpunkt(e, g) { const c = 1 + skal(e.n, g.n), s = kreuz(e.u, g.u); if (Math.abs(s) < 0.05 || c < 0.15) return null; const x = (g.d - e.d * skal(e.n, g.n)) / skal(e.u, g.n); return Math.hypot(e.d, x) > 2.7 * Math.max(e.d, g.d) ? null : plus(e.B, e.d, e.n, x, e.u); }

/**
 * Dachflächen von oben: F = ganze Fläche mit Überständen (für die Deckung), stuecke = { Q, f, g, z0 }: Säulen über dem Haus
 * ab dem Druckbett, Überstände ab ihrer Unterseite; g ist die zweite Fläche in Zwickeln an Graten.
 */
function grundflaechen(T) {
  const F = new Map(T.flaechen.map((f) => [f, [poly2(f.P)]])), stuecke = [], unten = (e) => (e.hebt ? Math.max(T.zB, e.zs - e.d * Q40 - 0.5) : T.zB), dazu = (P, f, z0, g = null, weg = null) => { const Q = poly2([P]); if (istLeer(Q)) return; F.get(f).push(Q); stuecke.push({ Q, f, g, z0, weg }); };
  for (const q of T.decken || []) F.get(q.f).push(poly2([q.Q]));
  for (const f of T.flaechen) stuecke.push({ Q: union2(F.get(f)), f, g: null, z0: T.zB });
  for (const e of [...T.rand, ...(T.virtuell || []), ...(T.innen || [])]) {
    const kurz = (q) => (q && q.innen && q.art === 'wand' ? -LUFT : q ? 0 : 0.02); // an einer Stufenwand endet der Überstand mit etwas Luft
    if (e.d > 0) dazu(streifen(e, -0.05, e.d, kurz(e.vor), kurz(e.nach)), e.f, unten(e), null, e.innen ? [unterKante(T, e, -0.1, e.d + 1, 2, 2)] : null); const g = e.nach || (T.virtuell && T.virtuell.includes(e) ? T.virtuell.find((q) => q !== e && Math.hypot(q.A[0] - e.B[0], q.A[1] - e.B[1]) < 0.01) : null);
    if (!g || kreuz(e.u, g.u) < 0.05 || !(e.d >= 0) || !(g.d >= 0) || !(e.d > 0 || g.d > 0)) continue; const p = eckpunkt(e, g); if (!p) continue;
    const Q = [e.B, ...(e.d > 0 ? [plus(e.B, e.d, e.n)] : []), p, ...(g.d > 0 ? [plus(e.B, g.d, g.n)] : [])], z0 = Math.max(e.d > 0 ? unten(e) : T.zB, g.d > 0 ? unten(g) : T.zB), weg = e.innen || g.innen || (e.hebt && g.ueber) || (e.ueber && (g.hebt || g.ueber)) ? eckkehle(T, e, g) : null;
    if (e.f === g.f || !(g.d > 0)) dazu(Q, e.d > 0 ? e.f : g.f, z0, null, weg); else if (!(e.d > 0)) dazu(Q, g.f, z0, null, weg); else { stuecke.push({ Q: poly2([Q]), f: e.f, g: g.f, z0, weg }); }
  }
  return { F: new Map([...F].map(([f, L]) => [f, union2(L)])), stuecke };
}
/** Was unter der Dachkante e frei bleibt, vom Abstand w0 bis w1 und an den Enden um a und b verlängert: unter hohen Traufen eine Schräge von 40°, am Giebel alles unter der Dachhaut. */
function unterKante(T, e, w0, w1, a, b) {
  if (e.hebt) { const m = (e.zsb - e.zsa) / e.len, z = (w) => e.zsa - (e.d - w) * Q40; return laengs(poly2([[[w0, T.zB - 200], [w1, T.zB - 200], [w1, z(w1)], [w0, z(w0)]]]), e, -a, e.len + b, m); }
  return e.ueber ? unter(prisma(poly2([streifen(e, w0, w1, a, b)]), T.zB - 1, T.oben + 9), e.f.e, -tiefer(T.H, e.f.t) + 0.25) : null;
}
/** Unterseite einer Ecke, an der Überstände zusammentreffen: beide Unterseiten laufen weiter. Vor einem Giebel steigt sie zusätzlich mit 40° nach vorn, sonst begänne der Druck dort in der Luft. */
function eckkehle(T, e, g) {
  const L = [unterKante(T, e, -1, e.d + 2, 1 - e.len, g.d + 3), unterKante(T, g, -1, g.d + 2, e.d + 3, 1 - g.len)], h = e.hebt ? e : g.hebt ? g : null, v = h === e ? g : e;
  if (h && v.ueber) { // tiefste Linie: wo die Schräge unter der Traufe und die Dachhaut sich treffen
    const ecke = e.B, zh = (h === e ? h.zsb : h.zsa) - h.d * Q40, zv = hoehe(v.f.e, ecke) - tiefer(T.H, v.f.t) + 0.25, fall = -(v.f.e[0] * h.n[0] + v.f.e[1] * h.n[1]), w = Math.min(h.d, Math.max(0, (zv - zh) / (Q40 + fall))), z = zh + w * Q40;
    L.push(laengs(poly2([[[0, T.zB - 200], [v.d + 2, T.zB - 200], [v.d + 2, z + (v.d + 2) * Q40], [0, z]]]), v, v === e ? v.len - 0.5 : -h.d - 3, v === e ? v.len + h.d + 3 : 0.5));
  }
  return L.filter(Boolean);
}

/** Raum unter einer Dachfläche, oben mit den Zacken der Ziegelreihen. */
function saegezahn(T, f, FP, zu, { hub = 0, glatt = false, ab = null } = {}) {
  const c = f.e[2] + tiefer(hub, f.t), R = 420, { n } = f, u = [-n[1], n[0]]; if (f.t < 0.02) return quader(-R, -R, zu, R, R, c + 1e-4);
  const P = FP.toPolygons().flat(), r = P.map((p) => skal(p, n)), r1 = Math.max(...r), r0 = Math.min(...r), z = (x) => c - f.t * x, st = glatt ? 0 : STUFE[T.deckung] || 0, reihe = REIHE[T.deckung] || 0, tr = [...T.rand, ...(T.virtuell || []), ...(T.innen || [])].filter((e) => e.f === f && e.art === 'traufe' && !e.schief).map((e) => z(skal(e.A, n) + e.d)), zl = tr.length ? Math.min(...tr) : z(r1), zo = z(r0), l = Math.hypot(1, f.t), s = f.t / l, k = 1 / l;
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
  return union3(G.stuecke.map((q) => { let m = inter3(prisma(offset2(q.Q, 0.02), Math.max(zu, q.z0), hoch), sz(q.f)); if (q.g) m = inter3(m, sz(q.g)); return q.weg ? diff3(m, union3(q.weg.filter(Boolean))) : m; }));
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
  const ende = (v, P, dir) => { let x = Infinity; for (const e of [...T.rand, ...[...(T.innen || []), ...(T.senke || [])].filter((q) => q.f === k.f || q.f === k.g)]) if (e.a === v || e.b === v) { const c = skal(dir, e.n); if (c < 0.05) continue; const d = e.art === 'wand' ? -0.4 : e.d > 0 ? e.d : -(W + S + 0.4); x = Math.min(x, d / c); } return x === Infinity ? P : plus(P, Math.max(-k.len * 0.45, x), dir); };
  const A = ende(k.a, k.A, [-k.u[0], -k.u[1]]), B = ende(k.b, k.B, k.u), l = Math.hypot(B[0] - A[0], B[1] - A[1]); if (l < 0.6) return null; const n = k.n, pts = [], fall = (f, e) => Math.max(-0.4, -(f.e[0] * n[0] + f.e[1] * n[1]) * e), fg = fall(k.g, 1), ff = fall(k.f, -1); // Gefälle quer zum Balken: g liegt rechts (n), f links
  for (const E of [A, B]) { const zz = z(E); for (const [e, fa] of [[1, fg], [-1, ff]]) { const at = (x) => plus(E, e * x, n); pts.push([...at(b), zz - fa * b + h * 0.7], [...at(b), zz - fa * b - 0.9], [...at(b * 0.45), zz + h * 0.98 - fa * b * 0.16]); } pts.push([...E, zz + h]); }
  return huelle(pts);
}

/** Ecken zwischen Randkanten: Verlängerung einer Leiste längs e an den Enden, damit Wände und Nuten ineinandergreifen. */
const basisTraufe = (e) => e && ((e.art === 'unter' && !e.offen) || (e.art === 'traufe' && !e.hebt));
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
  const zu = T.zB - 1, stufen = T.grate.filter((g) => g.art === 'stufe' && !g.wand), U = (f) => { let F = inter2(poly2(f.P), innen); const weg = stufen.filter((g) => g.hoch === f).map((g) => poly2([g.f === f ? streifen(g, -D.dachhaut, 0.1, 2, 2) : streifen(g, -0.1, D.dachhaut, 2, 2)])); if (weg.length) F = diff2(F, union2(weg)); return istLeer(F) ? leer3() : unter(prisma(offset2(F, 0.02), zu, T.oben + 5), f.e, -tiefer(T.H, f.t)); };
  const R = T.flaechen.filter((f) => f.gruppe < 0).map(U), K = new Map(T.zelte.map((z) => [z, zeltkoerper(z, zu)])), M = new Map(); // Flächen mit denselben Zelten zusammen
  for (const f of T.flaechen) if (f.gruppe >= 0 && f.zelte.length) { const s = f.zelte.map((z) => T.zelte.indexOf(z)).join(); if (!M.has(s)) M.set(s, { Z: f.zelte.map((z) => K.get(z)).filter(Boolean), L: [] }); M.get(s).L.push(f); }
  for (const { Z: Q, L } of M.values()) if (Q.length) R.push(inter3(union3(Q), union3(L.map(U))));
  return union3(R);
}
/** Innenraum einer Kappe von oben: Abstand von den Wänden je nach Kante. */
function innenraum(T, schuerze) {
  const weg = [], dazu = []; for (const e of T.rand) { if (e.art === 'wand') { dazu.push(poly2([streifen(e, -0.1, 1)])); continue; } const i = (e.art === 'traufe' || (e.art === 'unter' && !e.offen) ? W + LUFT + (schuerze && e.hebt ? SCHUERZE : 0) : W + 0.1) + (e.rein || 0); weg.push(poly2([streifen(e, -i, 0.5, i + 0.3, i + 0.3)])); }
  for (const e of T.innen || []) { const i = (e.art === 'traufe' ? W + LUFT + (schuerze ? SCHUERZE : 0) : W + 0.1) + (e.rein || 0), z = (q, s) => (!q ? 0 : s < 0.1 && q.innen ? i + 0.3 : q.innen ? 0 : i + 0.3); weg.push(poly2([streifen(e, -i, 0, z(e.vor, e.vor ? kreuz(e.vor.u, e.u) : 0), z(e.nach, e.nach ? kreuz(e.u, e.nach.u) : 0))])); } // Wände auf Stufen mitten im Dach
  return diff2(union2([poly2(T.ringe), ...dazu]), union2(weg));
}

/** Schlitze für die Wände, die in das Dach hineinragen, und Freiräume unter den Überständen am Giebel. */
function schlitze(T, P) {
  const out = [], hoch = T.oben + 9, [kx0, ky0, kx1, ky1] = kastenVon(T.ringe), m = T.o + 2;
  for (const w of P.waende) { if (!w.echt) continue; for (const g of w.segmente) {
    const eigen = g.T === T; if (eigen && (g.e.art === 'traufe' || (g.e.art === 'unter' && !g.e.offen))) continue; const a = ort(w.r, g.u0), b = ort(w.r, g.u1); if (Math.max(a[0], b[0]) < kx0 - m || Math.min(a[0], b[0]) > kx1 + m || Math.max(a[1], b[1]) < ky0 - m || Math.min(a[1], b[1]) > ky1 + m) continue;
    const e = g.e, l = g.u1 - g.u0, za = e.oa, zb = e.ob; if (Math.max(za, zb) < T.zB + 0.05) continue; const auf = 0.25, zk = e.knick != null ? [[g.u0 + l * e.knick, g.T.zB + auf]] : [], f = l > 0.1 ? (zb - za) / l : 0, seite = eigen ? S : LUFT, u0 = g.u0 - seite - (e.vonA || 0), u1 = g.u1 + seite + (e.bisB || 0);
    const m0 = wand(poly2([[[u0, T.zB - 1], [u1, T.zB - 1], [u1, zb + auf + (zk.length ? 0 : Math.max(-0.2, Math.min(0, f * seite)))], [g.u1, zb + auf], ...zk.slice().reverse(), [g.u0, za + auf], [u0, za + auf - (zk.length ? 0 : Math.min(0.2, Math.max(0, f * seite)))]]]), w.r, -W - S, eigen && !e.innen ? (e.ueber ? 0.03 : e.d > 0 ? 0.03 : 1.2) : LUFT + 0.02); out.push(w.schnitt.reduce((x, q) => halb3(x, [q.n[0], q.n[1], 0], q.d - LUFT), m0)); // an spitzen Ecken so schräg abgeschnitten wie die Wand selbst
  } }
  for (const q of P.pflock) if (q.z > T.zB + 0.05 && q.Q.some(([x, y]) => x > kx0 - 3 && x < kx1 + 3 && y > ky0 - 3 && y < ky1 + 3)) out.push(prisma(offset2(poly2([q.Q]), 0.25), T.zB - 1, q.z + 0.6)); // Pflöcke in einspringenden Ecken: oben mehr Luft, dort hängt beim Druck eine kleine freie Ecke
  for (const q of T.decken || []) if (q.offen) { // steiles Dach über einem Rücksprung: Darunter bleibt nur die Dachhaut stehen
    const L = [poly2([q.Q])]; for (const v of T.virtuell) if (v.f === q.f && v.d > 0 && q.Q.some((p) => Math.hypot(p[0] - v.A[0], p[1] - v.A[1]) < 0.01)) { L.push(poly2([streifen(v, -0.05, v.d + 2)])); const w = T.virtuell.find((x) => x !== v && Math.hypot(x.A[0] - v.B[0], x.A[1] - v.B[1]) < 0.01); if (w && w.d > 0) { const p = eckpunkt({ ...v, d: v.d + 2 }, { ...w, d: w.d + 2 }); if (p) L.push(poly2([[v.B, plus(v.B, v.d + 2, v.n), p, plus(v.B, w.d + 2, w.n)]])); } }
    out.push(unter(prisma(offset2(union2(L), 0.3), T.zB - 1, hoch), q.f.e, -tiefer(T.H, q.f.t)));
  }
  for (const e of T.innen || []) if (e.ueber) out.push(unterKante(T, e, -0.8, LUFT, S, S));
  const andere = new Map(), ohneAndere = (f, F) => { // an engen Innenecken reicht der Streifen bis unter eine andere Fläche desselben Dachs: Die bleibt ganz
    if (T.flaechen.length < 2) return F; if (!andere.has(f)) andere.set(f, offset2(union2(T.flaechen.filter((g) => g !== f).map((g) => poly2(g.P))), -0.3)); return diff2(F, andere.get(f)); };
  for (const e of T.rand) if (e.ueber) { const ks = (q) => (q && q.ueber && Math.abs(kreuz(q.u, e.u)) < 0.1 ? 0.06 : S), F = ohneAndere(e.f, poly2([streifen(e, -0.8, e.d + 2, ks(e.vor), ks(e.nach))])); if (!istLeer(F)) out.push(unter(prisma(F, T.zB - 1, hoch), e.f.e, -tiefer(T.H, e.f.t) + 0.25)); }
  return out;
}
/** Höher liegende Traufen: Darunter ist Platz für die Wand, die Unterseite steigt mit 40° nach außen und trägt sich beim Drucken selbst. */
function hohlkehlen(T) {
  return [...T.rand, ...(T.innen || [])].filter((e) => e.hebt).map((e) => {
    const i = W + LUFT + (e.rein || 0), z = (w) => e.zsa - (e.d - w) * Q40, m = (e.zsb - e.zsa) / e.len, ext = (q, vor) => { if (!q) return S; const s = vor ? kreuz(q.u, e.u) : kreuz(e.u, q.u); return Math.abs(s) < 0.1 ? 0.08 : q.innen && !e.innen ? (s > 0 ? LUFT : i) : q.hebt && s > 0.1 ? (e.innen && q.innen ? LUFT + 0.02 + (q.raus || 0) : T.o + 2) : q.hebt && s < -0.1 ? i : S; }, u0 = -Math.max(ext(e.vor, true), (e.vonA || 0) + S), u1 = e.len + Math.max(ext(e.nach, false), (e.bisB || 0) + S), aus = e.innen ? LUFT + 0.02 + (e.raus || 0) : e.d + 2, // über einer Stufe liegt außen das tiefere Dach
      knapp = (x) => [[e.vor, e.A, 1], [e.nach, e.B, -1]].reduce((k, [q, V, r]) => (e.innen && q && q.innen && r * kreuz(q.u, e.u) > 0.1 ? halb3(k, [-q.n[0], -q.n[1], 0], -skal(q.n, V) - LUFT - 0.02) : k), x); // spitze Ecke zweier Stufen: nicht über die andere hinaus ins tiefere Dach
    if (Math.abs(m) > 1e-6) return knapp(laengs(poly2([[[-i, T.zB - 200], [aus, T.zB - 200], [aus, z(aus)], [-i, z(-i)]]]), e, u0, u1, m));
    const tief = T.zB - 0.5, w0 = e.d - (e.zsa - tief) / Q40; // w0: dort erreicht die Schräge das Druckbett. Ohne diesen Knick liefe sie flacher als 40°
    return knapp(laengs(poly2([[[-i, T.zB - 1], [aus, T.zB - 1], [aus, Math.max(tief, z(aus))], ...(w0 > -i && w0 < aus ? [[w0, tief]] : []), [-i, Math.max(tief, z(-i))]]]), e, u0, u1));
  });
}
/** Öffnungen in der Schürze unter hohen Traufen: Licht für die Wand dahinter, dazwischen Pfosten neben den Fenstern. */
function schuerzenfenster(T, P) {
  const out = []; for (const w of P.waende) { if (!w.echt) continue; for (const g of w.segmente) {
    if (g.T !== T || !g.e.hebt) continue; const e = g.e, zo = e.zs - (e.d + W + LUFT) * Q40 - 0.5; if (zo < T.zB + 2.5) continue; const pf = 2.6, F = w.oeffnungen.filter((o) => o.v1 > T.zB - 1 && o.u > g.u0 && o.u < g.u1).map((o) => [o.u - o.b / 2 - 1.2, o.u + o.b / 2 + 1.2]).sort((a, b) => a[0] - b[0]), M = [g.u0 + W + LUFT + pf / 2 + 0.6];
    const teilen = (a, b) => { const n = Math.max(1, Math.ceil((b - a) / 14)); for (let i = 1; i < n; i++) M.push(a + ((b - a) * i) / n); }; let von = M[0]; const enden = g.u1 - W - LUFT - pf / 2 - 0.6; if (enden - von < 8) continue;
    for (const [a, b] of F) { const l = a - pf / 2, r = b + pf / 2; if (l > von + pf) { teilen(von, l); M.push(l); von = l; } else if (l > von) von = Math.max(von, l); M.push(r); von = r; } if (enden > von + pf) { teilen(von, enden); M.push(enden); } else M.push(Math.max(enden, von));
    const X = M.sort((a, b) => a - b); for (let i = 0; i + 1 < X.length; i++) { const a = Math.max(X[i] + pf / 2, g.u0 + W + LUFT + 0.6), b = Math.min(X[i + 1] - pf / 2, g.u1 - W - LUFT - 0.6); if (b - a < 1.5) continue; // nicht höher als die Decke dahinter und oben beidseitig 45°: So werden höchstens gut 6 mm frei überbrückt
      const oben = Math.min(zo, ...[0.1, 0.3, 0.5, 0.7, 0.9].map((s) => deckeBei(T, ...ort(w.r, a + (b - a) * s, -(W + LUFT + SCHUERZE + 0.6)))).filter(Number.isFinite).map((z) => z + 0.1)); if (oben < T.zB + 2) continue; const h = Math.min(oben - T.zB - 0.5, Math.max(0, (b - a - 6) / 2));
      out.push(wand(poly2([[[a, T.zB - 1], [b, T.zB - 1], [b, oben - h], [b - h, oben], [a + h, oben], [a, oben - h]]]), w.r, -(W + LUFT + SCHUERZE + 0.6), -(W + LUFT) + 0.3 + (e.rein || 0) + (e.raus || 0))); }
  } } return out;
}

/** Schichtkontrolle: Was beim Drucken in der Luft beginnt, bekommt innen eine Säule vom Druckbett, außen fällt es weg. */
function freitragend(M, innen, hoch) {
  const dz = 0.5, r = dz / Q40 + 0.14, saeulen = [], weg = []; let vor = schnitt3(M, 0.06), stumm = 0, spur = null;
  for (let z = 0.06 + dz; z < hoch; z += dz) {
    let A = schnitt3(M, z); if (saeulen.length) A = union2([A, ...saeulen.filter((q) => q.z >= z).map((q) => q.F)]); if (istLeer(A)) { if (++stumm > 3) break; continue; }
    const A0 = A; let um = null, frei = diff2(A, offset2(vor, r, 'Round', 12)); if (!istLeer(frei) && frei.area() > 0.25) frei = geoeffnet(frei, 0.5); else frei = null;
    if (frei && !istLeer(frei) && frei.area() > 0.12) {
      const drin = inter2(frei, innen), drau = diff2(frei, innen);
      if (!istLeer(drin) && drin.area() > 0.12) { const F = inter2(offset2(drin, 0.45), innen); saeulen.push({ F, z }); }
      if (!istLeer(drau) && drau.area() > 0.12) { weg.push(prisma(offset2(drau, 0.06), z - 0.09, z + 0.01)); um = offset2(drau, r); A = diff2(A, offset2(drau, 0.06)); }
    }
    // Darunter wächst die Kante alle 0,1 mm um ein kleines Stück, bis sie die Fläche daneben erreicht. In einer hohen Stufe hinge eine ganze Bahn in der Luft
    const wo = um && spur ? union2([um, spur]) : um || spur; if (wo) for (let i = 1; i < 5; i++) { const G = inter2(diff2(A0, offset2(vor, (r * i) / 5, 'Round', 12)), wo); if (!istLeer(G)) weg.push(prisma(offset2(G, 0.06), z - dz + 0.1 * (i - 1) + 0.01, z - dz + 0.1 * i + 0.01)); }
    spur = um && offset2(um, r); vor = A;
  }
  return { saeulen: saeulen.map((q) => prisma(q.F, 0, q.z)), weg };
}

/** Öffnung für ein Dachfenster in einer Kappe (Hauslage). */
function fensterloch(F) {
  const { M, c, s, lippe, n, u } = F, { ueber = KLICK.ueber, unten = KLICK.unten, tief = 0 } = M, U = [u[0], u[1], 0], V = [-n[0] * c, -n[1] * c, s], N = [n[0] * s, n[1] * s, c], O = F.o, h = M.bo / 2, dd = lippe + 2.4, an = (y, z) => [-y * c + z * s, O[2] + y * s + z * c], [a0, za] = an(-0.9, -dd + 0.1), [a1, zb] = an(M.ho + 0.9, -dd + 0.1);
  return [
    lege(union3([prisma(rechteck(-F.b / 2 - 0.25, -unten - 0.25, F.b / 2 + 0.25, M.ho + ueber + 0.25), 0, 4), ...(tief ? [prisma(rechteck(-F.b / 2, -unten, F.b / 2, M.ho + ueber), -tief, 1)] : []), prisma(rechteck(-h, 0, h, M.ho), -lippe - 0.3, 1), prisma(rechteck(-h, -0.9, h, M.ho + 0.9), -dd, -lippe)]), U, V, N, O),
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
    else if (e.d < 0) { const x = (s) => (s < -0.05 ? 0.02 : s > 0.05 ? T.o + 1.5 : 0.4); weg.push(poly2([streifen(e, e.d, 1, x(e.vor ? kreuz(e.vor.u, e.u) : 1), x(e.nach ? kreuz(e.u, e.nach.u) : 1))])); } // an vorspringenden Ecken auch durch den Überstand daneben, an einspringenden nicht in die Platte
  }
  for (const R of T.hoeher || []) weg.push(offset2(poly2(R), LUFT)); // an spitzen Ecken reicht der Überstand sonst in die höhere Wand daneben
  for (const Q of T.wandlinien || []) weg.push(poly2([Q]));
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
    if (art === 'blech') { const q = []; for (let u = BREITE.blech / 2; u < Math.max(-x0, x1); u += BREITE.blech) for (const e of [-1, 1]) q.push([e * u - 0.45, y0, e * u + 0.45, y1]); dazu.push(prisma(inter2(rechtecke(q), offset2(F, -0.6)), h - 0.4, h + 0.6)); }
    else if (art === 'pfannen' || art === 'schiefer') {
      const R = REIHE[art], B = BREITE[art], g = FUGE.platte, n = Math.max(1, Math.round((y1 - y0) / R)), s = (y1 - y0) / n; for (let i = 0; i < n; i++) { if (i) r.push([x0 - 1, y0 + i * s - g, x1 + 1, y0 + i * s + g]); for (let u = art === 'schiefer' && i & 1 ? B / 2 : 0; u < Math.max(-x0, x1); u += B) for (const e of u ? [-1, 1] : [1]) r.push([e * u - g, y0 + i * s - 0.02, e * u + g, y0 + (i + 1) * s + 0.02]); }
      weg.push(prisma(inter2(rechtecke(r), offset2(F, -0.6)), h - 0.4, h + 1));
    }
  }
  for (const e of T.rand) if (e.brand && e.d === 0 && e.gi > 0.02) { // Traufe an der Wand zum Nachbarhaus: senkrecht abschneiden, sonst ragt die Oberkante der schrägen Platte in das Haus nebenan
    const n = [e.n[0], e.n[1], 0], skal3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], x = (q, s) => (q && q.d > 0 && s > 0.05 ? q.d + 0.5 : 0.02), S = aufPlatte(L, poly2([streifen(e, -h - 2, 2, x(e.vor, e.vor ? kreuz(e.vor.u, e.u) : 0), x(e.nach, e.nach ? kreuz(e.u, e.nach.u) : 0))]));
    weg.push(halb3(prisma(S, -1, h + 9), [skal3(L.U, n), skal3(L.V, n), skal3(L.N, n)], (e.A[0] - L.O[0]) * n[0] + (e.A[1] - L.O[1]) * n[1]));
  }
  weg.push(prisma(federringEcht(T, 0.25), -1, D.plattenFeder + 0.2)); for (let i = 1; i < 8; i++) weg.push(prisma(federringEcht(T, 0.25 - i * 0.1), -1, D.plattenFeder + 0.2 + i * 0.1));
  for (const f of fenster) { const y = f.v - f.M.mitte, q = f.M.bo / 2, zo = flach ? h - 0.8 : h; weg.push(prisma(rechteck(f.u - q, y, f.u + q, y + f.M.ho), -1, h + 3), prisma(rechteck(f.u - f.b / 2 - 0.25, y - (f.M.unten ?? KLICK.unten) - 0.25, f.u + f.b / 2 + 0.25, y + f.M.ho + (f.M.ueber ?? KLICK.ueber) + 0.25), zo, h + 3)); if (f.M.tief) weg.push(prisma(rechteck(f.u - f.b / 2, y - f.M.unten, f.u + f.b / 2, y + f.M.ho + f.M.ueber), zo - f.M.tief, h + 3)); if (zo - f.lippe > 0.05) weg.push(prisma(rechteck(f.u - q, y - 0.9, f.u + q, y + f.M.ho + 0.9), -1, zo - f.lippe)); }
  K = diff3(union3([K, ...dazu]), union3(weg.filter((m) => !m.isEmpty())));
  if (kamin) { const { U, V, N, O } = L, M = schornstein(kamin.x, kamin.y, kamin.b, kamin.t, kamin.zu, kamin.hoch), d = (a) => -(a[0] * O[0] + a[1] * O[1] + a[2] * O[2]), inv = lege(M, [U[0], V[0], N[0]], [U[1], V[1], N[1]], [U[2], V[2], N[2]], [d(U), d(V), d(N)]); K = union3([K, inter3(inv, prisma(rechteck(-999, -999, 999, 999), 1.2, 400))]); }
  if (schnee) return { unten: inter3(K, quader(-999, -999, -1, 999, 999, SCHNEE.platte)), schnee: inter3(K, quader(-999, -999, SCHNEE.platte, 999, 999, 999)) }; return { m: K };
}
/** Lage eines Dachfensters am Haus (Achsen X, Y, Z und Ursprung des liegend gedruckten Teils). */
export function fensterlageEcht(F) {
  if (F.M.tief) { // Modellbau: liegt mit der Rückseite in seiner Tasche
    if (F.platte) { const L = plattenachsen(F.T), y = F.v - F.M.mitte - F.M.unten, w = (F.T.p < 0.1 ? PLATTE - 0.8 : PLATTE) - F.M.tief; return [L.U, L.V, L.N, [0, 1, 2].map((i) => L.U[i] * F.u + L.V[i] * y + L.N[i] * w + L.O[i])]; }
    const { u, n, c, s, o } = F, V = [-n[0] * c, -n[1] * c, s], N = [n[0] * s, n[1] * s, c]; return [[u[0], u[1], 0], V, N, o.map((v, i) => v - V[i] * F.M.unten - N[i] * F.M.tief)];
  }
  if (F.platte) { const L = plattenachsen(F.T), y = F.v - F.M.mitte, h = (F.T.p < 0.1 ? PLATTE - 0.8 : PLATTE) + KLICK.rand; return [L.U.map((v) => -v), L.V, L.N.map((v) => -v), [0, 1, 2].map((i) => L.U[i] * F.u + L.V[i] * y + L.N[i] * h + L.O[i])]; }
  const { u, n, c, s, o } = F, N = [n[0] * s, n[1] * s, c]; return [[-u[0], -u[1], 0], [-n[0] * c, -n[1] * c, s], N.map((v) => -v), o.map((v, i) => v + N[i] * KLICK.rand)];
}
/** Was an den Hauswänden für die Dachteile noch fehlt: Schrägschnitte unter Platten, Abschrägung unter hohen Traufen, Federn. */
export function wandkronen(P) {
  const weg = [], fest = [];
  for (const T of P.echt.teile) {
    if (T.typ === 'platte') {
      const L = plattenachsen(T), f = T.flaechen[0]; if (f.t > 0) { const hoeher = (T.hoeher || []).map((R) => poly2(R)); let F = offset2(poly2(T.ringe), 0.6); if (hoeher.length) F = diff2(F, union2(hoeher)); weg.push(halb3(prisma(F, T.zB - 2, T.oben + 60), [-f.e[0], -f.e[1], 1], f.e[2] - T.dz)); }
      const ring = federringEcht(T, 0); if (!istLeer(ring)) fest.push(lege(prisma(ring, -0.8, D.plattenFeder), L.U, L.V, L.N, L.O)); continue;
    }
    fest.push(federnEcht(T, 0));
    for (const e of [...T.rand, ...(T.innen || [])]) if (e.schraeg) {
      const m = (e.wb - e.wa) / e.len, z = (Math.abs(m) > 1e-6 ? e.wa : e.oa) - 0.12, wi = W + 0.6 + (e.rein || 0), wo = 0.6 + (e.raus || 0), profil = poly2([[[wo, z + wo * Q40], [wo, z + 90], [-wi, z + 90], [-wi, z - wi * Q40]]]), /* rein, raus: So weit weicht eine fast gerade Wand von dieser Kante ab */ eb = (x) => { const mx = (x.wb - x.wa) / x.len, g = [mx * x.u[0] + Q40 * x.n[0], mx * x.u[1] + Q40 * x.n[1]]; return { g, c: x.wa - skal(g, x.A) }; }, saeule = (q, w0, x) => prisma(poly2([streifen(q, w0, 1, q === e.nach ? x : 0, q === e.nach ? 0 : x)]), T.zB - 60, T.oben + 99), ecke = (q) => (q === e.nach ? kreuz(e.u, q.u) : kreuz(q.u, e.u));
      const a = (q) => (!q ? 0 : Math.abs(ecke(q)) < 0.1 ? -0.02 : q.hebt ? -W - 1 : ecke(q) > 0.1 && q.art !== 'wand' ? -1 : -0.02); let R = laengs(profil, e, a(e.vor), e.len - a(e.nach), m); if (Math.abs(m) > 1e-6) R = inter3(R, quader(-900, -900, T.zB, 900, 900, 900));
      for (const [ab, q, s0] of [[e.vonA, e.vor, 0], [e.bisB, e.nach, 1]]) if (ab > 0 && q && q.art === 'wand') { // die Wand greift hier in eine fremde, höhere: auch dieses Stück abschrägen, die fremde bleibt heil
        const w = P.waende.find((x) => x.segmente && x.segmente[s0 ? x.segmente.length - 1 : 0].e === e), w2 = w && w.ecken[s0].w; if (!w2) continue; const K = laengs(profil, e, s0 ? e.len - 0.05 : -ab - 0.05, s0 ? e.len + ab + 0.05 : 0.05, m); R = union3([R, diff3(Math.abs(m) > 1e-6 ? inter3(K, quader(-900, -900, T.zB, 900, 900, 900)) : K, prisma(poly2([[ort(w2.r, -1, -W - 0.02), ort(w2.r, w2.len + 1, -W - 0.02), ort(w2.r, w2.len + 1, 0.02), ort(w2.r, -1, 0.02)]]), T.zB - 60, T.oben + 99))]);
      }
      for (const q of [e.vor, e.nach]) if (q && q.art !== 'wand' && ecke(q) > 0.1) { // vorspringende Ecke: Wo die Wand um die Ecke höher ist, bleibt sie stehen. Hat sie selbst eine Schräge, gilt an jeder Stelle die höhere von beiden
        if (!q.hebt) { if ((q === e.nach ? q.oa : q.ob) > Math.max(T.zB + 0.05, (q === e.nach ? e.ob : e.oa) - 0.3)) R = diff3(R, saeule(q, -W - 0.15, 0.1)); continue; }
        const p = eb(e), r = eb(q), n = [r.g[0] - p.g[0], r.g[1] - p.g[1]]; if (Math.hypot(...n) > 1e-3) R = diff3(R, halb3(saeule(q, -W - LUFT + 0.02, 1), [n[0], n[1], 0], p.c - r.c));
      }
      weg.push(R); }
  }
  return { weg: weg.filter((m) => !m.isEmpty()), fest: fest.filter((m) => !m.isEmpty()) };
}
export { leer2 };

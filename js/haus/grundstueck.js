// grundstueck.js – stellt die freistehenden Gebäude auf die Grundplatte: Lage aus den Angaben, genug Abstand für Wände und
// Dachüberstände, notfalls zusammengerückt. Dazu der Stellplatz fürs Auto und die Größe der Platte. Reine Zahlen, mm.
import { SEITENFOLGE, DRUCK as D } from '../params.js';
import { gelaende } from './hang.js';
import { lage, OHNE, eckig, feld, kasten, luecke, punkt, drehe } from './lage.js';

export const MAX_PLATTE = 232; // größte Kante der Grundplatte (Druckbett 256 mm mit Rand)
export const BRANDLUFT = 0.5; // Luft zwischen zwei Häusern Wand an Wand
const NAH = 6; // so weit bleiben zusammengerückte Gebäude auseinander, damit dazwischen Rasen liegt
const LUFT = 1.8; // kleinste Luft zwischen zwei Gebäuden: Fensterbänke und Läden stehen auf beiden Seiten 0,8 mm vor
/** Breite, Länge und Höhe der Autos in m. */
export const AUTOMASS = { klein: [1.75, 3.8, 1.5], kombi: [1.85, 4.7, 1.52], bus: [2.0, 5.1, 2.0] };

/** So weit steht das Dach an jeder Seite über die Wand. */
export function dachrand(B) {
  if (B.echt) { const o = Math.max(0, ...B.stuecke.map((q) => q.o)); return { v: o, r: o, h: o, l: o }; } const d = B.dach; return Object.fromEntries(SEITENFOLGE.map((s) => { const c = B.eigen(s); return [s, d.typ === 'platte' || c % 2 === 0 ? d.o : { walm: d.o, ueber: d.og, krueppel: d.kw && d.kw[c === 1 ? 1 : 0] ? d.kw[c === 1 ? 1 : 0].og : 0 }[d.ende[c === 1 ? 1 : 0]] || 0]; }));
}
/** Gebäude als Kästen: Grundfläche Q auf dem Grundstück und Höhenbereich z0 … z1. wand: steht auf dem Boden. */
export function kaesten(B, T = OHNE) {
  const K = [], tz = T.z || 0, fuss = B.boden - 0.2, dazu = (r, z0, z1, wand = false) => K.push({ Q: eckig(r, T), z0: z0 + tz, z1: z1 + tz, wand }), vor = (r, u0, u1, w1, z0, z1) => K.push({ Q: feld(r, u0, u1, 0, w1, T), z0: z0 + tz, z1: z1 + tz, wand: false }), d = B.dach;
  if (B.echt) { for (const q of B.stuecke) K.push({ Q: q.Q.map((c) => punkt(T, c)), z0: fuss + tz, z1: q.z + 2 + tz, wand: true }); for (const q of B.raender) K.push({ Q: q.Q.map((c) => punkt(T, c)), z0: q.z0 + tz, z1: q.z1 + tz, wand: false }); }
  else if (d) {
    const h = [-B.L / 2, -B.B / 2, B.L / 2, B.B / 2], o = dachrand(B), oben = B.zT + (d.typ === 'platte' ? d.hoch + d.dick : d.hf) + 2;
    dazu(h, fuss, oben, true); dazu([h[0] - o.l, h[1] - o.v, h[2] + o.r, h[3] + o.h], B.zT - (d.typ === 'platte' ? d.o * d.t : 0) - 0.2, oben);
  }
  for (const A of B.anbauten) { const r = [A.x0, A.y0, A.x1, A.y1], oben = A.oben ?? B.zT + A.d.hf + 2; dazu(r, A.unten > 0 ? A.k0 : fuss, oben, !(A.unten > 0)); dazu([r[0] - A.ue, r[1] - A.ue, r[2] + A.ue, r[3] + A.ue], A.z - 0.4, oben); }
  for (const A of B.carports) dazu([A.x0, A.y0, A.x1, A.y1], Math.min(fuss, A.zb), A.z + 3, true); // am Hang reichen die Pfosten tiefer als der Boden daneben
  for (const q of B.balkone) vor(q.w.r, q.u - q.b / 2, q.u + q.b / 2, q.t, q.z - 3, q.z + 14);
  for (const q of B.vordaecher) vor(q.w.r, q.u - q.b / 2, q.u + q.b / 2, q.t, q.z - q.t * 0.6, q.z + q.hoch);
  for (const q of B.stufen) vor(q.r, q.u0, q.u1, q.t, fuss, q.z);
  return K;
}
const nahe = (a, b, l) => a[0] < b[2] + l && b[0] < a[2] + l && a[1] < b[3] + l && b[1] < a[3] + l;
/** Wie weit und wohin muss Y von X abrücken? null, wenn der Abstand reicht. */
function fehlt(X, Y, luft) {
  let f = null;
  for (const a of X) for (const b of Y) {
    if (a.z0 > b.z1 + 0.4 || b.z0 > a.z1 + 0.4 || !nahe((a.K ||= kasten(a.Q)), (b.K ||= kasten(b.Q)), luft)) continue;
    const g = luecke(a.Q, b.Q), d = luft - g.d; if (d > 1e-6 && (!f || d > f.d)) f = { d, n: g.n };
  }
  return f;
}

/** Wandstücke eines Hauses mit echtem Grundriss, an denen kein Nachbar steht: Fensterbänke und Läden stehen dort vor. */
function rau(B, T) {
  if (!B.echt) return []; const K = [], tz = T.z || 0;
  for (const w of B.waende) {
    const auf = ([x, y]) => { const d = [x - w.r.o[0], y - w.r.o[1]]; return [d[0] * w.r.u[0] + d[1] * w.r.u[1], d[0] * w.r.n[0] + d[1] * w.r.n[1]]; }, z1 = Math.max(...w.oben.map((c) => c[1])) + tz; let u = 0;
    const zu = (w.haupt ? B.nachbarn : []).map((q) => [auf(q.A), auf(q.B)]).filter((q) => q.every((c) => Math.abs(c[1]) < 0.5 * B.k)).map(([a, b]) => [Math.min(a[0], b[0]) - 0.5, Math.max(a[0], b[0]) + 0.5]).sort((a, b) => a[0] - b[0]);
    for (const [a, b] of [...zu, [w.len, w.len]]) { const bis = Math.min(a, w.len); if (bis - u > 0.6) K.push({ Q: feld(w.r, u, bis, 0, 0.65, T), z0: B.boden + tz, z1, wand: false }); u = Math.max(u, b); }
  }
  return K;
}
/** Ist die Wand des Gebäudes B in der Richtung n glatt, weil dort ein Haus Wand an Wand steht? Dann stehen keine Fensterbänke vor. */
function glatt(B, T, n) {
  const r = [n[0] * T.c + n[1] * T.s, -n[0] * T.s + n[1] * T.c]; if (B.echt) return B.nachbarn.some((q) => { const x = q.B[0] - q.A[0], y = q.B[1] - q.A[1], l = Math.hypot(x, y) || 1; return (y * r[0] - x * r[1]) / l > 0.7; });
  return B.brand.has(Math.abs(r[0]) > Math.abs(r[1]) ? (r[0] > 0 ? 'r' : 'l') : r[1] > 0 ? 'h' : 'v');
}
/** Lage eines Gebäudes, das Wand an Wand mit dem Haupthaus steht. */
export function angelehnt(P, B, q) {
  const s = q.an, quer = s === 'v' || s === 'h', spiel = quer ? (P.L + B.L) / 2 - 12 : (P.B + B.B) / 2 - 12, l = (v) => Math.min(spiel, Math.max(-spiel, v * P.k));
  const ab = (quer ? P.B + B.B : P.L + B.L) / 2 + BRANDLUFT; return lage(quer ? l(q.x) : s === 'r' ? ab : -ab, quer ? (s === 'h' ? ab : -ab) : l(q.y), 0);
}

/**
 * Gebäude aus P.nebenBau aufstellen und die Grundplatte dazu festlegen. eng: 1 = echte Abstände, 0 = dicht zusammengerückt.
 * Setzt P.neben, P.platte, P.rand und P.wagen.
 */
export function stelle(P, eng, hinweis = () => {}) {
  const { p, k } = P, haus = eckig([-P.L / 2, -P.B / 2, P.L / 2, P.B / 2]), da = [{ K: kaesten(P), B: P }], mitZ = (B, T) => (P.hang ? { ...T, z: gelaende(P, ...punkt(T, B.tuer || [0, 0])) } : T); P.neben = []; // mitZ: Rasen vor der Tür des Gebäudes
  const L = P.nebenBau.map((B) => {
    const { q } = B; if (q.an) return { B, T: P.echt || B.echt ? lage(q.x * k, q.y * k, q.w) : angelehnt(P, B, q), rang: -1 };
    const T = lage(q.x * k, q.y * k, q.w), g = luecke(haus, eckig(B.kasten, T)), z = Math.max(0, g.d - NAH) * (1 - eng); return { B, T: lage(T.x - g.n[0] * z, T.y - g.n[1] * z, T.w), rang: g.d };
  }).sort((a, b) => a.rang - b.rang);
  for (const { B, T: T0 } of L) {
    const passt = (T) => { const Y = kaesten(B, mitZ(B, T)); let f = null, R = null; for (const X of da) { let g = fehlt(X.K, Y, LUFT); if (g && glatt(X.B, X.B.T || OHNE, g.n) && glatt(B, T, [-g.n[0], -g.n[1]])) g = fehlt([...X.K, ...(X.rau ||= rau(X.B, X.B.T || OHNE))], [...Y, ...(R ||= rau(B, mitZ(B, T)))], BRANDLUFT - 0.02); if (g && (!f || g.d > f.d)) f = g; } return f; };
    let T = T0, f = passt(T); for (let i = 0; f && i < 40; i++) { T = lage(T.x + f.n[0] * (f.d + 0.02), T.y + f.n[1] * (f.d + 0.02), T.w); f = passt(T); }
    if (f) { // zwischen zwei Gebäuden eingeklemmt: geradewegs vom Haupthaus weg
      const l = Math.hypot(T0.x, T0.y) || 1; for (let s = 2; f && s < 160; s += 2) { T = lage(T0.x + (T0.x / l) * s, T0.y + (T0.y / l) * s, T0.w); f = passt(T); }
    }
    if (f) { hinweis(`${B.name}: passt nicht zwischen die anderen Gebäude und fehlt deshalb.`, 'warn'); continue; }
    B.T = mitZ(B, T); da.push({ K: kaesten(B, B.T), B }); P.neben.push(B); for (const m of B.meldungen) hinweis(`${B.name}: ${m.text}`, m.art);
  }
  P.neben.sort((a, b) => a.nr - b.nr); P.kaesten = da.map((x) => x.K);

  // ------------------------------------------------------------------ Grundplatte: Hausumrisse, Überstände, Garten
  const K = [-P.L / 2, -P.B / 2, P.L / 2, P.B / 2], dazu = (Z, r) => { Z[0] = Math.min(Z[0], r[0]); Z[1] = Math.min(Z[1], r[1]); Z[2] = Math.max(Z[2], r[2]); Z[3] = Math.max(Z[3], r[3]); };
  for (const A of [...P.anbauten, ...P.carports]) dazu(K, [A.x0, A.y0, A.x1, A.y1]);
  for (const q of P.balkone) dazu(K, kasten(feld(q.w.r, q.u - q.b / 2, q.u + q.b / 2, 0, q.t * 0.6)));
  const rand = Math.max(p.garten.rand * k, P.dach.o + 3.5, 8), text = p.text.vorn.trim() ? 9 : 0, V = [K[0] - rand, K[1] - Math.max(rand, 10), K[2] + rand, K[3] + rand];
  for (const B of P.neben) { const o = B.dach ? Math.max(...Object.values(dachrand(B))) : 0, r = Math.max(6.5, o + 3, Math.min(rand, 1.2 * k)), b = kasten(kaesten(B, B.T).filter((x) => x.wand).flatMap((x) => x.Q)); dazu(V, [b[0] - r, b[1] - r, b[2] + r, b[3] + r]); }
  P.rand = rand; P.wagen = p.garten.auto === 'kein' ? null : stellplatz(P, V, dazu, text); if (p.garten.auto !== 'kein' && !P.wagen) hinweis('Für das Auto fehlt eine freie Einfahrt oder ein Carport, es fehlt deshalb.');
  P.platte = { x0: V[0], y0: V[1] - text, x1: V[2], y1: V[3], schrift: text };
  const eck = [[V[0], V[1]], [V[2], V[1]], [V[2], V[3]], [V[0], V[3]]].map(([x, y]) => gelaende(P, x, y)); P.grund = Math.min(...eck, P.boden + D.rasen, ...P.neben.map((B) => B.T.z * 1 + B.boden + D.rasen || 0)) - D.rasen; P.gefaelle = Math.max(...eck) - Math.min(...eck); // grund: Oberkante der ebenen Platte, darüber liegt das Gelände
  return P;
}

/** Stellplatz fürs Auto: vor einem Garagentor, sonst unter einem Carport. Die Platte darf dafür etwas wachsen. */
function stellplatz(P, V, dazu, text) {
  const { p, k } = P, m = Math.max(k, 5.2), [b, l, h] = AUTOMASS[p.garten.auto].map((v) => v * m), orte = [], alle = [{ B: P, T: OHNE }, ...P.neben.map((B) => ({ B, T: B.T }))], z = p.garten.weg ? -0.8 : 0;
  for (const { B, T } of alle) for (const w of B.waende) for (const o of w.oeffnungen) if (o.a === 'tor' && o.g === 0) { const u = o.u - (o.b > 2 * b + 3 ? o.b / 4 : 0), a = 2.6 + l / 2, [x, y] = punkt(T, [w.r.o[0] + w.r.u[0] * u + w.r.n[0] * a, w.r.o[1] + w.r.u[1] * u + w.r.n[1] * a]), n = drehe(T, w.r.n); orte.push(lage(x, y, (Math.atan2(n[0], -n[1]) * 180) / Math.PI)); }
  for (const { B, T } of alle) for (const A of B.carports) if (A.x1 - A.x0 > b + 9.4 && A.z - 1.4 > h + z + 0.8 && l < (A.y1 - A.y0) * 1.3) { const [x, y] = punkt(T, [(A.x0 + A.x1) / 2, Math.min((A.y0 + A.y1) / 2, A.y1 - l / 2 - 0.8)]); orte.push({ ...lage(x, y, T.w + (A.seite === 'h' ? 180 : 0)), dach: true }); }
  for (const T of orte) {
    const Q = eckig([-b / 2, -l / 2, b / 2, l / 2], T), tz = P.hang ? gelaende(P, T.x, T.y) : 0, S = [{ Q, z0: tz, z1: tz + h - 0.4 }]; if (P.kaesten.some((X) => fehlt(T.dach ? X.filter((q) => !(q.wand && q.z1 > h && kasten(q.Q)[0] < T.x && kasten(q.Q)[2] > T.x && kasten(q.Q)[1] < T.y && kasten(q.Q)[3] > T.y)) : X, S, 0.9))) continue;
    const W = V.slice(); dazu(W, kasten(Q).map((v, i) => v + (i < 2 ? -1.6 : 1.6))); if (Math.max(W[2] - W[0], W[3] - W[1] + text) > Math.max(MAX_PLATTE, V[2] - V[0], V[3] - V[1] + text)) continue;
    W.forEach((v, i) => { V[i] = v; }); return { art: p.garten.auto, T, b, l, h, z: P.hang ? 0 : z, Q };
  }
  return null;
}

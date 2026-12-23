// platte.js – Grundplatte mit Teelichtmulde und Garten. Unter der Rasenkante Farbe 1, darüber Farbe 2: So genügt ein
// einziger Farbwechsel nach der Platte, ohne Reinigungsturm.
import { DRUCK as D, zufall } from '../params.js';
import { poly2, rechteck, rechtecke, rundRechteck, kreis2, union2, diff2, inter2, offset2, schiebe2, drehe2, spiegelX2, geoeffnet, istLeer, bounds2, prisma, huelle, kegel, kugel, union3, diff3, schiebe3 } from '../lib/geo.js';
import { textStraight } from '../lib/text.js';
import { ort } from './plan.js';
import { OHNE, punkt } from './lage.js';
import { GRENZMASS } from './zubehoer.js';

const legt = (cs, T) => (T === OHNE ? cs : schiebe2(drehe2(cs, T.w), T.x, T.y));
const spanne = (r, u0, u1, w0, w1) => { const a = ort(r, u0, w0), b = ort(r, u1, w1); return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])]; };
/** Alle Gebäude mit ihrer Lage auf der Platte. */
const gebaeude = (P) => [{ B: P, T: OHNE }, ...P.neben.map((B) => ({ B, T: B.T }))];
/** Umriss aller Hauskörper samt Stufen von oben. */
export function grundriss(P) {
  return union2(gebaeude(P).filter(({ B }) => B.dach).map(({ B, T }) => legt(union2([rechteck(-B.L / 2 - 0.4, -B.B / 2 - 0.4, B.L / 2 + 0.4, B.B / 2 + 0.4), ...B.anbauten.filter((A) => !A.stock).map((A) => rechteck(A.x0 - 0.4, A.y0 - 0.4, A.x1 + 0.4, A.y1 + 0.4)), ...B.stufen.map((s) => rechteck(...spanne(s.r, s.u0, s.u1, 0, s.t)))]), T)));
}

function pflaster(r, art) {
  const [B, H] = art === 'weg' ? [4.6, 3.1] : art === 'terrasse' ? [5.0, 5.0] : [4.2, 2.4], f = 0.5, out = [], quer = art !== 'terrasse';
  for (let n = 0, y = r[1]; y < r[3]; n++, y += H) { out.push([r[0], y - f / 2, r[2], y + f / 2]); for (let x = r[0] + (quer && n & 1 ? B / 2 : 0); x < r[2]; x += B) out.push([x - f / 2, y, x + f / 2, y + H]); }
  return rechtecke(out);
}

function baum(b) {
  const z0 = -0.3, m = [];
  if (b.art === 'busch') { const r = b.r; m.push(huelle([...ringPkt(r * 0.72, z0), ...ringPkt(r, z0 + r * 0.34), ...ringPkt(r * 0.92, r * 0.8), ...ringPkt(r * 0.5, r * 1.25)])); }
  else if (b.art === 'tanne') { // gestapelte Kegel, Unterseiten unter 45°
    const n = 3 + (b.z > 0.6 ? 1 : 0), H = b.h, st = Math.max(1.3, b.r * 0.2); m.push(kegel(H * 0.5, st, st * 0.8, 12)); let z = H * 0.12, r = b.r;
    for (let i = 0; i < n; i++) { const h = Math.min(r * 1.75, H - z), un = 0.9 * (r - st * 0.8); m.push(schiebe3(kegel(un, st * 0.8, r, 14), 0, 0, z), schiebe3(kegel(h, r, i === n - 1 ? 0.35 : r * 0.3, 14), 0, 0, z + un)); z += un + h * 0.34; r *= 0.8; if (z > H) break; }
  } else { // Laubbaum: Krone auf Trichter
    const r = b.r, st = Math.max(1.3, r * 0.2), H = Math.max(b.h, r * 2.4), zk = H - r, c = Math.SQRT1_2; m.push(kegel(zk, st * 1.15, st, 14)); const zt = zk - r * c - (r * c - st);
    m.push(schiebe3(kegel(r * c - st + 0.3, st, r * c + 0.3, 24), 0, 0, zt)); m.push(inter3top(schiebe3(kugel(r, 24), 0, 0, zk), zk - r * c));
    for (const [a, q, s] of [[0.4 + b.z * 6, 0.42, 0.66], [2.5 + b.z * 6, 0.4, 0.64], [4.6 + b.z * 6, 0.42, 0.62]]) m.push(schiebe3(kugel(r * s, 18), Math.cos(a) * r * q, Math.sin(a) * r * q, zk + r * 0.42));
  }
  return schiebe3(union3(m), b.x, b.y, z0 + 0);
}
const ringPkt = (r, z, n = 14) => Array.from({ length: n }, (_, i) => [r * Math.cos((i * 2 * Math.PI) / n), r * Math.sin((i * 2 * Math.PI) / n), z]);
const inter3top = (m, z) => diff3(m, prisma(rechteck(-99, -99, 99, 99), z - 99, z));

function hecke(q, rnd) {
  const [x0, y0, x1, y1] = q.r, m = [], l = q.quer ? x1 - x0 : y1 - y0, n = Math.max(1, Math.round(l / 5.2)), s = l / n;
  for (let i = 0; i < n; i++) {
    const h = q.h + (rnd() - 0.5) * 0.9, e = 0.35 + rnd() * 0.2, f = 0.8, a = (q.quer ? x0 : y0) + i * s - 0.1, b = a + s + 0.2, P = [];
    for (const [z, d] of [[-0.3, 0.3], [h * 0.25, 0], [h - f, 0], [h, f]]) for (const u of [a + (z > h - 0.1 ? e : 0), b - (z > h - 0.1 ? e : 0)]) for (const w of [(q.quer ? y0 : x0) + d, (q.quer ? y1 : x1) - d]) P.push(q.quer ? [u, w, z] : [w, u, z]);
    m.push(huelle(P));
  }
  return union3(m);
}

/** Grundplatte: { platte, garten, fehlt }. */
export function grundplatte(P, G) {
  const { p } = P, g = P.platte, zR = -D.rasen, zU = zR - D.platte, F = rundRechteck(g.x0, g.y0, g.x1, g.y1, 4), alle = gebaeude(P), fehlt = [], rnd = zufall(p.garten.wuerfel * 13 + 1);
  const wege = union2(G.wege.map((w) => poly2([w.Q]))), pocket = offset2(grundriss(P), D.spiel), streifen = g.schrift ? rechteck(g.x0 - 1, g.y0 - 1, g.x1 + 1, G.y0) : null;
  // Farbe 1: Platte mit Mulden und Pflasterfugen
  const tief = [];
  for (const { B, T } of alle) for (const q of B.teelichter) { const [x, y] = punkt(T, q); tief.push(prisma(kreis2(D.teelicht / 2, x, y, 96), zR - D.teelichtTief, zR + 1)); }
  const fugen = union2(G.wege.map((w) => legt(inter2(pflaster(w.r, w.art), offset2(rechteck(...w.r), -0.3)), w.T))), sichtbar = diff2(inter2(fugen, offset2(F, -0.8)), union2([pocket, ...(streifen ? [offset2(streifen, 0.4)] : [])]));
  if (!istLeer(sichtbar)) tief.push(prisma(sichtbar, zR - 0.4, zR + 1));
  // Unterseite: Hersteller, Charge und eigene Zeilen, spiegelverkehrt vertieft
  const zeilen = [[p.hersteller, 4.2], [p.charge ? `Charge ${p.charge}` : '', 3.6], [p.text.unten1, 4.2], [p.text.unten2, 4.2]].filter((z) => z[0].trim());
  if (zeilen.length) {
    const hoch = zeilen.reduce((s, z) => s + z[1] * 1.75, 0); let y = hoch / 2; const T = [], breit = g.x1 - g.x0 - 12;
    for (const [t, cap0] of zeilen) { let cap = cap0, q = textStraight(t, 'fira-b', cap, 0, 0, 0.25); if (q.width > breit) { cap = Math.max(2.6, (cap * breit) / q.width); q = textStraight(t, 'fira-b', cap, 0, 0, 0.2); } y -= cap; T.push(schiebe2(q.cs, 0, y + cap / 2)); y -= cap * 0.75; fehlt.push(...q.missing); }
    tief.push(prisma(inter2(schiebe2(spiegelX2(geoeffnet(union2(T), 0.42)), (g.x0 + g.x1) / 2, (g.y0 + g.y1) / 2), offset2(F, -2)), zU - 1, zU + D.gravur));
  }
  // Löcher für die Pfosten der Carports, Nuten für Zaun und Mauer
  const loecher = union2([...alle.map(({ B, T }) => legt(rechtecke(B.pfosten.map(([x, y]) => [x - 1.65, y - 1.65, x + 1.65, y + 1.65])), T))]);
  const nuten = union2(G.grenze.map((q) => { const n = [q.u[1], -q.u[0]], d = GRENZMASS[q.art].dick / 2 + 0.1, a = -0.15, l = q.l + 0.15; return poly2([[[a, -d], [l, -d], [l, d], [a, d]].map(([x, y]) => [q.x + q.u[0] * x + n[0] * y, q.y + q.u[1] * x + n[1] * y])]); }));
  if (!istLeer(loecher)) tief.push(prisma(loecher, zR - 2.0, 1)); if (!istLeer(nuten)) tief.push(prisma(nuten, -(G.grenze[0] ? GRENZMASS[G.grenze[0].art].tief : 2), 1));
  const platte = diff3(prisma(F, zU, zR), union3(tief));
  // Farbe 2: Rasen, Kragen, Schrift, Hecken, Bäume
  const m = [], rasen = geoeffnet(diff2(F, union2([pocket, wege, nuten, ...(streifen ? [streifen] : [])])), 0.9), k0 = D.wand + D.spiel;
  m.push(prisma(rasen, zR, 0));
  for (const { B, T } of alle) if (B.dach) { // Kragen je Gebäude, mit einer Lücke am Kabelausgang
    const innen = (r) => rechteck(-B.L / 2 + r, -B.B / 2 + r, B.L / 2 - r, B.B / 2 - r), q = B.kabel, luecke = q ? rechteck(...spanne(B.R[q.seite], q.u - D.kabel / 2 - 0.5, q.u + D.kabel / 2 + 0.5, -k0 + 0.15, -k0 - D.kragen - 1)) : null, ring = (a) => { const R = diff2(innen(a), innen(k0 + D.kragen)); return legt(luecke ? diff2(R, luecke) : R, T); };
    m.push(prisma(ring(k0), zR, zR + D.kragenHoehe - 0.6), prisma(ring(k0 + 0.3), zR + D.kragenHoehe - 0.7, zR + D.kragenHoehe));
  }
  if (streifen) {
    const breit = g.x1 - g.x0 - 9; let cap = 5.2, q = textStraight(p.text.vorn.trim(), 'fira-xb', cap, 0, 0, 0.4); if (q.width > breit) { cap = Math.max(3.4, (cap * breit) / q.width); q = textStraight(p.text.vorn.trim(), 'fira-xb', cap, 0, 0, 0.3); }
    fehlt.push(...q.missing); P.schriftBreite = q.width; P.schriftPasst = q.width <= breit + 0.5;
    m.push(prisma(inter2(schiebe2(geoeffnet(q.cs, 0.4), (g.x0 + g.x1) / 2, g.y0 + g.schrift / 2 + 0.2), offset2(F, -1.2)), zR, 0));
  }
  for (const h of G.hecken) m.push(hecke(h, rnd));
  for (const b of G.baeume) m.push(baum(b));
  let garten = union3(m); if (!istLeer(loecher)) garten = diff3(garten, prisma(loecher, zR - 1, 3));
  return { platte, garten, fehlt, bounds: bounds2(F) };
}

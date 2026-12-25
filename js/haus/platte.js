// platte.js – Grundplatte mit Teelichtmulde und Garten. Unter der Rasenkante Farbe 1, darüber Farbe 2: So genügt ein
// einziger Farbwechsel nach der Platte, ohne Reinigungsturm.
import { DRUCK as D, zufall } from '../params.js';
import { poly2, rechteck, rechtecke, rundRechteck, kreis2, union2, diff2, inter2, offset2, schiebe2, drehe2, spiegelX2, geoeffnet, istLeer, bounds2, prisma, huelle, kegel, kugel, union3, diff3, inter3, schiebe3, lege, halb3 } from '../lib/geo.js';
import { textStraight } from '../lib/text.js';
import { ort } from './plan.js';
import { OHNE, punkt, feld } from './lage.js';
import { GRENZMASS } from './zubehoer.js';
import { gelaende, vorDerWand } from './hang.js';

const legt = (cs, T) => (T === OHNE ? cs : schiebe2(drehe2(cs, T.w), T.x, T.y));
/** Alle Gebäude mit ihrer Lage auf der Platte. */
const gebaeude = (P) => [{ B: P, T: OHNE }, ...P.neben.map((B) => ({ B, T: B.T }))];
/** Umriss aller Hauskörper samt Stufen von oben, oder nur eines Gebäudes. */
export function grundriss(P, nur = null) {
  return union2(gebaeude(P).filter(({ B }) => B.dach && (!nur || B === nur)).map(({ B, T }) => legt(union2([...(B.echt ? [offset2(union2([...B.echt.teile.map((q) => offset2(poly2(q.ringe), 0.05)), ...B.waende.filter((w) => w.echt && w.segmente.some((g) => g.e.raus > 0.02)).map((w) => poly2([feld(w.r, 0, w.len, -D.wand, 0)]))]), 0.35)] : [rechteck(-B.L / 2 - 0.4, -B.B / 2 - 0.4, B.L / 2 + 0.4, B.B / 2 + 0.4)]), ...B.anbauten.filter((A) => !A.stock).map((A) => rechteck(A.x0 - 0.4, A.y0 - 0.4, A.x1 + 0.4, A.y1 + 0.4)), ...B.stufen.map((s) => poly2([feld(s.r, s.u0, s.u1, -0.1, s.t)]))]), T)));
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

/** Text auf der Unterseite: Hersteller, Charge und eigene Zeilen, spiegelverkehrt vertieft. */
function unterseite(P, F, zU, fehlt) {
  const { p } = P, g = P.platte;
  const zeilen = [[p.hersteller, 4.2], [p.charge ? `Charge ${p.charge}` : '', 3.6], [p.text.unten1, 4.2], [p.text.unten2, 4.2]].filter((z) => z[0].trim());
  if (zeilen.length) {
    const hoch = zeilen.reduce((s, z) => s + z[1] * 1.75, 0); let y = hoch / 2; const T = [], breit = g.x1 - g.x0 - 12;
    for (const [t, cap0] of zeilen) { let cap = cap0, q = textStraight(t, 'fira-b', cap, 0, 0, 0.25); if (q.width > breit) { cap = Math.max(2.6, (cap * breit) / q.width); q = textStraight(t, 'fira-b', cap, 0, 0, 0.2); } y -= cap; T.push(schiebe2(q.cs, 0, y + cap / 2)); y -= cap * 0.75; fehlt.push(...q.missing); }
    return [prisma(inter2(schiebe2(spiegelX2(geoeffnet(union2(T), 0.42)), (g.x0 + g.x1) / 2, (g.y0 + g.y1) / 2), offset2(F, -2)), zU - 1, zU + D.gravur)];
  }
  return [];
}
/** Kragen, über den ein Haus gestülpt wird, mit Lücken am Kabelausgang und wo im Inneren Wände bis zum Boden reichen. zR: Boden, auf dem das Haus steht. */
function kragen(B, T, zR) {
  const k0 = D.wand + D.spiel;
  const innen = (r) => (B.echt ? offset2(poly2(B.lichtteil.ringe), -r) : rechteck(-B.L / 2 + r, -B.B / 2 + r, B.L / 2 - r, B.B / 2 - r)), q = B.kabel, luecke = q ? poly2([feld(q.r, q.u - D.kabel / 2 - 0.5, q.u + D.kabel / 2 + 0.5, -k0 - D.kragen - 1, -k0 + 0.15)]) : null, quer = [...(B.stege || []), ...(B.fuesse || [])], neben = (B.echt ? B.waende : []).filter((w) => w.echt && w.segmente.some((g) => g.e.rein > 0.05)).map((w) => feld(w.r, 0, w.len, -D.wand, 0)), weg = [...(quer.length ? [offset2(union2(quer.map((c) => poly2([c]))), 0.6)] : []), ...(neben.length ? [offset2(union2(neben.map((c) => poly2([c]))), D.spiel)] : [])], ring = (a) => { let R = diff2(innen(a), innen(k0 + D.kragen)); if (weg.length) R = diff2(R, union2(weg)); return legt(luecke ? diff2(R, luecke) : R, T); };
  return [prisma(ring(k0), zR, zR + D.kragenHoehe - 0.6), prisma(ring(k0 + 0.3), zR + D.kragenHoehe - 0.7, zR + D.kragenHoehe)];
}
/** Erhabener Schriftzug auf dem Streifen vorn. */
function schrift(P, F, zR, fehlt) {
  const { p } = P, g = P.platte;
  const breit = g.x1 - g.x0 - 9; let cap = 5.2, q = textStraight(p.text.vorn.trim(), 'fira-xb', cap, 0, 0, 0.4); if (q.width > breit) { cap = Math.max(3.4, (cap * breit) / q.width); q = textStraight(p.text.vorn.trim(), 'fira-xb', cap, 0, 0, 0.3); }
  fehlt.push(...q.missing); P.schriftBreite = q.width; P.schriftPasst = q.width <= breit + 0.5;
  return prisma(inter2(schiebe2(geoeffnet(q.cs, 0.4), (g.x0 + g.x1) / 2, g.y0 + g.schrift / 2 + 0.2), offset2(F, -1.2)), zR, zR + D.rasen);
}

/** Grundplatte: { platte, garten, fehlt }. */
export function grundplatte(P, G) {
  if (P.hang) return grundplatteHang(P, G); const { p } = P, g = P.platte, zR = -D.rasen, zU = zR - D.platte, F = rundRechteck(g.x0, g.y0, g.x1, g.y1, 4), alle = gebaeude(P), fehlt = [], rnd = zufall(p.garten.wuerfel * 13 + 1);
  const wege = union2(G.wege.map((w) => poly2([w.Q]))), pocket = offset2(grundriss(P), D.spiel), streifen = g.schrift ? rechteck(g.x0 - 1, g.y0 - 1, g.x1 + 1, G.y0) : null;
  // Farbe 1: Platte mit Mulden und Pflasterfugen
  const tief = [];
  for (const { B, T } of alle) for (const q of B.teelichter) { const [x, y] = punkt(T, q); tief.push(prisma(kreis2(D.teelicht / 2, x, y, 96), zR - D.teelichtTief, zR + 1)); }
  const fugen = union2(G.wege.map((w) => legt(inter2(pflaster(w.r, w.art), offset2(rechteck(...w.r), -0.3)), w.T))), sichtbar = diff2(inter2(fugen, offset2(F, -0.8)), union2([pocket, ...(streifen ? [offset2(streifen, 0.4)] : [])]));
  if (!istLeer(sichtbar)) tief.push(prisma(sichtbar, zR - 0.4, zR + 1));
  tief.push(...unterseite(P, F, zU, fehlt));
  // Löcher für die Pfosten der Carports, Nuten für Zaun und Mauer
  const loecher = union2([...alle.map(({ B, T }) => legt(rechtecke(B.pfosten.map(([x, y]) => [x - 1.65, y - 1.65, x + 1.65, y + 1.65])), T))]);
  const nuten = union2(G.grenze.map((q) => { const n = [q.u[1], -q.u[0]], d = GRENZMASS[q.art].dick / 2 + 0.1, a = -0.15, l = q.l + 0.15; return poly2([[[a, -d], [l, -d], [l, d], [a, d]].map(([x, y]) => [q.x + q.u[0] * x + n[0] * y, q.y + q.u[1] * x + n[1] * y])]); }));
  if (!istLeer(loecher)) tief.push(prisma(loecher, zR - 2.0, 1)); if (!istLeer(nuten)) tief.push(prisma(nuten, -(G.grenze[0] ? GRENZMASS[G.grenze[0].art].tief : 2), 1));
  const platte = diff3(prisma(F, zU, zR), union3(tief));
  // Farbe 2: Rasen, Kragen, Schrift, Hecken, Bäume
  const m = [], rasen = geoeffnet(diff2(F, union2([pocket, wege, nuten, ...(streifen ? [streifen] : [])])), 0.9), k0 = D.wand + D.spiel;
  m.push(prisma(rasen, zR, 0));
  for (const { B, T } of alle) if (B.dach) m.push(...kragen(B, T, zR));
  if (streifen) m.push(schrift(P, F, zR, fehlt));
  for (const h of G.hecken) m.push(hecke(h, rnd));
  for (const b of G.baeume) m.push(baum(b));
  let garten = union3(m); if (!istLeer(loecher)) garten = diff3(garten, prisma(loecher, zR - 1, 3));
  return { platte, garten, fehlt, bounds: bounds2(F) };
}

const WEGDICK = 1.2; // Wege am Hang: eigene Teile, die in Mulden des Geländes liegen
/** Körper über (oben = true) oder unter der Geländeebene, um dz verschoben. */
const amGelaende = (P, m, dz, oben) => { const { gx, gy, c } = P.hang; return oben ? halb3(m, [-gx, -gy, 1], c + dz) : halb3(m, [gx, gy, -1], -(c + dz)); };
/**
 * Grundplatte am Hang: unten die ebene graue Platte, darüber das Gelände als Keil in einer Farbe – weiter nur ein Farbwechsel.
 * Wege und Terrassen werden flach liegend gedruckt und in Mulden eingelegt (einlagen).
 */
function grundplatteHang(P, G) {
  const { p } = P, g = P.platte, zR = P.grund, zU = zR - D.platte, F = rundRechteck(g.x0, g.y0, g.x1, g.y1, 4), alle = gebaeude(P), fehlt = [], rnd = zufall(p.garten.wuerfel * 13 + 1), zu = zR - 9, hoch = zR + P.gefaelle + 260, weg = [], dazu = [], einlagen = [], { gx, gy, c } = P.hang, st = Math.hypot(gx, gy);
  const streifen = g.schrift ? rechteck(g.x0 - 1, g.y0 - 1, g.x1 + 1, G.y0) : null, garten2 = streifen ? diff2(F, streifen) : F, taschen = alle.filter(({ B }) => B.dach).map(({ B, T }) => ({ B, T, F: offset2(grundriss(P, B), D.spiel), z: B.boden + (T.z || 0) })), haus = union2(taschen.map((q) => q.F));
  let boden = amGelaende(P, prisma(garten2, zR, hoch), 0, false);
  // Terrassen liegen waagerecht: talwärts aufgeschüttet, bergwärts eingeschnitten
  const terrassen = G.wege.filter((w) => w.art === 'terrasse').map((w) => { const Q = poly2([w.Q]), [a, b] = w.tuer || w.Q.reduce((s, q) => [s[0] + q[0] / 4, s[1] + q[1] / 4], [0, 0]); return { w, Q: inter2(Q, garten2), z: gelaende(P, a, b) }; });
  for (const t of terrassen) boden = union3([diff3(boden, prisma(t.Q, t.z, hoch)), prisma(t.Q, zR, t.z)]);
  // Mulden für Wege und Einfahrten in der Geländeebene
  const l = Math.hypot(1, gx), N0 = Math.hypot(gx, gy, 1), U = [1 / l, 0, gx / l], N = [-gx / N0, -gy / N0, 1 / N0], V = [N[1] * U[2] - N[2] * U[1], N[2] * U[0] - N[0] * U[2], N[0] * U[1] - N[1] * U[0]], O = [0, 0, c], eben = (cs) => (istLeer(cs) ? cs : poly2(cs.toPolygons().map((R) => R.map(([x, y]) => { const q = [x, y, gx * x + gy * y]; return [q[0] * U[0] + q[2] * U[2], q[0] * V[0] + q[1] * V[1] + q[2] * V[2]]; })), 'NonZero'));
  const wege = G.wege.filter((w) => w.art !== 'terrasse'), sperre = union2([offset2(haus, 0.6), ...terrassen.map((t) => offset2(t.Q, 0.8))]), W2 = geoeffnet(diff2(inter2(union2(wege.map((w) => poly2([w.Q]))), offset2(garten2, -0.01)), sperre), 3.0), loecher = union2(alle.map(({ B, T }) => legt(rechtecke(B.pfosten.map(([x, y]) => [x - 1.65, y - 1.65, x + 1.65, y + 1.65])), T)));
  const fugen = union2(wege.map((w) => legt(inter2(pflaster(w.r, w.art), offset2(rechteck(...w.r), -0.3)), w.T))), lege3 = (m) => lege(m, U, V, N, O), stueck = (cs, name, muster, nach, M) => { for (const T of cs.decompose()) { if (T.area() < 24) continue; const I = offset2(T, -0.15); let m = prisma(I, 0, WEGDICK - 0.1); const f2 = inter2(muster, offset2(I, -0.4)); if (!istLeer(f2)) m = diff3(m, prisma(f2, WEGDICK - 0.5, 9)); einlagen.push({ name, m, lage: M }); nach(T); } };
  if (!istLeer(W2)) { const M = [...U, 0, ...V, 0, ...N, 0, ...O.map((v, i) => v - N[i] * WEGDICK), 1], loch = eben(offset2(loecher, 0.3)); stueck(istLeer(loch) ? eben(W2) : diff2(eben(W2), loch), 'Weg', eben(fugen), (T) => weg.push(lege3(prisma(T, -WEGDICK, 60))), M); }
  for (const t of terrassen) { const R = geoeffnet(diff2(t.Q, offset2(haus, 0.4)), 0.8); if (istLeer(R)) continue; stueck(R, 'Terrasse', legt(inter2(pflaster(t.w.r, 'terrasse'), offset2(rechteck(...t.w.r), -0.3)), t.w.T), (T) => weg.push(prisma(T, t.z - WEGDICK, hoch)), [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, t.z - WEGDICK, 1]); }
  // Gebäude stehen auf ebenen Böden in Taschen
  for (const q of taschen) weg.push(prisma(q.F, q.z, hoch));
  const nuten = G.grenze.map((q) => { const n = [q.u[1], -q.u[0]], d = GRENZMASS[q.art].dick / 2 + 0.1, a = -0.15, l1 = q.l + 0.15; return poly2([[[a, -d], [l1, -d], [l1, d], [a, d]].map(([x, y]) => [q.x + q.u[0] * x + n[0] * y, q.y + q.u[1] * x + n[1] * y])]); }); if (nuten.length) weg.push(amGelaende(P, prisma(union2(nuten), zu, hoch), -GRENZMASS[G.grenze[0].art].tief, true));
  for (const { B, T } of alle) for (const A of B.carports) weg.push(prisma(legt(rechtecke(B.pfosten.filter(([x, y]) => x > A.x0 && x < A.x1 && y > A.y0 && y < A.y1).map(([x, y]) => [x - 1.65, y - 1.65, x + 1.65, y + 1.65])), T), (T.z || 0) + A.zb - 0.2, hoch));
  boden = diff3(boden, union3(weg));
  // Kragen, Schrift, Hecken und Bäume
  for (const q of taschen) dazu.push(...kragen(q.B, q.T, q.z)); if (streifen) dazu.push(schrift(P, F, zR, fehlt));
  for (const h of G.hecken) { const [x0, y0, x1, y1] = h.r, lang = h.quer ? x1 - x0 : y1 - y0, n = Math.max(1, Math.round(lang / 10.4)); for (let i = 0; i < n; i++) { const a = (lang * i) / n, b = (lang * (i + 1)) / n, r = h.quer ? [x0 + a, y0, x0 + b, y1] : [x0, y0 + a, x1, y0 + b], z = gelaende(P, (r[0] + r[2]) / 2, (r[1] + r[3]) / 2), ab = st * 5.6; dazu.push(schiebe3(hecke({ ...h, r }, rnd), 0, 0, z), prisma(offset2(rechteck(...r), -0.3), z - ab - 0.3, z)); } } // Fuß der Hecke reicht bis unter das Gelände
  for (const b of G.baeume) { const z = gelaende(P, b.x, b.y), r = b.art === 'busch' ? b.r * 0.72 : Math.max(1.3, b.r * 0.2) * 1.1; dazu.push(schiebe3(baum(b), 0, 0, z), schiebe3(kegel(r * st + 0.5, r, r, 14), b.x, b.y, z - r * st - 0.7)); }
  const unten = [...unterseite(P, F, zU, fehlt)]; for (const { B, T } of alle) for (const q of B.teelichter) { const [x, y] = punkt(T, q); unten.push(prisma(kreis2(D.teelicht / 2, x, y, 96), (T.z || 0) + B.boden - D.teelichtTief, hoch)); }
  let garten = diff3(union3([boden, ...dazu]), union3(unten)); garten = inter3(garten, prisma(offset2(F, 5), zR, hoch));
  return { platte: diff3(prisma(F, zU, zR), union3([...unten, ...weg])), garten, fehlt, einlagen, bounds: bounds2(F) }; // an der tiefsten Kante reichen Nuten, Mulden und Pfostenlöcher bis in die graue Platte
}

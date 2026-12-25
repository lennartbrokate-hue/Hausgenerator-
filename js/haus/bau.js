// bau.js – setzt aus dem Bauplan alle Teile zusammen: Haus, Dächer, Gaubenfronten, Balkone, Carports, Grundplatte.
//
// Jedes Teil liegt in seiner Drucklage vor (steht oder liegt auf z = 0); lage ist die Matrix (spaltenweise, 16 Zahlen),
// die es an seinen Platz am fertigen Haus bringt.
import { DRUCK as D, MODELL, HAUSFARBE, SEITEN, ANBAUTEN, zufall, wandfarben, modellfarbe } from '../params.js';
import { rechteck, rechtecke, poly2, union2, inter2, diff2, offset2, schiebe2, kreis2, prisma, quader, huelle, union3, diff3, lege, schiebe3, drehe3, istLeer, stuecke3, kasten3, ohneSplitter, schnitt3, halb3, track } from '../lib/geo.js';
import { bauplan, ort, wandhoehe, pfosten } from './plan.js';
import { matrixVon } from './lage.js';
import { vornZu } from './echtplan.js';
import { gartenplan } from './garten.js';
import { gelaende } from './hang.js';
import { feld, punkt } from './lage.js';
import { grundplatte } from './platte.js';
import { fassade, wand3, eckstueck } from './fassade.js';
import { kappe, dachplatte, plattenlage, federn, federring, frontUmriss, feldMitten, fensterlage, ziegelmass, SCHNEE } from './dach.js';
import { dachfenster } from './dachfenster.js';
import { hoehe } from './dachflaechen.js';
import { kappeEcht, platteEcht, plattenachsen, wandkronen, aufDemBett, fensterlageEcht } from './echtdach.js';
import { vordach, zaun, mauer, auto, GRENZMASS } from './zubehoer.js';
import { KLICK } from './fenstermasse.js';
import { modellmass, wandmodell, fensterteil, tuerteil, torteil, ladenteil, gaubenteil, dachfensterteil } from './wandmodell.js';

const W = D.wand;
const matrix = (U, V, N, O) => [...U, 0, ...V, 0, ...N, 0, ...O, 1];
/** Matrix aus Drehung (Vierteldrehungen um z) und Verschiebung. */
const dreh4 = (n, O) => { const [c, s] = [[1, 0], [0, 1], [-1, 0], [0, -1]][((n % 4) + 4) % 4]; return matrix([c, s, 0], [-s, c, 0], [0, 0, 1], O); };
const mal = (A, B) => { const C = new Array(16).fill(0); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let l = 0; l < 4; l++) C[j * 4 + i] += A[l * 4 + i] * B[j * 4 + l]; return C; };

/** Die beiden Wände an der Ecke s (0 links, 1 rechts) der Wand w, je mit der Lage der Ecke auf ihr. */
function eckwaende(P, w, s) {
  if (w.echt) { const q = w.ecken[s]; return [[w, s ? w.len : 0], ...(q.w ? [[q.w, s ? 0 : q.w.len]] : [])]; }
  const um = w.haupt ? { v: ['l', 'r'], r: ['v', 'h'], h: ['r', 'l'], l: ['h', 'v'] }[w.id][s] : `A${w.anbau.i}${s ? 'r' : 'l'}`, n = P.waende.find((q) => q.id === um);
  return [[w, s ? w.len : 0], [n, s ? 0 : n.len]];
}
/** Liegt an der Ecke in dieser Höhe ein Dach oder Balkon an? */
function anliegend(P, w0, s, z0, z1) {
  return eckwaende(P, w0, s).some(([w, u]) => (w.frei || []).some((q) => { const us = q.map((c) => c[0]), vs = q.map((c) => c[1]); return u > Math.min(...us) - 0.5 && u < Math.max(...us) + 0.5 && z1 > Math.min(...vs) && z0 < Math.max(...vs); }));
}

/** Eckstück eines umlaufenden Bandes an einer Ecke mit beliebigem Winkel. */
function eckband(q, w, z0, z1, h, steht) {
  const { V } = q, a = w.r, b = q.w.r, m = 1 + a.n[0] * b.n[0] + a.n[1] * b.n[1], g = (d) => [V[0] + (d * (a.n[0] + b.n[0])) / m, V[1] + (d * (a.n[1] + b.n[1])) / m], e = steht ? 0 : h, P = (d, z) => [g(-0.9), [V[0] + d * a.n[0] - 0.9 * a.u[0], V[1] + d * a.n[1] - 0.9 * a.u[1]], g(d), [V[0] + d * b.n[0] + 0.9 * b.u[0], V[1] + d * b.n[1] + 0.9 * b.u[1]]].map((p) => [...p, z]);
  return huelle([...P(e ? -0.05 : h, z0), ...P(h, z0 + e), ...P(h, z1)]);
}

/** Linie im Abstand ab unter einem Linienzug (Giebelrand), an den Ecken auf Gehrung. */
function kettenlinien(P, ab) {
  const Q = P.filter((q, i) => !i || Math.hypot(q[0] - P[i - 1][0], q[1] - P[i - 1][1]) > 0.8), out = []; if (Q.length < 2) return [];
  const n = Q.slice(1).map((q, i) => { const dx = q[0] - Q[i][0], dy = q[1] - Q[i][1], l = Math.hypot(dx, dy); return [dy / l, -dx / l]; }); // zeigt nach unten in die Wand
  Q.forEach((q, i) => { const a = n[Math.max(0, i - 1)], b = n[Math.min(n.length - 1, i)], m = [a[0] + b[0], a[1] + b[1]], l = m[0] * a[0] + m[1] * a[1]; if (l < 0.3) return; out.push([q[0] + (m[0] / l) * ab, q[1] + (m[1] / l) * ab]); });
  return out.length > 1 ? [out] : [];
}

/** In einem schmalen Zwickel ist die Wand dicker als das Haus an dieser Stelle: Grundriss des Stücks, das hinten wieder herausragt. */
function hinausragend(w, umriss) {
  const rest = (a, b) => diff2(poly2([feld(w.r, a, b, -W - 0.1, -0.8)]), umriss); return rest(0.5, w.len - 0.5).area() < 0.3 ? null : rest(-3 * W, w.len + 3 * W);
}
/** Modellbau: Höhe, in der die Wände Material oder Farbe wechseln. Bei einem Geschoss ist das der Giebel über der Traufe, sonst das Obergeschoss. */
const wechselhoehe = (P, m) => (P.p.haus.g === 1 ? P.zT - Math.max(0.5, Math.round((0.06 * P.k) / m.L) * m.L) - 0.05 : P.zF[1]);
/** Farben des Hauskörpers von unten nach oben: [{ farbe, bis (Höhe über dem Druckbett) }]. Gewechselt wird an Schichtgrenzen. */
function farbzonen(P, m) {
  const F = wandfarben(P.p), Z = [], boden = P.boden, hoch = P.waende.some((w) => w.haupt && (P.p.haus.g > 1 || w.oben.some((q) => q[1] >= 1))), hb = Math.max(0.5, Math.round((0.06 * P.k) / m.L) * m.L), rein = (farbe, bis) => { if (Z.length && Z[Z.length - 1].farbe === farbe) Z[Z.length - 1].bis = bis; else Z.push({ farbe, bis }); };
  if (P.zF[0] > 1.3) rein(F.sockel, m.raster(boden, P.zF[0]) - boden); if (hoch && F.oben !== F.unten) { const z = m.raster(boden, wechselhoehe(P, m)); rein(F.unten, m.raster(boden, P.p.fassade.oben === P.p.fassade.unten ? z : z - hb) - boden); rein(F.oben, Infinity); } else rein(F.unten, Infinity); return Z;
}
/** Ende einer Wand (s = 0 links, 1 rechts): { aussen: vorspringende Ecke?, w: Wand daneben, phi: Winkel zwischen beiden }. */
function wandende(P, w, s) {
  if (w.echt) { const q = w.ecken[s]; return { aussen: q.art === 'aussen', w: q.w, phi: q.phi }; } if (w.haupt) return { aussen: true, w: eckwaende(P, w, s)[1][0], phi: Math.PI / 2 };
  const aussen = w.lage === 'a' || (w.lage === 'l') === (s === 1); return { aussen, w: aussen ? P.waende.find((q) => q.id === `A${w.anbau.i}${w.lage === 'a' ? (s ? 'r' : 'l') : 'a'}`) : null, phi: Math.PI / 2 };
}
/** Füllt an diesem Ende die Nachbarwand oder ein Eckstück das Relief der Wand w wieder auf? */
const stirn = (P, w, s) => (w.echt ? !w.ecken[s].drueber : w.haupt ? w.id === 'l' || w.id === 'r' : w.lage !== 'a' && wandende(P, w, s).aussen);
/** Balkengitter einer Wand, liegend (außen oben). An den Hausecken treffen sich zwei Gitter auf Gehrung. mit: Hat diese Wand auch eins? */
function balkengitter(P, w, F, mit) {
  const len = w.len, dick = MODELL.gitter, tief = MODELL.versenkt, vor = dick - tief, E = [0, 1].map((s) => wandende(P, w, s)), geht = E.map((e) => e.aussen && e.phi > 0.3 && mit(e.w)); let G = F;
  E.forEach((e, s) => { const x = s ? len : 0, r = s ? -1 : 1; if (geht[s]) { const st = inter2(F, rechteck(x - 0.7, -999, x + 0.7, 999)); if (!istLeer(st)) G = union2([G, schiebe2(st, -r * 0.6, 0)]); } else { const a = e.aussen ? 0.05 : Math.max(tief, vor) + 0.1; G = inter2(G, s ? rechteck(-99, -999, len - a, 999) : rechteck(a, -999, 999, 999)); } });
  let m = prisma(G, 0, dick); E.forEach((e, s) => { if (geht[s]) { const t = Math.tan(e.phi / 2), n = s ? -1 : 1; m = halb3(m, [n, 0, t], 0.05 + (s ? -len : 0) + tief * t); } });
  return m.decompose().map((q) => track(q)).filter((q) => q.volume() > 1.5);
}
/** Hauskörper: Wände mit Relief, Durchgänge, Federn fürs Dach und Stufen. Lage wie am fertigen Haus. mo: Maße der Einzelheiten im Modellbau, dort kommen dazu die Teile zum Einsetzen (teile). */
export function hauskoerper(P, mo = null, fein = false) {
  const { p, k } = P, waende = [], weg = [], dazu = [], flaechen = [], fehlt = [], teile = [], taschen = [], nummer = { ok: !p.text.nummer.trim() };
  const ebenen = P.zF.slice(1, p.haus.g + 1), rnd = zufall(p.licht.wuerfel);
  const mitTuer = P.waende.find((w) => w.haupt && w.oeffnungen.some((o) => o.a === 'tuer')), umriss = P.echt ? union2(P.echt.teile.map((T) => poly2(T.ringe))) : null;
  for (const w of P.waende) {
    const an = w.anbau, c = { k, sockel: P.zF[0], grenze: an && an.art !== 'quer' ? null : P.zF[1], ebenen: an && an.art !== 'quer' ? [] : ebenen, unten: p.fassade.unten, oben: an && an.art !== 'quer' ? p.fassade.unten : p.fassade.oben, fenster: p.fassade.fenster, laeden: p.fassade.laeden && !an, nummer: w === mitTuer ? p.text.nummer : '', bilder: p.licht.gardinen, rnd };
    if (!an && p.haus.g === 1 && w.oben.every((q) => q[1] < 1)) c.oben = c.unten; // ohne Obergeschoss kein Wechsel des Materials
    if (an && an.stock) { c.unten = c.oben = p.fassade.oben; c.sockel = -9; } if (w.brand) c.unten = c.oben = 'putz'; if (!an) { c.kette = p.winter.kette; c.weihnacht = p.winter.fenster; } else c.weihnacht = p.winter.fenster;
    if (c.kette && w.oben) { // Lichterkette: Linie knapp unter dem Dachrand, bei Giebeln die Schrägen hinauf
      const d = P.dach, ci = P.eigen(w.id), giebel = d.typ === 'kappe' && w.oben.some((q) => q[1] > 6), ab = 2.8; c.kettenlinien = giebel || w.echt ? kettenlinien(w.oben.map(([u, z]) => [u, P.zT + z]), ab) : [[[2.2, P.zT + w.oben[0][1] - ab - (d.typ === 'platte' && ci === 0 ? d.o * d.t : 0)], [w.len - 2.2, P.zT + w.oben[w.oben.length - 1][1] - ab - (d.typ === 'platte' && ci === 0 ? d.o * d.t : 0)]]];
    }
    if (mo) { c.grenze = an && an.art !== 'quer' ? null : wechselhoehe(P, mo); Object.assign(c, { m: mo, haus: P.boden, fein, stufen: P.stufen.filter((s) => s.r === w.r), vorn: w.echt ? (u) => vornZu(P, w, u) : null }); }
    const f = mo ? wandmodell(w, c) : fassade(w, c), { r } = w, inWand = (m) => lege(m, [r.u[0], r.u[1], 0], [0, 0, 1], [r.n[0], r.n[1], 0], [r.o[0], r.o[1], 0]); fehlt.push(...f.fehlt);
    if (mo) { taschen.push(...f.taschen.map(inWand)); for (const [, Z] of f.versenkt || []) weg.push(inWand(prisma(Z, -MODELL.versenkt, 1))); teile.push(...f.teile.map((t) => ({ ...t, w })));
      // An den Hausecken steht die Stirn der Nachbarwand: Fugen und Mulden gehen dort bis zur Kante weiter
      if (f.A.length) for (const s of [0, 1]) if (stirn(P, w, s)) { const S = inter2(f.A[0], s ? rechteck(w.len - W - 0.2, -999, w.len, 999) : rechteck(0, -999, W + 0.2, 999)); if (!istLeer(S)) taschen.push(inWand(prisma(S, -MODELL.fuge, 0.6))); } } if (c.nummerOk) nummer.ok = true;
    // Vorder- und Rückwand gehen über die Ecken, die Seitenwände enden kurz davor; Anbauten greifen ins Haupthaus ein
    if (w.echt) { // beliebige Winkel: an den Nachbarwänden schräg abschneiden
      let m = wand3(f, w.r, w.kurz); for (const q of w.schnitt) m = halb3(m, [q.n[0], q.n[1], 0], q.d); const zuviel = hinausragend(w, umriss); if (zuviel) m = diff3(m, prisma(zuviel, P.boden - 9, 999)); waende.push(m); flaechen.push({ w, f });
      const q = w.ecken[1], innen = q.w && (w.segmente[w.segmente.length - 1].e.innen || q.w.segmente[0].e.innen); if (q.art === 'aussen' && !innen) for (const [z0, z1, h, steht] of f.bander) { if (anliegend(P, w, 1, z0, z1)) continue; const zo = Math.min(z1, P.zT + Math.min(...eckwaende(P, w, 1).map(([x, u]) => wandhoehe(x.oben, Math.min(Math.max(u, 0.01), x.len - 0.01)))) - 0.05); if (zo > z0 + 0.6) dazu.push(eckband(q, w, z0, zo, h, steht)); }
      continue;
    }
    const e = 0.6, kurz = !an ? (w.id === 'l' || w.id === 'r' ? [e, e] : [0, 0]) : w.lage === 'a' ? [0, 0] : w.lage === 'l' ? [-e, e] : [e, -e];
    waende.push(wand3(f, w.r, kurz)); flaechen.push({ w, f });
    if (!an ? w.id === 'v' || w.id === 'h' : w.lage === 'a') for (const [z0, z1, h, steht] of f.bander) for (const s of [0, 1]) { const c = ort(w.r, s ? w.len : 0, 0), q = s ? 1 : -1; if (anliegend(P, w, s, z0, z1)) continue; const zo = Math.min(z1, (an ? an.z : P.zT) + Math.min(...eckwaende(P, w, s).map(([x, u]) => wandhoehe(x.oben, Math.min(Math.max(u, 0.01), x.len - 0.01)))) - 0.05); if (zo > z0 + 0.6) dazu.push(eckstueck(c[0], c[1], w.r.u[0] * q + w.r.n[0], w.r.u[1] * q + w.r.n[1], z0, zo, h, steht)); }
  }
  const fest = [];
  if (P.echt) { const K = wandkronen(P); weg.push(...K.weg); fest.push(...K.fest); for (const w of P.waende) for (const [u, v] of w.zapfen || []) weg.push(lege(prisma(rechteck(u - 2.15, v - 1.05, u + 2.15, v + 1.05), -W - 0.9, 0.5), [w.r.u[0], w.r.u[1], 0], [0, 0, 1], [w.r.n[0], w.r.n[1], 0], [w.r.o[0], w.r.o[1], 0])); // Löcher für Zapfen auch durch eine Querwand dahinter
    for (const q of P.pflock) if (q.z > P.boden + 1) dazu.push(prisma(inter2(poly2([q.Q]), umriss), P.boden, q.z)); for (const q of P.stege) dazu.push(prisma(poly2([q]), P.boden, P.boden + 1.6)); }
  // Pultdach: hohe Wand oben schräg abschneiden
  const dachL = (m) => schiebe3(drehe3(m, 0, 0, 90 * P.dach.dreh), 0, 0, P.zT);
  const inPlatte = (d, m) => { const L = plattenlage(d); return lege(m, L.U, L.V, L.N, L.O); };
  if (P.dach.typ === 'platte' && P.dach.t > 0) weg.push(dachL(inPlatte(P.dach, prisma(rechteck(-P.dach.a - 1.2, -1.2, P.dach.a + 1.2, plattenlage(P.dach).lang + 1.2), 0, 200)))); // nur über dem Haus, sonst träfe die Ebene tiefe Anbauten auf der niedrigen Seite
  if (P.echt) { /* Federn stehen schon in fest */ } else if (P.dach.typ === 'platte') fest.push(dachL(inPlatte(P.dach, prisma(federring(P.dach, 0), -0.8, D.plattenFeder)))); else {
    let f = federn(P.dach, 0); // über dem Durchgang zu einem Querbau gibt es keine Wand und keine Feder
    for (const A of P.anbauten.filter((q) => q.art === 'quer')) { const { r } = A, a = ort(r, A.u0 + W - 0.2, 1), b = ort(r, A.u1 - W + 0.2, -W - 1), q = ((4 - P.dach.dreh) % 4), dr = ([x, y]) => [[x, y], [-y, x], [-x, -y], [y, -x]][q], c = dr(a), e = dr(b); f = diff3(f, quader(Math.min(c[0], e[0]), Math.min(c[1], e[1]), -5, Math.max(c[0], e[0]), Math.max(c[1], e[1]), 9)); }
    fest.push(dachL(f));
  }
  for (const A of P.anbauten) {
    if (A.art === 'quer') { if (A.tief > 9) fest.push(lege(federn({ ...A.d, a: A.tief / 2 }, 0), [A.r.n[0], A.r.n[1], 0], [A.r.u[0], A.r.u[1], 0], [0, 0, 1], [...ort(A.r, (A.u0 + A.u1) / 2, A.tief / 2), P.zT])); continue; }
    const m = A.d.typ === 'platte' ? inPlatte(A.d, prisma(federring(A.d, 0), -0.8, D.plattenFeder)) : federn(A.d, 0); fest.push(anbauLage(P, A, m)); }
  for (const A of P.anbauten) if (A.stock) { // Schräge unter dem Erker, wächst unter 45° aus der Wand
    const { r } = A, q = [[A.k0, 0], [A.unten, A.tief]].flatMap(([z, t]) => [A.u0, A.u1].map((u) => { const c = ort(r, u, t); return [c[0], c[1], z]; })), i = [A.k0 - 0.6, A.unten + 0.02].flatMap((z) => [A.u0, A.u1].map((u) => { const c = ort(r, u, -0.8); return [c[0], c[1], z]; })), o = [0, A.tief].flatMap((t) => [A.u0, A.u1].map((u) => { const c = ort(r, u, t); return [c[0], c[1], A.unten + 0.02]; })); fest.push(huelle([...q, ...i, ...o]));
  }
  for (const s of P.stufen) if (P.echt) fest.push(prisma(poly2([feld(s.r, s.u0, s.u1, -0.6, s.t)]), P.boden, s.z)); else { const a = ort(s.r, s.u0, -0.6), b = ort(s.r, s.u1, s.t); fest.push(quader(Math.min(a[0], b[0]), Math.min(a[1], b[1]), P.boden, Math.max(a[0], b[0]), Math.max(a[1], b[1]), s.z)); }
  if (P.kabel) { // unten offener Ausschnitt, oben spitz und damit ohne Brücke
    const q = P.kabel, { r } = q, h = D.kabel / 2; weg.push(lege(prisma(poly2([[[q.u - h, P.boden - 9], [q.u + h, P.boden - 9], [q.u + h, q.z + 3.2], [q.u, q.z + 3.2 + h], [q.u - h, q.z + 3.2]]]), -W - 2, 3), [r.u[0], r.u[1], 0], [0, 0, 1], [r.n[0], r.n[1], 0], [r.o[0], r.o[1], 0]));
  }
  let koerper = union3([...waende, ...dazu]); if (weg.length) koerper = diff3(koerper, union3(weg)); koerper = union3([koerper, ...fest]);
  if (P.pfosten.length && P.stufen.length) koerper = diff3(koerper, prisma(rechtecke(P.pfosten.map(([x, y]) => [x - 1.65, y - 1.65, x + 1.65, y + 1.65])), P.boden - 1, Math.max(...P.stufen.map((q) => q.z)) + 0.5));
  if (taschen.length) koerper = diff3(koerper, union3(taschen)); // zuletzt, damit auch die Federn unter dem Dach nicht durch ein Fenster laufen
  if (mo) { const L = flaechen.filter(({ f }) => f.gitter).map(({ w, f }) => ({ w, F: union2(f.gitter.map((g) => g.F)), Z: union2(f.gitter.map((g) => g.feld[1])) })).sort((a, b) => b.Z.area() - a.Z.area());
    // Zwei Wände in einer Flucht können sich überlappen, etwa eine auf einer Stufe im Dach und die Außenwand daneben: Dort behält nur die größere ihre Balken
    L.forEach((q, i) => { for (const g of L.slice(0, i)) { const a = q.w.r, b = g.w.r, d = [b.o[0] - a.o[0], b.o[1] - a.o[1]]; if (a.n[0] * b.n[0] + a.n[1] * b.n[1] > 0.999 && Math.abs(d[0] * a.n[0] + d[1] * a.n[1]) < 0.5) q.F = diff2(q.F, offset2(schiebe2(g.Z, d[0] * a.u[0] + d[1] * a.u[1], 0), 0.12, 'Miter')); } });
    const G = new Map(L.filter((q) => !istLeer(q.F)).map((q) => [q.w, q.F])); for (const [w, F] of G) for (const m of balkengitter(P, w, F, (x) => G.has(x))) teile.push({ art: 'gitter', w, m }); }
  return { koerper, flaechen, fehlt, nummerOk: nummer.ok, teile, stege: flaechen.reduce((a, { f }) => a + (f.stege || 0), 0) };
}

/** Achsenkreuz eines Anbaudachs → Hauslage. */
function anbauAchsen(P, A) {
  const { r } = A, u = (A.u0 + A.u1) / 2, m = ort(r, u, A.tief / 2);
  return A.d.typ === 'platte' ? { X: [r.u[0], r.u[1], 0], Y: [-r.n[0], -r.n[1], 0], O: [m[0], m[1], A.z] } : { X: [r.n[0], r.n[1], 0], Y: [r.u[0], r.u[1], 0], O: [m[0], m[1], A.z] };
}
const anbauLage = (P, A, m) => { const q = anbauAchsen(P, A); return lege(m, q.X, q.Y, [0, 0, 1], q.O); };

/** Scheibe einer Gaubenfront, liegend (Rückseite auf dem Druckbett). Rippen an den Seiten klemmen sie in der Tasche fest (Luft dort 0,15 mm). */
export function gaubenfront(G, art, rippe = KLICK.rippe, punkte = 0) {
  const giebel = G.art === 'sattel', dick = 2.0, F = poly2([frontUmriss(G)]), h = G.feld / 2, z0 = G.z0 - 0.4, oben = G.z0 + G.hw, S = rechteck(-h + 1.4, z0 + 1.8, h - 1.4, oben - (giebel ? 0.2 : 1.7)), b = G.feld - 2.8, H = oben - (giebel ? 0.2 : 1.7) - z0 - 1.8, fr = 0.8, st = [];
  const sp = art === 'eins' || b < 6 ? 1 : 2, rz = art === 'sprossen' && H > 9 ? 3 : art === 'kreuz' && H > 7.5 ? 2 : 1;
  for (let i = 1; i < sp; i++) { const x = -h + 1.4 + (b * i) / sp; st.push([x - 0.5, -99, x + 0.5, 99]); }
  for (let i = 1; i < rz; i++) { const y = z0 + 1.8 + (rz === 2 ? H * 0.62 : (H * i) / rz); st.push([-99, y - 0.5, 99, y + 0.5]); }
  const Q = diff2(offset2(S, -fr), rechtecke(st)), roh = giebel ? prisma(F, 0, dick) : huelle([-h, h].flatMap((x) => [[x, z0, 0], [x, z0, dick], [x, oben - dick, 0], [x, oben, dick]]));
  const seite = giebel ? H + 1.8 : oben - dick - z0, rip = [0.22, 0.78].flatMap((f) => [-1, 1].map((e) => { const y = z0 + seite * f, x = e * (h - 0.3), a = e * (h + rippe); return huelle([[x, y - 0.6, 0], [x, y + 0.6, 0], [x, y - 0.6, dick], [x, y + 0.6, dick], ...[0.5, dick].flatMap((z) => [[a, y - 0.2, z], [a, y + 0.2, z]])]); }));
  const kern = diff3(roh, union3([prisma(S, dick - 0.4, dick + 1), prisma(Q, 0.8, dick + 1)])), mark = punkte ? prisma(union2(Array.from({ length: punkte }, (_, i) => kreis2(0.55, -h / 2 + 0.85 + (i - (punkte - 1) / 2) * 1.5, z0 + 1.8 + H * 0.29, 20))), 0.7, 1.4) : null;
  return { m: schiebe3(union3([kern, ...(rippe > 0 ? rip : []), ...(mark ? [mark] : [])]), 0, -z0, 0), z0, dick, F, S, Q };
}

function balkon(q) {
  // Platte unten auf dem Druckbett, Zapfen für die Hauswand hinten (y = 0 ist die Wandebene, nach vorn −y)
  const b = q.b / 2, t = q.t, m = [quader(-b, -t, 0, b, -0.15, 2.0)], h = q.hoch, ps = [], stab = 1.0, zo = 2 + h;
  for (const e of [-1, 1]) m.push(quader(e * (b - 4.5) - 1.95, -0.5, 0, e * (b - 4.5) + 1.95, W + 0.2, 1.7));
  const lauf = (x0, y0, x1, y1) => { const l = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.round((l - 1.4) / 2.6)), qx = x1 !== x0; for (let i = 1; i < n; i++) { const s = i / n, x = x0 + (x1 - x0) * s, y = y0 + (y1 - y0) * s; ps.push(qx ? [x - stab / 2, y - 0.6, x + stab / 2, y + 0.6] : [x - 0.6, y - stab / 2, x + 0.6, y + stab / 2]); } };
  const i = 0.75; lauf(-b + i, -t + i, b - i, -t + i); lauf(-b + i, -t + i, -b + i, -1.75); lauf(b - i, -t + i, b - i, -1.75); // hinten 1 mm Luft zu Läden und Gesims
  const ring = diff2(rechteck(-b, -t, b, -1), rechteck(-b + 1.5, -t + 1.5, b - 1.5, 9)), pf = [[-b, -t, -b + 1.5, -t + 1.5], [b - 1.5, -t, b, -t + 1.5], [-b, -2.5, -b + 1.5, -1], [b - 1.5, -2.5, b, -1]];
  m.push(prisma(rechtecke(ps), 1.9, zo - 1), prisma(rechtecke(pf), 1.9, zo), prisma(ring, zo - 1.3, zo));
  return union3(m);
}

/** Carport auf dem Kopf stehend: Dach auf dem Druckbett, Pfosten nach oben. */
function carport(A) {
  const b = (A.x1 - A.x0) / 2, t = (A.y1 - A.y0) / 2, m = [prisma(rechteck(-b, -t, b, t), 0, 2.0), prisma(diff2(rechteck(-b, -t, b, t), rechteck(-b + 1.4, -t + 1.4, b - 1.4, t - 1.4)), 1.9, 2.8)], pf = pfosten(b, t), h = 2.0 + A.z - A.zb;
  const n = Math.max(1, Math.round((2 * t) / 11)); for (let i = 1; i < n; i++) { const y = -t + (2 * t * i) / n; m.push(prisma(rechteck(-b + 1, y - 0.7, b - 1, y + 0.7), 1.9, 2.8)); }
  m.push(prisma(rechtecke(pf.map(([x, y]) => [x - 1.4, y - 1.4, x + 1.4, y + 1.4])), 1.9, h));
  return { m: union3(m), h };
}

/** Lage des Autos auf dem schiefen Gelände. */
function schraegstehen(P, a) {
  const { gx, gy } = P.hang, l = Math.hypot(gx, gy, 1), N = [-gx / l, -gy / l, 1 / l], y = [-a.T.s, a.T.c, 0], yN = y[0] * N[0] + y[1] * N[1], Y0 = y.map((v, i) => v - yN * N[i]), ly = Math.hypot(...Y0), Y = Y0.map((v) => v / ly), X = [Y[1] * N[2] - Y[2] * N[1], Y[2] * N[0] - Y[0] * N[2], Y[0] * N[1] - Y[1] * N[0]]; return matrix(X, Y, N, [a.T.x, a.T.y, gelaende(P, a.T.x, a.T.y) + a.z]);
}
/** Beide Farben eines Dachs als ein Körper. Der dünne Steg an der Farbgrenze z verhindert, dass dort eine Naht ohne Dicke bleibt. */
function ausEinemGuss(unten, oben, z) {
  const F = inter2(schnitt3(unten, z - 0.01), schnitt3(oben, z + 0.01)); return union3([unten, oben, ...(istLeer(F) ? [] : [prisma(F, z - 0.05, z + 0.05)])]);
}

/** Alle Teile des Modells. Ergebnis: { P, G, teile, bauten, hinweise }; bauten = je Gebäude { P, T, id, flaechen }. fein: im Modellbau auch die feinen Fugen der Wände bauen (für die Dateien). */
export function baue(p, fein = false) {
  const P = bauplan(p), G = gartenplan(P), hin = P.hinweise, teile = [], bauten = [], f = p.farben, schnee = p.winter.schnee, mo = p.modus === 'modell' ? modellmass(P.k, +p.druck.schicht) : null, offen = !!mo && p.modell.farben.glas === 'offen'; ziegelmass(mo ? P.k : null); const warn = (text) => { if (!hin.some((h) => h.text === text)) hin.push({ art: 'warn', text }); };
  const farbe = (x, B = P) => (x === 'haus' ? (mo ? wandfarben(B.p).oben : HAUSFARBE.id) : x === 'dach' ? f.dach : x), gruppe = (x) => (x === 'haus' ? 'weiss' : x === 'dach' ? 'dach' : 'extra'), dazu = (t) => { if (t.stuecke === 1 && !t.ganz) t.m = ohneSplitter(t.m); teile.push(t); return t; }; // ganz: beide Farben eines Dachs als ein Körper

  /** Teile eines Gebäudes; nr = 0 ist das Haupthaus. */
  const gebaeude = (B, nr, T) => {
    const X = nr ? `-n${nr}` : '', TM = nr ? matrixVon(T) : null, setze = (M) => (TM ? mal(TM, M) : M), nm = (a, b) => (nr ? (b ? `${b} ${B.name}` : B.name) : a), stueck = (t) => dazu({ ...t, id: t.id + X, lage: setze(t.lage), bau: nr });
    // Dach mit Schnee: zwei Körper aus einem Guss, unten Dachfarbe, darüber Schnee
    const dach = (t, m) => { if (!m.unten) { if (!B.echt) return stueck({ ...t, m, stuecke: 1 }); const q = aufDemBett(m); return stueck({ ...t, m: q.m, stuecke: q.n }); } m = { unten: ohneSplitter(m.unten), schnee: ohneSplitter(m.schnee) }; const guss = ausEinemGuss(m.unten, m.schnee, t.wechsel), g = B.echt ? aufDemBett(guss) : { m: ohneSplitter(guss), n: 1 }, a = stueck({ ...t, m: m.unten, stuecke: 0, wechsel: t.wechsel }); stueck({ ...t, id: `${t.id}-schnee`, name: `Schnee ${t.name}`, gruppe: 'schnee', dunkel: !!B.dunkel, farbe: f.schnee, m: m.schnee, ganz: g.m, stuecke: g.n, wechsel: t.wechsel, auf: a.id }); return a; };
    if (B.dach) {
      const H = hauskoerper(B, mo, fein); if (H.fehlt.length) warn(`Diese Zeichen gibt es in der Schrift nicht: ${[...new Set(H.fehlt)].join(' ')}`);
      if (!H.nummerOk) warn(B.waende.some((w) => w.haupt && w.oeffnungen.some((o) => o.a === 'tuer')) ? 'Neben der Haustür ist kein Platz für die Hausnummer.' : 'Die Hausnummer sitzt neben der Haustür, hier fehlt aber eine Haustür.');
      let K = schiebe3(H.koerper, 0, 0, -B.boden); const steht = matrix([1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, B.boden]), Z = mo ? farbzonen(B, mo) : [{ farbe: HAUSFARBE.id, bis: Infinity }], mehr = Z.length > 1; if (mehr) K = ohneSplitter(K);
      const h = stueck({ id: 'haus', gruppe: 'haus', name: nm('Haus'), farbe: Z[0].farbe, m: mehr ? halb3(K, [0, 0, -1], -Z[0].bis) : K, ...(mehr ? { ganz: K, wechsel: Z[0].bis } : {}), lage: steht, stuecke: 1, haus: true }); bauten.push({ P: B, T: nr ? T : null, id: h.id, flaechen: H.flaechen });
      Z.slice(1).forEach((z, i) => { let m = halb3(K, [0, 0, 1], Z[i].bis); if (z.bis < Infinity) m = halb3(m, [0, 0, -1], -z.bis); if (m.isEmpty() || m.volume() < 0.5) return; stueck({ id: `haus-f${i + 1}`, gruppe: 'haus', name: `${nm('Haus')}, ${i || Z.length === 2 ? 'Wände oben' : 'Wände'}`, farbe: z.farbe, m, lage: steht, stuecke: 0, auf: h.id, wechsel: Z[i].bis }); });
      if (mo) { einsaetze(B, nr, H, stueck); stege += H.stege; }

      const d = B.dach, lageDach = dreh4(d.dreh, [0, 0, B.zT]), kamin = B.kamin, ab = d.knick ? Math.ceil((d.knick.z + 0.4) / 0.2) * 0.2 : SCHNEE.ab, name = nm('Dach', 'Dach'), rau = !schnee && d.form !== 'flach' && ['pfannen', 'schiefer', 'reet'].includes(d.deckung);
      if (B.echt) { // ein Teil je Dachstück, das Hauptdach zuerst
        const T = B.echt.teile.slice().sort((x, y) => (y === B.echt.haupt) - (x === B.echt.haupt) || y.flaeche - x.flaeche), an = kamin && kamin.T;
        T.forEach((q, i) => {
          const F = B.dachfenster.filter((x) => x.T === q), ka = an === q ? kamin : null, id = i ? `dach-t${i + 1}` : 'dach', nr2 = i ? ` ${i + 1}` : '', rauh = !schnee && ['pfannen', 'schiefer', 'reet'].includes(q.deckung), t = { id, gruppe: 'dach', name: `${name}${nr2}`, farbe: f.dach, rau: rauh && (q.typ === 'kappe' || q.p > 0.1), rand: q.flaeche < 900 || q.rand.some((e) => e.hebt) ? 3 : 0 };
          if (q.typ === 'platte') { const L = plattenachsen(q), m = platteEcht(q, { schnee, kamin: ka, fenster: F }); dach({ ...t, lage: matrix(L.U, L.V, L.N, L.O), wechsel: SCHNEE.platte }, schnee ? m : m.m); }
          else { const flach = Math.min(99, ...q.flaechen.filter((e) => e.t < 0.03).map((e) => e.P[0].reduce((z, c) => Math.min(z, hoehe(e.e, c)), 99) - q.zB)), ab = Math.max(1.6, Math.round(Math.min(SCHNEE.ab, flach + SCHNEE.dick - 0.45, q.oben - q.zB - 1.8, q.c0 + 9 * Math.min(1, ...q.rand.filter((e) => e.art === 'traufe').map((e) => e.gi))) / 0.2) * 0.2), m = kappeEcht(q, B, { schnee: schnee ? ab : 0, start: 5 + i * 11, kamin: ka, fenster: F, gauben: B.gauben.filter((x) => x.T === q) }); dach({ ...t, lage: matrix([1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, q.zB]), wechsel: ab }, schnee ? m : m.m); }
        });
      } else if (d.typ === 'kappe') dach({ id: 'dach', gruppe: 'dach', name, farbe: f.dach, lage: lageDach, wechsel: ab, rau, rand: B.klein ? 3 : 0 }, kappe(d, { gauben: B.gauben, kamin, fenster: B.dachfenster, schnee: schnee ? ab : 0 }));
      else { const L = plattenlage(d); dach({ id: 'dach', gruppe: 'dach', name, farbe: f.dach, lage: mal(lageDach, matrix(L.U, L.V, L.N, L.O)), wechsel: SCHNEE.platte, rau }, dachplatte(d, { kamin, fenster: B.dachfenster, schnee })); }
      // Dachfenster zum Einklicken
      B.dachfenster.forEach((F, i) => { const L = B.echt ? fensterlageEcht(F) : fensterlage(d, F); if (mo) { einsatz(stueck, `fenster${i}`, 'Dachfenster', `${F.b.toFixed(2)}|${F.h.toFixed(2)}`, () => dachfensterteil(F.b, F.h, mo, offen), 'dachfenster', B.echt ? matrix(...L) : mal(lageDach, matrix(...L)), wo(B, nr, 'Dach')); return; } const w = dachfenster({ b: F.b, h: F.h, lippe: F.lippe }); stueck({ id: `fenster${i}`, gruppe: 'weiss', name: 'Dachfenster', farbe: HAUSFARBE.id, m: w.m, lage: B.echt ? matrix(...L) : mal(lageDach, matrix(...L)), stuecke: 1, front: { F: w.F, Q: w.Q, dick: 3.6, tief: 2.8, z0: 0 } }); });

      // Dächer der Anbauten
      B.anbauten.forEach((A, i) => {
        if (A.art === 'quer') return;
        const q = anbauAchsen(B, A), M = matrix(q.X, q.Y, [0, 0, 1], q.O), an = { anbau: 'Dach Anbau', garage: 'Dach Garage', winter: 'Dach Wintergarten', erker: 'Dach Erker' }[A.art], weiss = A.winter, L = A.d.typ === 'platte' ? plattenlage(A.d) : null, t = { id: `dach-a${i}`, gruppe: weiss ? 'weiss' : 'dach', name: an, farbe: weiss ? (mo ? modellfarbe(p, 'rahmen') : HAUSFARBE.id) : f.dach, lage: L ? mal(M, matrix(L.U, L.V, L.N, L.O)) : M, wechsel: L ? SCHNEE.platte : SCHNEE.ab, rand: L ? 0 : 3 };
        if (weiss && mo && L) { // Wintergarten im Modellbau: unten Scheibe, darüber Sparren
          const K = ohneSplitter(dachplatte(A.d, { glas: offen ? 'offen' : true })); if (offen) { stueck({ ...t, m: K, stuecke: 1 }); return; }
          const a = stueck({ ...t, gruppe: 'glas', farbe: modellfarbe(p, 'glas'), m: halb3(K, [0, 0, -1], -1), ganz: K, stuecke: 1, wechsel: 1 }); stueck({ ...t, id: `${t.id}-rahmen`, name: `${an}, Sparren`, m: halb3(K, [0, 0, 1], 1), stuecke: 0, auf: a.id, wechsel: 1 }); return;
        }
        const r = weiss ? stueck({ ...t, m: L ? dachplatte(A.d, { glas: true }) : kappe(A.d, { start: 11 + i }), stuecke: 1 }) : dach(t, L ? dachplatte(A.d, { schnee }) : kappe(A.d, { start: 11 + i, schnee: schnee ? SCHNEE.ab : 0 }));
        if (weiss && !mo && A.d.glasfelder) r.front = { ...A.d.glasfelder, z0: 0 };
      });

      // Gaubenfronten
      B.gauben.forEach((Ga, i) => {
        if (Ga.art === 'zwerch' || Ga.art === 'quer') return;
        const r = Ga.r || B.R[Ga.seite], g = mo ? { dick: 2.0, z0: Ga.z0 - 0.4 } : gaubenfront(Ga, B.p.fassade.fenster);
        feldMitten(Ga).forEach((u, j) => { const c = ort(r, u, -Ga.qf - g.dick); if (mo) { einsatz(stueck, `front${i}-${j}`, 'Gaubenfenster', `${Ga.art === 'sattel'}|${Ga.feld.toFixed(2)}|${Ga.hw.toFixed(2)}|${B.p.fassade.fenster}`, () => gaubenteil(Ga, B.p.fassade.fenster, mo, offen), 'rahmen', matrix([r.u[0], r.u[1], 0], [0, 0, 1], [r.n[0], r.n[1], 0], [c[0], c[1], (Ga.r ? 0 : B.zT) + g.z0]), wo(B, nr, SEITEN[Ga.seite])); return; } stueck({ id: `front${i}-${j}`, gruppe: 'weiss', name: 'Gaubenfenster', farbe: HAUSFARBE.id, m: g.m, lage: matrix([r.u[0], r.u[1], 0], [0, 0, 1], [r.n[0], r.n[1], 0], [c[0], c[1], (Ga.r ? 0 : B.zT) + g.z0]), stuecke: 1, front: g }); });
      });
      B.balkone.forEach((q, i) => { const r = q.w.r, c = ort(r, q.u, 0); stueck({ id: `balkon${i}`, gruppe: gruppe(f.balkon), name: 'Balkon', farbe: farbe(f.balkon, B), m: balkon({ ...q, hoch: Math.max(mo ? 4.5 : 8, 0.95 * B.k) }), lage: matrix([r.u[0], r.u[1], 0], [-r.n[0], -r.n[1], 0], [0, 0, 1], [c[0], c[1], q.z - 2.4]), stuecke: 1 }); });
      B.vordaecher.forEach((q, i) => { const r = q.w.r, c = ort(r, q.u, 0), v = vordach(q), fa = schnee ? 'haus' : 'dach', welt = (a, o = 0) => [r.u[0] * a[0] + r.n[0] * a[2] + o * c[0], r.u[1] * a[0] + r.n[1] * a[2] + o * c[1], a[1] + o * q.z]; stueck({ id: `vordach${i}`, gruppe: gruppe(fa), name: 'Vordach', farbe: farbe(fa, B), rand: q.art === 'flach' ? 0 : 3, m: v.m, lage: matrix(welt(v.achsen[0]), welt(v.achsen[1]), welt(v.achsen[2]), welt(v.achsen[3], 1)), stuecke: 1 }); });
    }
    B.carports.forEach((A, i) => { const q = carport(A), x = schnee && f.carport === 'dach' ? 'haus' : f.carport; stueck({ id: `carport${i}`, gruppe: gruppe(x), name: 'Carport', farbe: farbe(x, B), m: q.m, lage: matrix([1, 0, 0], [0, -1, 0], [0, 0, -1], [(A.x0 + A.x1) / 2, (A.y0 + A.y1) / 2, A.z + 2.0]), stuecke: 1 }); });
  };
  // ---------------------------------------------------------------- Modellbau: Fenster, Türen, Läden und Fachwerk zum Einsetzen
  let stege = 0; // dünne Stützen in weiten Öffnungen, die man vor dem Einsetzen herausbricht
  /** Ein Teil zum Einsetzen: unten zwei Schichten in der Farbe der Scheiben, darüber farbig. Gleiche Teile (typ) werden nur einmal gerechnet und heißen gleich. */
  const fertig = new Map(), wo = (B, nr, ort) => (nr ? `${B.name}, ${ort}` : ort);
  function einsatz(stueck, id, art, typ, bauen, farbname, lage, ort) {
    const key = `${art}|${typ}|${modellfarbe(p, farbname)}`; if (!fertig.has(key)) { const g = bauen(); fertig.set(key, { glas: g.glas && ohneSplitter(g.glas), rahmen: ohneSplitter(g.rahmen) }); } const g = fertig.get(key), e = { art, key, ort }, eig = modellfarbe(p, farbname);
    if (!g.glas) { stueck({ id, gruppe: 'einsatz', name: art, farbe: eig, m: g.rahmen, lage, stuecke: 1, einsatz: e }); return; }
    const a = stueck({ id, gruppe: 'glas', name: art, farbe: modellfarbe(p, 'glas'), m: g.glas, lage, stuecke: 1, wechsel: MODELL.glas, einsatz: e }); stueck({ id: `${id}-rahmen`, gruppe: 'einsatz', name: art, farbe: eig, m: g.rahmen, lage, stuecke: 1, auf: a.id, wechsel: MODELL.glas, einsatz: e });
  }
  function einsaetze(B, nr, H, stueck) {
    const art = B.p.fassade.fenster; H.teile.forEach((t, i) => {
      const { w, o } = t, r = w.r, L = (u, v, tief) => { const c = ort(r, u, -tief); return matrix([r.u[0], r.u[1], 0], [0, 0, 1], [r.n[0], r.n[1], 0], [c[0], c[1], v]); }, stelle = wo(B, nr, w.anbau ? ANBAUTEN[w.anbau.art] : SEITEN[w.seite]), z2 = (v) => v.toFixed(2);
      if (t.art === 'gitter') { stueck({ id: `gitter${i}`, gruppe: 'einsatz', name: 'Fachwerk', farbe: modellfarbe(p, 'balken'), m: t.m, lage: L(0, 0, MODELL.versenkt), stuecke: 1, einsatz: { art: 'Fachwerk', key: `gitter${nr}|${i}`, ort: stelle } }); return; }
      if (t.art === 'laden') { stueckEinfach(stueck, `laden${i}`, 'Fensterladen', `${z2(o.b)}|${z2(o.h)}`, () => ladenteil(o.b, o.h, mo), 'laden', L(o.u, o.v0 + 0.05, 0.25), stelle); return; }
      if (t.art === 'tuer') einsatz(stueck, `tuer${i}`, 'Haustür', `${z2(o.b)}|${z2(o.h)}`, () => tuerteil(o, mo, offen), 'tuer', L(o.u, o.v0, MODELL.tuer), stelle);
      else if (t.art === 'tor') einsatz(stueck, `tor${i}`, 'Garagentor', `${z2(o.b)}|${z2(o.h)}`, () => torteil(o, mo, offen), 'tor', L(o.u, o.v0, MODELL.tuer), stelle);
      else { const S = o.S ? o.S.toPolygons().map((q) => q.map(([x, y]) => `${z2(x - o.u)},${z2(y - o.v0)}`).join(' ')).join('|') : ''; einsatz(stueck, `scheibe${i}`, o.a === 'feld' ? 'Wintergartenfenster' : o.a === 'terrasse' ? 'Terrassentür' : 'Fenster', `${o.a}|${!!o.bank}|${z2(o.b)}|${z2(o.h)}|${art}|${S}`, () => fensterteil(o, art, mo, offen), 'rahmen', L(o.u, o.v0, MODELL.tasche), stelle); }
    });
  }
  function stueckEinfach(stueck, id, art, typ, bauen, farbname, lage, ort) { const key = `${art}|${typ}`; if (!fertig.has(key)) fertig.set(key, ohneSplitter(bauen())); stueck({ id, gruppe: 'einsatz', name: art, farbe: modellfarbe(p, farbname), m: fertig.get(key), lage, stuecke: 1, einsatz: { art, key, ort } }); }
  gebaeude(P, 0, null); for (const B of P.neben) gebaeude(B, B.nr + 1, B.T); if (mo) benenne(teile);

  // ---------------------------------------------------------------- Zaun oder Mauer und Auto
  const rnd = zufall(p.garten.wuerfel * 5 + 9);
  G.grenze.forEach((g, i) => { // liegend gedruckt, steckt senkrecht in einer Nut der Grundplatte; Außenseite nach außen
    const stg = P.hang ? P.hang.gx * g.u[0] + P.hang.gy * g.u[1] : 0, m0 = g.art === 'zaun' ? zaun(g.l, g.h) : mauer(g.l, g.h, rnd), m = stg ? lege(m0, [1, stg, 0], [0, 1, 0], [0, 0, 1], [0, 0, 0]) : m0, /* am Hang schräg mitlaufend, Latten bleiben senkrecht */ { tief, dick } = GRENZMASS[g.art], [ux, uy] = g.u, n = [uy, -ux]; dazu({ id: `grenze${i}`, gruppe: gruppe(f.grenze), name: g.art === 'zaun' ? 'Zaun' : 'Mauer', farbe: farbe(f.grenze), m, lage: matrix([ux, uy, 0], [0, 0, 1], [n[0], n[1], 0], [g.x - (n[0] * dick) / 2, g.y - (n[1] * dick) / 2, gelaende(P, g.x, g.y) - tief + 0.1 + (P.hang ? (Math.abs(P.hang.gx * n[0] + P.hang.gy * n[1]) * dick) / 2 : 0)]), stuecke: 1, bau: -1 });
  });
  if (P.wagen) { const a = P.wagen; dazu({ id: 'auto', gruppe: gruppe(f.auto), name: 'Auto', farbe: farbe(f.auto), m: auto(a), lage: P.hang ? schraegstehen(P, a) : matrixVon(a.T).map((v, i) => (i === 14 ? a.z : v)), stuecke: 1, bau: -1 }); }

  // ---------------------------------------------------------------- Grundplatte mit Garten
  if (mo && !p.modell.platte) return { P, G, teile, bauten, hinweise: hin, mo, stege };
  const B = grundplatte(P, G); if (B.fehlt.length) warn(`Diese Zeichen gibt es in der Schrift nicht: ${[...new Set(B.fehlt)].join(' ')}`);
  const zU = P.grund - D.platte, mP = matrix([1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, zU]);
  dazu({ id: 'platte', gruppe: 'platte', name: 'Grundplatte', farbe: f.platte, m: schiebe3(B.platte, 0, 0, -zU), lage: mP, stuecke: 1, bau: -1 });
  dazu({ id: 'garten', gruppe: 'platte', name: schnee ? 'Garten im Schnee' : 'Garten', farbe: schnee ? f.schnee : f.garten, m: schiebe3(B.garten, 0, 0, -zU), lage: mP, stuecke: 0, auf: 'platte', bau: -1 });
  (B.einlagen || []).forEach((q, i) => dazu({ id: `weg${i}`, gruppe: 'extra', name: q.name, farbe: f.platte, m: q.m, lage: q.lage, stuecke: 1, bau: -1 }));
  if (P.schriftPasst === false) warn('Der Text am Sockel ist zu lang und wird abgeschnitten.');
  return { P, G, teile, bauten, hinweise: hin, mo, stege };
}
/** Teile zum Einsetzen bekommen Buchstaben, wenn es mehrere Größen gibt: „Fenster A“. Die häufigste Größe ist A. */
function benenne(teile) {
  const arten = new Map(); for (const t of teile) if (t.einsatz && !t.auf) { const { art, key } = t.einsatz; if (!arten.has(art)) arten.set(art, new Map()); const M = arten.get(art); M.set(key, (M.get(key) || 0) + 1); }
  for (const t of teile) if (t.einsatz) { const { art, key } = t.einsatz, M = [...arten.get(art)].sort((a, b) => b[1] - a[1]), i = M.findIndex((q) => q[0] === key), n = M.length > 1 ? (M.length <= 26 ? ` ${String.fromCharCode(65 + i)}` : ` ${i + 1}`) : ''; t.einsatz.name = `${art}${n}`; t.einsatz.zahl = M[i][1]; const tuer = /^(Haustür|Garagentor)/.test(art), zwei = t.auf || teile.some((q) => q.auf === t.id); t.name = `${art}${n}${!zwei ? '' : t.auf ? (tuer ? ', Blatt' : ', Rahmen') : tuer ? ', Rückseite' : ', Scheibe'}`; }
}
export { stuecke3, kasten3, istLeer };

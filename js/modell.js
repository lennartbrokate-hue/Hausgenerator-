// modell.js – vom Datensatz der Oberfläche zum fertigen Modell: Teile bauen, auf Druckplatten verteilen, Netze ausgeben.
import { DRUCK as D, farbeVon, normalize } from './params.js';
import { netz, kasten3, vol3, stuecke3, putze3, ohneSplitter } from './lib/geo.js';
import { baue } from './haus/bau.js';
import { leuchtbild, frontbild, teileNachWand } from './haus/leuchten.js';
import { ort, wandhoehe } from './haus/plan.js';
import { matrixVon, punkt, OHNE } from './haus/lage.js';
import { gelaende } from './haus/hang.js';

// Gesperrt sind vorn links die Ecke des P1S und rechts vorn das Ende der Reinigungslinie (bis x 240,5 und y 13,4; davor läuft sie bei y < 4)
export const BETT = 256, RAND = { x0: 8, y0: 15, x1: 248, y1: 248 }, ECKE = [18, 28], LINIE = [236, 0, 244, 15];

/** Teile einer Farbe auf möglichst wenige Platten legen (Reihen von vorn nach hinten, große Teile zuerst). Ein Druckrand braucht mehr Abstand. */
function anordnen(teile) {
  const platten = [], L = teile.map((t) => { const b = t.alles, w = b[3] - b[0], h = b[4] - b[1]; return { t, w, h, pad: t.rand ? t.rand + 1 : 2.5 }; }).sort((a, b) => b.w * b.h - a.w * a.h);
  const passt = (pl, w, h, pad) => { // freie Stelle: Ecken der schon gelegten Teile durchprobieren
    const X = [RAND.x0, ...pl.map((q) => q.x1 + q.pad + pad)], Y = [RAND.y0, ...pl.map((q) => q.y1 + q.pad + pad)]; let best = null;
    for (const y of Y) for (const x0 of X) {
      const x = x0 < ECKE[0] + 2 && y < ECKE[1] + 2 ? ECKE[0] + 2 : x0; if (x + w > RAND.x1 + 1e-6 || y + h > RAND.y1 + 1e-6) continue;
      if (pl.some((q) => { const g = q.pad + pad - 1e-6; return x < q.x1 + g && x + w > q.x0 - g && y < q.y1 + g && y + h > q.y0 - g; })) continue; if (!best || y + h < best[2] - 1e-6) best = [x, y, y + h];
    }
    return best;
  };
  for (const q of L) {
    let da = false;
    for (const pl of platten) for (const dreh of [false, true]) { if (da) break; const w = dreh ? q.h : q.w, h = dreh ? q.w : q.h, o = passt(pl, w, h, q.pad); if (o) { pl.push({ t: q.t, dreh, pad: q.pad, x0: o[0], y0: o[1], x1: o[0] + w, y1: o[1] + h }); da = true; } }
    if (!da) { const pl = [], o = passt(pl, q.w, q.h, q.pad) || passt(pl, q.h, q.w, q.pad), dreh = !passt(pl, q.w, q.h, q.pad) && !!o, w = dreh ? q.h : q.w, h = dreh ? q.w : q.h, s = o || [(BETT - w) / 2, (BETT - h) / 2]; pl.push({ t: q.t, dreh, pad: q.pad, x0: s[0], y0: s[1], x1: s[0] + w, y1: s[1] + h }); platten.push(pl); }
  }
  // jede Platte mittig ausrichten
  for (const pl of platten) { const x0 = Math.min(...pl.map((q) => q.x0)), x1 = Math.max(...pl.map((q) => q.x1)), y0 = Math.min(...pl.map((q) => q.y0)), y1 = Math.max(...pl.map((q) => q.y1)); let dx = BETT / 2 - (x0 + x1) / 2, dy = Math.max(RAND.y0 - y0, BETT / 2 - (y0 + y1) / 2); if (x0 + dx < ECKE[0] + 2 && y0 + dy < ECKE[1] + 2) dx = Math.min(ECKE[0] + 2 - x0, RAND.x1 - x1); for (const q of pl) { q.x0 += dx; q.x1 += dx; q.y0 += dy; q.y1 += dy; } }
  return platten;
}

/** Modell bauen. Ergebnis enthält Netze (Drucklage) und die Belegung der Druckplatten. fein: Netze vereinfachen (für Dateien). */
export function modell(p0, { fein = false } = {}) {
  const p = normalize(p0), R = baue(p), { P } = R; if (fein) for (const t of R.teile) { t.m = putze3(t.m); if (t.stuecke === 1) t.m = ohneSplitter(t.m); }
  // Länge aller senkrechten Reliefkanten (kurze wie Klinkerfugen und lange getrennt) und Höhe aller Hausecken: Maß dafür, wie oft die Düse je Schicht abbiegt
  const kanten = {}; for (const h of R.bauten) { const K = (kanten[h.id] = [0, 0, 0]); for (const { w } of h.flaechen) K[2] += h.P.zT - h.P.boden + (wandhoehe(w.oben, 0.01) + wandhoehe(w.oben, w.len - 0.01)) / 2; for (const { f } of h.flaechen) for (const L of [f.A, f.I, f.E]) for (const S of L) for (const c of S.toPolygons()) c.forEach((a, i) => { const b = c[(i + 1) % c.length], dy = Math.abs(b[1] - a[1]); if (dy > Math.abs(b[0] - a[0])) { K[0] += dy; if (dy < 2.2) K[1] += dy; } }); }
  const teile = R.teile.map((t) => ({ id: t.id, haus: !!t.haus, rand: t.haus ? 5 : t.rand || 0, dunkel: !!t.dunkel, auf: t.auf || null, wechsel: p.winter.schnee ? t.wechsel || 0 : 0, kanten: (kanten[t.id] || [0])[0], kurz: (kanten[t.id] || [0, 0])[1], ecken: (kanten[t.id] || [0, 0, 0])[2], rau: !!t.rau, gruppe: t.gruppe, name: t.name, farbe: t.farbe, lage: t.lage, soll: t.stuecke, stuecke: t.stuecke ? stuecke3(t.ganz || t.m) : 0, kasten: kasten3(t.m), vol: vol3(t.m), flaeche: t.m.surfaceArea(), ...netz(t.m), roh: t }));
  const farben = [], fil = (id) => { let i = farben.findIndex((f) => f.id === id); if (i < 0) { const f = farbeVon(id); farben.push({ id, color: f.color, label: f.label, kind: f.kind }); i = farben.length - 1; } return i + 1; };
  // Je Platte eine Farbe. Dächer mit Schnee bekommen eigene Platten: Dort wechseln alle Teile in derselben Schicht die Farbe
  const nach = {}; for (const t of teile) { if (t.gruppe === 'platte' || t.auf) continue; const mit = teile.filter((q) => q.auf === t.id), k = [t, ...mit].map((q) => q.kasten); t.mit = [t.id, ...mit.map((q) => q.id)]; t.alles = [0, 1, 2, 3, 4, 5].map((i) => (i < 3 ? Math.min : Math.max)(...k.map((q) => q[i]))); (nach[mit.length ? `${t.farbe}|${t.wechsel}` : t.farbe] ||= []).push(t); }
  const platten = [], hatHaus = (T) => (T.some((t) => t.haus) ? 1 : 0), hatDach = (T) => (T.some((t) => t.id === 'dach') ? 2 : T.some((t) => t.id.startsWith('dach')) ? 1 : 0);
  const lege = (T, name, art) => anordnen(T).forEach((pl, i, A) => platten.push({ name: A.length > 1 ? `${name} ${i + 1}` : name, art, items: pl.map((q) => { const b = q.t.alles; return { teile: q.t.mit, dreh: q.dreh, x: q.dreh ? (q.x0 + q.x1) / 2 + (b[1] + b[4]) / 2 : (q.x0 + q.x1) / 2 - (b[0] + b[3]) / 2, y: q.dreh ? (q.y0 + q.y1) / 2 - (b[0] + b[3]) / 2 : (q.y0 + q.y1) / 2 - (b[1] + b[4]) / 2, rect: [q.x0, q.y0, q.x1, q.y1] }; }) }));
  const folge = Object.values(nach).sort((a, b) => hatHaus(b) - hatHaus(a) || hatDach(b) - hatDach(a)), name = (T) => (hatHaus(T) ? 'Haus' : hatDach(T) ? 'Dach' : 'Zubehör'), zahl = {}, nr = {}; for (const T of folge) zahl[name(T)] = (zahl[name(T)] || 0) + 1;
  for (const T of folge) { const n = name(T); nr[n] = (nr[n] || 0) + 1; lege(T, zahl[n] > 1 && nr[n] > 1 ? (n === 'Dach' && !T.some((t) => t.id === 'dach') ? 'Kleine Dächer' : `${n} ${nr[n]}`) : n, hatHaus(T) ? 'haus' : 'dach'); }
  // Grundplatte mittig; ist sie so groß, dass sie in die gesperrte Ecke vorn links ragt, rückt sie zur Seite
  const g = P.platte, bp = teile.find((t) => t.id === 'platte').kasten, gb = g.x1 - g.x0, gt = g.y1 - g.y0; let mx = BETT / 2, my = BETT / 2;
  if (mx - gb / 2 < ECKE[0] + 0.5 && my - gt / 2 < ECKE[1] + 0.5) { const nx = ECKE[0] + 0.5 + gb / 2, ny = ECKE[1] + 0.5 + gt / 2; if (nx + gb / 2 <= BETT - 4) mx = nx; else if (ny + gt / 2 <= BETT - 4) my = ny; }
  if (mx + gb / 2 > LINIE[0] && my - gt / 2 < LINIE[3]) my = Math.min(LINIE[3] + gt / 2, BETT - 4 - gt / 2);
  platten.push({ name: 'Grundplatte', art: 'platte', items: [{ teile: ['platte', 'garten'], dreh: false, x: mx - (bp[0] + bp[3]) / 2, y: my - (bp[1] + bp[4]) / 2, rect: [mx - gb / 2, my - gt / 2, mx + gb / 2, my + gt / 2] }] });
  for (const pl of platten) pl.slots = [...new Set(pl.items.flatMap((it) => it.teile.map((id) => fil(teile.find((t) => t.id === id).farbe))))];
  return { p, P, G: R.G, teile, platten, filamente: farben, hinweise: R.hinweise.filter((h) => h.text), bauten: R.bauten, roh: R };
}

/** Daten für die Vorschau: Leuchtbilder der Wände je Gebäude, Lampen vor den Fenstern, Teelichter. */
export function vorschau(M) {
  const { P, teile } = M, lampen = [], koerper = {}, kerzen = [];
  for (const { P: B, T, id, flaechen } of M.bauten) {
    const H = teile.find((t) => t.id === id), pos = H.positions.slice(); for (let i = 2; i < pos.length; i += 3) pos[i] += B.boden;
    const bilder = flaechen.map((f) => leuchtbild(B, f)), t = teileNachWand({ positions: pos, indices: H.indices }, flaechen, bilder);
    flaechen.forEach(({ w }, i) => { const b = bilder[i], n = Math.max(1, Math.round(w.len / 60)); if (!(b.mittel > 0)) return; for (let j = 0; j < n; j++) { const q = punkt(T || OHNE, ort(w.r, (w.len * (j + 0.5)) / n, 7)); lampen.push({ x: q[0], y: q[1], z: 15 + ((T && T.z) || 0), i: (b.mittel * 1.6) / n }); } });
    for (const q of B.teelichter) kerzen.push([...punkt(T || OHNE, q), ((T && T.z) || 0) + B.boden - D.teelichtTief, Math.min(1, Math.max(0.25, (B.lichtHoehe - 1) / 34))]); // zuletzt: so viel kleiner, dass sie unters Dach passt
    koerper[id] = { positionsHaus: pos, waende: t.waende, rest: t.rest, bilder, matrix: T ? matrixVon(T) : null };
  }
  lampen.sort((a, b) => b.i - a.i); lampen.length = Math.min(lampen.length, 8);
  const fronten = {}; for (const q of teile) if (q.roh.front) { const b = frontbild(P, q.roh), uv = new Float32Array((q.positions.length / 3) * 2); for (let i = 0; i < uv.length / 2; i++) { uv[i * 2] = ((q.positions[i * 3] - b.x0) * b.px) / b.w; uv[i * 2 + 1] = ((q.positions[i * 3 + 1] - b.y0) * b.px) / b.h; } fronten[q.id] = { bild: b, uv }; }
  // Eckpunkte für den Bildausschnitt: Platte, Mauerkronen, Firste und Baumspitzen
  const g = P.platte, umriss = [[g.x0, g.y0], [g.x1, g.y0], [g.x1, g.y1], [g.x0, g.y1]].flatMap(([x, y]) => [[x, y, P.grund - D.platte], [x, y, gelaende(P, x, y)]]);
  for (const B of [P, ...P.neben]) {
    const T = B.T || OHNE, dazu = (x, y, z) => umriss.push([...punkt(T, [x, y]), z + (T.z || 0)]), d = B.dach; if (!d) { for (const A of B.carports) for (const [x, y] of [[A.x0, A.y0], [A.x1, A.y0], [A.x1, A.y1], [A.x0, A.y1]]) dazu(x, y, A.z + 3); continue; }
    if (B.echt) { for (const q of B.echt.teile) for (const f of q.flaechen) for (const p of f.P[0]) dazu(p[0], p[1], f.e[0] * p[0] + f.e[1] * p[1] + f.e[2]); if (B.kamin) dazu(B.kamin.x, B.kamin.y, B.kamin.hoch); continue; }
    const o = d.o + 1, ob = B.zT + (d.typ === 'platte' ? d.hoch + d.dick : 1); for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) dazu(x * (B.L / 2 + o), y * (B.B / 2 + o), ob);
    if (d.typ === 'kappe') { const l = d.ende.every((e) => e === 'walm') ? Math.max(0, d.fx) : d.a; for (const e of [-1, 1]) d.dreh % 2 ? dazu(0, e * l, B.zT + d.hf) : dazu(e * l, 0, B.zT + d.hf); } if (B.kamin) { const [x, y] = [[B.kamin.x, B.kamin.y], [-B.kamin.y, B.kamin.x], [-B.kamin.x, -B.kamin.y], [B.kamin.y, -B.kamin.x]][d.dreh % 4]; dazu(x, y, B.zT + B.kamin.hoch); }
  }
  for (const b of M.G.baeume) if (b.h) umriss.push([b.x, b.y, b.h + gelaende(P, b.x, b.y)]);
  const oben = Math.max(...teile.map((q) => { let z = -1e9; const L = q.lage; for (let i = 0; i < q.positions.length; i += 3) z = Math.max(z, L[2] * q.positions[i] + L[6] * q.positions[i + 1] + L[10] * q.positions[i + 2] + L[14]); return z; }));
  return { koerper, lampen, fronten, umriss, oben, unten: P.grund - D.platte, platte: P.platte, kerzen };
}

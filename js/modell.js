// modell.js – vom Datensatz der Oberfläche zum fertigen Modell: Teile bauen, auf Druckplatten verteilen, Netze ausgeben.
import { DRUCK as D, farbeVon, normalize } from './params.js';
import { netz, kasten3, vol3, stuecke3, putze3, ohneSplitter } from './lib/geo.js';
import { baue } from './haus/bau.js';
import { leuchtbild, frontbild, teileNachWand } from './haus/leuchten.js';
import { ort } from './haus/plan.js';

export const BETT = 256, RAND = { x0: 8, y0: 10, x1: 248, y1: 248 }, ECKE = [18, 28];

/** Teile einer Farbe auf möglichst wenige Platten legen (Reihen von vorn nach hinten, große Teile zuerst). */
function anordnen(teile, abstand = 5) {
  const platten = [], L = teile.map((t) => { const b = t.kasten, w = b[3] - b[0], h = b[4] - b[1]; return { t, w, h }; }).sort((a, b) => b.w * b.h - a.w * a.h);
  const passt = (pl, w, h) => { // freie Stelle: Ecken der schon gelegten Teile durchprobieren
    const X = [RAND.x0, ...pl.map((q) => q.x1 + abstand)], Y = [RAND.y0, ...pl.map((q) => q.y1 + abstand)]; let best = null;
    for (const y of Y) for (const x of X) { if (x + w > RAND.x1 + 1e-6 || y + h > RAND.y1 + 1e-6 || (x < ECKE[0] + 2 && y < ECKE[1] + 2)) { if (!(x < ECKE[0] + 2 && y < ECKE[1] + 2)) continue; const xx = ECKE[0] + 2; if (xx + w > RAND.x1 || pl.some((q) => xx < q.x1 + abstand && xx + w > q.x0 - abstand && y < q.y1 + abstand && y + h > q.y0 - abstand)) continue; if (!best || y + h < best[2]) best = [xx, y, y + h]; continue; }
      if (pl.some((q) => x < q.x1 + abstand - 1e-6 && x + w > q.x0 - abstand + 1e-6 && y < q.y1 + abstand - 1e-6 && y + h > q.y0 - abstand + 1e-6)) continue; if (!best || y + h < best[2] - 1e-6) best = [x, y, y + h]; }
    return best;
  };
  for (const q of L) {
    let da = false;
    for (const pl of platten) for (const dreh of [false, true]) { if (da) break; const w = dreh ? q.h : q.w, h = dreh ? q.w : q.h, o = passt(pl, w, h); if (o) { pl.push({ t: q.t, dreh, x0: o[0], y0: o[1], x1: o[0] + w, y1: o[1] + h }); da = true; } }
    if (!da) { const pl = [], o = passt(pl, q.w, q.h) || passt(pl, q.h, q.w), dreh = !passt(pl, q.w, q.h) && !!o, w = dreh ? q.h : q.w, h = dreh ? q.w : q.h, s = o || [(BETT - w) / 2, (BETT - h) / 2]; pl.push({ t: q.t, dreh, x0: s[0], y0: s[1], x1: s[0] + w, y1: s[1] + h }); platten.push(pl); }
  }
  // jede Platte mittig ausrichten
  for (const pl of platten) { const x0 = Math.min(...pl.map((q) => q.x0)), x1 = Math.max(...pl.map((q) => q.x1)), y0 = Math.min(...pl.map((q) => q.y0)), y1 = Math.max(...pl.map((q) => q.y1)); let dx = BETT / 2 - (x0 + x1) / 2, dy = BETT / 2 - (y0 + y1) / 2; if (x0 + dx < ECKE[0] + 2 && y0 + dy < ECKE[1] + 2) dx = Math.min(ECKE[0] + 2 - x0, RAND.x1 - x1); for (const q of pl) { q.x0 += dx; q.x1 += dx; q.y0 += dy; q.y1 += dy; } }
  return platten;
}

/** Modell bauen. Ergebnis enthält Netze (Drucklage) und die Belegung der Druckplatten. fein: Netze vereinfachen (für Dateien). */
export function modell(p0, { fein = false } = {}) {
  const p = normalize(p0), R = baue(p), { P } = R; if (fein) for (const t of R.teile) { t.m = putze3(t.m); if (t.stuecke === 1) t.m = ohneSplitter(t.m); }
  // Länge aller senkrechten Reliefkanten (kurze wie Klinkerfugen und lange getrennt): Maß dafür, wie oft die Düse je Schicht abbiegt
  let kanten = 0, kurz = 0; for (const { f } of R.flaechen) for (const L of [f.A, f.I, f.E]) for (const S of L) for (const c of S.toPolygons()) c.forEach((a, i) => { const b = c[(i + 1) % c.length], dy = Math.abs(b[1] - a[1]); if (dy > Math.abs(b[0] - a[0])) { kanten += dy; if (dy < 2.2) kurz += dy; } });
  const rau = p.dach.form !== 'flach' && ['pfannen', 'schiefer', 'reet'].includes(p.dach.deckung);
  const teile = R.teile.map((t) => ({ id: t.id, kanten: t.id === 'haus' ? kanten : 0, kurz: t.id === 'haus' ? kurz : 0, rau: t.id === 'dach' && rau, gruppe: t.gruppe, name: t.name, farbe: t.farbe, lage: t.lage, soll: t.stuecke, stuecke: t.stuecke ? stuecke3(t.m) : 0, kasten: kasten3(t.m), vol: vol3(t.m), flaeche: t.m.surfaceArea(), ...netz(t.m), roh: t }));
  const farben = [], fil = (id) => { let i = farben.findIndex((f) => f.id === id); if (i < 0) { const f = farbeVon(id); farben.push({ id, color: f.color, label: f.label, kind: f.kind }); i = farben.length - 1; } return i + 1; };
  const nach = {}; for (const t of teile) { if (t.gruppe === 'platte') continue; (nach[t.farbe] ||= []).push(t); }
  const platten = [];
  const lege = (T, name, art) => anordnen(T).forEach((pl, i, A) => platten.push({ name: A.length > 1 ? `${name} ${i + 1}` : name, art, items: pl.map((q) => { const b = q.t.kasten; return { teile: [q.t.id], dreh: q.dreh, x: q.dreh ? (q.x0 + q.x1) / 2 + (b[1] + b[4]) / 2 : (q.x0 + q.x1) / 2 - (b[0] + b[3]) / 2, y: q.dreh ? (q.y0 + q.y1) / 2 - (b[0] + b[3]) / 2 : (q.y0 + q.y1) / 2 - (b[1] + b[4]) / 2, rect: [q.x0, q.y0, q.x1, q.y1] }; }) }));
  const reihenfolge = Object.keys(nach).sort((a, b) => (nach[b].some((t) => t.id === 'haus') ? 1 : 0) - (nach[a].some((t) => t.id === 'haus') ? 1 : 0) || (nach[b].some((t) => t.id === 'dach') ? 1 : 0) - (nach[a].some((t) => t.id === 'dach') ? 1 : 0));
  for (const id of reihenfolge) { const T = nach[id]; lege(T, T.some((t) => t.id === 'haus') ? 'Haus' : T.some((t) => t.id === 'dach') ? 'Dach' : 'Zubehör', T.some((t) => t.id === 'haus') ? 'haus' : 'dach'); }
  // Grundplatte mittig; ist sie so groß, dass sie in die gesperrte Ecke vorn links ragt, rückt sie zur Seite
  const g = P.platte, bp = teile.find((t) => t.id === 'platte').kasten, gb = g.x1 - g.x0, gt = g.y1 - g.y0; let mx = BETT / 2, my = BETT / 2;
  if (mx - gb / 2 < ECKE[0] + 0.5 && my - gt / 2 < ECKE[1] + 0.5) { const nx = ECKE[0] + 0.5 + gb / 2, ny = ECKE[1] + 0.5 + gt / 2; if (nx + gb / 2 <= BETT - 4) mx = nx; else if (ny + gt / 2 <= BETT - 4) my = ny; }
  platten.push({ name: 'Grundplatte', art: 'platte', items: [{ teile: ['platte', 'garten'], dreh: false, x: mx - (bp[0] + bp[3]) / 2, y: my - (bp[1] + bp[4]) / 2, rect: [mx - gb / 2, my - gt / 2, mx + gb / 2, my + gt / 2] }] });
  for (const pl of platten) pl.slots = [...new Set(pl.items.flatMap((it) => it.teile.map((id) => fil(teile.find((t) => t.id === id).farbe))))];
  return { p, P, G: R.G, teile, platten, filamente: farben, hinweise: R.hinweise.filter((h) => h.text), flaechen: R.flaechen, roh: R };
}

/** Daten für die Vorschau: Leuchtbilder der Wände, Lampen vor den Fenstern. */
export function vorschau(M) {
  const { P, teile, flaechen } = M, H = teile.find((t) => t.id === 'haus'), dz = H.lage[14], pos = H.positions.slice(); for (let i = 2; i < pos.length; i += 3) pos[i] += dz;
  const bilder = flaechen.map((f) => leuchtbild(P, f)), t = teileNachWand({ positions: pos, indices: H.indices }, flaechen, bilder);
  const lampen = []; flaechen.forEach(({ w }, i) => { const b = bilder[i], n = Math.max(1, Math.round(w.len / 60)); for (let j = 0; j < n; j++) { const q = ort(w.r, (w.len * (j + 0.5)) / n, 7); lampen.push({ x: q[0], y: q[1], z: 15, i: (b.mittel * 1.6) / n }); } });
  lampen.sort((a, b) => b.i - a.i); lampen.length = Math.min(lampen.length, 8);
  const fronten = {}; for (const q of teile) if (q.roh.front) { const b = frontbild(P, q.roh), uv = new Float32Array((q.positions.length / 3) * 2); for (let i = 0; i < uv.length / 2; i++) { uv[i * 2] = ((q.positions[i * 3] - b.x0) * b.px) / b.w; uv[i * 2 + 1] = ((q.positions[i * 3 + 1] - b.y0) * b.px) / b.h; } fronten[q.id] = { bild: b, uv }; }
  const oben = Math.max(...teile.map((q) => { let z = -1e9; const L = q.lage; for (let i = 0; i < q.positions.length; i += 3) z = Math.max(z, L[2] * q.positions[i] + L[6] * q.positions[i + 1] + L[10] * q.positions[i + 2] + L[14]); return z; }));
  return { positionsHaus: pos, waende: t.waende, rest: t.rest, bilder, lampen, fronten, oben, unten: -D.rasen - D.platte, platte: P.platte, kerzen: P.teelichter, kerzeZ: -D.rasen - D.teelichtTief };
}

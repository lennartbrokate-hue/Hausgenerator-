// modell.js – vom Datensatz der Oberfläche zum fertigen Modell: Teile bauen, auf Druckplatten verteilen, Netze ausgeben.
import { DRUCK as D, farbeVon, normalize } from './params.js';
import { netz, kasten3, vol3, stuecke3, putze3, ohneSplitter } from './lib/geo.js';
import { baue } from './haus/bau.js';
import { leuchtbild, frontbild, wandbild, teileNachWand } from './haus/leuchten.js';
import { ort, wandhoehe } from './haus/plan.js';
import { matrixVon, punkt, OHNE } from './haus/lage.js';
import { gelaende } from './haus/hang.js';

// Gesperrt sind vorn links die Ecke des P1S und rechts vorn das Ende der Reinigungslinie (bis x 240,5 und y 13,4; davor läuft sie bei y < 4)
export const BETT = 256, RAND = { x0: 8, y0: 15, x1: 248, y1: 248 }, ECKE = [18, 28], LINIE = [236, 0, 244, 15];

/** Fläche aller senkrechten Anteile eines Netzes: So lang sind die Umrisse aller Schichten zusammen, mal Schichthöhe. */
function seitenflaeche(P, I) { let A = 0; for (let i = 0; i < I.length; i += 3) { const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2]; A += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz) / 2; } return A; }
/** Teile zum Einsetzen im Modellbau, danach heißen ihre Druckplatten. */
const SORTEN = [['Fenster', /fenster$|^Terrassentür/i], ['Türen', /^(Haustür|Garagentor)/], ['Läden', /laden$/], ['Fachwerk', /^Fachwerk/]];

/** Teile einer Farbe auf möglichst wenige Platten legen (Reihen von vorn nach hinten, große Teile zuerst). Ein Druckrand braucht mehr Abstand. */
function anordnen(teile) {
  const platten = [], L = teile.map((t) => { const b = t.alles, w = b[3] - b[0], h = b[4] - b[1]; return { t, w, h, pad: t.rand ? t.rand + 1 : 2.5 }; }).sort((a, b) => b.w * b.h - a.w * a.h);
  const passt = (pl, w, h, pad, hinten = false) => { // freie Stelle: Ecken der schon gelegten Teile durchprobieren. hinten: auch hinter der gesperrten Ecke, für sehr breite Teile
    const X = [RAND.x0, ...pl.map((q) => q.x1 + q.pad + pad)], Y = [RAND.y0, ...(hinten ? [ECKE[1] + 2] : []), ...pl.map((q) => q.y1 + q.pad + pad)]; let best = null;
    for (const y of Y) for (const x0 of X) {
      const x = x0 < ECKE[0] + 2 && y < ECKE[1] + 2 ? ECKE[0] + 2 : x0; if (x + w > RAND.x1 + 1e-6 || y + h > RAND.y1 + 1e-6) continue;
      if (pl.some((q) => { const g = q.pad + pad - 1e-6; return x < q.x1 + g && x + w > q.x0 - g && y < q.y1 + g && y + h > q.y0 - g; })) continue; if (!best || y + h < best[2] - 1e-6) best = [x, y, y + h];
    }
    return best;
  };
  for (const q of L) {
    let da = false;
    for (const pl of platten) for (const dreh of [false, true]) { if (da) break; const w = dreh ? q.h : q.w, h = dreh ? q.w : q.h, o = passt(pl, w, h, q.pad); if (o) { pl.push({ t: q.t, dreh, pad: q.pad, x0: o[0], y0: o[1], x1: o[0] + w, y1: o[1] + h }); da = true; } }
    if (!da) { const pl = [], hinten = !passt(pl, q.w, q.h, q.pad) && !passt(pl, q.h, q.w, q.pad), o = passt(pl, q.w, q.h, q.pad, hinten) || passt(pl, q.h, q.w, q.pad, hinten), dreh = !passt(pl, q.w, q.h, q.pad, hinten) && !!o, w = dreh ? q.h : q.w, h = dreh ? q.w : q.h, s = o || [(BETT - w) / 2, (BETT - h) / 2]; pl.push({ t: q.t, dreh, pad: q.pad, x0: s[0], y0: s[1], x1: s[0] + w, y1: s[1] + h }); platten.push(pl); }
  }
  // jede Platte mittig ausrichten, aber so, dass kein Teil in die gesperrte Ecke rückt, möglichst auch nicht mit seinem Druckrand. [0, 0] geht immer: So sind die Teile gelegt
  for (const pl of platten) { const x0 = Math.min(...pl.map((q) => q.x0)), x1 = Math.max(...pl.map((q) => q.x1)), y0 = Math.min(...pl.map((q) => q.y0)), y1 = Math.max(...pl.map((q) => q.y1)); const mx = BETT / 2 - (x0 + x1) / 2, my = Math.max(RAND.y0 - y0, BETT / 2 - (y0 + y1) / 2), e = 1e-6;
    const breit = Math.max(...pl.map((q) => q.t.rand || 0)), finde = (r) => [[mx, my], [ECKE[0] + 2 + r - x0, my], [mx, ECKE[1] + 2 + r - y0], [0, 0]].find(([a, b]) => x0 + a > RAND.x0 - e && x1 + a < RAND.x1 + e && y0 + b > RAND.y0 - e && y1 + b < RAND.y1 + e && !pl.some((q) => q.x0 + a - Math.min(r, q.t.rand || 0) < ECKE[0] + 2 - e && q.y0 + b - Math.min(r, q.t.rand || 0) < ECKE[1] + 2 - e)), [dx, dy] = (breit && finde(breit)) || finde(0) || [mx, my]; for (const q of pl) { q.x0 += dx; q.x1 += dx; q.y0 += dy; q.y1 += dy; } }
  return platten;
}

/** Modell bauen. Ergebnis enthält Netze (Drucklage) und die Belegung der Druckplatten. fein: Netze vereinfachen (für Dateien). */
export function modell(p0, { fein = false } = {}) {
  const p = normalize(p0), R = baue(p, fein), { P, mo } = R, schonda = new Map(), einmal = (m, fn) => { if (!schonda.has(m)) schonda.set(m, fn(m)); return schonda.get(m); }; if (fein) for (const t of R.teile) t.m = einmal(t.m, (m) => { const q = mo ? putze3(m, 0) : putze3(m); return t.stuecke === 1 ? ohneSplitter(q) : q; }); // gleiche Fenster nur einmal rechnen
  // Länge aller senkrechten Reliefkanten (kurze wie Klinkerfugen und lange getrennt) und Höhe aller Hausecken: Maß dafür, wie oft die Düse je Schicht abbiegt. Im Modellbau dazu die Ränder der Taschen
  const kanten = {}; for (const h of R.bauten) { const K = (kanten[h.id] = [0, 0, 0, 0]); if (mo) for (const { f } of h.flaechen) { for (const e of f.teile) if (e.o && e.art !== 'laden') K[3] += 4 * e.o.h; for (const [, Z] of f.versenkt || []) for (const c of Z.toPolygons()) c.forEach((a, i) => { K[3] += Math.abs(c[(i + 1) % c.length][1] - a[1]); }); } for (const { w } of h.flaechen) K[2] += h.P.zT - h.P.boden + (wandhoehe(w.oben, 0.01) + wandhoehe(w.oben, w.len - 0.01)) / 2; for (const { f } of h.flaechen) for (const L of mo ? [[f.fugen], f.E] : [f.A, f.I, f.E]) for (const S of L) for (const c of S.toPolygons()) c.forEach((a, i) => { const b = c[(i + 1) % c.length], dy = Math.abs(b[1] - a[1]); if (dy > Math.abs(b[0] - a[0])) { K[0] += dy; if (dy < 2.2) K[1] += dy; } }); }
  const teile = R.teile.map((t) => ({ id: t.id, haus: !!t.haus, rand: t.haus ? 5 : t.rand || 0, dunkel: !!t.dunkel, auf: t.auf || null, wechsel: p.winter.schnee || mo ? t.wechsel || 0 : 0, kanten: (kanten[t.id] || [0])[0], kurz: (kanten[t.id] || [0, 0])[1], ecken: (kanten[t.id] || [0, 0, 0])[2], ...(mo ? { taschen: (kanten[t.id] || [0, 0, 0, 0])[3] } : {}), rau: !!t.rau, gruppe: t.gruppe, name: t.name, farbe: t.farbe, lage: t.lage, soll: t.stuecke, stuecke: t.stuecke ? stuecke3(t.ganz || t.m) : 0, kasten: kasten3(t.m), vol: vol3(t.m), flaeche: t.m.surfaceArea(), ...netz(t.m), ...(t.einsatz ? { einsatz: t.einsatz } : {}), roh: t })); if (mo) for (const t of teile) t.seite = seitenflaeche(t.positions, t.indices);
  const farben = [], fil = (id) => { let i = farben.findIndex((f) => f.id === id); if (i < 0) { const f = farbeVon(id); farben.push({ id, color: f.color, label: f.label, kind: f.kind }); i = farben.length - 1; } return i + 1; };
  // Je Platte eine Farbe. Teile mit Farbwechsel (Schnee, Fenster und Wände im Modellbau) bekommen eigene Platten: Dort wechseln alle in denselben Schichten auf dieselben Farben
  const nach = {}; for (const t of teile) { if (t.gruppe === 'platte' || t.auf) continue; const mit = teile.filter((q) => q.auf === t.id), k = [t, ...mit].map((q) => q.kasten); t.mit = [t.id, ...mit.map((q) => q.id)]; t.alles = [0, 1, 2, 3, 4, 5].map((i) => (i < 3 ? Math.min : Math.max)(...k.map((q) => q[i]))); (nach[[t.farbe, ...mit.map((q) => `${q.farbe}@${(q.wechsel || t.wechsel).toFixed(3)}`)].join('|')] ||= []).push(t); }
  const platten = [], hatHaus = (T) => (T.some((t) => t.haus) ? 1 : 0), hatDach = (T) => (T.some((t) => t.id === 'dach') ? 2 : T.some((t) => t.id.startsWith('dach')) ? 1 : 0), nr = {}; // nr: so viele Platten heißen schon so, die nächsten zählen weiter
  const lege = (T, name, art) => anordnen(T).forEach((pl, i, A) => platten.push({ name: A.length > 1 || nr[name] ? `${name} ${(nr[name] = (nr[name] || 0) + 1)}` : ((nr[name] = 1), name), art, items: pl.map((q) => { const b = q.t.alles; return { teile: q.t.mit, dreh: q.dreh, x: q.dreh ? (q.x0 + q.x1) / 2 + (b[1] + b[4]) / 2 : (q.x0 + q.x1) / 2 - (b[0] + b[3]) / 2, y: q.dreh ? (q.y0 + q.y1) / 2 - (b[0] + b[3]) / 2 : (q.y0 + q.y1) / 2 - (b[1] + b[4]) / 2, rect: [q.x0, q.y0, q.x1, q.y1] }; }) }));
  const sorten = (T) => { const da = SORTEN.filter(([, r]) => T.some((t) => r.test(t.einsatz ? t.einsatz.art : ''))).map(([n]) => n); if (T.some((t) => !t.einsatz)) da.push('Zubehör'); return da.length < 2 ? da[0] : `${da.slice(0, -1).join(', ')} und ${da[da.length - 1]}`; }; // „Fenster und Türen“
  for (const T of Object.values(nach).sort((a, b) => hatHaus(b) - hatHaus(a) || hatDach(b) - hatDach(a))) lege(T, hatHaus(T) ? 'Haus' : hatDach(T) ? (T.some((t) => t.id === 'dach') ? 'Dach' : 'Kleine Dächer') : sorten(T), hatHaus(T) ? 'haus' : hatDach(T) || !mo ? 'dach' : 'teile');
  // Grundplatte mittig; ist sie so groß, dass sie in die gesperrte Ecke vorn links ragt, rückt sie zur Seite. Im Modellbau gibt es sie nur auf Wunsch
  if (teile.some((t) => t.id === 'platte')) {
  const g = P.platte, bp = teile.find((t) => t.id === 'platte').kasten, gb = g.x1 - g.x0, gt = g.y1 - g.y0; let mx = BETT / 2, my = BETT / 2;
  if (mx - gb / 2 < ECKE[0] + 0.5 && my - gt / 2 < ECKE[1] + 0.5) { const nx = ECKE[0] + 0.5 + gb / 2, ny = ECKE[1] + 0.5 + gt / 2; if (nx + gb / 2 <= BETT - 4) mx = nx; else if (ny + gt / 2 <= BETT - 4) my = ny; }
  if (mx + gb / 2 > LINIE[0] && my - gt / 2 < LINIE[3]) my = Math.min(LINIE[3] + gt / 2, BETT - 4 - gt / 2);
  platten.push({ name: 'Grundplatte', art: 'platte', items: [{ teile: ['platte', 'garten'], dreh: false, x: mx - (bp[0] + bp[3]) / 2, y: my - (bp[1] + bp[4]) / 2, rect: [mx - gb / 2, my - gt / 2, mx + gb / 2, my + gt / 2] }] });
  }
  for (const pl of platten) pl.slots = [...new Set(pl.items.flatMap((it) => it.teile.map((id) => fil(teile.find((t) => t.id === id).farbe))))];
  return { p, P, G: R.G, teile, platten, filamente: farben, hinweise: R.hinweise.filter((h) => h.text), bauten: R.bauten, mo, roh: R };
}

/** Daten für die Vorschau: Leuchtbilder der Wände je Gebäude, Lampen vor den Fenstern, Teelichter. */
export function vorschau(M) {
  const { P, teile } = M, lampen = [], koerper = {}, kerzen = [];
  for (const { P: B, T, id, flaechen } of M.bauten) {
    if (M.mo) { // Modellbau: jede Farbzone des Hauses ist ein eigenes Teil, alle nutzen dieselben Wandbilder
      const bilder = flaechen.map(wandbild); for (const t of teile.filter((q) => q.id === id || (q.auf === id && q.gruppe === 'haus'))) { const pos = t.positions.slice(); for (let i = 2; i < pos.length; i += 3) pos[i] += B.boden; const q = teileNachWand({ positions: pos, indices: t.indices }, flaechen, bilder); koerper[t.id] = { positionsHaus: pos, waende: q.waende, rest: q.rest, matrix: T ? matrixVon(T) : null, farbig: true, ...(t.id === id ? { bilder } : { bildVon: id }) }; }
      for (const { w } of flaechen) { const n = w.oeffnungen.filter((o) => !['tuer', 'tor'].includes(o.a)).length; if (!n) continue; const q = punkt(T || OHNE, ort(w.r, w.len / 2, 7)); lampen.push({ x: q[0], y: q[1], z: 15 + ((T && T.z) || 0), i: Math.min(1, 0.16 * n) }); } continue;
    }
    const H = teile.find((t) => t.id === id), pos = H.positions.slice(); for (let i = 2; i < pos.length; i += 3) pos[i] += B.boden;
    const bilder = flaechen.map((f) => leuchtbild(B, f)), t = teileNachWand({ positions: pos, indices: H.indices }, flaechen, bilder);
    flaechen.forEach(({ w }, i) => { const b = bilder[i], n = Math.max(1, Math.round(w.len / 60)); if (!(b.mittel > 0)) return; for (let j = 0; j < n; j++) { const q = punkt(T || OHNE, ort(w.r, (w.len * (j + 0.5)) / n, 7)); lampen.push({ x: q[0], y: q[1], z: 15 + ((T && T.z) || 0), i: (b.mittel * 1.6) / n }); } });
    for (const q of B.teelichter) kerzen.push([...punkt(T || OHNE, q), ((T && T.z) || 0) + B.boden - D.teelichtTief, Math.min(1, Math.max(0.25, (B.lichtHoehe - 1) / 34))]); // zuletzt: so viel kleiner, dass sie unters Dach passt
    koerper[id] = { positionsHaus: pos, waende: t.waende, rest: t.rest, bilder, matrix: T ? matrixVon(T) : null };
  }
  lampen.sort((a, b) => b.i - a.i); lampen.length = Math.min(lampen.length, 8);
  const fronten = {}; for (const q of teile) if (q.roh.front) { const b = frontbild(P, q.roh), uv = new Float32Array((q.positions.length / 3) * 2); for (let i = 0; i < uv.length / 2; i++) { uv[i * 2] = ((q.positions[i * 3] - b.x0) * b.px) / b.w; uv[i * 2 + 1] = ((q.positions[i * 3 + 1] - b.y0) * b.px) / b.h; } fronten[q.id] = { bild: b, uv }; }
  // Eckpunkte für den Bildausschnitt: Platte, Mauerkronen, Firste und Baumspitzen
  const ohne = !teile.some((t) => t.id === 'platte'), unten = ohne ? Math.min(...[P, ...P.neben].map((B) => B.boden + ((B.T && B.T.z) || 0))) : P.grund - D.platte, g = P.platte, umriss = [[g.x0, g.y0], [g.x1, g.y0], [g.x1, g.y1], [g.x0, g.y1]].flatMap(([x, y]) => (ohne ? [[x, y, unten]] : [[x, y, unten], [x, y, gelaende(P, x, y)]]));
  for (const B of [P, ...P.neben]) {
    const T = B.T || OHNE, dazu = (x, y, z) => umriss.push([...punkt(T, [x, y]), z + (T.z || 0)]), d = B.dach; if (!d) { for (const A of B.carports) for (const [x, y] of [[A.x0, A.y0], [A.x1, A.y0], [A.x1, A.y1], [A.x0, A.y1]]) dazu(x, y, A.z + 3); continue; }
    if (B.echt) { for (const q of B.echt.teile) for (const f of q.flaechen) for (const p of f.P[0]) dazu(p[0], p[1], f.e[0] * p[0] + f.e[1] * p[1] + f.e[2]); if (B.kamin) dazu(B.kamin.x, B.kamin.y, B.kamin.hoch); continue; }
    const o = d.o + 1, ob = B.zT + (d.typ === 'platte' ? d.hoch + d.dick : 1); for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) dazu(x * (B.L / 2 + o), y * (B.B / 2 + o), ob);
    if (d.typ === 'kappe') { const l = d.ende.every((e) => e === 'walm') ? Math.max(0, d.fx) : d.a; for (const e of [-1, 1]) d.dreh % 2 ? dazu(0, e * l, B.zT + d.hf) : dazu(e * l, 0, B.zT + d.hf); } if (B.kamin) { const [x, y] = [[B.kamin.x, B.kamin.y], [-B.kamin.y, B.kamin.x], [-B.kamin.x, -B.kamin.y], [B.kamin.y, -B.kamin.x]][d.dreh % 4]; dazu(x, y, B.zT + B.kamin.hoch); }
  }
  for (const b of M.G.baeume) if (b.h) umriss.push([b.x, b.y, b.h + gelaende(P, b.x, b.y)]);
  const oben = Math.max(...teile.map((q) => { let z = -1e9; const L = q.lage; for (let i = 0; i < q.positions.length; i += 3) z = Math.max(z, L[2] * q.positions[i] + L[6] * q.positions[i + 1] + L[10] * q.positions[i + 2] + L[14]); return z; }));
  return { koerper, lampen, fronten, umriss, oben, unten, platte: P.platte, kerzen };
}

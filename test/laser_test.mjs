// Dachformen aus gemessenen Höhen: Abruf und Lage des Höhenrasters, dann die Erkennung selbst. Weil sich die Dienste der Länder im
// Test nicht abrufen lassen, bekommt jedes Haus der Testkachel ein anderes Dach als in den amtlichen Daten, daraus entstehen Punkte
// mit Messrauschen, Unschärfe am Rand, Schornstein und Baum, und das Programm muss das wahre Dach wiederfinden.
// Aufruf: node --import ./test/register.mjs test/laser_test.mjs [Häuser]
import { deflateSync } from 'node:zlib';
import { kachel } from './kachel.mjs';
import { hoehenraster, gebaeudeUmAdresse, ORT } from './dom_bauen.mjs';
import { hoehenUm, insMeternetz, utm, landVon } from '../js/adresse/dom.js';
import { ausrichten, nachmessen } from '../js/adresse/laserdach.js';
import { auswerten, echtDaten, hoeheAn, meterJeGrad } from '../js/adresse/hausform.js';
import { dachauswahl, andereDachform } from '../js/haus/dachwahl.js';
import { hoehe } from '../js/haus/dachflaechen.js';
import { drin, zumRand } from '../js/haus/vieleck.js';
import { zufall, DACHFORMEN } from '../js/params.js';

const mist = []; const check = (ok, was) => { console.log(`${ok ? 'ok ' : 'XX '} ${was}`); if (!ok) mist.push(was); };

// ------------------------------------------------------------------ Koordinaten und Abruf
const nah = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.02; check(nah(utm(54.07544, 12.0918, 33), [309739.074, 5995826.781]) && nah(utm(52.52, 13.405, 33), [391779.259, 5820072.159]) && nah(utm(51.2277, 6.7735, 32), [344541.73, 5677501.948]), 'UTM-Koordinaten auf 2 cm genau (Vergleich mit PROJ)');
const [kx, ky] = meterJeGrad(ORT[0]), { um } = insMeternetz(...ORT, 33, kx, ky), weit = [[40, -30], [-50, 45]].every(([x, y]) => nah(um(...utm(ORT[0] + y / ky, ORT[1] + x / kx, 33)), [x, y])); check(weit, 'Umrechnung ins Meternetz des Lageplans hin und zurück');
/** GeoTIFF mit Gleitkommazahlen, wahlweise mit Deflate gepackt. */
function tiff(R, [x0, y0, x1, y1], gepackt) {
  const w = x1 - x0, h = y1 - y0, F = new Float32Array(w * h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const a = x0 - R.x0 + i, b = R.y1 - y1 + j; F[j * w + i] = a >= 0 && b >= 0 && a < R.n && b < R.n ? R.Z[b * R.n + a] / 100 : -9999; } let D = Buffer.from(F.buffer); if (gepackt) D = deflateSync(D);
  const T = [[256, 4, [w]], [257, 4, [h]], [258, 3, [32]], [259, 3, [gepackt ? 8 : 1]], [262, 3, [1]], [273, 4, [0]], [277, 3, [1]], [278, 4, [h]], [279, 4, [D.length]], [339, 3, [3]], [33550, 12, [1, 1, 0]], [33922, 12, [0, 0, 0, x0, y1, 0]], [42113, 2, [...Buffer.from('-9999\0')]]], G = { 2: 1, 3: 2, 4: 4, 12: 8 }, kopf = 8 + 2 + 12 * T.length + 4, mehr = T.reduce((s, [, t, v]) => s + (G[t] * v.length > 4 ? G[t] * v.length : 0), 0), B = Buffer.alloc(kopf + mehr); T[5][2] = [B.length];
  B.write('II', 0); B.writeUInt16LE(42, 2); B.writeUInt32LE(8, 4); B.writeUInt16LE(T.length, 8); let o = kopf; const schreib = (t, v, p) => { if (t === 2) B.writeUInt8(v, p); else if (t === 3) B.writeUInt16LE(v, p); else if (t === 4) B.writeUInt32LE(v, p); else B.writeDoubleLE(v, p); };
  T.forEach(([tag, t, v], i) => { const e = 10 + 12 * i; B.writeUInt16LE(tag, e); B.writeUInt16LE(t, e + 2); B.writeUInt32LE(v.length, e + 4); let p = e + 8; if (G[t] * v.length > 4) { B.writeUInt32LE(o, p); p = o; o += G[t] * v.length; } v.forEach((x, k) => schreib(t, x, p + k * G[t])); }); const A = Buffer.concat([B, D]); return A.buffer.slice(A.byteOffset, A.byteOffset + A.length);
}
const R = hoehenraster('krueppel'), echterAbruf = globalThis.fetch, fragen = []; let antwort = null; globalThis.fetch = async (url) => { fragen.push(String(url)); return antwort(String(url)); };
const box1 = (u) => u.match(/BBOX=([\d.,-]+)/)[1].split(',').map(Number), box2 = (u) => { const [x, y] = ['x', 'y'].map((k) => u.match(new RegExp(`SUBSET=${k}\\((\\d+),(\\d+)\\)`)).slice(1).map(Number)); return [x[0], y[0], x[1], y[1]]; }, gut = (A) => ({ ok: true, arrayBuffer: async () => A });
for (const gepackt of [false, true]) { antwort = (u) => gut(tiff(R, box1(u), gepackt)); const H = await hoehenUm({ lat: ORT[0], lon: ORT[1], land: 'DE-MV' }, kx, ky), q = H && H.punkte.find(([x, y]) => Math.hypot(x, y) < 0.8), i = q ? [Math.floor(utm(ORT[0] + q[1] / ky, ORT[1] + q[0] / kx, 33)[0]) - R.x0, R.y1 - 1 - Math.floor(utm(ORT[0] + q[1] / ky, ORT[1] + q[0] / kx, 33)[1])] : [0, 0]; check(H && H.punkte.length === 104 * 104 && Math.abs(q[2] - R.Z[i[1] * R.n + i[0]] / 100) < 0.006 && /mv_dom1.*EPSG:25833.*WIDTH=104&HEIGHT=104&FORMAT=GTiff/.test(fragen[fragen.length - 1]) && /M-V/.test(H.nachweis), `Höhen für Mecklenburg-Vorpommern gelesen${gepackt ? ', auch gepackt' : ''}: ${H && H.punkte.length} Punkte`); }
fragen.length = 0; antwort = (u) => (/VERSION=2/.test(u) ? { ok: false } : gut(tiff(R, box1(u), false))); check((await hoehenUm({ lat: ORT[0], lon: ORT[1], land: 'DE-BB' }, kx, ky)) && fragen.length === 2, 'Brandenburg: Klappt die erste Schreibweise nicht, kommt die zweite');
fragen.length = 0; antwort = () => ({ ok: true, arrayBuffer: async () => new TextEncoder().encode('<ServiceException>kaputt</ServiceException>').buffer }); check((await hoehenUm({ lat: 51.2277, lon: 6.7735, land: 'DE-NW' }, ...meterJeGrad(51.2277))) === null && box2(fragen[0])[2] - box2(fragen[0])[0] === 104 && Math.abs(box2(fragen[0])[0] + 52 - 344541) < 2, 'Nordrhein-Westfalen: Zone 32, unbrauchbare Antwort zählt wie keine');
antwort = async () => { throw new TypeError('Failed to fetch'); }; fragen.length = 0; check((await hoehenUm({ lat: ORT[0], lon: ORT[1], land: 'DE-MV' }, kx, ky)) === null && (await hoehenUm({ lat: 50, lon: 9, land: 'DE-HE' }, kx, ky)) === null && fragen.length === 1, 'Dienst nicht erreichbar oder Land ohne Dienst: kein Fehler, keine Messwerte'); globalThis.fetch = echterAbruf;
check(landVon({ state: 'Mecklenburg-Vorpommern' }) === 'DE-MV' && landVon({ 'ISO3166-2-lvl4': 'DE-NW', state: 'x' }) === 'DE-NW' && landVon({ city: 'Berlin' }) === 'DE-BE' && landVon({ state: 'Hessen' }) === '', 'Bundesland aus der Adresse');

// ------------------------------------------------------------------ Lage
{ const G = gebaeudeUmAdresse().filter((g) => g.F.some((f) => f[0].some(([x, y]) => Math.hypot(x, y) < 50))), P = (dx, dy) => R.Z.map((z, q) => { const [x, y] = um(R.x0 + (q % R.n) + 0.5, R.y1 - Math.floor(q / R.n) - 0.5); return [x + dx, y + dy, z / 100]; }), rest = [[0, 0], [0.5, 0.5], [-0.5, 0.5], [0, -0.5], [-1, -1]].map(([dx, dy]) => { const A = P(dx, dy), B = ausrichten(G, A); return Math.hypot(B[0][0] - A[0][0] + dx, B[0][1] - A[0][1] + dy); }); check(rest.every((v) => v < 0.27), `verschobenes Raster zurechtgerückt, höchstens ${Math.max(...rest).toFixed(2)} m Rest`); }

// ------------------------------------------------------------------ Erkennung
/** Punkte im Abstand von 1 m über dem Netz echt, dessen Mitte bei mitte liegt (Lage um t gedreht). */
function punkte(echt, t, mitte, r, { rausch = 0.12, unscharf = 0.4, baum = false } = {}) {
  const F = echt.F.map((f) => ({ e: f.e, R: f.R.map((q) => q.map((v) => echt.V[v])) })), c = Math.cos(t), s = Math.sin(t), L = Math.max(...echt.V.flat().map(Math.abs)) + 7, P = [], kx1 = (r() - 0.5) * 3, ky1 = (r() - 0.5) * 3, bx = Math.max(...echt.V.map((p) => p[0])), ox = r(), oy = r();
  const hoch = (x, y) => { let z = -1; for (const f of F) if (drin([x, y], f.R)) z = Math.max(z, hoehe(f.e, [x, y])); if (z < 0) { let d = 0.45, b = null; for (const f of F) { const q = zumRand([x, y], f.R); if (q < d) { d = q; b = f; } } if (b) z = hoehe(b.e, [x, y]); } return Math.max(0, z); };
  for (let i = -Math.ceil(1.5 * L); i < 1.5 * L; i++) for (let j = -Math.ceil(1.5 * L); j < 1.5 * L; j++) { const wx = i + ox, wy = j + oy, x = wx * c + wy * s, y = -wx * s + wy * c; if (Math.abs(x) > L || Math.abs(y) > L) continue; let z = 0; for (let q = 0; q < 5; q++) z += hoch(x + (r() - 0.5) * 2 * unscharf, y + (r() - 0.5) * 2 * unscharf) / 5; if (z > 3 && Math.abs(x - kx1) < 0.5 && Math.abs(y - ky1) < 0.5) z += 1.2; if (baum && Math.hypot(x - bx, y) < 2.5) z = Math.max(z, 6 + 3 * r()); P.push([wx + mitte[0], wy + mitte[1], z + 11.7 + (r() + r() + r() - 1.5) * 2 * rausch]); }
  return P;
}
const { S, E } = kachel(), H = E.filter((q) => q.art === 'haus' && Math.max(q.A.l, q.A.b) < 24 && q.A.l * q.A.b > 45), anzahl = +(process.argv[2] || 220), T = { richtig: 0, falsch: 0, gefunden: 0, schlechter: 0, form: 0, formen: 0, bestaetigt: 0, irrig: 0 }, zeiten = [];
for (let nr = 1; nr <= anzahl; nr++) {
  const r = zufall(nr * 31 + 11), h = H[nr % H.length], g = S.G[h.i], A = auswerten(g), amt = echtDaten(g, A.t, 0, []); if (!amt) continue; const haus = { l: amt.l, b: amt.b, echt: amt.echt }, form = r() < 0.3 ? null : Object.keys(DACHFORMEN)[Math.floor(r() * 7)], wahr = form ? andereDachform(haus, '0_0', form) : haus; if (!wahr) continue;
  const P = punkte(wahr.echt, A.t, amt.mitte, r, { baum: r() < 0.25 }), t0 = performance.now(), M = nachmessen(g, P, []); zeiten.push(performance.now() - t0); const c = Math.cos(A.t), s = Math.sin(A.t), abw = (F) => { let n = 0, d = 0; for (let x = -amt.l / 2 + 0.3; x < amt.l / 2; x += 0.6) for (let y = -amt.b / 2 + 0.3; y < amt.b / 2; y += 0.6) { const f = wahr.echt.F.find((q) => drin([x, y], q.R.map((R1) => R1.map((v) => wahr.echt.V[v])))); if (!f) continue; const z = hoeheAn(F, amt.mitte[0] + x * c - y * s, amt.mitte[1] + x * s + y * c); if (!z) continue; n++; d += Math.min(3, Math.abs(z - hoehe(f.e, [x, y]))); } return n ? d / n : 9; };
  const vor = abw(g.F), nach = M && M.F ? abw(M.F) : vor; if (vor < 0.12) { T.richtig++; if (nach > vor + 0.12) { T.schlechter++; console.log(`    Haus ${nr} (Gebäude ${h.i}): amtliches Dach stimmte, danach ${nach.toFixed(2)} m daneben`); } } else { T.falsch++; if (nach < 0.25 || nach < 0.35 * vor) T.gefunden++; }
  if (vor < 0.12 && M && (M.urteil === 'stimmt' || (M.F && nach < vor))) T.bestaetigt++; // oder nur ein kleiner Krüppelwalm kam dazu
  if (M && M.urteil === 'stimmt') { if (vor > 0.35) { T.irrig++; console.log(`    Haus ${nr} (Gebäude ${h.i}): amtliches Dach ${vor.toFixed(2)} m daneben, trotzdem bestätigt`); } }
  if (form && M && M.F) { const E2 = echtDaten({ ...g, F: M.F }, A.t, 0, []); T.formen++; const k = E2 && dachauswahl({ l: E2.l, b: E2.b, echt: E2.echt })[0]; if (k && (k.form === form || (form === 'walm' && k.form === 'zelt') || (form === 'zelt' && k.form === 'walm'))) T.form++; }
}
zeiten.sort((a, b) => a - b); check(T.gefunden >= 0.88 * T.falsch, `falsches amtliches Dach: ${T.gefunden} von ${T.falsch} Mal das wahre gefunden`); check(T.schlechter <= Math.ceil(0.03 * T.richtig), `richtiges amtliches Dach: ${T.richtig - T.schlechter} von ${T.richtig} Mal in Ruhe gelassen`);
check(T.bestaetigt >= 0.9 * T.richtig && T.irrig <= 0.02 * T.falsch, `richtige Dächer bestätigt: ${T.bestaetigt} von ${T.richtig}, falsche irrtümlich: ${T.irrig} von ${T.falsch}`);
check(T.form >= 0.66 * T.formen, `auch der Name der Dachform stimmt bei ${T.form} von ${T.formen} (kleine Krüppelwalme und Mansarddächer sieht ein Raster von 1 m nicht immer)`); check(zeiten[zeiten.length - 1] < 2500, `Rechenzeit in der Mitte ${zeiten[zeiten.length >> 1].toFixed(0)} ms, höchstens ${zeiten[zeiten.length - 1].toFixed(0)} ms`);
console.log(mist.length ? `${mist.length} Punkte offen` : 'alles in Ordnung'); process.exitCode = mist.length ? 1 : 0;

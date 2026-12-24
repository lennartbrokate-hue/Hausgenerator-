// Häuser mit Querflügeln: Dachflächen wie in den amtlichen Daten, aber frei erfunden. Giebel und Walme mit verschiedenen Höhen und
// Neigungen treffen sich, Wände springen zurück, Ecken sind abgeschnitten, davor liegen flache Vorbauten. Geprüft wird, ob
// das Netz den Dachflächen folgt, ob jede Wand bis unter ihr Dach reicht, und alles aus pruefung.mjs.
// Aufruf: node --import ./test/register.mjs test/quer_test.mjs [Anzahl] [Startzahl] [nur dieses]
import { pruefe } from './pruefung.mjs';
import { poly2, union2, inter2, diff2, offset2, istLeer, freeAll } from '../js/lib/geo.js';
import { bauplan } from '../js/haus/plan.js';
import { hoehe } from '../js/haus/dachflaechen.js';
import { drin } from '../js/haus/vieleck.js';
import { echtDaten } from '../js/adresse/hausform.js';
import { normalize, zufall, DEFAULTS } from '../js/params.js';

const G = 60, inhalt = (P) => { let s = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
/** Halbebene a·x + b·y + c ≥ 0 als großes Vieleck; null, wenn sie leer ist. */
function halb(a, b, c) {
  const l = Math.hypot(a, b); if (l < 1e-9) return c >= 0 ? poly2([[[-G, -G], [G, -G], [G, G], [-G, G]]]) : null;
  const n = [a / l, b / l], p = [(-n[0] * c) / l, (-n[1] * c) / l], u = [n[1], -n[0]], q = (s, t) => [p[0] + u[0] * s * G + n[0] * t * G, p[1] + u[1] * s * G + n[1] * t * G]; return poly2([[q(-2, 0), q(-2, 4), q(2, 4), q(2, 0)].reverse()]);
}
/**
 * Dachflächen aus Flügeln [{ P: Grundriss, E: [[a, b, c], …] }]: Ein Flügel ist so hoch wie die niedrigste seiner Ebenen, das Haus
 * so hoch wie der höchste Flügel. Ergebnis wie ein Gebäude aus den amtlichen Daten (Meter).
 */
export function dach(fluegel) {
  const F = [], rund = (v) => Math.round(v * 1000) / 1000, links = (P) => (inhalt(P) > 0 ? P : P.slice().reverse());
  fluegel.forEach((f, i) => f.E.forEach((p, ip) => {
    let R = poly2([links(f.P)]); f.E.forEach((q, iq) => { if (iq === ip || istLeer(R)) return; const h = halb(q[0] - p[0], q[1] - p[1], q[2] - p[2]); R = h ? inter2(R, h) : null; });
    fluegel.forEach((g, j) => { if (j === i || istLeer(R)) return; const H = g.E.map((q) => halb(p[0] - q[0], p[1] - q[1], p[2] - q[2] + (i < j ? 0 : -1e-7))).filter(Boolean), Q = poly2([links(g.P)]); R = diff2(R, H.length ? diff2(Q, union2(H)) : Q); });
    if (istLeer(R)) return; R = offset2(offset2(R, -0.004), 0.004);
    for (const T of R.decompose()) if (T.area() > 0.02) F.push(T.toPolygons().sort((a, b) => Math.abs(inhalt(b)) - Math.abs(inhalt(a))).map((r) => r.map(([x, y]) => [rund(x), rund(y)]).map(([x, y]) => [x, y, p[0] * x + p[1] * y + p[2]])));
  }));
  return { F, base: 0 };
}
/** Satteldach über einem Rechteck; quer: First längs y; walm: [Anfang, Ende] mit der Traufhöhe der Walmfläche oder null für einen Giebel. */
function sattel([x0, y0, x1, y1], quer, t, first, walm, tw = t) {
  const E = quer ? [[-t, 0, first + (t * (x0 + x1)) / 2], [t, 0, first - (t * (x0 + x1)) / 2]] : [[0, -t, first + (t * (y0 + y1)) / 2], [0, t, first - (t * (y0 + y1)) / 2]];
  if (walm[0] != null) E.push(quer ? [0, tw, walm[0] - tw * y0] : [tw, 0, walm[0] - tw * x0]); if (walm[1] != null) E.push(quer ? [0, -tw, walm[1] + tw * y1] : [-tw, 0, walm[1] + tw * x1]); return E;
}
/** Beliebiges Haus aus zwei gekreuzten Flügeln, oft mit Vorbau. */
export function querhaus(nr) {
  const r = zufall(nr * 17 + 3), z = (a, b) => a + (b - a) * r(), ja = (w) => r() < w, eck = ([x0, y0, x1, y1]) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  if (nr % 2) { // Vordergiebel mit Krüppelwalm oder Walm, eine Seite tief heruntergezogen und zurückgesetzt, dahinter ein Querflügel
    const t = 1.05, v = -6, yr = z(-5.8, -2), xr = z(0.8, 3), xR = z(4, 6), xL = z(-4.2, -2.6), xl = z(-5.2, -2.6), first = z(8, 9.4), hz = z(5.8, 7.4), yv = z(-2.5, 1), yh = z(4, 6.5), f2 = z(7.6, 9.2);
    return dach([{ P: [[xL, v], [xr, v], [xr, yr], [xR, yr], [xR, 4], [xL, 4]], E: [[-t, 0, first], [t, 0, first], [0, t, hz - t * v]] }, { P: eck([xl, yv, xR - 0.6, yh]), E: [...sattel([xl, yv, xR - 0.6, yh], false, t, f2, [4.3, 5.4])] },
      { P: [[xL - 1.2, v - 1.6], [xL + 2.2, v - 1.6], [xL + 2.9, v - 0.9], [xr - 0.7, v - 0.9], [xr, v - 0.2], [xr, v + 0.6], [xL - 1.2, v + 1.5]], E: [[0, 0, 3.0]] }]);
  }
  const t1 = Math.tan((z(24, 54) * Math.PI) / 180), t2 = ja(0.5) ? t1 : Math.tan((z(24, 54) * Math.PI) / 180), a = z(4, 7), b = z(3.4, 5), tr = z(3.2, 5.6), f1 = tr + b * t1, H = [-a, -b, a, b], wb = z(1.6, Math.min(3.6, a - 0.8)), wx = z(-a + wb + 0.2, a - wb - 0.2), vor = ja(0.25) ? 0 : z(0.4, 3), hin = ja(0.6) ? z(-b + 1, b * 0.6) : b + z(0, 2.5), tq = tr + z(-1.2, 2.2), f2 = tq + wb * t2, W = [wx - wb, -b - vor, wx + wb, hin];
  const L = [{ P: eck(H), E: sattel(H, false, t1, f1, [ja(0.4) ? tr + z(0, 1.5) : null, ja(0.4) ? tr + z(0, 1.5) : null]) }, { P: eck(W), E: sattel(W, true, t2, f2, [ja(0.35) ? tq + z(0, 1.4) : null, null]) }];
  if (ja(0.3)) { const s = ja(0.5) ? 1 : -1, x = s > 0 ? W[2] : W[0], w = z(1.2, 2.4), y = -b - Math.min(vor, 1.6); if (vor > 0.8) L.push({ P: eck([Math.min(x, x + s * w), y, Math.max(x, x + s * w), -b + 0.4]), E: [[0, 0, 2.9]] }); }
  if (ja(0.25)) { const e = z(0.5, 1.2); L[0].P = [[-a, -b], [a, -b], [a, b - e], [a - e, b], [-a, b]]; } return dach(L);
}
/** Angaben für das Modell. */
export function querangaben(g, mehr = {}) {
  const E = echtDaten(g, 0, 0); return E && normalize({ ...DEFAULTS, groesse: 120, haus: { ...DEFAULTS.haus, l: E.l, b: E.b, g: 2, gh: 2.6, sh: 0.3, ks: 0, echt: E.echt }, dach: { form: 'sattel', neigung: 45, dreh: 1, ueber: 0.4, deckung: 'pfannen' }, fassade: { unten: 'klinker', oben: 'klinker', fenster: 'kreuz' }, seiten: { v: { auto: true, n: 3, tuer: 0.45 }, r: { auto: true, n: 3 }, h: { auto: true, n: 3 }, l: { auto: true, n: 4 } }, ...mehr });
}
/** Anteil der Fläche, auf der das Netz mehr als 0,4 m neben den Dachflächen liegt. */
export function daneben(g) {
  const E = echtDaten(g, 0, 0); if (!E) return 1; const [mx, my] = E.mitte, { V, F } = E.echt, neu = F.map((f) => ({ P: f.R.map((R) => R.map((j) => V[j])), e: f.e })), roh = g.F.map((f) => {
    const n = [0, 0, 0], m = [0, 0, 0], R = f[0]; R.forEach((a, i) => { const b = R[(i + 1) % R.length]; n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]); for (let k = 0; k < 3; k++) m[k] += a[k] / R.length; });
    const e = [-n[0] / n[2], -n[1] / n[2]]; return { P: f.map((Q) => Q.map(([x, y]) => [x - mx, y - my])), e: [...e, m[2] - e[0] * (m[0] - mx) - e[1] * (m[1] - my)] };
  });
  const oben = (L, p) => L.reduce((h, f) => (drin(p, f.P) ? Math.max(h, hoehe(f.e, p)) : h), -1); let n = 0, weit = 0; for (let x = -E.l / 2 + 0.1; x < E.l / 2; x += 0.2) for (let y = -E.b / 2 + 0.1; y < E.b / 2; y += 0.2) { const a = oben(roh, [x, y]), b = oben(neu, [x, y]); if (a < 0 && b < 0) continue; n++; if (Math.abs(a - b) > 0.4) weit++; } return weit / n;
}
/** Wände, die weit unter ihrem Dach enden: Dort füllte das Dach die Lücke in seiner Farbe aus. */
export function zuTief(P) { const L = []; for (const T of P.echt.teile) if (T.typ === 'kappe') for (const e of T.rand) if (e.art !== 'wand' && Math.max(e.za, e.zb) - Math.max(e.oa, e.ob) > 1.2 * P.k + 3) L.push(`${e.art} ${(e.len / P.k).toFixed(1)} m lang, ${((Math.max(e.za, e.zb) - Math.max(e.oa, e.ob)) / P.k).toFixed(1)} m zu tief`); return L; }

if (process.argv[1].endsWith('quer_test.mjs')) {
  const n = +(process.argv[2] || 60), start = +(process.argv[3] || 1), nur = process.argv[4] ? +process.argv[4] : null, zeiten = [], ab = []; let schlecht = 0, stufen = 0;
  for (let nr = nur ?? start; nr < (nur == null ? start + n : nur + 1); nr++) {
    try {
      const g = querhaus(nr), p = querangaben(g, nr % 3 ? {} : { winter: { schnee: true, fenster: true, kette: true } }), F = []; if (!p) throw new Error('kein Netz'); const d = daneben(g); ab.push(d); if (d > 0.08) F.push(`Netz auf ${(100 * d).toFixed(0)} % der Fläche daneben`);
      const P = bauplan(p); F.push(...zuTief(P)); stufen += P.echt.teile.reduce((s, T) => s + (T.innen || []).length, 0); const q = pruefe(p, { dateien: nr % 10 === 0 }); zeiten.push(q.ms); F.push(...q.F); if (F.length) { schlecht++; console.log(`Haus ${nr}: ${F.join(' | ')}`); }
    } catch (e) { schlecht++; console.log(`Haus ${nr}: ${e.stack.split('\n').slice(0, 4).join(' ')}`); } freeAll();
  }
  const m = nur == null ? n : 1; ab.sort((a, b) => a - b); console.log(`${m - schlecht} von ${m} Häusern ohne Fehler, ${stufen} Wände auf Stufen im Dach, Netz höchstens auf ${(100 * ab[ab.length - 1]).toFixed(1)} % der Fläche daneben, Zeit je Haus im Mittel ${(zeiten.reduce((a, b) => a + b, 0) / zeiten.length / 1000).toFixed(1)} s`); process.exitCode = schlecht ? 1 : 0;
}

// dachwahl.js – Dachform und Höhe eines Hauses aus der Adresssuche ändern, Teil für Teil und auf seinem echten Grundriss.
//
// haus.echt ist das Dach, das gebaut wird. Hat jemand etwas geändert, liegt in haus.basis das Dach, wie es aus der Suche kam
// (V, F und nb wie in echt). In haus.formen steht je Dachkörper, was anders sein soll: { '0_1': { form, neigung, dreh,
// traufe } }. Der Schlüssel ist die Nummer des Dachteils und des Körpers darin, wie sie dacherkennung.js zählt. haus.ur sind
// Geschosse, Geschosshöhe und Sockel { g, gh, sh }, die zu haus.basis gehören: Weichen g, gh und sh davon ab, steigt oder sinkt
// das Dach mit (hebung).
import { hoehe } from './dachflaechen.js';
import { inhalt, kastenVon } from './vieleck.js';
import { NEIGUNG_ECHT } from '../params.js';
import { andereForm, dachflaechen, dachhoehe, dachhub, ebenenVon, koerperhoehe, seitenVon, wandlinien } from './dachkoerper.js';
import { dachkoerperVon, nebenan, fluegel } from './dacherkennung.js';
import { dachnetz } from '../adresse/dachnetz.js';

const r3 = (v) => Math.round(v * 1e3) / 1e3, r5 = (v) => Math.round(v * 1e5) / 1e5, GUT = 0.85; // ab diesem Anteil beschreiben die Körper ein Dachteil gut genug, um es aus ihnen neu zu bauen
const gegenueber = { v: 'h', h: 'v', l: 'r', r: 'l' };

const TIEF = 1.9; // tiefer als so (m über dem Boden) sinkt kein Dach
const oberster = (h) => h.sh + h.g * h.gh; // Fußboden über dem obersten Vollgeschoss
/**
 * So weit steigt jedes Dachteil, wenn Geschosse, Geschosshöhe oder Sockel anders sind als in den Daten; negativ: Es sinkt. Teile,
 * die so hoch sind wie das Haupthaus, bekommen jedes Geschoss dazu, ein niedriger Anbau nur seinen Anteil an Sockel und
 * Geschosshöhe. N, D: Netz und Dachteile aus der Suche. Ergebnis: { s: je Dachteil, knapp: Das Hauptdach konnte nicht so weit sinken }.
 */
function hebung(N, D, haus) {
  const { ur } = haus; if (!ur || !D.length) return { s: D.map(() => 0), knapp: false }; let knapp = false;
  const Z = D.map((d) => { const z = d.T.flatMap((t) => N.F[t].R.flat().map((v) => hoehe(N.F[t].e, N.V[v]))), tief = Math.min(...z); return { tief, hoch: Math.max(...z), kante: d.K[0] && d.guete > 0.6 ? d.K[0].traufe : tief }; }), m = Z[0].kante, S = oberster(haus) - oberster(ur);
  return { s: Z.map((z, i) => {
    const t = (z.kante - m + ur.g * ur.gh + (haus.ks || 0)) / ur.gh, voll = !i || t > ur.g - 0.35, n = Math.min(ur.g, Math.max(0.6, t)); let s = voll ? S : haus.sh - ur.sh + Math.min(n, haus.g) * haus.gh - n * ur.gh; // t: So viele Geschosse hoch sind seine Wände
    if (!voll && z.hoch < m + 0.1) s = Math.min(s, m + S - 0.15 - z.hoch); // lag ganz unter der Dachkante des Haupthauses und bleibt es
    const grenze = Math.min(0, TIEF - z.tief); if (s < grenze - 1e-6) { if (!i) knapp = true; s = grenze; } return r3(s);
  }), knapp };
}
/** Konnte das Dach nicht so weit sinken, wie die Geschosse es verlangen? Dann reicht es an einer Stelle schon fast bis zum Boden. */
export function zuTief(haus) { if (!haus.ur || !haus.basis) return false; return hebung(haus.basis, dachkoerperVon(haus.basis, haus.basis.nb || []), haus).knapp; }

/** Die Dachkörper eines Hauses mit allen Änderungen: Dachteile wie in dachkoerperVon. */
export function dachteileVon(haus) {
  const N0 = haus.basis || haus.echt, nb = N0.nb || [], D = dachkoerperVon(N0, nb), formen = haus.formen || {}, { s } = hebung(N0, D, haus), anders = s.some((v) => v !== 0), teil = []; D.forEach((d, i) => { for (const t of d.T) teil[t] = i; });
  const N = anders ? { ...N0, F: N0.F.map((f, t) => ({ R: f.R, e: [f.e[0], f.e[1], r3(f.e[2] + (s[teil[t]] || 0))] })) } : N0;
  if (anders) D.forEach((d, i) => { d.hoch += s[i]; d.tief += s[i]; for (const k of d.K) { k.traufe += s[i]; if (k.E) k.E = k.E.map(([a, b, c]) => [a, b, c + s[i]]); } });
  D.forEach((d, i) => d.K.forEach((k, j) => { k.key = `${i}_${j}`; const f = formen[k.key]; if (f) { Object.assign(k, f, { E: undefined, enden: undefined, neu: true, L: wandlinien(d.ringe, k.r) }); d.neu = true; } }));
  for (const d of D) if (d.K[0] && d.K[0].neu) angleichen(d);
  if (anders || D.some((d) => d.neu)) for (const d of D) for (const k of d.K) k.zu = nebenan(N, D, d, k.r, Object.fromEntries(Object.entries(k.zu).filter(([, v]) => v === 'wand')), nb);
  return { N, D };
}

/** Das Hauptdach d.K[0] hat eine neue Form: Flügel ohne eigenen Körper bekommen dieselbe, ein Pultdach reicht über das ganze Teil. */
function angleichen(d) {
  const H = d.K[0]; if (H.form === 'flach') return; if (H.form === 'pult') { if (d.K.length < 2) { H.r = kastenVon(d.ringe); H.L = wandlinien(d.ringe, H.r); } return; }
  for (const { r, hin, breit } of fluegel(d)) { // gleiche Neigung und Traufe, aber nie höher als das Hauptdach
    const dreh = hin === 'v' || hin === 'h' ? 1 : 0, k = { r, art: 'quer', hin, form: H.form === 'zelt' ? 'walm' : H.form, neigung: H.neigung, traufe: H.traufe, dreh, zu: { [gegenueber[hin]]: 'wand' }, neu: true, still: true, L: wandlinien(d.ringe, r) }, hub = dachhub(H); if (dachhub(k) > hub && breit > 0) k.neigung = (Math.atan((Math.tan((H.neigung * Math.PI) / 180) * hub) / dachhub(k)) * 180) / Math.PI; d.K.push(k);
  }
}

/**
 * Liegt der First eines Anbaus höher als die Traufe des Dachs, an das er stößt, läuft er in dieses hinein und hört nicht an
 * einer Wand auf. Dann gehört er auch dort zu den Körpern.
 */
function hineinlaufen(D) {
  const dazu = D.map(() => []); D.forEach((d, i) => { for (const k of d.K) {
    if (!k.neu || !['sattel', 'krueppel', 'walm', 'mansard'].includes(k.form)) continue; const { enden } = seitenVon(k), E = ebenenVon(k); for (const s of enden) {
      if (typeof k.zu[s] !== 'number') continue; const [x0, y0, x1, y1] = k.r, w = 0.3, p = s === 'v' ? [(x0 + x1) / 2, y0 - w] : s === 'h' ? [(x0 + x1) / 2, y1 + w] : s === 'r' ? [x1 + w, (y0 + y1) / 2] : [x0 - w, (y0 + y1) / 2], A = D.findIndex((q, j) => j !== i && q.K.length && q.guete >= GUT && innen(p, q)); if (A < 0) continue;
      const first = koerperhoehe(E, [p[0], p[1]]), dort = dachhoehe(D[A].K, p); if (first < dort + 0.3 || k.traufe > dort - 0.1) continue; const m = D[A].K[0].r, c = [(m[0] + m[2]) / 2, (m[1] + m[3]) / 2], G = k.r.slice(); if (s === 'v') G[1] = Math.min(G[1], c[1]); if (s === 'h') G[3] = Math.max(G[3], c[1]); if (s === 'r') G[2] = Math.max(G[2], c[0]); if (s === 'l') G[0] = Math.min(G[0], c[0]);
      dazu[A].push({ ...k, E: ebenenVon({ ...k, zu: { ...k.zu, [s]: 'wand' } }), D: G }); k.zu = { ...k.zu, [s]: 'wand' };
    }
  } }); return dazu;
}
const innen = (p, d) => { const [x0, y0, x1, y1] = kastenVon(d.ringe); if (p[0] < x0 || p[0] > x1 || p[1] < y0 || p[1] > y1) return false; let c = false; for (const R of d.ringe) for (let i = 0, j = R.length - 1; i < R.length; j = i++) { const a = R[i], b = R[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) c = !c; } return c; };

/** Über Vorsprüngen reicht ein neues Dach höchstens 0,9 m unter seine Traufe, sonst entstünden dort Dächer kurz über dem Boden. */
const tiefstens = (d) => Math.min(d.tief, Math.max(1.9, Math.min(...d.K.filter((k) => k.neu).map((k) => k.traufe), d.K[0].traufe) - 0.9));

/** Netz aus den Dachteilen: geänderte aus ihren Körpern, die übrigen unverändert. null, wenn daraus kein brauchbares Dach wird. */
export function netzVon({ N, D }) {
  const bau = (mit) => {
    const dazu = mit ? hineinlaufen(D) : D.map(() => []), F = D.flatMap((d, i) => (d.K.length && (d.neu || dazu[i].length) ? dachflaechen(d.ringe, [...d.K, ...dazu[i]], tiefstens(d)).map((f) => f.P.map((R) => R.map((p) => [p[0], p[1], hoehe(f.e, p)]))) : d.T.map((t) => N.F[t].R.map((R) => R.map((v) => [...N.V[v], hoehe(N.F[t].e, N.V[v])]))))), M = dachnetz(F); if (!M || M.F.length > 90 || M.V.length > 300) return null;
    const A = M.F.reduce((s, f) => s + f.R.reduce((q, R) => q + inhalt(R.map((v) => M.V[v])), 0), 0), B = D.reduce((s, d) => s + d.flaeche, 0); return Math.abs(A - B) < 0.05 * B && M.F.every((f) => f.R[0].every((v) => hoehe(f.e, M.V[v]) > 1.2)) ? M : null;
  }; const zu = D.map((d) => d.K.map((k) => k.zu)), M = bau(true); if (M) return M; D.forEach((d, i) => d.K.forEach((k, j) => { k.zu = zu[i][j]; })); return bau(false);
}

/** Haus mit den Dachformen formen und seinen Höhen (siehe oben); null, wenn das nicht geht. Ohne Änderungen kommt das Dach aus der Suche zurück. */
export function mitFormen(haus, formen) {
  const { V, F, nb, laser } = haus.basis || haus.echt, basis = { V, F, ...(nb ? { nb } : {}), ...(laser ? { laser } : {}) }, { hang } = haus.echt, rest = { ...haus }, mass = (P) => { const [x0, y0, x1, y1] = kastenVon([P]); return [x1 - x0, y1 - y0, (x0 + x1) / 2, (y0 + y1) / 2]; }; delete rest.basis; delete rest.formen;
  const fertig = (V1, F1, nb1, mehr) => { const [l, b] = mass(V1), [l0, b0] = mass(haus.echt.V), r2 = (v) => Math.round(v * 100) / 100; return { ...rest, l: r2((haus.l * l) / l0), b: r2((haus.b * b) / b0), ...mehr, echt: { V: V1, F: F1, ...(nb1 ? { nb: nb1 } : {}), ...(hang ? { hang } : {}) } }; };
  if (!formen || !Object.keys(formen).length) { if (haus.ur) return fertig(V, dachteileVon({ ...haus, basis, formen: null }).N.F, nb, { basis }); const h = fertig(V, F, nb, {}); if (laser) h.echt.laser = laser; return h; } const M = netzVon(dachteileVon({ ...haus, basis, formen })); if (!M) return null; const [, , cx, cy] = mass(M.V); // Mitte bleibt bei 0
  return fertig(M.V.map(([x, y]) => [r3(x - cx), r3(y - cy)]), M.F.map((f) => ({ R: f.R, e: [r5(f.e[0]), r5(f.e[1]), r3(f.e[2] + f.e[0] * cx + f.e[1] * cy)] })), nb && nb.map(([a, b, c, d, h0, h1]) => [r3(a - cx), r3(b - cy), r3(c - cx), r3(d - cy), h0, h1]), { basis, formen });
}

const breite = (k) => Math.min(k.r[2] - k.r[0], k.r[3] - k.r[1]);
/**
 * Dachkörper, deren Form sich wählen lässt: [{ key, name, form, neigung, dreh, traufe, neu, alt, guete, S }]. alt: Form in den Daten
 * aus der Suche. guete: wie gut die Körper dort das Dach treffen. S: was von oben zu diesem Körper gehört, [[Ring, Loch, …], …].
 */
export function dachauswahl(haus) {
  const { D } = dachteileVon(haus), alt = haus.formen ? new Map(dachteileVon({ echt: haus.basis }).D.flatMap((d) => d.K.map((k) => [k.key, k.form]))) : null, out = [];
  D.forEach((d, i) => {
    const L = d.K.map((k, j) => (!k.still && ((!i && !j) || (breite(k) >= 1.8 && d.flaeche >= 4 && (!j || d.guete >= GUT))) ? { key: k.key, name: k.name, form: k.form, neigung: k.neigung, dreh: k.dreh || 0, traufe: k.traufe, neu: !!k.neu, quer: k.art === 'quer', alt: alt ? alt.get(k.key) || k.form : k.form, guete: d.guete, S: [] } : null)); if (!L[0]) return;
    for (const f of dachflaechen(d.ringe, d.K, tiefstens(d))) (L[f.k] || L[0]).S.push(f.P); out.push(...L.filter((k) => k && (k.S.length || k.neu))); // geändert und ganz unter einem anderen Dach verschwunden: bleibt wählbar, sonst käme man nicht zurück
  }); return out;
}
/** Einem Dachkörper eine andere Form geben (form = null: zurück zum Dach aus der Suche). null, wenn das auf diesem Grundriss nicht geht. */
export function andereDachform(haus, key, form) {
  const rest = { ...(haus.formen || {}) }; delete rest[key]; if (!form) return mitFormen(haus, rest);
  const k = dachteileVon({ ...haus, formen: rest }).D.flatMap((d) => d.K).find((q) => q.key === key); if (!k) return null; const { neigung, dreh, traufe } = andereForm(k, form); return mitFormen(haus, { ...rest, [key]: { form, neigung, dreh, traufe } });
}
/** Neigung, Richtung oder Traufhöhe eines Dachkörpers ändern. */
export function andereDachwerte(haus, key, werte) {
  const k = dachteileVon(haus).D.flatMap((d) => d.K).find((q) => q.key === key); if (!k) return null; const { form, dreh = 0, traufe } = k, N = NEIGUNG_ECHT[form]; return mitFormen(haus, { ...(haus.formen || {}), [key]: { form, neigung: Math.min(N[1], Math.max(N[0], k.neigung)), dreh, traufe, ...werte } });
}
/**
 * Geschosse, Geschosshöhe oder Sockel ändern (werte = { g, gh, sh }, was fehlt, bleibt): Wände und Dach gehen mit. Traufen, die
 * jemand einzeln eingestellt hat, wandern um dasselbe Stück. Mit den Werten aus der Suche kommt genau ihr Dach zurück. null, wenn das
 * auf diesem Grundriss nicht geht.
 */
export function andereHoehen(haus, werte) {
  const ur = haus.ur || { g: haus.g, gh: haus.gh, sh: haus.sh }, neu = { ...haus, ...werte, ur }; if (['g', 'gh', 'sh'].every((k) => Math.abs(neu[k] - ur[k]) < 1e-6)) delete neu.ur; let formen = null;
  if (haus.formen) { const N = haus.basis, D = dachkoerperVon(N, N.nb || []), alt = hebung(N, D, haus).s, jetzt = hebung(N, D, neu).s; formen = Object.fromEntries(Object.entries(haus.formen).map(([k, f]) => { const i = +k.split('_')[0]; return [k, { ...f, traufe: Math.round(Math.max(1.8, f.traufe + (jetzt[i] || 0) - (alt[i] || 0)) * 100) / 100 }]; })); }
  return mitFormen(neu, formen);
}

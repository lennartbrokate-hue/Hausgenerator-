// Geschosse, Geschosshöhe und Sockel bei Häusern aus der Adresssuche: Wände und Dach gehen mit, niedrige Anbauten nur mit ihrem
// Anteil, und mit den alten Werten kommt genau das alte Haus zurück. Dazu Nachbarn Wand an Wand, die von der neuen Höhe erfahren.
// Aufruf: node --import ./test/register.mjs test/hoehen_test.mjs [Häuser zum Bauen]
import { pruefe } from './pruefung.mjs';
import { durchdringungen } from './passprobe_test.mjs';
import { kachel, suchhaeuser } from './kachel.mjs';
import { freeAll } from '../js/lib/geo.js';
import { bauplan } from '../js/haus/plan.js';
import { hoehe } from '../js/haus/dachflaechen.js';
import { andereHoehen, andereDachform, dachauswahl, dachteileVon, zuTief } from '../js/haus/dachwahl.js';
import { normalize, normNeben, zufall } from '../js/params.js';

const mist = [], J = JSON.stringify, check = (ok, was) => { console.log(`${ok ? 'ok ' : 'XX '} ${was}`); if (!ok) mist.push(was); }, fest = (H, art) => (art && art !== 'haus' ? normNeben({ art, haus: H }).haus : normalize({ haus: H }).haus), oben = (H) => H.sh + H.g * H.gh;
const WERTE = [['gh', 2.3], ['gh', 3.2], ['gh', 4], ['g', 1], ['g', 2], ['g', 3], ['g', 4], ['sh', 0], ['sh', 1.2]];

// ------------------------------------------------------------------ Angaben: jedes Haus der Kachel
{
  const { S, E } = kachel(); let n = 0, zurueck = 0, haupt = 0, knapp = 0, stabil = 0, tiefer = 0, teile = 0, formen = 0, formenGut = 0, tief = 9; const zeit = [];
  for (const h of E.filter((q) => q.art === 'haus' && Math.max(q.A.l, q.A.b) < 40)) {
    S.waehle(h.i); const q = S.angaben(), f = [q, q.fassung].find((x) => x && x.haus.echt); if (!f) continue; const H = fest(f.haus), m0 = dachteileVon(H).D.map((d) => d.hoch);
    for (const [k, v] of WERTE) {
      if (H[k] === v) continue; n++; const t0 = performance.now(), N = fest(andereHoehen(H, { [k]: v })); zeit.push(performance.now() - t0); stabil += J(fest(N)) === J(N); const m1 = dachteileVon(N).D.map((d) => d.hoch), soll = oben(N) - oben(H);
      if (zuTief(N)) { knapp++; haupt += m1[0] <= m0[0]; } else haupt += Math.abs(m1[0] - m0[0] - soll) < 0.011; m1.slice(1).forEach((z, i) => { teile++; tiefer += Math.abs(z - m0[i + 1]) <= Math.abs(soll) + 0.011 || k !== 'gh'; }); if (soll < 0) tief = Math.min(tief, ...N.echt.F.flatMap((q) => q.R[0].map((c) => hoehe(q.e, N.echt.V[c]))).filter((z, i) => Math.abs(z - H.echt.F.flatMap((q) => q.R[0].map((c) => hoehe(q.e, H.echt.V[c])))[i]) > 0.01));
      zurueck += J(fest(andereHoehen(N, { [k]: H[k] }))) === J(H); const L = k === 'g' ? dachauswahl(N) : []; if (L.length) { const W = andereDachform(N, L[0].key, 'walm'); if (W && !zuTief(N)) { formen++; const X = fest(W), Y = fest(andereHoehen(X, { gh: X.gh + 0.3 })); formenGut += X.formen[L[0].key].form === 'walm' && Y.formen[L[0].key].form === 'walm' && Math.abs(Y.formen[L[0].key].traufe - X.formen[L[0].key].traufe - 0.3 * X.g) < 0.011 && ((Z) => Z.echt.F.length === X.echt.F.length && Z.formen[L[0].key].traufe === X.formen[L[0].key].traufe && Math.abs(Math.max(...dachteileVon(Z).D.map((d) => d.hoch)) - Math.max(...dachteileVon(X).D.map((d) => d.hoch))) < 0.011)(fest(andereHoehen(Y, { gh: X.gh }))); } }
    }
  }
  zeit.sort((a, b) => a - b); check(haupt === n, `${n} Änderungen an Geschossen, Geschosshöhe und Sockel: Das Hauptdach geht jedes Mal um genau dieses Stück mit (${knapp} Mal nur, bis es fast am Boden ist)`); check(tiefer === teile, `${teile} niedrigere Dachteile bewegen sich höchstens so weit wie das Haupthaus`); check(tief > 1.89, `kein Dach sinkt tiefer als 1,9 m (tiefstes ${tief.toFixed(2)} m)`);
  check(zurueck === n, 'mit den alten Werten kommt genau das alte Haus zurück'); check(stabil === n, 'übersteht Speichern und Laden'); check(formen > 100 && formenGut === formen, `auch mit geänderter Dachform: ${formenGut} von ${formen}`); check(zeit[zeit.length - 1] < 120, `langsamste Änderung ${zeit[zeit.length - 1].toFixed(0)} ms`);
}

// ------------------------------------------------------------------ Geschosshöhe wirkt am Bauplan: Haupthaus, Nachbarhaus, Garage
{
  const V = [[-5, -4], [5, -4], [5, 4], [-5, 4], [-5, 0], [5, 0]], echt = (z) => ({ V, F: [{ R: [[0, 1, 5, 4]], e: [0, 0.9, z + 3.6] }, { R: [[4, 5, 2, 3]], e: [0, -0.9, z + 3.6] }] }), H = { l: 10, b: 8, g: 2, gh: 2.7, sh: 0.3, ks: 0.2, echt: echt(5.6) }, G = { l: 3.2, b: 6, gh: 2.5, echt: { V: [[-1.6, -3], [1.6, -3], [1.6, 3], [-1.6, 3]], F: [{ R: [[0, 1, 2, 3]], e: [0, 0, 2.7] }] } };
  const p = (haus, n1, g) => normalize({ haus, dach: { ueber: 0.4 }, neben: [{ art: 'haus', x: 16, y: 0, haus: n1 }, { art: 'garage', x: -10, y: 0, haus: g }], seiten: undefined }), wand = (P) => [P, ...P.nebenBau].map((B) => Math.max(...B.waende.filter((w) => w.haupt).flatMap((w) => w.umriss.map((c) => c[1]))) / B.k), W0 = wand(bauplan(p(H, H, G))), W1 = wand(bauplan(p(H, andereHoehen(fest(H), { gh: 3.2 }), G))), W2 = wand(bauplan(p(andereHoehen(fest(H), { g: 3 }), H, G))), W3 = wand(bauplan(p(H, H, andereHoehen(fest(G, 'garage'), { gh: 3.1 }))));
  const mehr = (A) => A.map((v, i) => Math.round((v - W0[i]) * 10) / 10).join(' '); check(mehr(W1) === '0 1 0' && mehr(W2) === '2.7 0 0' && mehr(W3) === '0 0 0.6', `Wände in m höher: Nachbarhaus mit 3,2 statt 2,7 m Geschosshöhe (${mehr(W1)}), drittes Geschoss am Haupthaus (${mehr(W2)}), höhere Garage (${mehr(W3)})`);
  const fenster = (P) => new Set(P.waende.filter((w) => w.haupt).flatMap((w) => w.oeffnungen.filter((o) => o.a === 'fenster').map((o) => o.g))).size; check(fenster(bauplan(p(andereHoehen(fest(H), { g: 3 }), H, G))) === fenster(bauplan(p(H, H, G))) + 1, 'ein Geschoss mehr bringt eine Fensterreihe mehr');
}

// ------------------------------------------------------------------ Nachbarn Wand an Wand
{
  const { S, E } = kachel(), nr = E.find((h) => { if (h.art !== 'haus' || h.A.l > 25) return false; S.waehle(h.i); const g = E.find((q) => q !== h && q.art === 'haus' && Math.hypot(q.c[0] - h.c[0], q.c[1] - h.c[1]) < 14 && S.daneben(h.A, 0, [q.i]).concat(S.daneben(h.A, 1, [q.i]), S.daneben(h.A, 2, [q.i]), S.daneben(h.A, 3, [q.i])).length); if (!g) return false; h.nachbar = g.i; return true; }); S.waehle(nr.i); S.gewaehlt = [nr.i, nr.nachbar]; S.rechne();
  const q = S.angaben(), p = normalize({ ...q, seiten: undefined, garten: { hang: { x: 0, y: 0 } } }), n = p.neben[0], hoch = (P) => Math.max(...P.nachbarn.map((x) => Math.max(x.h0, x.h1))) / P.k, a = bauplan(p), b = bauplan(normalize({ ...p, neben: [{ ...n, haus: andereHoehen(n.haus, { g: n.haus.g + 1 }) }] })), c = bauplan(normalize({ ...p, haus: andereHoehen(p.haus, { g: p.haus.g + 1 }) }));
  check(p.haus.echt && n.haus.echt && Math.abs(hoch(b) - hoch(a) - n.haus.gh) < 0.35 && Math.abs(hoch(c.nebenBau[0]) - hoch(a.nebenBau[0]) - p.haus.gh) < 0.35, `Doppelhaus: Wird eine Hälfte um ein Geschoss höher, weiß es die andere (${hoch(a).toFixed(1)} → ${hoch(b).toFixed(1)} m, ${hoch(a.nebenBau[0]).toFixed(1)} → ${hoch(c.nebenBau[0]).toFixed(1)} m)`);
  const F = [...durchdringungen(b.p), ...durchdringungen(c.p)]; check(!F.length, `   beide Hälften passen weiter nebeneinander ${F.join(' | ')}`);
}

// ------------------------------------------------------------------ Bauen: beliebige Häuser mit Nachbarn, Hang, Extras und neuen Höhen
{
  const haus = suchhaeuser(), n = +(process.argv[2] || 60); let gut = 0, eng = 0; for (let nr = 1; nr <= n; nr++) {
    const r = zufall(nr * 977 + 11), w = (H, kl) => (H.echt && r() < 0.8 ? andereHoehen(H, kl ? { gh: Math.round((1.9 + 2.1 * r()) * 20) / 20 } : { g: 1 + Math.floor(r() * 4), gh: Math.round((2.3 + 1.7 * r()) * 20) / 20, sh: Math.round(r() * 30) / 20 }) || H : H), { p, i } = haus(nr * 3 + 1); let q;
    try { q = normalize({ ...p, haus: w(p.haus, false), neben: p.neben.map((x) => ({ ...x, haus: w(x.haus, x.art !== 'haus') })) }); const { F } = pruefe(q); if (nr % 3 === 0) { const D = durchdringungen(q); eng += D.length > 0; F.push(...D); } if (F.length) console.log(`   Haus ${nr} (Gebäude ${i}): ${F.join(' | ')}`); else gut++; } catch (e) { console.log(`   Haus ${nr}: ${e.stack.split('\n').slice(0, 4).join(' ')}`); } freeAll();
  } check(gut === n, `${gut} von ${n} Häusern mit neuen Höhen gebaut und geprüft`);
}
console.log(mist.length ? `${mist.length} Punkte offen` : 'alles in Ordnung'); process.exitCode = mist.length ? 1 : 0;

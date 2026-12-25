// Dachformen: jede Form auf jedem Dachteil der echten Häuser, Walm und Krüppelwalm neben Nachbarn verschiedener Höhe, alle Formen
// auf Anbauten, Garagen und Schuppen. Gebaut und geprüft wird mit pruefung.mjs.
// Aufruf: node --import ./test/register.mjs test/dachform_test.mjs
import { pruefe } from './pruefung.mjs';
import { kachel } from './kachel.mjs';
import { freeAll } from '../js/lib/geo.js';
import { modell, vorschau } from '../js/modell.js';
import { bauplan } from '../js/haus/plan.js';
import { hoehe } from '../js/haus/dachflaechen.js';
import { dachauswahl, andereDachform } from '../js/haus/dachwahl.js';
import { auswerten, echtDaten } from '../js/adresse/hausform.js';
import { normalize, ausVorlage, DACHFORMEN, NEIGUNG, ANBAUNEIGUNG } from '../js/params.js';

const mist = []; const check = (ok, was) => { console.log(`${ok ? 'ok ' : 'XX '} ${was}`); if (!ok) mist.push(was); }, FORMEN = Object.keys(DACHFORMEN), D = ausVorlage('efh'), baue = (q) => { const p = normalize({ ...D, gauben: [], anbauten: [], neben: [], seiten: undefined, ...q }), { F } = pruefe(p), P = bauplan(p); freeAll(); return { P, F }; };

// ------------------------------------------------------------------ Echte Häuser: Form je Dachteil
{
  const { S, E } = kachel(); let n = 0, geht = 0, zurueck = 0, werte = 0, namen = 0, ms = 0; const gleich = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  for (const h of E.filter((q) => q.art === 'haus' && Math.max(q.A.l, q.A.b) < 30)) {
    const X = echtDaten(S.G[h.i], auswerten(S.G[h.i]).t, 0, S.G.filter((x) => x !== S.G[h.i])); if (!X) continue; const haus = { l: X.l, b: X.b, echt: X.echt };
    for (const k of dachauswahl(haus).slice(0, 4)) for (const form of FORMEN) {
      const t0 = performance.now(), N = andereDachform(haus, k.key, form); ms = Math.max(ms, performance.now() - t0); n++; if (!N) continue; geht++; const p = normalize({ haus: N }).haus; if (gleich(p.formen, normalize({ haus: p }).haus.formen) && p.formen[k.key].form === form && p.basis) werte++; // übersteht Speichern und Laden
      if (dachauswahl(N).find((q) => q.key === k.key).form === form && dachauswahl(N).find((q) => q.key === k.key).alt === k.form) namen++; const Z = andereDachform(N, k.key, null); if (Z && !Z.basis && !Z.formen && gleich(Z.echt.F, haus.echt.F) && gleich(Z.echt.V, haus.echt.V) && Math.abs(Z.l - X.l) < 0.011 && Math.abs(Z.b - X.b) < 0.011) zurueck++;
    }
  }
  check(geht > 0.97 * n, `${geht} von ${n} Formwechseln auf echten Grundrissen gehen auf`); check(werte === geht && namen === geht, 'gewählte Form wird angezeigt und übersteht Speichern und Laden'); check(zurueck === geht, '„Original“ bringt jedes Mal genau das alte Dach zurück'); check(ms < 200, `langsamster Wechsel ${ms.toFixed(0)} ms`);
}

// ------------------------------------------------------------------ Walm neben einem Nachbarn, je nach dessen Höhe
/** Rechteckiges Haus mit echtem Grundriss, Satteldach mit First von links nach rechts, rechts ein Nachbar, dessen Dach bis z reicht. */
const echt = (z) => ({ l: 11, b: 9, g: 1, gh: 2.8, echt: { V: [[-5.5, -4.5], [5.5, -4.5], [5.5, 4.5], [-5.5, 4.5], [-5.5, 0], [5.5, 0]], F: [{ R: [[0, 1, 5, 4]], e: [0, 0.84, 7.8] }, { R: [[4, 5, 2, 3]], e: [0, -0.84, 7.8] }], ...(z ? { nb: [[5.5, -4.5, 5.5, 4.5, z, z]] } : {}) } }), rechts = (h) => h.echt.F.filter((f) => f.e[0] < -0.3).map((f) => Math.min(...f.R[0].map((v) => hoehe(f.e, h.echt.V[v]))));
for (const form of ['walm', 'krueppel']) {
  const frei = rechts(andereDachform(echt(0), '0_0', form)), [tief, mitte, hoch] = [2.9, 5.6, 7.4].map((z) => andereDachform(echt(z), '0_0', form)), dach = [frei[0], ...[tief, mitte].map((h) => rechts(h)[0])];
  check(frei.length === 1 && Math.abs(dach[1] - dach[0]) < 0.05 && mitte && dach[2] > 5.5 && rechts(hoch).length === 0, `${DACHFORMEN[form]} auf echtem Grundriss: über einer niedrigen Garage wie ohne sie (ab ${dach[1].toFixed(1)} m), neben 5,6 m erst darüber (ab ${dach[2].toFixed(1)} m), neben 7,4 m gerader Giebel`);
  const F = [tief, mitte, hoch].flatMap((h) => baue({ haus: h, dach: { form: 'sattel', ueber: 0.4, deckung: 'pfannen' } }).F); check(!F.length, `   gebaut und geprüft ${F.join(' | ')}`);
}
{
  const N = { niedrig: { haus: { l: 5, b: 6.5, g: 1, gh: 2.6, sh: 0, ks: 0 }, dach: { form: 'flach' } }, mittel: { haus: { l: 5, b: 6, g: 1, gh: 2.8, sh: 0.2, ks: 1.4 }, dach: { form: 'flach' } }, hoch: { haus: { l: 8, b: 9, g: 2, gh: 2.8, sh: 0.3, ks: 0.5 }, dach: { form: 'sattel', neigung: 45, dreh: 0 } } }, soll = { walm: { niedrig: 'walm', mittel: 'krueppel', hoch: 'glatt' }, krueppel: { niedrig: 'krueppel', mittel: 'krueppel', hoch: 'glatt' }, sattel: { niedrig: 'ueber', mittel: 'glatt', hoch: 'glatt' } };
  for (const [form, w] of [['walm', 38], ['krueppel', 45], ['sattel', 42]]) { const aus = [], fehl = []; for (const [name, q] of Object.entries(N)) for (const an of ['r', 'l']) { const { P, F } = baue({ haus: { l: 11, b: 8.5, g: 1, gh: 2.8, sh: 0.3, ks: 0.6 }, dach: { form, neigung: w, ueber: 0.5, deckung: 'pfannen' }, neben: [{ art: 'haus', x: 0, y: 0, ...q, an }] }), e = P.dach.ende[an === 'r' ? 1 : 0], s = P.waende.find((x) => x.id === an); aus.push(e === soll[form][name] && !!s.brand === (name === 'hoch')); fehl.push(...F); } check(aus.every(Boolean) && !fehl.length, `${DACHFORMEN[form]} aus dem Baukasten neben niedrigem, mittlerem und hohem Nachbarn ${fehl.join(' | ')}`); }
  const paar = [[8.5, 10], [11, 9], [9, 9]].flatMap(([l, b]) => ['walm', 'zelt', 'mansard'].map((form) => { const H = { l, b, g: 2, gh: 2.7, sh: 0.3, ks: 0.3 }, d = { form, neigung: form === 'mansard' ? 68 : 40, ueber: 0.4, deckung: 'pfannen' }, { P, F } = baue({ haus: H, dach: d, neben: [{ art: 'haus', an: 'r', x: 0, y: 0, haus: H, dach: d }] }); return !F.length && P.dach.ende[1] !== 'walm' && P.dach.ende[1] !== 'krueppel' && P.nebenBau[0].dach.ende[0] === P.dach.ende[1] && Math.abs(P.dach.hf - P.nebenBau[0].dach.hf) < 0.01; })); check(paar.every(Boolean), 'Doppelhaus mit zwei gleichen Walm-, Zelt- oder Mansarddächern: ein durchgehender First');
  const oben = (sh, gh) => baue({ haus: { l: 11, b: 9, g: 2, gh: 2.8, sh: 0.3, ks: 0.6 }, dach: { form: 'walm', neigung: 35, ueber: 0.5, deckung: 'pfannen' }, seiten: { v: { auto: true, n: 3, tuer: 0.5 }, r: { auto: true, n: 2 }, h: { auto: true, n: 3 }, l: { auto: true, n: 2 } }, neben: [{ art: 'haus', an: 'r', x: 0, y: 0, haus: { l: 5, b: 8.5, g: 1, gh, sh, ks: 0 }, dach: { form: 'flach' } }] }).P.waende.find((w) => w.id === 'r').oeffnungen.map((o) => o.g).join(); check(oben(0, 2.5) === '1,1', 'über einer niedrigen Garage gibt es Fenster im Obergeschoss, dahinter keine');
}

// ------------------------------------------------------------------ Dachkante am Giebel
{ // unter 22° steht die Wand bis über die Ziegel, bis 40° geht das Dach bündig darüber, steiler steht es über. Und in jeden Giebel kommt Licht
  const aus = []; for (const [w, soll] of [[18, 'buendig'], [25, 'glatt'], [35, 'glatt'], [45, 'ueber']]) {
    const q = { haus: { l: 11, b: 9, g: 1, gh: 2.8, sh: 0.3, ks: 0.8 }, dach: { form: 'sattel', neigung: w, dreh: 0, ueber: 0.5, deckung: 'pfannen' }, garten: { baeume: 'keine' } }, { F } = baue(q), M = modell(normalize({ ...D, gauben: [], anbauten: [], neben: [], seiten: undefined, ...q })), H = M.bauten[0], V = vorschau(M).koerper.haus, i = H.flaechen.findIndex((f) => f.w.id === 'r'), b = V.bilder[i], mitte = H.flaechen[i].w.len / 2;
    let hell = 0; for (let j = 0; j < b.h; j++) for (let k = 0; k < b.w; k++) { const h = b.y0 + (j + 0.5) / b.px - M.P.zT, u = b.x0 + (k + 0.5) / b.px; if (h > 3 && h < 0.5 * M.P.dach.hf && Math.abs(u - mitte) < 8) hell = Math.max(hell, b.data[(j * b.w + k) * 4]); } aus.push(!F.length && M.P.dach.ende.every((e) => e === soll) && hell > 90); if (!aus[aus.length - 1]) console.log(`    ${w}°: ${M.P.dach.ende} hell ${hell} ${F.join(' | ')}`); freeAll();
  } check(aus.every(Boolean), 'Dachkante am Giebel bei 18, 25, 35 und 45°, alle Giebel leuchten');
}

// ------------------------------------------------------------------ Anbauten, Garagen, Schuppen
{
  const fehl = [], da = []; for (const dach of Object.keys(ANBAUNEIGUNG)) for (const [b, t] of [[5, 3.5], [3, 5], [7, 2.2]]) for (const seite of ['r', 'h']) { const { P, F } = baue({ haus: { l: 11, b: 9, g: 2, gh: 2.8, sh: 0.3, ks: 0.6 }, dach: { form: 'sattel', neigung: 40, dreh: 0, ueber: 0.5, deckung: 'pfannen' }, anbauten: [{ art: seite === 'r' ? 'garage' : 'anbau', seite, x: 0.5, b, t, h: 2.5, dach }] }); fehl.push(...F.map((f) => `${dach} ${b}×${t}: ${f}`)); da.push(P.anbauten.length === 1 && P.anbauten[0].form === dach); } check(!fehl.length && da.every(Boolean), `alle Dachformen auf Anbauten ${fehl.join(' | ')}`);
  const flach = baue({ haus: { l: 11, b: 9, g: 1, gh: 2.8, sh: 0.3, ks: 0.2 }, dach: { form: 'sattel', neigung: 40, dreh: 0, ueber: 0.5, deckung: 'pfannen' }, anbauten: [{ art: 'anbau', seite: 'h', x: 0.5, b: 5, t: 4, h: 2.4, dach: 'mansard' }] }).P.anbauten[0]; check(flach && flach.form !== 'mansard' && flach.z + flach.hub < 3.4 * 12, `Dach des Anbaus bleibt unter der Traufe: aus dem Mansarddach wird ${flach && flach.form} mit ${flach && flach.neig}°`);
  const klein = []; for (const art of ['garage', 'schuppen']) for (const form of FORMEN) klein.push(...baue({ neben: [{ art, x: 11, y: 0, dach: { form, neigung: (NEIGUNG[form][0] + NEIGUNG[form][1]) / 2 } }] }).F.map((f) => `${art} ${form}: ${f}`)); check(!klein.length, `alle Dachformen auf Garage und Schuppen ${klein.join(' | ')}`);
}
console.log(mist.length ? `${mist.length} Punkte offen` : 'alles in Ordnung'); process.exitCode = mist.length ? 1 : 0;

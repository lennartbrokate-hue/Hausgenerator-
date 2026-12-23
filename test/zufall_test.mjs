// Zufallstest: beliebige Häuser bauen und prüfen – jedes Teil ein Stück, Netze geschlossen, passt auf die Platten,
// keine Fläche flacher als 39° über Luft, die breiter ist als die erlaubten kleinen Brücken.
// Aufruf: node --import ./test/register.mjs test/zufall_test.mjs [Anzahl] [Startzahl]
import './laden.mjs';
import { modell, vorschau } from '../js/modell.js';
import { pruefen, richtwerte, projektdatei, stlZip, bericht } from '../js/export.js';
import { freeAll, netz, poly2, offset2, istLeer } from '../js/lib/geo.js';
import { flecken } from './ueberhang.mjs';
import { haus } from './zufallshaus.mjs';

const n = +(process.argv[2] || 100), start = +(process.argv[3] || 1); let schlecht = 0; const zaehl = {}, zeiten = [], bruecken = {};
// Passt in den Fleck ein Kreis mit diesem Durchmesser? (zwei Gaubenschächte über Eck sind lang, aber überall schmal)
const kreis = (f, d) => !istLeer(offset2(poly2(f.umriss(), 'NonZero'), -d / 2, 'Round', 48));
const nur = process.argv[4] ? [+process.argv[4]] : null;
for (const nr of nur || Array.from({ length: n }, (_, i) => start + i)) {
  let p = null; try {
    p = haus(nr); const t0 = performance.now(), M = modell(p, { fein: true }); zeiten.push(performance.now() - t0); const F = pruefen(M, true), rw = richtwerte(M); if (!(rw.zeit > 0 && rw.g > 0 && Number.isFinite(rw.zeit))) F.push('Richtwerte fehlen');
    for (const t of M.teile) for (const f of flecken(t.roh.ganz ? netz(t.roh.ganz) : t)) { // Unterseiten über Luft: mittlere Breite, bei ausgefüllten Flecken auch die ganze und der größte Kreis darin
      if (t.gruppe === 'platte' || f.A < 1.2 || f.w < 0.75) continue; const art = t.id.replace(/\d.*/, ''); bruecken[art] = Math.max(bruecken[art] || 0, f.breit);
      if (f.breit > 7.2 || (f.w > 9.2 && f.A > 0.35 * f.w * f.l && !/^(balkon|carport|front)/.test(art) && kreis(f, 9.5))) F.push(`${t.name}: freie Unterseite ${f.w.toFixed(1)} × ${f.l.toFixed(1)} mm, im Mittel ${f.breit.toFixed(1)} mm breit, bei z ${f.b[2].toFixed(1)}`);
    }
    vorschau(M); if (nr % 10 === 0) { projektdatei(M); stlZip(M); bericht(M, F, rw); } zaehl[p.dach.form] = (zaehl[p.dach.form] || 0) + 1;
    if (F.length) { schlecht++; console.log(`Haus ${nr}: ${F.join(' | ')}`); }
  } catch (e) { schlecht++; console.log(`Haus ${nr}: ${e.stack.split('\n').slice(0, 3).join(' ')}`); }
  freeAll();
}
zeiten.sort((a, b) => a - b); console.log(`${(nur || { length: n }).length - schlecht} von ${(nur || { length: n }).length} Häusern ohne Fehler, Dachformen ${JSON.stringify(zaehl)}, Zeit je Haus im Mittel ${(zeiten.reduce((a, b) => a + b, 0) / zeiten.length / 1000).toFixed(1)} s, höchstens ${(zeiten[zeiten.length - 1] / 1000).toFixed(1)} s, mittlere Breite der größten freien Unterseite in mm ${JSON.stringify(Object.fromEntries(Object.entries(bruecken).map(([k, v]) => [k, +v.toFixed(1)])))}`);
process.exitCode = schlecht ? 1 : 0;

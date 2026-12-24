// Gemeinsame Prüfung für die Tests: jedes Teil ein Stück, Netze geschlossen, passt auf die Platten, keine Fläche flacher als
// 39° über Luft, die breiter ist als die erlaubten kleinen Brücken.
import './laden.mjs';
import { modell, vorschau } from '../js/modell.js';
import { pruefen, richtwerte, projektdatei, stlZip, bericht } from '../js/export.js';
import { netz, poly2, offset2, istLeer } from '../js/lib/geo.js';
import { flecken } from './ueberhang.mjs';

// Passt in den Fleck ein Kreis mit diesem Durchmesser? (zwei Gaubenschächte über Eck sind lang, aber überall schmal)
const kreis = (f, d) => !istLeer(offset2(poly2(f.umriss(), 'NonZero'), -d / 2, 'Round', 48));
/** Haus bauen und prüfen: { F: Fehler, ms: Rechenzeit }. dateien: auch die Downloads schreiben; bruecken sammelt je Teileart die breiteste freie Unterseite. */
export function pruefe(p, { dateien = false, bruecken = {} } = {}) {
  const t0 = performance.now(), M = modell(p, { fein: true }), ms = performance.now() - t0, F = pruefen(M, true), rw = richtwerte(M); if (!(rw.zeit > 0 && rw.g > 0 && Number.isFinite(rw.zeit))) F.push('Richtwerte fehlen');
  for (const t of M.teile) for (const f of flecken(t.roh.ganz ? netz(t.roh.ganz) : t)) { // Unterseiten über Luft: mittlere Breite, bei ausgefüllten Flecken auch die ganze und der größte Kreis darin
    if (t.gruppe === 'platte' || f.A < 1.2 || f.w < 0.75) continue; const art = t.id.replace(/\d.*/, ''); bruecken[art] = Math.max(bruecken[art] || 0, f.breit);
    if (f.breit > 7.2 || (f.w > 9.2 && f.A > 0.35 * f.w * f.l && !/^(balkon|carport|front)/.test(art) && kreis(f, 9.5))) F.push(`${t.name}: freie Unterseite ${f.w.toFixed(1)} × ${f.l.toFixed(1)} mm, im Mittel ${f.breit.toFixed(1)} mm breit, bei z ${f.b[2].toFixed(1)}`);
  }
  vorschau(M); if (dateien) { projektdatei(M); stlZip(M); bericht(M, F, rw); } return { F, ms };
}

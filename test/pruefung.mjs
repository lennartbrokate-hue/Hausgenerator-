// Gemeinsame Prüfung für die Tests: jedes Teil ein Stück, Netze geschlossen, passt auf die Platten, keine Fläche flacher als
// 39° über Luft, die breiter ist als die erlaubten kleinen Brücken, von oben ist kein Loch im Dach zu sehen, und jede Außenwand steht.
import './laden.mjs';
import { modell, vorschau } from '../js/modell.js';
import { pruefen, richtwerte, projektdatei, stlZip, bericht } from '../js/export.js';
import { netz, poly2, rechteck, offset2, istLeer, diff2, inter2, union2, geoeffnet, drehe2, schiebe2, schnitt3, halb3, inter3, quader } from '../js/lib/geo.js';
import { drin } from '../js/haus/vieleck.js';
import { feld } from '../js/haus/lage.js';
import { flecken } from './ueberhang.mjs';

// Passt in den Fleck ein Kreis mit diesem Durchmesser? (zwei Gaubenschächte über Eck sind lang, aber überall schmal)
const kreis = (f, d) => !istLeer(offset2(poly2(f.umriss(), 'NonZero'), -d / 2, 'Round', 48));
/** Löcher im Dach: Stellen im Grundriss, über denen von oben gesehen weder Dach noch Wand liegt (im Modellbau bleibt ein Wintergarten auf Wunsch offen, für Folie). Fugen zwischen den Teilen (0,3 mm, an geknickten Wänden bis 0,6 mm), der Schlitz neben der Rastzunge eines Dachfensters und einzelne Splitter unter 1,5 mm² zählen nicht. */
export function loecher(M) {
  const B = M.teile.filter((t) => /^(haus|dach|front|fenster)/.test(t.id)).map((t) => { const m = t.roh.m.transform(t.lage), q = m.project(); m.delete(); if (!t.id.startsWith('fenster')) return q; const h = offset2(q.hull(), 1); q.delete(); return h; }), innen = [[M.P, null], ...M.P.neben.map((N) => [N, N.T])].filter(([H]) => H.dach).map(([H, T]) => { const F = offset2(union2([...(H.echt ? H.echt.teile.map((q) => poly2(q.ringe)) : [rechteck(-H.L / 2, -H.B / 2, H.L / 2, H.B / 2)]), ...H.anbauten.filter((A) => !A.stock && !(A.winter && M.mo && M.p.modell.farben.glas === 'offen')).map((A) => rechteck(A.x0, A.y0, A.x1, A.y1))]), -0.6); return T ? schiebe2(drehe2(F, T.w), T.x, T.y) : F; }), L = geoeffnet(diff2(union2(innen), union2(B)), 0.62); for (const q of B) q.delete();
  if (istLeer(L)) return []; const teile = M.teile.filter((t) => /^(haus|dach|front|fenster)/.test(t.id));
  // Der Schattenriss eines Netzes hat manchmal Löcher, die es nicht gibt. Deshalb an jeder verdächtigen Stelle senkrecht nachsehen, ob dort wirklich nichts liegt
  const leer = ([x, y]) => teile.every((t) => { const m = t.roh.m.transform(t.lage), s = inter3(m, quader(x - 0.03, y - 0.03, -300, x + 0.03, y + 0.03, 400)), ja = s.isEmpty(); m.delete(); s.delete(); return ja; });
  return L.decompose().map((q) => { const b = q.bounds(), R = q.toPolygons(), P = []; for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) { const c = [b.min[0] + ((b.max[0] - b.min[0]) * (i + 0.5)) / 6, b.min[1] + ((b.max[1] - b.min[1]) * (j + 0.5)) / 6]; if (drin(c, R)) P.push(c); } return { A: P.length ? (q.area() * P.filter(leer).length) / P.length : q.area(), b }; }).filter((q) => q.A > 1.5);
}
/** Steht jede Außenwand eines Hauses mit echtem Grundriss? Knapp über dem Boden, unter den Fenstern, muss sie auf ganzer Länge da sein, außer am Kabelausgang. */
export function wandluecken(M) {
  return M.bauten.filter(({ P }) => P.echt).flatMap(({ P, id }) => { const S = schnitt3(((q) => q.ganz || q.m)(M.teile.find((t) => t.id === id).roh), 1.2); return P.waende.filter((w) => w.echt && w.len > 6 && !w.segmente.some((g) => g.e.innen)).flatMap((w) => {
    const K = P.kabel, R = [poly2([feld(w.r, 2.4, w.len - 2.4, -2, -0.5)]), ...(K ? [poly2([feld(K.r, K.u - 5, K.u + 5, -4, 4)])] : []), ...w.oeffnungen.filter((o) => o.v0 < P.boden + 2).map((o) => poly2([feld(w.r, o.u - o.b / 2 - 1, o.u + o.b / 2 + 1, -9, 9)]))].reduce((a, b) => diff2(a, b)), soll = R.area(), ist = inter2(S, R).area(); return ist < 0.93 * soll - 0.5 ? [`${id}: Wand ${w.id} steht nur zu ${Math.round((100 * ist) / soll)} %`] : []; }); });
}
/** Steht der Hauskörper überall senkrecht auf seinem Grundriss? Stellen, an denen er über 6 mm Höhe mehr als 1,4 mm nach außen ragt (Fensterbänke und Läden stehen 0,8 mm vor). */
export function ausladend(M) {
  return M.bauten.filter(({ P }) => P.dach).flatMap(({ P, id }) => {
    const q0 = M.teile.find((t) => t.id === id).roh, m = halb3(q0.ganz || q0.m, [0, 0, 1], 6 + Math.max(0, ...P.stufen.map((q) => q.z - P.boden))), S = m.project(), F = offset2(union2([...(P.echt ? P.echt.teile.map((q) => poly2(q.ringe)) : [rechteck(-P.L / 2, -P.B / 2, P.L / 2, P.B / 2)]), ...P.anbauten.map((A) => rechteck(A.x0, A.y0, A.x1, A.y1))]), 1.4), R = geoeffnet(diff2(S, F), 0.2), A = istLeer(R) ? 0 : R.area(); m.delete(); S.delete(); return A > 1 ? [`${id}: ragt mit ${A.toFixed(1)} mm² aus dem Grundriss`] : [];
  });
}
/** Haus bauen und prüfen: { F: Fehler, ms: Rechenzeit }. dateien: auch die Downloads schreiben; bruecken sammelt je Teileart die breiteste freie Unterseite. */
export function pruefe(p, { dateien = false, bruecken = {} } = {}) {
  const t0 = performance.now(), M = modell(p, { fein: true }), ms = performance.now() - t0, F = pruefen(M, true), rw = richtwerte(M); if (!(rw.zeit > 0 && rw.g > 0 && Number.isFinite(rw.zeit))) F.push('Richtwerte fehlen');
  for (const t of M.teile) for (const f of flecken(t.roh.ganz ? netz(t.roh.ganz) : t)) { // Unterseiten über Luft: mittlere Breite, bei ausgefüllten Flecken auch die ganze und der größte Kreis darin
    if (t.gruppe === 'platte' || (t.auf && !t.roh.ganz) || f.A < 1.2 || f.w < 0.75) continue; const art = t.id.replace(/\d.*/, ''); bruecken[art] = Math.max(bruecken[art] || 0, f.breit);
    if (f.breit > (t.gruppe === 'dach' ? 8.1 : 7.2) || (f.w > 9.2 && f.A > 0.35 * f.w * f.l && !/^(balkon|carport|front)/.test(art) && kreis(f, 9.5))) F.push(`${t.name}: freie Unterseite ${f.w.toFixed(1)} × ${f.l.toFixed(1)} mm, im Mittel ${f.breit.toFixed(1)} mm breit, bei z ${f.b[2].toFixed(1)}`);
  }
  F.push(...wandluecken(M), ...ausladend(M));
  for (const q of loecher(M)) F.push(`Loch im Dach, ${q.A.toFixed(1)} mm² bei ${q.b.min.concat(q.b.max).map((v) => v.toFixed(1)).join(' ')}`);
  vorschau(M); if (dateien) { projektdatei(M); stlZip(M); bericht(M, F, rw); } return { F, ms };
}

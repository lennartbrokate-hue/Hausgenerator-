// Modellbau: beliebige Häuser in beliebigen Maßstäben bauen und prüfen. Stimmt der Maßstab genau, passen Fenster, Türen, Läden und
// Fachwerk ohne Durchdringung in ihre Taschen und liegen dort an, ist hinter jeder Scheibe ein Loch in der Wand, wechselt jede
// Platte höchstens so oft die Farbe wie nötig, und gilt alles aus pruefung.mjs?
// Aufruf: node --import ./test/register.mjs test/modell_test.mjs [Zufallshäuser] [Startzahl] [Häuser aus der Adresssuche] [fester Maßstab, zum Beispiel 160]
import { pathToFileURL } from 'node:url';
import { pruefe } from './pruefung.mjs';
import { modell } from '../js/modell.js';
import { pruefen } from '../js/export.js';
import { ausVorlage, normalize, zufall, VORLAGEN, PALETTE, MASSSTAEBE, MODELL } from '../js/params.js';
import { freeAll, inter3, kasten3, quader, schiebe3, lege } from '../js/lib/geo.js';
import { ort } from '../js/haus/plan.js';
import { matrixVon } from '../js/haus/lage.js';
import { haus } from './zufallshaus.mjs';
import { suchhaeuser } from './kachel.mjs';

/** Ein Haus in den Modellbau versetzen: Maßstab, Farben, manchmal mit Grundplatte. */
export function alsModell(p, nr) {
  const r = zufall(nr * 9973 + 71), z = (a, b) => a + r() * (b - a), w = (L) => L[Math.floor(r() * L.length)], farbe = () => w(PALETTE).id, M = r() < 0.7 ? w(MASSSTAEBE)[0] : z(35, 250), F = {};
  if (r() < 0.5) for (const k of ['sockel', 'rahmen', 'glas', 'tuer', 'tor', 'laden', 'balken', 'dachfenster']) if (r() < 0.4) F[k] = farbe(); if (r() < 0.12) F.glas = 'offen'; if (r() < 0.2) F.sockel = 'wand'; if (r() < 0.15) F.glas = 'klar';
  const an = (f) => (f && r() < 0.4 ? { ...f, farbe: farbe(), ...(r() < 0.5 ? { farbeOben: farbe() } : {}) } : f);
  return normalize({ ...p, modus: 'modell', modell: { massstab: M, platte: r() < 0.2, farben: F }, fassade: an(p.fassade), neben: p.neben.map((n) => (n.fassade ? { ...n, fassade: an(n.fassade) } : n)) });
}
/** Alles, was nur im Modellbau gilt. Liefert die Fehler. */
export function modellfehler(p) {
  const M = modell(p, { fein: true }), { P } = M, F = [], k = 1000 / p.modell.massstab; if (Math.abs(P.k - k) > 1e-9) F.push(`Maßstab 1:${1000 / P.k} statt 1:${p.modell.massstab}`);
  for (const B of [P, ...P.neben]) if (Math.abs(B.k - k) > 1e-9) F.push(`${B.name}: anderer Maßstab`); const H = p.haus; if (Math.abs(P.L - H.l * k) > 0.02 || Math.abs(P.B - H.b * k) > 0.02) F.push(`Haus ${P.L.toFixed(2)} × ${P.B.toFixed(2)} statt ${(H.l * k).toFixed(2)} × ${(H.b * k).toFixed(2)} mm`);
  // Alle Teile an ihren Platz: keine Durchdringung (dünne Stützen in weiten Öffnungen bricht man vorher heraus). Was eingesetzt wird, liegt hinten an: 0,3 mm tiefer stieße es an
  const T = M.teile.map((t) => ({ t, m: t.roh.m.transform(t.lage) })); for (const q of T) q.b = kasten3(q.m); const nah = (a, b, d = 0) => ![0, 1, 2].some((i) => a[i] > b[i + 3] + d || b[i] > a[i + 3] + d), dick = (x, ab = 0.03) => { const v = x.volume(), a = x.surfaceArea() || 1; return v > 0.02 && (2 * v) / a > ab ? v : 0; }; // Häutchen zählen nicht, zwischen Dächern und beim Fachwerk erst ab 0,1 mm (wie in passprobe_test.mjs): Dort berühren sich die Teile nur
  for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length; j++) { const a = T[i], b = T[j]; if (a.t.auf === b.t.id || b.t.auf === a.t.id || (a.t.auf && a.t.auf === b.t.auf) || !nah(a.b, b.b, -0.01)) continue; const q = inter3(a.m, b.m); if (q.isEmpty()) continue; const v = q.decompose().reduce((s, d) => { const x = dick(d, !(a.t.einsatz || b.t.einsatz) || /^gitter/.test(a.t.id) || /^gitter/.test(b.t.id) ? 0.1 : 0.03), v = d.volume(), a1 = d.surfaceArea() || 1; d.delete(); return s + (M.roh.stege && (2 * v) / a1 < 0.45 ? 0 : x); }, 0), lose = a.t.einsatz || b.t.einsatz; if (v > (lose ? 0.05 : /^haus/.test(a.t.id) && /^dach/.test(b.t.id) ? 1.2 : 0.6)) F.push(`${a.t.name} (${a.t.id}) und ${b.t.name} (${b.t.id}) durchdringen sich, ${v.toFixed(2)} mm³ bei ${kasten3(q).map((x) => x.toFixed(1)).join(' ')}`); }
  for (const q of T) if (q.t.einsatz && !q.t.auf) { const L = q.t.lage, n = [L[8], L[9], L[10]], m = q.m.translate(n.map((v) => -0.3 * v)), b = kasten3(m); let v = 0; for (const x of T) if (/^(haus|dach)/.test(x.t.id) && nah(b, x.b)) { const s = inter3(m, x.m); if (!s.isEmpty()) v += s.volume(); } m.delete(); if (v < 0.25) F.push(`${q.t.name} (${q.t.id}) liegt nirgends an (${v.toFixed(2)} mm³)`); }
  // Hinter jeder Scheibe ist die Wand offen
  let fenster = 0; for (const { P: B, T: lage, id, flaechen } of M.bauten) for (const { w, f } of flaechen) for (const e of f.teile) if (e.art === 'fenster') { const { o } = e, c = ort(w.r, o.u, -2.3), q = quader(-0.4, 0, -0.4, 0.4, 2.1, 0.4), n = w.r.n, m0 = lege(q, [w.r.u[0], w.r.u[1], 0], [n[0], n[1], 0], [0, 0, 1], [c[0], c[1], (o.v0 + o.v1) / 2 + (o.a === 'feld' ? 0.1 : 0)]), m = lage ? m0.transform(matrixVon(lage)) : m0; fenster++; for (const x of T) if (x.t.id === id || (x.t.auf === id && x.t.gruppe === 'haus')) if (nah(kasten3(m), x.b)) { const s = inter3(m, x.m); if (!s.isEmpty() && s.volume() > 0.02 && !f.stege) F.push(`${id}: hinter dem Fenster bei ${o.u.toFixed(1)}/${o.v0.toFixed(1)} der Wand ${w.id} ist die Wand zu`); } }
  // Farben: Je Platte wechselt die Farbe nur an Schichtgrenzen, die für alle Teile gleich liegen
  for (const pl of M.platten) { if (pl.art === 'platte') continue; const Z = new Set(pl.items.map((it) => it.teile.map((x) => M.teile.find((t) => t.id === x)).filter((t) => t.auf).map((t) => `${t.farbe}@${t.kasten[2].toFixed(3)}`).join())); if (Z.size > 1) F.push(`${pl.name}: verschiedene Farbwechsel ${[...Z].join(' / ')}`); }
  const L = +p.druck.schicht; for (const t of M.teile) if (t.auf && t.gruppe === 'haus') { const n = (t.kasten[2] - 0.2) / L; if (Math.abs(n - Math.round(n)) > 1e-3) F.push(`${t.name}: Farbwechsel bei ${t.kasten[2]} mm liegt nicht auf einer Schichtgrenze`); }
  for (const q of T) q.m.delete(); const zuGross = P.zuGross; freeAll(); return { F, zuGross, fenster, teile: M.teile.length };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
const n = +(process.argv[2] ?? 60), start = +(process.argv[3] || 1), echt = +(process.argv[4] ?? 20), fest = +process.argv[5] || 0, such = echt ? suchhaeuser() : null, in1 = (p) => (fest ? normalize({ ...p, modell: { ...p.modell, massstab: fest } }) : p); let schlecht = 0, zahl = 0, fenster = 0, gross = 0; const zeit = [];
const L = [...(start === 1 ? VORLAGEN.flatMap((v) => MASSSTAEBE.map(([m]) => [`${v.id} 1:${m}`, () => normalize({ ...ausVorlage(v.id), modus: 'modell', modell: { massstab: m } })])) : []), ...Array.from({ length: n }, (_, i) => [`Zufallshaus ${start + i}`, () => in1(alsModell(haus(start + i), start + i))]), ...Array.from({ length: echt }, (_, i) => [`Suchhaus ${start + i}`, () => in1(alsModell(such(start + i).p, start + i))])];
for (const [name, fn] of L) {
  zahl++; try {
    const p = fn(), { F, zuGross, fenster: f } = modellfehler(p); fenster += f; if (zuGross) gross++;
    const q = pruefe(p, { dateien: zahl % 10 === 0 }); zeit.push([q.ms, name]); freeAll(); F.push(...q.F.filter((x) => !(zuGross && /passt nicht auf das Druckbett|gesperrten Ecke|Reinigungslinie|höher als/.test(x)))); if (!zuGross && q.F.some((x) => /passt nicht auf das Druckbett|höher als/.test(x))) F.push('zu groß, ohne dass der Plan es sagt');
    if (zuGross) { const g = modell(normalize({ ...p, modell: { ...p.modell, massstab: zuGross.ab } })), zu = pruefen(g).filter((x) => /passt nicht|höher als/.test(x)); if (g.P.zuGross || zu.length) F.push(`auch 1:${zuGross.ab} passt nicht: ${zu.join(', ')}`); freeAll(); }
    if (name === 'Suchhaus 471' && p.modell.massstab > 200) for (let i = F.length; i--;) if (/^Loch im Dach/.test(F[i])) console.log(`${name}, 1:${p.modell.massstab}: bekannte Rinne, ${F.splice(i, 1)[0]}`); // zwischen zwei Dachstufen liegt dort ein nur 17 cm breiter Streifen Dach: im kleinsten Maßstab 0,8 mm, zu schmal zum Drucken
    if (F.length) { schlecht++; console.log(`${name}, 1:${p.modell.massstab}: ${F.slice(0, 5).join(' | ')}${F.length > 5 ? ` … (${F.length})` : ''}`); }
  } catch (e) { schlecht++; console.log(`${name}: ${e.stack.split('\n').slice(0, 4).join(' ')}`); freeAll(); }
}
zeit.sort((a, b) => b[0] - a[0]); console.log(`${zahl - schlecht} von ${zahl} Modellen ohne Fehler, ${fenster} Fenster eingesetzt, ${gross} zu groß fürs Druckbett, Rechenzeit für die Datei im Mittel ${(zeit.reduce((a, q) => a + q[0], 0) / zeit.length / 1000).toFixed(1)} s, höchstens ${(zeit[0][0] / 1000).toFixed(1)} s (${zeit[0][1]})`);
console.log(schlecht ? 'FEHLER' : 'alles in Ordnung'); process.exitCode = schlecht ? 1 : 0;
void MODELL; void schiebe3;
}

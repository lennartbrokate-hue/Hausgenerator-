// export.js – Richtwerte, Prüfung, Bambu-Studio-Projekt, STL-Dateien und Prüfbericht.
import { zipSync } from './vendor.js';
import { meshCheck, fixDegenerates, densityOf } from './lib/checks.js';
import { writeSTL } from './lib/stl.js';
import { writeProject } from './lib/b3mf.js';
import { DRUCK, SEITEN, DACHFORMEN, DECKUNGEN, FASSADEN, ANBAUTEN, GAUBEN, VERSION, fmt, safeName, standardCharge } from './params.js';

export const hm = (s) => { const m = Math.round(s / 60); return m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min` : `${m} min`; };
export const titel = (p) => p.text.vorn.trim() || 'Mein Haus';
export const dateiname = (M) => `${safeName(titel(M.p))}_${M.P.groesse}mm`;

// ---------------------------------------------------------------------------
// Druckeinstellungen je Teil (Abweichungen vom Prozess „0.20mm Standard @BBL X1C“)
// ---------------------------------------------------------------------------
/** Weiße Teile: nur Wände (kein Füllmuster im Licht), ruhigeres Tempo für gleichmäßiges Leuchten. */
export const weissDruck = (schicht, haus) => ({
  layer_height: schicht, wall_loops: '5', sparse_infill_density: '100%', sparse_infill_pattern: 'zig-zag', wall_generator: 'arachne', seam_position: 'back',
  outer_wall_speed: '120,120', inner_wall_speed: '200,200', ...(haus ? { brim_type: 'outer_only', brim_width: '5' } : {}),
});
export const DACHDRUCK = { layer_height: '0.2', wall_generator: 'arachne', seam_position: 'back' };

// ---------------------------------------------------------------------------
// Richtwerte: geeicht an 30 Testschnitten mit PrusaSlicer (test/eichung.py), Abweichung dort höchstens ±12 %. Echte Drucke stehen aus.
// ---------------------------------------------------------------------------
const EICH = {
  haus: { bahn: 0.01006, kante: 0.128, kurz: 0.479 }, // s je mm Bahn, s je mm senkrechter Reliefkante und Schicht, Zuschlag für kurze Kanten (Klinker)
  dach: { huelle: 2.1, fuellung: 0.14, fluss: 11.4, schicht: 6, rau: 0.139 }, platte: { huelle: 1.15, fuellung: 0.39, fluss: 9.25, schicht: 10.2, rau: 0 },
};
export function richtwerte(M) {
  const L = +M.p.druck.schicht, T = (id) => M.teile.find((t) => t.id === id);
  const platten = M.platten.map((pl) => {
    let g = 0, s = 7 * 60, hoch = 0; const teile = pl.items.flatMap((it) => it.teile.map(T)), E = EICH[pl.art];
    for (const t of teile) {
      const f = M.filamente.find((x) => x.id === t.farbe), rho = densityOf(f.kind); hoch = Math.max(hoch, t.kasten[5]);
      if (pl.art === 'haus') { g += (t.vol * rho) / 1000; s += (t.vol / (0.42 * L)) * E.bahn + (t.kanten * E.kante + t.kurz * E.kurz) / L; continue; }
      const huelle = Math.min(t.vol, t.flaeche * 0.5 * E.huelle), v = huelle + (t.vol - huelle) * E.fuellung; g += (v * rho) / 1000; s += v / E.fluss + (t.rau ? t.flaeche * E.rau : 0);
    }
    if (E.schicht) s += (hoch / 0.2) * E.schicht;
    return { name: pl.name, art: pl.art, g: Math.round(g), zeit: Math.round(s / 60) * 60 };
  });
  return { platten, g: platten.reduce((a, q) => a + q.g, 0), zeit: platten.reduce((a, q) => a + q.zeit, 0), wechsel: M.platten.filter((q) => q.slots.length > 1).length };
}

/** Netze und Lage prüfen; liefert Klartext-Meldungen (leer = alles in Ordnung). */
export function pruefen(M, genau = false) {
  const out = [];
  for (const t of M.teile) {
    if (t.soll && t.stuecke !== t.soll) out.push(`${t.name}: ${t.stuecke} lose Stücke`);
    if (t.kasten[2] < -0.01 || (t.gruppe !== 'platte' && t.kasten[2] > 0.01)) out.push(`${t.name}: steht nicht auf der Druckplatte`);
    if (genau) { fixDegenerates(t.positions, t.indices); const c = meshCheck(t.positions, t.indices); if (c.openEdges || c.dupEdges) out.push(`${t.name}: Netz nicht geschlossen`); if (c.volume <= 0) out.push(`${t.name}: Flächen zeigen nach innen`); }
  }
  for (const pl of M.platten) for (const it of pl.items) { const r = it.rect; if (r[0] < 4 || r[1] < 5 || r[2] > 252 || r[3] > 252) out.push(`${pl.name}: passt nicht auf das Druckbett`); if (r[0] < 18 && r[1] < 28) out.push(`${pl.name}: liegt in der gesperrten Ecke vorne links`); }
  for (const t of M.teile) if (t.kasten[5] - t.kasten[2] > 245) out.push(`${t.name}: höher als der Druckraum`);
  return [...new Set(out)];
}

export function zusammenbau(M) {
  const { P, p, teile } = M, hat = (x) => teile.some((t) => t.id.startsWith(x)), Z = [];
  Z.push(`Den Druckrand unten am Haus abziehen und die Kante glätten, sonst sitzt es nicht in der Grundplatte.${P.kabel ? ' Mit Kabelausgang läuft der Rand auch innen entlang.' : ''}`);
  if (hat('front')) Z.push('Gaubenfenster von vorn in die Taschen im Dach drücken, je ein kleiner Tropfen Sekundenkleber hält sie. Die schräge Kante gehört nach oben.');
  if (hat('balkon')) Z.push('Balkon mit den zwei Zapfen in die Löcher unter der Balkontür stecken, bei Bedarf mit einem Tropfen Kleber.');
  if (hat('carport')) Z.push('Carport mit den vier Pfosten in die Löcher der Grundplatte stecken.');
  if (P.kabel) Z.push(`Kabel der Lichterkette oder USB-LED ${SEITEN[P.kabel.seite].toLowerCase()} durch den Ausschnitt unten in der Wand legen, bevor das Haus auf die Platte kommt.`);
  Z.push('Haus über den Kragen auf die Grundplatte stülpen. Es bleibt abnehmbar.');
  if (P.teelichter.length) Z.push(`${P.teelichter.length === 2 ? 'Zwei LED-Teelichter' : 'LED-Teelicht'} in die Mulde stellen, dafür das Dach abheben. Nur LED, keine echte Kerze: PLA wird ab etwa 55 °C weich und kann brennen.`);
  Z.push(P.dach.typ === 'kappe' ? `Dach von oben aufsetzen: Die Nut greift in die Feder auf der Hauswand${P.dach.ende.every((e) => e === 'walm') ? '' : ', die Giebel gleiten in ihre Schlitze'}.` : 'Dach auflegen: Die Nut auf der Unterseite greift in die Feder auf der Hauswand.');
  if (P.anbauten.some((a) => a.art !== 'quer')) Z.push('Die Dächer der Anbauten genauso auflegen.'); void p;
  return Z;
}

/** Bambu-Studio-Projekt: je Platte eine Farbe, die Grundplatte mit einem Farbwechsel an einer Schichtgrenze. */
export function projektdatei(M, thumbs = null) {
  const F = M.filamente, slot = (id) => F.findIndex((f) => f.id === id) + 1, T = (id) => M.teile.find((t) => t.id === id), L = M.p.druck.schicht;
  const plates = M.platten.map((pl) => ({
    name: pl.name, tower: null,
    objects: pl.items.map((it) => {
      const ts = it.teile.map(T), dreh = (q) => { if (!it.dreh) return q; const o = new Float32Array(q.length); for (let i = 0; i < q.length; i += 3) { o[i] = -q[i + 1]; o[i + 1] = q[i]; o[i + 2] = q[i + 2]; } return o; };
      return { name: ts.length > 1 ? 'Grundplatte mit Garten' : ts[0].name, x: (it.rect[0] + it.rect[2]) / 2, y: (it.rect[1] + it.rect[3]) / 2, settings: pl.art === 'haus' ? weissDruck(L, ts[0].id === 'haus' && it.rect[2] - it.rect[0] < 240) : DACHDRUCK, parts: ts.map((t) => ({ name: t.name, slot: slot(t.farbe), positions: dreh(t.positions), indices: t.indices })) };
    }),
  }));
  return writeProject({ title: titel(M.p), plates, thumbs: thumbs ? plates.map((_, i) => (i ? null : thumbs)) : null, description: `${titel(M.p)}, Lichthaus im Maßstab 1:${Math.round(1000 / M.P.k)}. Eigenes Design (Hausgenerator ${VERSION}, 3D-Druckservice Rostock).`, filaments: F.map((f) => ({ color: f.color, label: f.label, kind: f.kind })), process: { enable_prime_tower: '0' } });
}

export function stlZip(M) {
  const files = {}, name = (t) => safeName(t.name), zahl = {}; for (const t of M.teile) zahl[t.name] = (zahl[t.name] || 0) + 1; const nr = {};
  for (const t of M.teile) { nr[t.name] = (nr[t.name] || 0) + 1; const f = M.filamente.find((x) => x.id === t.farbe); files[`${name(t)}${zahl[t.name] > 1 ? `_${nr[t.name]}` : ''}_${safeName(f.label)}.stl`] = writeSTL([{ positions: t.positions, indices: t.indices, offset: [0, 0, 0] }]); }
  return zipSync(files, { level: 6 });
}

export function bericht(M, probleme, rw) {
  const { p, P } = M, H = p.haus, m = (v) => fmt(v, 2), L = [], q = (t, v) => L.push(`${t}: ${v}`);
  L.push(`Hausgenerator ${VERSION} – Prüfbericht`, `Erstellt: ${new Date().toISOString()}`, '');
  q('Projekt', titel(p)); q('Charge', p.charge || standardCharge()); q('Haus', `${m(H.l)} × ${m(H.b)} m, ${H.g} Vollgeschosse zu ${m(H.gh)} m, Kniestock ${m(H.ks)} m, Sockel ${m(H.sh)} m`);
  q('Dach', `${DACHFORMEN[p.dach.form]}${P.dach.p ? `, ${fmt(P.dach.p, 0)}°` : ''}, ${DECKUNGEN[p.dach.deckung]}`); q('Fassade', `${FASSADEN[p.fassade.unten]} / ${FASSADEN[p.fassade.oben]}`);
  if (P.gauben.length) q('Gauben', P.gauben.map((g) => `${GAUBEN[g.art]} ${SEITEN[g.seite].toLowerCase()}`).join(', ')); if (p.anbauten.length) q('Anbauten', p.anbauten.map((a) => `${ANBAUTEN[a.art]} ${SEITEN[a.seite].toLowerCase()}`).join(', '));
  if (p.quelle) q('Maße aus', p.quelle);
  L.push('', `Maßstab 1:${Math.round(1000 / P.k)}, längste Hausseite ${P.groesse} mm, Grundplatte ${fmt(P.platte.x1 - P.platte.x0, 0)} × ${fmt(P.platte.y1 - P.platte.y0, 0)} mm`, `Wand ${m(DRUCK.wand)} mm, Fensterscheiben ${m(DRUCK.scheibe)} mm, Dachspiel ${m(DRUCK.dachSpiel)} mm, Spiel am Kragen ${m(DRUCK.spiel)} mm`);
  if (P.teelichter.length) L.push(`${P.teelichter.length} Teelichtmulde${P.teelichter.length > 1 ? 'n' : ''} Ø ${m(DRUCK.teelicht)} mm, darüber ${fmt(P.lichtHoehe, 0)} mm Platz`);
  if (P.kabel) L.push(`Kabelausgang ${SEITEN[P.kabel.seite].toLowerCase()}, ${m(DRUCK.kabel)} mm breit`);
  L.push('', 'Teile:'); for (const t of M.teile) { const b = t.kasten, f = M.filamente.find((x) => x.id === t.farbe); L.push(`  ${t.name}: ${fmt(b[3] - b[0])} × ${fmt(b[4] - b[1])} × ${fmt(b[5] - b[2])} mm, ${fmt(t.vol / 1000)} cm³, ${t.indices.length / 3} Dreiecke, ${f.label} (${f.kind === 'PLA-Matte' ? 'PLA Matte' : 'PLA Basic'})`); }
  L.push('', 'Druckplatten (Richtwerte aus Testschnitten, noch nicht an echten Drucken geprüft):'); rw.platten.forEach((x, i) => L.push(`  ${i + 1}. ${x.name}: etwa ${hm(x.zeit)}, ${x.g} g, ${M.platten[i].slots.map((s) => M.filamente[s - 1].label).join(' und ')}`)); L.push(`  Zusammen etwa ${hm(rw.zeit)} und ${rw.g} g, ${rw.wechsel} Farbwechsel`);
  L.push('', `Druckeinstellungen in der Projektdatei: Prozess 0,20 mm Standard; Haus und weiße Teile ${fmt(+p.druck.schicht, 2)} mm Schichten, nur Wände, Arachne, Naht hinten, Haus mit 5 mm Rand; Dächer und Platte 0,20 mm. Textured PEI Plate, keine Stützen, kein Reinigungsturm.`);
  L.push('', 'Zusammenbau:', ...zusammenbau(M).map((s) => '  - ' + s)); L.push('', 'Hinweise:', ...(M.hinweise.length ? M.hinweise.map((h) => '  - ' + h.text) : ['  keine'])); L.push('', 'Prüfung:', ...(probleme.length ? probleme.map((s) => '  - ' + s) : ['  ohne Fehler']));
  L.push('', 'Recht: eigenes Design aus dem Hausgenerator. Keine bekannten Bauwerke nachbauen und verkaufen, solange der Architekt noch keine 70 Jahre tot ist (Wissensspeicher 04).', 'Dekoration für Erwachsene, kein Spielzeug und kein Puppenhaus. Verkauf ohne Teelicht und Batterien (Wissensspeicher 03).');
  if (p.quelle) L.push('Quellenangabe bei Häusern aus der Adresssuche: siehe „Maße aus“, bitte mitgeben.');
  return L.join('\n');
}

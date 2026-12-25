// export.js – Richtwerte, Prüfung, Bambu-Studio-Projekt, STL-Dateien und Prüfbericht.
import { LINIE, ECKE, BETT } from './modell.js';
import { zipSync } from './vendor.js';
import { meshCheck, fixDegenerates, densityOf } from './lib/checks.js';
import { writeSTL } from './lib/stl.js';
import { writeProject } from './lib/b3mf.js';
import { DRUCK, MODELL, SEITEN, DACHFORMEN, DECKUNGEN, FASSADEN, ANBAUTEN, GAUBEN, GRENZE, AUTOS, VERSION, fmt, hangText, massstabText, safeName, standardCharge } from './params.js';

export const hm = (s) => { const m = Math.round(s / 60); return m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min` : `${m} min`; };
export const titel = (p) => p.text.vorn.trim() || 'Mein Haus';
export const dateiname = (M) => `${safeName(titel(M.p))}_${M.mo ? `1-${String(M.p.modell.massstab).replace('.', '_')}` : `${M.P.groesse}mm`}`;

// ---------------------------------------------------------------------------
// Druckeinstellungen je Teil (Abweichungen vom Prozess „0.20mm Standard @BBL X1C“)
// ---------------------------------------------------------------------------
/** Druckrand gegen Ablösen: 5 mm an den Hauskörpern, 3 mm an schmalen, hohen Teilen. */
const druckrand = (mm) => (mm ? { brim_type: 'outer_only', brim_width: String(mm) } : {});
/** Weiße Teile: nur Wände (kein Füllmuster im Licht), ruhigeres Tempo für gleichmäßiges Leuchten. */
export const weissDruck = (schicht, rand) => ({
  layer_height: schicht, wall_loops: '5', sparse_infill_density: '100%', sparse_infill_pattern: 'zig-zag', wall_generator: 'arachne', seam_position: 'back',
  outer_wall_speed: '120,120', inner_wall_speed: '200,200', ...druckrand(rand),
});
export const DACHDRUCK = { layer_height: '0.2', wall_generator: 'arachne', seam_position: 'back' };
/** So breit darf der Druckrand um ein Teil sein, das auf dem Druckbett r = [x0, y0, x1, y1] belegt: nicht über den Bettrand, in die gesperrte Ecke oder auf die Reinigungslinie. */
const randPlatz = (r, soll) => [soll, 3, 0].find((b) => b <= soll && r[0] - b > 1 && r[1] - b > 1 && r[2] + b < BETT - 1 && r[3] + b < BETT - 1 && !(b && r[0] - b < ECKE[0] && r[1] - b < ECKE[1]) && !(b && r[2] + b > LINIE[0] && r[0] - b < LINIE[2] && r[1] - b < LINIE[3])) || 0;
/** Einstellungen eines Teils auf der Platte pl. Im Modellbau drucken auch die Dächer mit der gewählten Schichthöhe, alles zum Einsetzen mit 0,2 mm. */
const einstellungen = (M, pl, t, rect) => { const rand = randPlatz(rect, t.rand); return pl.art === 'haus' ? weissDruck(M.p.druck.schicht, rand) : { ...DACHDRUCK, ...(M.mo && pl.art === 'dach' ? { layer_height: M.p.druck.schicht } : {}), ...druckrand(rand) }; };

// ---------------------------------------------------------------------------
// Richtwerte: geeicht an über 100 Testschnitten mit PrusaSlicer (test/eichung.py: zehn Haustypen, Häuser aus der Adresssuche und
// am Hang). Abweichung der Zeit dort höchstens 11 % für ein ganzes Haus, 8 % bei den Wänden, 16 % beim Dach. Echte Drucke stehen aus.
// ---------------------------------------------------------------------------
const EICH = {
  haus: { bahn: 0.0062, kante: 0.122, kurz: 0.166, ecke: 0.63, hoehe: 2.94, klein: 0.032 }, // s je mm Bahn, je Schicht: s je senkrechter Reliefkante, Zuschlag für kurze Kanten (Klinker), s je Hausecke, s je Haus; kleine weiße Teile: s je mm² Oberfläche und Schicht
  dach: { huelle: 2.1, fuellung: 0.14, fluss: 10.27, schicht: 5.1, rau: 0.137 }, platte: { huelle: 1.15, fuellung: 0.39, fluss: 9.75, schicht: 5.5, rau: 0 },
  keil: { huelle: 1.15, fuellung: 0.12, fluss: 11.2, rau: 0 }, // Garten am Hang: dicker Keil, fast nur Füllmuster
};
/**
 * Dasselbe für den Modellbau, geeicht an ganzen Druckplatten aller zehn Haustypen von 1:45 bis 1:220 mit 0,12 bis 0,20 mm hohen
 * Schichten (106 Schnitte mit PrusaSlicer): Die Zeit weicht bei den Wänden im Mittel 6 % ab, bei Fenstern und Türen 6 %, bei den
 * Dächern 12 % (höchstens 36 %). seite = Fläche der senkrechten Seiten, ein Maß für die Länge aller Umrisse.
 */
const EICH_MODELL = { haus: { bahn: 0.0201, kante: 0.113, kurz: 0.08, hoehe: 2.4, tasche: 0.175 }, dach: { huelle: 0.0755, innen: 0.0145, seite: 0.0211, rau: 0.0203, schicht: 0.82 }, teile: { vol: 0.123, seite: 0.0354, schicht: 5.35, stueck: 3.4 }, gitter: { vol: 0.123, seite: 0.2, schicht: 5.35, stueck: 3.4 }, wechsel: 150 };
/** Zeit (s) und Gewicht (g) einer Druckplatte im Modellbau, ohne den Vorlauf des Druckers. */
function platteModell(M, pl, teile, rho) {
  const E = EICH_MODELL[pl.art], L = +M.p.druck.schicht, sum = (fn) => teile.reduce((a, t) => a + fn(t), 0), hoch = Math.max(...teile.map((t) => t.kasten[5])); let s = (pl.slots.length - 1) * EICH_MODELL.wechsel;
  if (pl.art === 'haus') { const K = teile.filter((t) => t.gruppe === 'haus'), rest = teile.filter((t) => t.gruppe !== 'haus'); for (const t of K) s += (t.vol * E.bahn + t.kanten * E.kante + t.kurz * E.kurz + t.taschen * E.tasche) / L; s += (hoch * E.hoehe) / L + rest.reduce((a, t) => a + (t.flaeche * EICH.haus.klein) / L, 0); return { s, g: (0.96 * sum((t) => t.vol * rho(t))) / 1000 }; }
  if (pl.art === 'dach') { const huelle = (t) => Math.min(t.vol, t.flaeche * 0.5 * EICH.dach.huelle); s += sum((t) => huelle(t) * E.huelle + (t.vol - huelle(t)) * E.innen + (t.seite * E.seite + (t.rau ? t.flaeche * E.rau : 0)) / L) + (hoch / L) * E.schicht; return { s, g: sum((t) => (huelle(t) + (t.vol - huelle(t)) * EICH.dach.fuellung) * rho(t)) / 1000 }; }
  s += (hoch / 0.2) * E.schicht + pl.items.length * E.stueck + sum((t) => t.vol * E.vol + t.seite * (t.einsatz && t.einsatz.art === 'Fachwerk' ? EICH_MODELL.gitter : E).seite); return { s, g: sum((t) => t.vol * rho(t)) / 1000 };
}
export function richtwerte(M) {
  const L = +M.p.druck.schicht, T = (id) => M.teile.find((t) => t.id === id);
  const platten = M.platten.map((pl) => {
    let g = 0, s = 7 * 60, hoch = 0; const teile = pl.items.flatMap((it) => it.teile.map(T)), E = EICH[pl.art], fertig = () => ({ name: pl.name, art: pl.art, g: Math.max(1, Math.round(g)), zeit: Math.round(s / 60) * 60 });
    if (M.mo && pl.art !== 'platte') { const q = platteModell(M, pl, teile, (t) => densityOf(M.filamente.find((x) => x.id === t.farbe).kind)); s += q.s; g = q.g; return fertig(); }
    for (const t of teile) {
      const f = M.filamente.find((x) => x.id === t.farbe), rho = densityOf(f.kind); hoch = Math.max(hoch, t.kasten[5]);
      if (pl.art === 'haus') { g += (t.vol * rho * (t.haus ? 1 : 1.12)) / 1000; s += t.haus ? (t.vol / (0.42 * L)) * E.bahn + (t.kanten * E.kante + t.kurz * E.kurz + t.ecken * E.ecke + t.kasten[5] * E.hoehe) / L : (t.flaeche * E.klein) / L; continue; }
      const K = t.id === 'garten' && M.P.hang ? EICH.keil : E, huelle = Math.min(t.vol, t.flaeche * 0.5 * K.huelle), v = huelle + (t.vol - huelle) * K.fuellung; g += (v * rho) / 1000; s += v / K.fluss + (t.rau ? t.flaeche * K.rau : 0);
    }
    if (E.schicht) s += (hoch / 0.2) * E.schicht; if (pl.art === 'dach' && pl.slots.length > 1) s += 150; // Wechsel auf Schnee
    return fertig();
  }), wechselBei = M.platten.filter((q) => q.slots.length > 1).map((q) => [q.name, q.slots.length - 1]); // [Platte, Zahl der Farbwechsel]
  return { platten, g: platten.reduce((a, q) => a + q.g, 0), zeit: platten.reduce((a, q) => a + q.zeit, 0), wechsel: wechselBei.reduce((a, q) => a + q[1], 0), wechselBei };
}

/** Netze und Lage prüfen; liefert Klartext-Meldungen (leer = alles in Ordnung). */
export function pruefen(M, genau = false) {
  const out = [];
  for (const t of M.teile) {
    if (t.soll && t.stuecke !== t.soll) out.push(`${t.name}: ${t.stuecke} lose Stücke`);
    if (t.kasten[2] < -0.01 || (t.gruppe !== 'platte' && !t.auf && t.kasten[2] > 0.01)) out.push(`${t.name}: steht nicht auf der Druckplatte`);
    if (genau) { fixDegenerates(t.positions, t.indices); const c = meshCheck(t.positions, t.indices); if (c.openEdges || c.dupEdges) out.push(`${t.name}: Netz nicht geschlossen`); if (c.volume <= 0) out.push(`${t.name}: Flächen zeigen nach innen`); }
  }
  for (const pl of M.platten) for (const it of pl.items) { const r = it.rect; if (r[0] < 4 || r[1] < 5 || r[2] > 252 || r[3] > 252) out.push(`${pl.name}: passt nicht auf das Druckbett`); if (r[0] < 18 && r[1] < 28) out.push(`${pl.name}: liegt in der gesperrten Ecke vorne links`); if (r[2] > LINIE[0] && r[0] < LINIE[2] && r[1] < LINIE[3] - 0.01) out.push(`${pl.name}: liegt auf der Reinigungslinie`); }
  for (const t of M.teile) if (t.kasten[5] - t.kasten[2] > 245) out.push(`${t.name}: höher als der Druckraum`);
  return [...new Set(out)];
}

const reihe = (L) => (L.length < 2 ? L.join('') : `${L.slice(0, -1).join(', ')} und ${L[L.length - 1]}`);
/** Modellbau: Was wird eingesetzt? Je Größe eine Zeile mit Name, Zahl, Maßen und den Stellen am Haus, für die sie passt. */
export function einsatzliste(M) {
  const L = new Map(); for (const t of M.teile) { if (!t.einsatz || t.auf) continue; const { name, art, ort } = t.einsatz, b = t.alles || t.kasten; if (!L.has(name)) L.set(name, { name, art, zahl: 0, b: b[3] - b[0], h: b[4] - b[1], orte: new Map() }); const q = L.get(name); q.zahl++; q.orte.set(ort, (q.orte.get(ort) || 0) + 1); }
  const folge = ['Fenster', 'Terrassentür', 'Haustür', 'Garagentor', 'Gaubenfenster', 'Dachfenster', 'Wintergartenfenster', 'Fensterladen', 'Fachwerk'], klein = (o) => (/^(Vorn|Rechts|Hinten|Links)$/.test(o) ? o.toLowerCase() : o.replace(/, (Vorn|Rechts|Hinten|Links)$/, (x) => x.toLowerCase()));
  return [...L.values()].sort((a, b) => folge.indexOf(a.art) - folge.indexOf(b.art) || a.name.localeCompare(b.name, 'de', { numeric: true })).map((q) => ({ ...q, orte: [...q.orte].map(([o, n]) => (q.orte.size > 1 || n > 1 ? `${n}× ${klein(o)}` : klein(o))).join(', ') }));
}
/** Schritte zum Zusammenbau im Modellbau. */
function modellbau(M) {
  const { P, p, teile } = M, hat = (x) => teile.some((t) => t.id.startsWith(x)), art = (r) => teile.some((t) => t.einsatz && r.test(t.einsatz.art)), N = P.neben.filter((B) => B.dach), mehr = N.length > 0, { platte } = p.modell, Z = [], klinker = [P, ...N].some((B) => [B.p.fassade.unten, B.p.fassade.oben].includes('klinker'));
  Z.push(`Den Druckrand unten ${mehr ? 'an allen Gebäuden' : 'am Haus'} abziehen und die Kante glätten.${teile.some((t) => t.rand === 3) ? ' Auch kleine Dächer und Vordächer haben einen schmalen Rand.' : ''}`);
  if (M.roh.stege) Z.push('In breiten Öffnungen stehen dünne Stützen, die beim Drucken den Sturz halten. Mit dem Seitenschneider herausbrechen.');
  Z.push(`Wenn du magst, jetzt bemalen.${klinker ? ' Klinker wirkt echter, wenn du verdünnte hellgraue Farbe aufstreichst und gleich wieder abwischst, sie bleibt in den Fugen.' : ''} Soll das Haus leuchten, streich es innen schwarz, sonst scheint das Licht durch die Wände.`);
  if (art(/^(Fenster|Terrassentür|Haustür|Garagentor|Wintergartenfenster)$/)) Z.push(`Fenster und Türen von außen in ihre Öffnungen setzen, die flache Seite nach innen. Ein Tropfen Kleber an der Kante hält sie. Gleicher Name heißt gleiche Größe, die Liste der Teile sagt, wohin sie gehören.${p.modell.farben.glas === 'offen' ? ' Die Rahmen sind offen: Dahinter gehört klare Folie.' : ''}`);
  if (art(/^Fachwerk/)) Z.push('Fachwerk in die flachen Felder der Wände kleben. An den Hausecken stoßen zwei Gitter mit schrägen Kanten aneinander.');
  if (art(/^Fensterladen/)) Z.push('Fensterläden in die flachen Mulden neben den Fenstern kleben.');
  if (art(/^Gaubenfenster/)) Z.push('Gaubenfenster von vorn in die Taschen im Dach kleben, die schräge Kante nach oben.');
  if (art(/^Dachfenster/)) Z.push('Dachfenster von oben in die Mulden im Dach kleben.');
  if (hat('vordach')) Z.push('Vordach mit den zwei Zapfen in die Löcher über der Haustür stecken und festkleben.');
  if (hat('balkon')) Z.push('Balkon mit den zwei Zapfen in die Löcher unter der Balkontür stecken und festkleben.');
  if (hat('grenze')) Z.push(`${p.garten.grenze === 'zaun' ? 'Zaunstreifen' : 'Mauerstreifen'} in die Nuten am Rand der Grundplatte stecken und festkleben, die glatte Seite nach innen. Die Länge verrät den Platz.`);
  if (hat('weg')) Z.push('Die grauen Wege in die flachen Mulden im Rasen kleben.');
  if (hat('carport')) Z.push(platte ? 'Carport mit den vier Pfosten in die Löcher der Grundplatte stecken.' : 'Carport umdrehen und auf seine vier Pfosten an seinen Platz stellen.');
  if (platte) Z.push(mehr ? 'Alle Gebäude über die Kragen auf die Grundplatte stülpen.' : 'Haus über den Kragen auf die Grundplatte stülpen.');
  const an = [P, ...N].some((B) => B.anbauten.some((a) => a.art !== 'quer')), dt = P.echt ? P.echt.teile.length : 1; Z.push(`${dt > 1 ? `Die ${dt} Dachteile einzeln aufsetzen, die niedrigen zuerst` : 'Dach aufsetzen'}: Die Nut auf der Unterseite greift in die Feder auf der Hauswand.${mehr || an ? ` Die Dächer der ${reihe([...(an ? ['Anbauten'] : []), ...(mehr ? ['Nebengebäude'] : [])])} genauso.` : ''} Ohne Kleber bleibt es abnehmbar.`);
  if (!platte) Z.push('Das Haus ist unten offen, eine LED aus dem Modellbahnhandel passt darunter.');
  if (hat('auto')) Z.push('Auto auf seinen Platz stellen, ein Tropfen Kleber hält es.');
  return Z;
}
/** Schritte zum Zusammenbau in der richtigen Reihenfolge. */
export function zusammenbau(M) {
  if (M.mo) return modellbau(M);
  const { P, p, teile } = M, hat = (x) => teile.some((t) => t.id.startsWith(x)), Z = [], N = P.neben.filter((B) => B.dach), kerzen = P.teelichter.length + N.reduce((a, B) => a + B.teelichter.length, 0), mehr = N.length > 0;
  Z.push(`Den Druckrand unten ${mehr ? 'an allen Gebäuden' : 'am Haus'} abziehen und die Kante glätten, sonst ${mehr ? 'sitzen sie' : 'sitzt es'} nicht in der Grundplatte.${P.kabel ? ' Mit Kabelausgang läuft der Rand auch innen entlang.' : ''}${teile.some((t) => t.rand === 3) ? ' Auch kleine Dächer und Vordächer haben einen schmalen Rand.' : ''}`);
  if (hat('fenster')) Z.push('Dachfenster von außen ins Dach klicken: erst oben unter die Dachhaut schieben, dann unten andrücken. Die Seite mit dem Spalt gehört nach unten.');
  if (hat('front')) Z.push('Gaubenfenster von vorn in die Taschen im Dach drücken, sie klemmen von selbst. Die schräge Kante gehört nach oben. Sitzt eines locker, hilft ein kleiner Tropfen Sekundenkleber.');
  if (hat('vordach')) Z.push('Vordach mit den zwei Zapfen in die Löcher über der Haustür stecken, bei Bedarf mit einem Tropfen Kleber.');
  if (hat('balkon')) Z.push('Balkon mit den zwei Zapfen in die Löcher unter der Balkontür stecken, bei Bedarf mit einem Tropfen Kleber.');
  if (hat('grenze')) Z.push(`${p.garten.grenze === 'zaun' ? 'Zaunstreifen' : 'Mauerstreifen'} in die Nuten am Rand der Grundplatte stecken und festkleben, die glatte Seite nach innen. Die Länge verrät den Platz.`);
  if (hat('weg')) Z.push('Die grauen Wege in die flachen Mulden im Rasen kleben.');
  if (hat('carport')) Z.push('Carport mit den vier Pfosten in die Löcher der Grundplatte stecken.');
  if (P.kabel) Z.push(`Kabel der Lichterkette oder USB-LED ${SEITEN[P.kabel.seite].toLowerCase()} durch den Ausschnitt unten in der Wand legen, bevor das Haus auf die Platte kommt.`);
  Z.push(mehr ? `Haus${N.length === 1 && N[0].klein ? ` und ${N[0].name}` : ' und Nebengebäude'} über die Kragen auf die Grundplatte stülpen. Alles bleibt abnehmbar.` : 'Haus über den Kragen auf die Grundplatte stülpen. Es bleibt abnehmbar.');
  if (kerzen) Z.push(`${kerzen === 1 ? 'LED-Teelicht in die Mulde' : `${{ 2: 'Zwei', 3: 'Drei', 4: 'Vier', 5: 'Fünf' }[kerzen] || kerzen} LED-Teelichter in die Mulden`} stellen, dafür das Dach abheben. Nur LED, keine echte Kerze: PLA wird ab etwa 55 °C weich und kann brennen.`);
  const teil = P.echt ? P.echt.teile.length : 1; if (P.echt) Z.push(teil > 1 ? `Die ${teil} Dachteile einzeln aufsetzen, die niedrigen zuerst. Jedes passt nur an seinen Platz: Die Nut greift in die Feder auf der Hauswand.` : 'Dach von oben aufsetzen: Die Nut greift in die Feder auf der Hauswand.');
  else Z.push(P.dach.typ === 'kappe' ? `Dach von oben aufsetzen: Die Nut greift in die Feder auf der Hauswand${P.dach.ende.every((e) => e === 'walm') ? '' : ', die Giebel gleiten in ihre Schlitze'}.` : 'Dach auflegen: Die Nut auf der Unterseite greift in die Feder auf der Hauswand.');
  const an = [P, ...N].some((B) => B.anbauten.some((a) => a.art !== 'quer')); if (mehr || an) Z.push(`Die Dächer der ${reihe([...(an ? ['Anbauten'] : []), ...(mehr ? ['Nebengebäude'] : [])])} genauso auflegen.`);
  if (hat('auto')) Z.push('Auto auf seinen Platz stellen, ein Tropfen Kleber hält es.');
  return Z;
}

/** Bambu-Studio-Projekt: je Platte eine Farbe oder Farbwechsel, die für die ganze Platte an derselben Schichtgrenze liegen. */
export function projektdatei(M, thumbs = null) {
  const F = M.filamente, slot = (id) => F.findIndex((f) => f.id === id) + 1, T = (id) => M.teile.find((t) => t.id === id);
  const plates = M.platten.map((pl) => ({
    name: pl.name, tower: null,
    objects: pl.items.map((it) => {
      const ts = it.teile.map(T), dreh = (q) => { if (!it.dreh) return q; const o = new Float32Array(q.length); for (let i = 0; i < q.length; i += 3) { o[i] = -q[i + 1]; o[i + 1] = q[i]; o[i + 2] = q[i + 2]; } return o; };
      return { name: ts[0].id === 'platte' ? 'Grundplatte mit Garten' : ts[0].einsatz ? ts[0].einsatz.name : ts[0].name, x: (it.rect[0] + it.rect[2]) / 2, y: (it.rect[1] + it.rect[3]) / 2, settings: einstellungen(M, pl, ts[0], it.rect), parts: ts.map((t) => ({ name: t.name, slot: slot(t.farbe), positions: dreh(t.positions), indices: t.indices })) };
    }),
  }));
  return writeProject({ title: titel(M.p), plates, thumbs: thumbs ? plates.map((_, i) => (i ? null : thumbs)) : null, description: `${titel(M.p)}, ${M.mo ? `Modell im Maßstab ${massstabText(M.p)}` : `Lichthaus im Maßstab 1:${Math.round(1000 / M.P.k)}`}. Eigenes Design (Hausgenerator ${VERSION}, 3D-Druckservice Rostock).`, filaments: F.map((f) => ({ color: f.color, label: f.label, kind: f.kind })), process: { enable_prime_tower: '0' } });
}

/** STL-Dateien, je Teil und Farbe eine. Gleiche Teile zum Einsetzen liegen nur einmal bei, die Stückzahl steht im Namen. */
export function stlZip(M) {
  const files = {}, zahl = {}, nr = {}, da = new Set(), T = M.teile.filter((t) => { if (!t.einsatz) return true; if (da.has(t.name)) return false; da.add(t.name); return true; }); for (const t of T) zahl[t.name] = (zahl[t.name] || 0) + 1;
  for (const t of T) { nr[t.name] = (nr[t.name] || 0) + 1; const f = M.filamente.find((x) => x.id === t.farbe), n = t.einsatz && t.einsatz.zahl > 1 ? `_${t.einsatz.zahl}x` : zahl[t.name] > 1 ? `_${nr[t.name]}` : ''; files[`${safeName(t.name)}${n}_${safeName(f.label)}.stl`] = writeSTL([{ positions: t.positions, indices: t.indices, offset: [0, 0, 0] }]); }
  return zipSync(files, { level: 6 });
}

export function bericht(M, probleme, rw) {
  const { p, P } = M, H = p.haus, m = (v) => fmt(v, 2), L = [], q = (t, v) => L.push(`${t}: ${v}`);
  L.push(`Hausgenerator ${VERSION} – Prüfbericht`, `Erstellt: ${new Date().toISOString()}`, '');
  q('Projekt', titel(p)); q('Charge', p.charge || standardCharge()); q('Haus', `${m(H.l)} × ${m(H.b)} m, ${H.g === 1 ? '1 Vollgeschoss' : `${H.g} Vollgeschosse`} zu ${m(H.gh)} m, Kniestock ${m(H.ks)} m, Sockel ${m(H.sh)} m`);
  q('Dach', `${H.echt ? `${H.echt.F.length === 1 ? 'eine Fläche' : `${H.echt.F.length} Flächen`} nach den amtlichen 3D-Daten` : `${DACHFORMEN[p.dach.form]}${P.dach.p ? `, ${fmt(P.dach.p, 0)}°` : ''}`}, ${DECKUNGEN[p.dach.deckung]}`); q('Fassade', `${FASSADEN[p.fassade.unten]} / ${FASSADEN[p.fassade.oben]}`);
  if (P.gauben.length) q('Gauben', P.gauben.map((g) => `${GAUBEN[g.art]} ${SEITEN[g.seite].toLowerCase()}`).join(', ')); if (p.anbauten.length) q('Anbauten', p.anbauten.map((a) => `${ANBAUTEN[a.art]} ${SEITEN[a.seite].toLowerCase()}`).join(', '));
  if (P.dachfenster.length) q('Dachfenster', `${P.dachfenster.length}, zum Einklicken`); if (P.vordaecher.length) q('Vordach', P.vordaecher.map((v) => SEITEN[v.seite].toLowerCase()).join(', '));
  if (P.neben.length) q('Nebengebäude', P.neben.map((B) => `${B.name} ${m(B.L / P.k)} × ${m(B.B / P.k)} m${B.dach ? (B.teelichter.length ? ', beleuchtet' : B.kabel ? ', mit Kabelausgang' : ', dunkel') : ''}`).join('; '));
  if (P.hang) q('Gelände', hangText(P.p.garten.hang, H.l, H.b).replace('Hang: ', '')); if (['zaun', 'mauer'].includes(p.garten.grenze)) q('Grundstück', GRENZE[p.garten.grenze]); if (P.wagen) q('Auto', AUTOS[P.wagen.art]); const W = [p.winter.schnee && 'Schnee', p.winter.fenster && 'Weihnachtsfenster', p.winter.kette && 'Lichterkette'].filter(Boolean); if (W.length) q('Winter', W.join(', '));
  if (p.quelle) q('Maße aus', p.quelle);
  const mo = !!M.mo, gp = `${fmt(P.platte.x1 - P.platte.x0, 0)} × ${fmt(P.platte.y1 - P.platte.y0, 0)} mm`;
  if (mo) L.push('', `Modellbau im Maßstab ${massstabText(p)}, Haus ${fmt(P.L)} × ${fmt(P.B)} mm, ${p.modell.platte ? `Grundplatte ${gp}` : 'ohne Grundplatte'}`, `Wand ${m(DRUCK.wand)} mm, Fenster sitzen ${m(MODELL.tasche)} mm tief mit ${m(MODELL.luft)} mm Luft je Seite, Türen und Tore ${m(MODELL.tuer)} mm tief, Dachspiel ${m(DRUCK.dachSpiel)} mm`, '', 'Zum Einsetzen:', ...einsatzliste(M).map((q) => `  ${q.zahl}× ${q.name}, ${fmt(q.b)} × ${fmt(q.h)} mm: ${q.orte}`));
  else L.push('', `Maßstab 1:${Math.round(1000 / P.k)}, längste Hausseite ${P.groesse} mm, Grundplatte ${gp}`, `Wand ${m(DRUCK.wand)} mm, Fensterscheiben ${m(DRUCK.scheibe)} mm, Dachspiel ${m(DRUCK.dachSpiel)} mm, Spiel am Kragen ${m(DRUCK.spiel)} mm`);
  if (P.teelichter.length) L.push(`${P.teelichter.length} Teelichtmulde${P.teelichter.length > 1 ? 'n' : ''} Ø ${m(DRUCK.teelicht)} mm, darüber ${fmt(P.lichtHoehe, 0)} mm Platz`);
  if (P.kabel) L.push(`Kabelausgang ${SEITEN[P.kabel.seite].toLowerCase()}, ${m(DRUCK.kabel)} mm breit`);
  const schon = new Set(); L.push('', 'Teile:'); for (const t of M.teile) { if (t.einsatz) { if (schon.has(t.name)) continue; schon.add(t.name); } const b = t.kasten, f = M.filamente.find((x) => x.id === t.farbe); L.push(`  ${t.einsatz && t.einsatz.zahl > 1 ? `${t.einsatz.zahl}× ` : ''}${t.name}: ${fmt(b[3] - b[0])} × ${fmt(b[4] - b[1])} × ${fmt(b[5] - b[2])} mm, ${fmt(t.vol / 1000, t.einsatz ? 2 : 1)} cm³, ${t.indices.length / 3} Dreiecke, ${f.label} (${{ 'PLA-Matte': 'PLA Matte', 'PLA-Translucent': 'PLA Translucent' }[f.kind] || 'PLA Basic'})`); }
  L.push('', 'Druckplatten (Richtwerte aus Testschnitten, noch nicht an echten Drucken geprüft):'); rw.platten.forEach((x, i) => L.push(`  ${i + 1}. ${x.name}: etwa ${hm(x.zeit)}, ${x.g} g, ${M.platten[i].slots.map((s) => M.filamente[s - 1].label).join(' und ')}`)); L.push(`  Zusammen etwa ${hm(rw.zeit)} und ${rw.g} g, ${rw.wechsel} Farbwechsel`);
  if (mo) L.push('', `Druckeinstellungen in der Projektdatei: Prozess 0,20 mm Standard; Häuser und Dächer ${fmt(+p.druck.schicht, 2)} mm Schichten, Hauswände voll, Arachne, Naht hinten, Hauskörper mit 5 mm Rand; alles zum Einsetzen 0,20 mm. Auf jeder Platte wechseln alle Teile in derselben Schicht die Farbe. Textured PEI Plate, keine Stützen, kein Reinigungsturm.`);
  else L.push('', `Druckeinstellungen in der Projektdatei: Prozess 0,20 mm Standard; Haus und weiße Teile ${fmt(+p.druck.schicht, 2)} mm Schichten, nur Wände, Arachne, Naht hinten, ${P.neben.some((B) => B.dach) ? 'Gebäude' : 'Haus'} mit 5 mm Rand; Dächer und Platte 0,20 mm.${p.winter.schnee ? ' Dächer mit Schnee wechseln einmal die Farbe, alle Teile einer Platte in derselben Schicht.' : ''} Textured PEI Plate, keine Stützen, kein Reinigungsturm.`);
  L.push('', 'Zusammenbau:', ...zusammenbau(M).map((s) => '  - ' + s)); L.push('', 'Hinweise:', ...(M.hinweise.length ? M.hinweise.map((h) => '  - ' + h.text) : ['  keine'])); L.push('', 'Prüfung:', ...(probleme.length ? probleme.map((s) => '  - ' + s) : ['  ohne Fehler']));
  L.push('', 'Recht: eigenes Design aus dem Hausgenerator. Keine bekannten Bauwerke nachbauen und verkaufen, solange der Architekt noch keine 70 Jahre tot ist (Wissensspeicher 04).', mo ? `Beim Verkauf gehört „Für Sammler ab 14 Jahren“ auf die Verpackung, sonst kann ein Modell als Spielzeug gelten (Wissensspeicher 03).${p.modell.platte ? '' : ' Ohne Grundplatte stehen dort auch Hersteller und Charge.'}` : 'Dekoration für Erwachsene, kein Spielzeug und kein Puppenhaus. Verkauf ohne Teelicht und Batterien (Wissensspeicher 03).');
  if (p.quelle) L.push('Quellenangabe bei Häusern aus der Adresssuche: siehe „Maße aus“, bitte mitgeben.');
  return L.join('\n');
}

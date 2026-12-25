// params.js – Farben, Haustypen, Standardwerte und Grenzen des Hausgenerators.
// Ohne Geometriekern, damit Oberfläche, Rechenprozess und Tests dieselben Angaben nutzen.
// Alle Hausmaße in Metern, alle Druckmaße in Millimetern.

export const VERSION = '1.5';

/** Druckwerte (mm) – fest hinterlegt; nach dem ersten Probedruck hier anpassen. */
export const DRUCK = {
  wand: 2.4, // Hauswand: glimmt nur (zwei Schleifen je Seite plus Füllbahnen)
  scheibe: 0.8, // Fensterscheibe: leuchtet hell (zwei Bahnen)
  scheibeMatt: 1.1, // einzelne Fenster etwas dunkler, wie in echt nicht überall Licht brennt
  tuerblatt: 1.5, // Haustür, Garagentor
  laibung: 0.8, // so tief liegt die Scheibe von außen
  rahmen: 0.4, // so tief liegen Rahmen und Sprossen
  sprosse: 1.0, // schmalste Sprosse
  stufe: 0.4, // Raster der Tiefe: Fugen und Rahmen 0,4 mm, Scheiben 0,8 mm; dazwischen Schrägen von 45°
  rasen: 0.8, // Dicke der Rasenschicht, so tief steht das Haus in der Grundplatte
  platte: 3.2, // Grundplatte unter dem Rasen
  kragen: 1.6, kragenHoehe: 2.4, // Kragen, über den das Haus gestülpt wird
  spiel: 0.3, // Luft je Seite zwischen Haus und Kragen
  dachSpiel: 0.2, // Luft zwischen Hauswand und Dach
  dachhaut: 2.2, // Dicke der Dachfläche (senkrecht zur Schräge)
  traufkante: 1.0, // senkrechte Kante an der Traufe, liegt auf dem Druckbett
  feder: 1.0, federHoehe: 1.2, // Feder oben auf der Hauswand, greift in die Nut im Dach
  plattenFeder: 1.0, // Feder unter Flach- und Pultdächern
  giebelAb: 40, // Dachüberstand am Giebel erst ab dieser Neigung (flacher hängt er beim Druck in der Luft)
  teelicht: 40.5, teelichtTief: 2.0, // Mulde für LED-Teelichter bis Ø 40 mm
  kabel: 6, // Breite des Kabelausgangs unten in der Wand (auf Wunsch)
  gravur: 0.4, // Hersteller und Charge auf der Unterseite
};

const M = (id, label, color) => ({ id, label, color, kind: 'PLA-Matte' });
const B = (id, label, color) => ({ id, label, color, kind: 'PLA' });
/** Hauswände, Fenster und Gaubenfronten: immer Jadeweiß, wie die Lithophanien (Wissensspeicher Dokument 10). */
export const HAUSFARBE = B('jadeweiss', 'Jadeweiß', '#FFFFFF');
/** Filamente der Standardpalette (Wissensspeicher Dokument 08): PLA Matte, kräftige Töne in PLA Basic. */
export const PALETTE = [
  M('terrakotta', 'Terrakotta', '#B15533'), M('rot', 'Rot', '#DE4343'), M('braun', 'Braun', '#AE835B'), M('schwarz', 'Schwarz', '#000000'),
  M('grau', 'Grau', '#9B9EA0'), M('marineblau', 'Marineblau', '#0078BF'), M('dunkelgruen', 'Dunkelgrün', '#68724D'), M('gruen', 'Grün', '#61C680'),
  M('beige', 'Beige', '#E8DBB7'), M('weiss', 'Weiß', '#FFFFFF'), M('eisblau', 'Eisblau', '#A3D8E1'), B('rotbasic', 'Rot kräftig', '#C12E1F'),
];
/** Durchsichtige Fensterscheiben im Modellbau. */
export const KLAR = { id: 'klar', label: 'Transparent', color: '#DCE9EF', kind: 'PLA-Translucent' };
export const farbeVon = (id) => (id === HAUSFARBE.id ? HAUSFARBE : id === KLAR.id ? KLAR : PALETTE.find((f) => f.id === id) || (/^#[0-9a-f]{6}$/i.test(id) ? { id, label: 'Eigene Farbe', color: id.toUpperCase(), kind: 'PLA' } : PALETTE[0]));

/** Farbe auf dem Bildschirm: reines Schwarz und Weiß etwas zurückgenommen, sonst verschwindet das Relief. */
export const anzeige = (hex) => (hex === '#000000' ? '#26282b' : hex === '#FFFFFF' ? '#efece4' : hex);

export const SEITEN = { v: 'Vorn', r: 'Rechts', h: 'Hinten', l: 'Links' };
export const SEITENFOLGE = ['v', 'r', 'h', 'l']; // gegen den Uhrzeigersinn, von oben gesehen
/** Mögliche Dachneigungen in Grad. */
export const NEIGUNG = { sattel: [15, 60], krueppel: [30, 60], walm: [18, 55], zelt: [18, 50], mansard: [60, 75], pult: [3, 30], flach: [0, 0] };
/** Dasselbe für Häuser aus der Adresssuche, deren Dach auf dem echten Grundriss entsteht (haus/dachkoerper.js). */
export const NEIGUNG_ECHT = { sattel: [10, 65], krueppel: [20, 65], walm: [10, 60], zelt: [10, 60], mansard: [55, 80], pult: [3, 35], flach: [0, 0] };
export const DACHFORMEN = { sattel: 'Satteldach', krueppel: 'Krüppelwalm', walm: 'Walmdach', zelt: 'Zeltdach', mansard: 'Mansarddach', pult: 'Pultdach', flach: 'Flachdach' };
export const DECKUNGEN = { pfannen: 'Dachpfannen', schiefer: 'Schiefer', reet: 'Reet', blech: 'Blech', glatt: 'Glatt' };
export const FASSADEN = { putz: 'Putz', klinker: 'Klinker', fachwerk: 'Fachwerk', holz: 'Holz' };
export const FENSTERARTEN = { kreuz: 'Kreuz', sprossen: 'Sprossen', zwei: 'Zwei Flügel', eins: 'Ein Flügel' };
/** Öffnungen: Standardmaße Breite × Höhe und Brüstung in m. */
export const OEFFNUNGEN = {
  fenster: { label: 'Fenster', b: 1.2, h: 1.35, br: 0.9 },
  bogen: { label: 'Bogenfenster', b: 1.1, h: 1.5, br: 0.85 },
  rund: { label: 'Rundfenster', b: 0.8, h: 0.8, br: 1.3 },
  terrasse: { label: 'Terrassentür', b: 2.0, h: 2.15, br: 0 },
  tuer: { label: 'Haustür', b: 1.1, h: 2.15, br: 0 },
  tor: { label: 'Garagentor', b: 2.4, h: 2.1, br: 0 },
};
export const GAUBEN = { schlepp: 'Schleppgaube', sattel: 'Giebelgaube', flach: 'Flachdachgaube', zwerch: 'Friesengiebel' };
export const ANBAUTEN = { anbau: 'Anbau', quer: 'Querbau', garage: 'Garage', winter: 'Wintergarten', carport: 'Carport', erker: 'Erker' };
export const ANBAUDACH = { flach: 'Flach', pult: 'Pult', sattel: 'Sattel', krueppel: 'Krüppelwalm', walm: 'Walm', mansard: 'Mansard' };
/** Dachneigung der Anbauten: kleinste, größte, übliche. Passt das Dach damit nicht unter die Traufe des Hauses, wird es flacher. */
export const ANBAUNEIGUNG = { flach: [0, 0, 0], pult: [6, 30, 14], sattel: [24, 55, 40], krueppel: [30, 55, 44], walm: [18, 50, 35], mansard: [60, 75, 68] };
export const BAEUME = { keine: 'Keine', wenige: 'Wenige', viele: 'Viele' };
/** Freistehende Gebäude auf derselben Grundplatte. */
export const NEBEN = { garage: 'Garage', schuppen: 'Schuppen', carport: 'Carport', haus: 'Haus' };
export const VORDACH = { kein: 'Keins', giebel: 'Giebel', pult: 'Schräg', flach: 'Flach' };
export const GRENZE = { keine: 'Offen', hecke: 'Hecke', zaun: 'Zaun', mauer: 'Mauer' };
export const AUTOS = { kein: 'Keins', klein: 'Kleinwagen', kombi: 'Kombi', bus: 'Transporter' };

// ---------------------------------------------------------------------------
// Modellbau: dasselbe Haus genau im Maßstab, in seinen Farben und mit Fenstern zum Einsetzen
// ---------------------------------------------------------------------------
export const MODI = { licht: 'Lichthaus', modell: 'Modellbau' };
/** Übliche Maßstäbe (Nenner, Name): Modellbahnen nach NEM 010. 1:100 nehmen viele Bausätze für H0 und TT zugleich. */
export const MASSSTAEBE = [[87, 'H0'], [120, 'TT'], [160, 'N'], [220, 'Z'], [100, 'H0 und TT'], [45, 'Spur 0']];
export const MASSSTAB = [20, 250]; // kleinster und größter Nenner
/** Druckwerte (mm) für den Modellbau – fest hinterlegt; nach dem ersten Probedruck hier anpassen. */
export const MODELL = {
  tasche: 1.8, auflage: 0.7, // so tief sitzt ein Fenster von außen in der Wand; so breit ist die Kante dahinter, an der es anliegt
  glas: 0.4, sprosse: 0.8, rahmen: 1.2, // Fenster liegend gedruckt: Höhe der Scheibe (zwei Schichten), der Sprossen und des Rahmens
  tuer: 1.4, blatt: 1.0, // Türen und Tore: Tiefe der Tasche (dahinter bleibt die Wand geschlossen) und Dicke
  luft: 0.12, luftOben: 0.25, // Luft je Seite und unter dem Sturz: Dort hängt die Brücke beim Drucken etwas durch
  fuge: 0.25, // Stufe des Reliefs: Fugen und Faschen 0,25 mm, Sockel 0,5 mm
  gitter: 0.6, versenkt: 0.4, // Fachwerk: Dicke des Balkengitters und wie tief es in der Wand liegt
  laden: 1.0, // Dicke der Fensterläden
  dach: 0.8, // Tiefe der Tasche für ein Dachfenster
};
/** Farben, die nur im Modellbau vorkommen. „wand“ = wie die Wand, „rahmen“ = wie die Fensterrahmen. */
export const MODELLFARBEN = { sockel: 'grau', rahmen: 'weiss', glas: 'eisblau', tuer: 'rahmen', tor: 'rahmen', laden: 'dunkelgruen', balken: 'schwarz', dachfenster: 'rahmen' };
/** Farbe der Wände, solange niemand eine andere wählt. */
export const WANDFARBE = { putz: 'beige', klinker: 'terrakotta', fachwerk: 'weiss', holz: 'braun' };
/** Farben eines Gebäudes im Modellbau: Sockel, Wände unten und oben. */
export function wandfarben(p) { const F = p.fassade, unten = F.farbe || WANDFARBE[F.unten], oben = F.farbeOben || (F.oben === F.unten ? unten : WANDFARBE[F.oben]), s = p.modell.farben.sockel; return { sockel: s === 'wand' ? unten : s, unten, oben }; }
/** Farbe eines Bauteils im Modellbau (Schlüssel aus MODELLFARBEN). */
export const modellfarbe = (p, k) => { const f = p.modell.farben; return f[k] === 'rahmen' ? f.rahmen : f[k]; };

// ---------------------------------------------------------------------------
// Vorlagen
// ---------------------------------------------------------------------------
const G0 = { rand: 2.2, hang: { x: 0, y: 0 }, weg: true, terrasse: true, grenze: 'hecke', auto: 'kein', baeume: 'wenige', wuerfel: 1 };
export const DEFAULTS = {
  groesse: 120, // längste Seite des Haupthauses im Modell (mm)
  haus: { l: 11, b: 9, g: 1, gh: 2.8, sh: 0.3, ks: 0.7 }, // Länge (vorn), Breite (Tiefe), Geschosse, Geschosshöhe, Sockel, Kniestock
  dach: { form: 'sattel', neigung: 42, dreh: 0, ueber: 0.4, deckung: 'pfannen' },
  gauben: [], // { art, seite, x (0…1), b (m) }
  dachfenster: [], // { seite, x (0…1), y (0 Traufe … 1 First), b, h (m) }
  schornstein: { an: true, x: 0.72, y: 0.4 },
  fassade: { unten: 'putz', oben: 'putz', laeden: false, fenster: 'kreuz' },
  seiten: { v: { auto: true, n: 2, tuer: 0.5 }, r: { auto: true, n: 2 }, h: { auto: true, n: 3 }, l: { auto: true, n: 2 } },
  anbauten: [], // { art, seite, x (0…1), b, t, h, dach }
  balkone: [], // { seite, g, x (0…1), b, t }
  vordach: 'kein', // über den Haustüren
  neben: [], // freistehende Gebäude mit denselben Angaben wie das Haupthaus, siehe normNeben; x, y = Mitte in m, vom Haupthaus aus (rechts, hinten), w = Drehung in Grad
  winter: { schnee: false, fenster: false, kette: false },
  garten: { ...G0 },
  licht: { teelicht: true, kabel: false, gardinen: true, wuerfel: 3 },
  text: { vorn: '', nummer: '', unten1: '', unten2: '' },
  farben: { dach: 'terrakotta', platte: 'grau', garten: 'gruen', balkon: 'haus', carport: 'dach', grenze: 'haus', auto: 'dach', schnee: 'weiss' },
  druck: { schicht: '0.16' },
  hersteller: '3D-Druckservice Rostock', charge: '',
  quelle: '', // Datenquelle, wenn die Maße aus der Adresssuche kommen
};
/** Schichthöhe der Hauswände (mm): feiner = ruhigeres Licht, gröber = schneller. Dach und Platte immer 0,20 mm. */
export const SCHICHTEN = { '0.12': 'Fein 0,12', '0.16': 'Mittel 0,16', '0.2': 'Schnell 0,20' };

const V = (id, label, o) => ({ id, label, o });
/** Haustypen zum Loslegen – allgemeine Formen, keine echten Gebäude. */
export const VORLAGEN = [
  V('efh', 'Einfamilienhaus', { gauben: [{ art: 'schlepp', seite: 'v', x: 0.27, b: 1.7 }, { art: 'schlepp', seite: 'v', x: 0.73, b: 1.7 }], schornstein: { an: true, x: 0.62, y: 0.5 } }),
  V('friesen', 'Friesenhaus', {
    haus: { l: 13, b: 8.4, g: 1, gh: 2.7, sh: 0.25, ks: 0.3 }, dach: { form: 'krueppel', neigung: 48, dreh: 0, ueber: 0.35, deckung: 'reet' },
    gauben: [{ art: 'zwerch', seite: 'v', x: 0.5, b: 3.7 }], fassade: { unten: 'klinker', oben: 'klinker', laeden: false, fenster: 'sprossen' }, farben: { dach: 'braun' },
    seiten: { v: { auto: true, n: 4, tuer: 0.5 }, r: { auto: true, n: 2 }, h: { auto: true, n: 4 }, l: { auto: true, n: 2 } }, schornstein: { an: true, x: 0.3, y: 0.5 },
  }),
  V('fachwerk', 'Fachwerkhaus', {
    haus: { l: 12, b: 8.4, g: 2, gh: 2.6, sh: 0.3, ks: 0.2 }, dach: { form: 'sattel', neigung: 50, dreh: 0, ueber: 0.4, deckung: 'pfannen' },
    fassade: { unten: 'fachwerk', oben: 'fachwerk', laeden: false, fenster: 'sprossen' }, seiten: { v: { auto: true, n: 4, tuer: 0.5 }, r: { auto: true, n: 2 }, h: { auto: true, n: 4 }, l: { auto: true, n: 2 } },
    schornstein: { an: true, x: 0.35, y: 0.5 },
  }),
  V('villa', 'Stadtvilla', {
    haus: { l: 10, b: 10, g: 2, gh: 2.8, sh: 0.3, ks: 0 }, dach: { form: 'zelt', neigung: 28, dreh: 0, ueber: 0.5, deckung: 'pfannen' }, farben: { dach: 'schwarz' },
    fassade: { unten: 'putz', oben: 'putz', laeden: false, fenster: 'zwei' }, schornstein: { an: true, x: 0.66, y: 0.62 },
    seiten: { v: { auto: true, n: 3, tuer: 0.5 }, r: { auto: true, n: 2 }, h: { auto: true, n: 3 }, l: { auto: true, n: 3 } },
    anbauten: [{ art: 'garage', seite: 'r', x: 0.85, b: 6, t: 3.2, h: 2.7, dach: 'flach' }],
  }),
  V('altbau', 'Stadthaus', {
    haus: { l: 11, b: 11, g: 3, gh: 3.3, sh: 0.6, ks: 0.1 }, dach: { form: 'mansard', neigung: 68, dreh: 0, ueber: 0.2, deckung: 'schiefer' }, farben: { dach: 'schwarz' },
    gauben: [{ art: 'sattel', seite: 'v', x: 0.2, b: 1.5 }, { art: 'sattel', seite: 'v', x: 0.5, b: 1.5 }, { art: 'sattel', seite: 'v', x: 0.8, b: 1.5 }],
    fassade: { unten: 'klinker', oben: 'putz', laeden: false, fenster: 'zwei' }, seiten: { v: { auto: true, n: 5, tuer: 0.5 }, r: { auto: true, n: 3 }, h: { auto: true, n: 5 }, l: { auto: true, n: 3 } },
    balkone: [{ seite: 'v', g: 1, x: 0.5, b: 2.6, t: 1.2 }], schornstein: { an: true, x: 0.25, y: 0.5 },
  }),
  V('holz', 'Holzhaus', {
    haus: { l: 10, b: 8, g: 1, gh: 2.7, sh: 0.4, ks: 1.0 }, dach: { form: 'sattel', neigung: 40, dreh: 1, ueber: 0.45, deckung: 'blech' }, farben: { dach: 'rot' },
    fassade: { unten: 'holz', oben: 'holz', laeden: true, fenster: 'sprossen' }, seiten: { v: { auto: true, n: 2, tuer: 0.5 }, r: { auto: true, n: 2 }, h: { auto: true, n: 2 }, l: { auto: true, n: 2 } },
    balkone: [{ seite: 'v', g: 1, x: 0.5, b: 4, t: 1.4 }], schornstein: { an: true, x: 0.6, y: 0.62 },
  }),
  V('bungalow', 'Bungalow', {
    haus: { l: 12.5, b: 9.5, g: 1, gh: 2.8, sh: 0.3, ks: 0.1 }, dach: { form: 'walm', neigung: 30, dreh: 0, ueber: 0.6, deckung: 'pfannen' }, farben: { dach: 'braun' }, groesse: 140,
    fassade: { unten: 'putz', oben: 'putz', laeden: false, fenster: 'zwei' }, seiten: { v: { auto: true, n: 4, tuer: 0.4 }, r: { auto: true, n: 2 }, h: { auto: true, n: 3 }, l: { auto: true, n: 2 } },
    anbauten: [{ art: 'carport', seite: 'l', x: 0.3, b: 5.5, t: 3.2, h: 2.3, dach: 'flach' }], schornstein: { an: true, x: 0.6, y: 0.5 },
  }),
  V('modern', 'Flachdachhaus', {
    haus: { l: 12, b: 9, g: 2, gh: 2.9, sh: 0.1, ks: 0.2 }, dach: { form: 'flach', neigung: 0, dreh: 0, ueber: 0.12, deckung: 'glatt' }, farben: { dach: 'schwarz' },
    fassade: { unten: 'putz', oben: 'putz', laeden: false, fenster: 'eins' }, seiten: { v: { auto: true, n: 3, tuer: 0.18 }, r: { auto: true, n: 1 }, h: { auto: true, n: 3 }, l: { auto: true, n: 2 } },
    anbauten: [{ art: 'winter', seite: 'h', x: 0.75, b: 4.2, t: 2.8, h: 2.6, dach: 'flach' }], schornstein: { an: false, x: 0.5, y: 0.5 }, balkone: [{ seite: 'v', g: 1, x: 0.68, b: 4.4, t: 1.6 }],
  }),
  V('reihe', 'Doppelhaushälfte', {
    haus: { l: 7, b: 10.5, g: 2, gh: 2.75, sh: 0.3, ks: 0.4 }, dach: { form: 'sattel', neigung: 40, dreh: 0, ueber: 0.35, deckung: 'pfannen' }, farben: { dach: 'schwarz' }, groesse: 110,
    fassade: { unten: 'klinker', oben: 'putz', laeden: false, fenster: 'zwei' }, seiten: { v: { auto: true, n: 2, tuer: 0.72 }, r: { auto: true, n: 2 }, h: { auto: true, n: 2 }, l: { auto: true, n: 0 } },
    gauben: [{ art: 'flach', seite: 'v', x: 0.5, b: 2.8 }], schornstein: { an: true, x: 0.22, y: 0.5 },
  }),
  V('pult', 'Pultdachhaus', {
    haus: { l: 11, b: 8.5, g: 2, gh: 2.7, sh: 0.2, ks: 0 }, dach: { form: 'pult', neigung: 12, dreh: 0, ueber: 0.5, deckung: 'blech' }, farben: { dach: 'grau', platte: 'schwarz' },
    fassade: { unten: 'putz', oben: 'holz', laeden: false, fenster: 'eins' }, seiten: { v: { auto: true, n: 3, tuer: 0.25 }, r: { auto: true, n: 2 }, h: { auto: true, n: 3 }, l: { auto: true, n: 2 } },
    schornstein: { an: false, x: 0.5, y: 0.5 }, anbauten: [{ art: 'garage', seite: 'r', x: 0.2, b: 5.6, t: 3.2, h: 2.6, dach: 'flach' }],
  }),
];

// ---------------------------------------------------------------------------
// Prüfen und Ergänzen
// ---------------------------------------------------------------------------
const zahl = (v, lo, hi, def) => { const n = typeof v === 'string' && v.trim() === '' ? NaN : Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : def; };
const ganz = (v, lo, hi, def) => Math.round(zahl(v, lo, hi, def));
const wahl = (v, liste, def) => (typeof v === 'string' && Object.prototype.hasOwnProperty.call(liste, v) ? v : def);
const text = (s, n) => String(s ?? '').replace(/[\u0000-\u001f<>]/g, '').slice(0, n);
const farbe = (v, def) => (typeof v === 'string' && (PALETTE.some((f) => f.id === v) || /^#[0-9a-f]{6}$/i.test(v)) ? v : def);
const rund = (v, n = 2) => Math.round(v * 10 ** n) / 10 ** n + 0; // + 0 macht aus −0 eine 0
export const MAX_GAUBEN = 6, MAX_ANBAUTEN = 4, MAX_BALKONE = 4, MAX_OEFFNUNGEN = 48, MAX_NEBEN = 5, MAX_DACHFENSTER = 8;

export function normOeffnung(o0, g) {
  const o = o0 || {}, a = wahl(o.a, OEFFNUNGEN, 'fenster'), s = OEFFNUNGEN[a];
  return { a, g: ganz(o.g, -1, Math.max(g, 0), 0), ...(Number.isInteger(o.w) && o.w >= 0 && o.w < 40 ? { w: o.w } : {}), x: rund(zahl(o.x, 0.01, 0.99, 0.5), 4), b: rund(zahl(o.b, 0.5, 6, s.b)), h: rund(zahl(o.h, 0.5, 3, s.h)), br: rund(zahl(o.br, 0, 2.2, s.br)) };
}

/** Steigung des Geländes in % nach rechts (x) und nach hinten (y); höchstens 35 % und unter 2 % eben. */
export function normHang(h) { let x = zahl(h && h.x, -35, 35, 0), y = zahl(h && h.y, -35, 35, 0); const l = Math.hypot(x, y); if (l > 35) { x *= 35 / l; y *= 35 / l; } return l < 2 ? { x: 0, y: 0 } : { x: rund(x, 1), y: rund(y, 1) }; }

/** Der Hang in Worten: Höhenunterschied am Haus und Richtung. */
export function hangText(h, l, b) {
  const m = (Math.abs(h.x) * l + Math.abs(h.y) * b) / 100, quer = Math.abs(h.x) * l, tief = Math.abs(h.y) * b, R = [...(tief > 0.4 * quer ? [h.y > 0 ? 'vorn' : 'hinten'] : []), ...(quer > 0.4 * tief ? [h.x > 0 ? 'links' : 'rechts'] : [])]; return `Hang: fällt nach ${R.join(' und ')} ab, ${fmt(m)} m Höhenunterschied am Haus`;
}
/** Dach prüfen: Form, Neigung, Drehung, Überstand, Deckung. */
function normDach(R, D) {
  const form = wahl(R.form, DACHFORMEN, D.form), spanne = NEIGUNG[form], std = { sattel: 42, krueppel: 45, walm: 30, zelt: 28, mansard: 68, pult: 12, flach: 0 }[form];
  const dach = { form, neigung: Math.round(zahl(R.neigung, spanne[0], spanne[1], std)), dreh: ganz(R.dreh, 0, 3, 0), ueber: rund(zahl(R.ueber, 0, 1, D.ueber)), deckung: wahl(R.deckung, DECKUNGEN, D.deckung) };
  if (form !== 'pult') dach.dreh %= 2; return dach;
}
const liste = (v, n, fn) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object').slice(0, n).map(fn) : []);
/** Anbau prüfen; g = Vollgeschosse des Hauses (ein Erker kann in jedem sitzen). */
function normAnbau(a, g) {
  const e = a.art === 'erker', dach = wahl(a.dach, ANBAUDACH, 'flach'), N = ANBAUNEIGUNG[dach]; return { art: wahl(a.art, ANBAUTEN, 'anbau'), seite: wahl(a.seite, SEITEN, 'r'), x: rund(zahl(a.x, 0, 1, 0.5), 3), b: rund(zahl(a.b, 2, 14, 4)), t: rund(zahl(a.t, e ? 0.7 : 1.8, e ? 2.2 : 10, e ? 1.1 : 3)), h: rund(zahl(a.h, 2.2, 8, 2.7)), dach, neig: Math.round(zahl(a.neig, N[0], N[1], N[2])), ...(e ? { g: ganz(a.g, 0, g - 1, 0) } : {}) };
}
const normGauben = (v) => liste(v, MAX_GAUBEN, (g) => ({ art: wahl(g.art, GAUBEN, 'schlepp'), seite: wahl(g.seite, SEITEN, 'v'), x: rund(zahl(g.x, 0.05, 0.95, 0.5), 3), b: rund(zahl(g.b, 1, 6, 1.7)) }));
const normDachfenster = (v) => liste(v, MAX_DACHFENSTER, (f) => ({ seite: wahl(f.seite, SEITEN, 'v'), x: rund(zahl(f.x, 0.03, 0.97, 0.5), 3), y: rund(zahl(f.y, 0, 1, 0.45), 3), b: rund(zahl(f.b, 0.5, 2.4, 1)), h: rund(zahl(f.h, 0.7, 2.4, 1.4)) }));
const normSchornstein = (C, D) => ({ an: C.an == null ? D.an : !!C.an, x: rund(zahl(C.x, 0.05, 0.95, D.x), 3), y: rund(zahl(C.y, 0.1, 0.9, D.y), 3) });
const normFassade = (F) => ({ unten: wahl(F.unten, FASSADEN, 'putz'), oben: wahl(F.oben, FASSADEN, 'putz'), laeden: !!F.laeden, fenster: wahl(F.fenster, FENSTERARTEN, 'kreuz'), ...(farbe(F.farbe, '') ? { farbe: farbe(F.farbe, '') } : {}), ...(farbe(F.farbeOben, '') ? { farbeOben: farbe(F.farbeOben, '') } : {}) }); // farbe, farbeOben: eigene Wandfarben im Modellbau
const normBalkone = (v, g) => liste(v, MAX_BALKONE, (b) => ({ seite: wahl(b.seite, SEITEN, 'v'), g: ganz(b.g, 1, g, 1), x: rund(zahl(b.x, 0.05, 0.95, 0.5), 3), b: rund(zahl(b.b, 1.4, 8, 3)), t: rund(zahl(b.t, 0.8, 2.4, 1.4)) }));
/** Fenster und Türen je Seite; D: was gilt, wenn zu einer Seite nichts angegeben ist. */
function normSeiten(S, D, haus) {
  const out = {}; for (const s of SEITENFOLGE) {
    const e = S[s] || {}, d = D[s];
    out[s] = { auto: e.auto !== false, n: ganz(e.n, 0, 8, d.n), tuer: e.tuer == null || e.tuer === false ? (S[s] ? null : d.tuer ?? null) : rund(zahl(e.tuer, 0.05, 0.95, 0.5), 3) };
    if (!out[s].auto) out[s].liste = liste(e.liste, MAX_OEFFNUNGEN, (o) => normOeffnung(o, haus.echt ? 6 : haus.g));
  } return out;
}
/** Höhe der Nachbarhäuser Wand an Wand (m über dem Rasen) je Seite in brand, soweit bekannt. */
const normNachbar = (H) => { const N = H.nachbar && typeof H.nachbar === 'object' ? H.nachbar : {}, out = {}; for (const s of seitenliste(H.brand)) if (Number.isFinite(N[s])) out[s] = rund(zahl(N[s], 0, 60, 0)); return Object.keys(out).length ? { nachbar: out } : {}; };
const seitenliste = (v) => (typeof v === 'string' ? [...new Set(v)].filter((s) => SEITENFOLGE.includes(s)).join('') : '');
export const NEBENMASSE = { garage: { l: 3.2, b: 6, h: 2.6 }, schuppen: { l: 3, b: 2.4, h: 2.2 }, carport: { l: 3.2, b: 5.5, h: 2.4 }, haus: { l: 9, b: 9, h: 2.8 } };
/**
 * Freistehendes Gebäude: art und Lage, dazu dieselben Angaben wie beim Haupthaus (haus, dach, gauben …). Garage, Schuppen und
 * Carport haben ein Geschoss, haus.gh ist ihre Wandhöhe. an: Seite, an der es Wand an Wand mit dem Haupthaus steht. fassade
 * fehlt, solange es so aussieht wie das Haupthaus; seiten fehlt bei kleinen Gebäuden, solange Tor, Tür und Fenster nach Regel
 * sitzen. nr: Nummer aus der Adresssuche, daran findet sich ein Gebäude in der anderen Fassung wieder. Die Adresssuche und
 * Dateien bis Version 1.2 geben die Maße ohne haus an, die Wandhöhe als h und die Fenster je Geschoss als n.
 */
export function normNeben(n0) {
  const n = n0 || {}, art = wahl(n.art, NEBEN, 'garage'), kl = art !== 'haus', M = NEBENMASSE[art], H = n.haus || { ...n, gh: kl ? n.h : n.gh }, echt = art === 'carport' ? null : normEcht(H.echt), gross = echt ? 45 : 24, an = kl ? '' : wahl(n.an, SEITEN, '');
  const haus = { l: rund(zahl(H.l, 1.8, gross, M.l)), b: rund(zahl(H.b, 1.8, gross, M.b)), ...(kl ? { g: 1, gh: rund(zahl(H.gh, 1.9, 6, M.h)), sh: 0, ks: 0 } : { g: ganz(H.g, 1, 4, 1), gh: rund(zahl(H.gh, 2.3, 4, 2.8)), sh: rund(zahl(H.sh, 0, 1.5, 0.3)), ks: rund(zahl(H.ks, 0, 2, 0.5)) }), brand: seitenliste(H.brand), ...normNachbar(H) }; if (echt) Object.assign(haus, { echt }, normFormen(H, echt, haus));
  const A = n.n || {}, tuer = n.tuer === '' ? '' : wahl(n.tuer, SEITEN, 'v'), D = Object.fromEntries(SEITENFOLGE.map((s) => [s, { n: ganz(A[s], 0, 8, s === 'v' || s === 'h' ? 3 : 2), tuer: s === tuer ? 0.5 : null }]));
  return {
    art, ...(Number.isInteger(n.nr) && n.nr >= 0 && n.nr < 1000 ? { nr: n.nr } : {}), x: rund(zahl(n.x, -60, 60, 9)), y: rund(zahl(n.y, -60, 60, 0)), w: rund(zahl(n.w, -180, 180, 0), 1), an, haus,
    dach: normDach(n.dach || {}, { form: kl ? 'flach' : 'sattel', ueber: kl ? 0.1 : 0.4, deckung: 'pfannen' }), gauben: kl ? [] : normGauben(n.gauben), dachfenster: kl ? [] : normDachfenster(n.dachfenster),
    schornstein: normSchornstein(n.schornstein || {}, { an: !kl, x: { l: 0.74, r: 0.26 }[an] || 0.5, y: 0.5 }), ...(n.fassade ? { fassade: normFassade(n.fassade) } : {}), ...(!kl || n.seiten ? { seiten: normSeiten(n.seiten || {}, D, haus) } : {}),
    anbauten: kl ? [] : liste(n.anbauten, MAX_ANBAUTEN, (a) => normAnbau(a, haus.g)), balkone: kl ? [] : normBalkone(n.balkone, haus.g), vordach: kl ? 'kein' : wahl(n.vordach, VORDACH, 'kein'),
    ...normNebenfassung(n.fassung, art),
  };
}
/** Zweite Fassung eines Nebengebäudes (wie in echt oder aus dem Baukasten). dx, dy: So weit rückt seine Mitte beim Wechsel. */
function normNebenfassung(f, art) {
  if (!f || typeof f !== 'object' || art === 'carport') return {}; const q = normNeben({ ...f, art, fassung: null }); return { fassung: { dx: rund(zahl(f.dx, -20, 20, 0)), dy: rund(zahl(f.dy, -20, 20, 0)), an: q.an, haus: q.haus, dach: q.dach, anbauten: q.anbauten } };
}

/** Grundriss und Dachflächen aus der Adresssuche (Netz wie in haus/dachflaechen.js, Meter). nb: Wände von Nachbarhäusern [x0, y0, x1, y1, Höhe am Anfang, Höhe am Ende], hang: Steigung des Geländes, für die die Höhen gelten. Stimmt etwas nicht, entfällt alles. */
export function normEcht(E) {
  if (!E || !Array.isArray(E.V) || !Array.isArray(E.F) || E.V.length < 3 || E.V.length > 300 || !E.F.length || E.F.length > 90) return null; const z = (v, m) => (Number.isFinite(v) && Math.abs(v) <= m ? v : NaN), da = new Set(), V = E.V.map((p) => [rund(z(p && p[0], 60), 3), rund(z(p && p[1], 60), 3)]); let ok = V.every((p) => p[0] === p[0] && p[1] === p[1]);
  const F = E.F.map((f) => { const R = f && Array.isArray(f.R) ? f.R : [], e = f && Array.isArray(f.e) ? [rund(z(f.e[0], 6), 5), rund(z(f.e[1], 6), 5), rund(z(f.e[2], 400), 3)] : [NaN]; if (!R.length || e.some((v) => v !== v)) ok = false; for (const r of R) { if (!Array.isArray(r) || r.length < 3 || r.some((i) => !Number.isInteger(i) || i < 0 || i >= V.length)) { ok = false; break; } r.forEach((a, i) => { const s = `${a},${r[(i + 1) % r.length]}`; if (da.has(s)) ok = false; da.add(s); }); } return ok ? { R: R.map((r) => r.slice()), e } : null; });
  if (!ok) return null; const nb = (Array.isArray(E.nb) ? E.nb : []).filter((q) => Array.isArray(q) && q.length === 6 && q.every((v) => Number.isFinite(v) && Math.abs(v) < 200)).slice(0, 80).map((q) => q.map((v) => rund(v, 2))); const hang = normHang(E.hang); return { V, F, ...(nb.length ? { nb } : {}), ...(hang.x || hang.y ? { hang } : {}), ...(E.laser ? { laser: true } : {}) }; // laser: Dach nach den Höhen aus der Laserbefliegung
}

/** Von Hand geänderte Dachformen und Höhen eines Hauses aus der Adresssuche: basis = sein Dach vorher, formen = Änderungen je Dachkörper, ur = Geschosse, Geschosshöhe und Sockel, die zu basis gehören (haus/dachwahl.js). jetzt: die geprüften Höhen. */
function normFormen(H, echt, jetzt) {
  const F = H.formen && typeof H.formen === 'object' ? H.formen : {}, U = H.ur, B = echt && (H.formen || U) ? normEcht(H.basis) : null; if (!B) return {}; const formen = {}, ur = U && ['g', 'gh', 'sh'].every((k) => Number.isFinite(U[k])) ? { g: ganz(U.g, 1, 8, 1), gh: rund(zahl(U.gh, 1, 8, 2.8)), sh: rund(zahl(U.sh, 0, 3, 0)) } : null, hoch = !!ur && ['g', 'gh', 'sh'].some((k) => ur[k] !== jetzt[k]); for (const [k, f] of Object.entries(F).slice(0, 24)) if (/^\d{1,2}_\d{1,2}$/.test(k) && f && typeof f === 'object' && typeof f.form === 'string' && NEIGUNG_ECHT[f.form]) { const N = NEIGUNG_ECHT[f.form]; formen[k] = { form: f.form, neigung: rund(zahl(f.neigung, N[0], N[1], (N[0] + N[1]) / 2), 1), dreh: ganz(f.dreh, 0, 3, 0), traufe: rund(zahl(f.traufe, 1.8, 30, 3)) }; }
  const da = Object.keys(formen).length > 0; return da || hoch ? { basis: { V: B.V, F: B.F, ...(B.nb ? { nb: B.nb } : {}), ...(B.laser ? { laser: true } : {}) }, ...(da ? { formen } : {}), ...(hoch ? { ur } : {}) } : {};
}

/** Angaben zum Modellbau. platte: mit Grundplatte und Garten. */
function normModell(m) {
  const o = m && typeof m === 'object' ? m : {}, F = o.farben || {}, D = MODELLFARBEN, mit = { sockel: ['wand'], glas: ['klar', 'offen'], tuer: ['rahmen'], tor: ['rahmen'], dachfenster: ['rahmen'] };
  return { massstab: rund(zahl(o.massstab, MASSSTAB[0], MASSSTAB[1], 87), 1), platte: !!o.platte, farben: Object.fromEntries(Object.keys(D).map((k) => [k, (mit[k] || []).includes(F[k]) ? F[k] : farbe(F[k], D[k])])) };
}

/** Angaben prüfen, ergänzen und auf druckbare Bereiche begrenzen. */
export function normalize(p0) {
  const q = p0 && typeof p0 === 'object' ? p0 : {}, D = DEFAULTS, H = q.haus || {}, R = q.dach || {}, F = q.fassade || {}, S = q.seiten || {}, C = q.schornstein || {}, A = q.garten || {}, Li = q.licht || {}, T = q.text || {}, K = q.farben || {};
  const echt = normEcht(H.echt), haus = { l: rund(zahl(H.l, echt ? 3 : 4, echt ? 45 : 24, D.haus.l)), b: rund(zahl(H.b, echt ? 3 : 4, echt ? 45 : 24, D.haus.b)), g: ganz(H.g, 1, 4, D.haus.g), gh: rund(zahl(H.gh, 2.3, 4, D.haus.gh)), sh: rund(zahl(H.sh, 0, 1.5, D.haus.sh)), ks: rund(zahl(H.ks, 0, 2, D.haus.ks)), brand: seitenliste(H.brand), ...normNachbar(H) }; // brand: Seiten, an denen ein Nachbarhaus Wand an Wand steht
  // Seitenverhältnis begrenzen, damit das Teelicht noch hineinpasst
  if (echt) Object.assign(haus, { echt }, normFormen(H, echt, haus)); else { if (haus.l > haus.b * 3) haus.l = rund(haus.b * 3); if (haus.b > haus.l * 3) haus.b = rund(haus.l * 3); }
  const dach = normDach(R, D.dach), W = q.winter || {};
  return {
    modus: wahl(q.modus, MODI, 'licht'), ...(q.modus === 'modell' || q.modell ? { modell: normModell(q.modell) } : {}),
    groesse: Math.round(zahl(q.groesse, 80, 180, D.groesse)), haus, dach,
    gauben: normGauben(q.gauben),
    dachfenster: normDachfenster(q.dachfenster),
    schornstein: normSchornstein(C, D.schornstein),
    fassade: normFassade(F),
    seiten: normSeiten(S, D.seiten, haus),
    anbauten: liste(q.anbauten, MAX_ANBAUTEN, (a) => normAnbau(a, haus.g)),
    balkone: normBalkone(q.balkone, haus.g),
    vordach: wahl(q.vordach, VORDACH, 'kein'), neben: liste(q.neben, MAX_NEBEN, normNeben), winter: { schnee: !!W.schnee, fenster: !!W.fenster, kette: !!W.kette },
    garten: { rand: rund(zahl(A.rand, 0.8, 4, D.garten.rand)), hang: normHang(A.hang), weg: A.weg !== false, terrasse: A.terrasse !== false, grenze: wahl(A.grenze, GRENZE, A.hecke === false ? 'keine' : D.garten.grenze), auto: wahl(A.auto, AUTOS, 'kein'), baeume: wahl(A.baeume, BAEUME, D.garten.baeume), wuerfel: ganz(A.wuerfel, 1, 9999, 1) },
    licht: { teelicht: Li.teelicht !== false, kabel: !!Li.kabel, gardinen: Li.gardinen !== false, wuerfel: ganz(Li.wuerfel, 1, 9999, 3) },
    text: { vorn: text(T.vorn, 32), nummer: text(T.nummer, 4), unten1: text(T.unten1, 34), unten2: text(T.unten2, 34) },
    farben: { dach: farbe(K.dach, D.farben.dach), platte: farbe(K.platte, D.farben.platte), garten: farbe(K.garten, D.farben.garten), balkon: ['haus', 'dach'].includes(K.balkon) ? K.balkon : farbe(K.balkon, 'haus'), carport: ['haus', 'dach'].includes(K.carport) ? K.carport : farbe(K.carport, 'dach'), grenze: ['haus', 'dach'].includes(K.grenze) ? K.grenze : farbe(K.grenze, 'haus'), auto: ['haus', 'dach'].includes(K.auto) ? K.auto : farbe(K.auto, 'dach'), schnee: farbe(K.schnee, 'weiss') },
    druck: { schicht: wahl(String((q.druck || {}).schicht ?? ''), SCHICHTEN, D.druck.schicht) },
    hersteller: text(q.hersteller ?? D.hersteller, 40), charge: text(q.charge, 24), quelle: text(q.quelle, 280),
    ...normFassung(q.fassung),
  };
}
/**
 * Zweite Fassung eines Hauses aus der Adresssuche (Dach wie in echt oder aus dem Baukasten), zu der man umschalten kann. d: So weit
 * rücken die Nebengebäude beim Wechsel. nur: Nummern der Nebengebäude, die es nur in der jetzigen Fassung gibt; neben: die der
 * anderen. Ohne d (Dateien bis Version 1.2) sind in neben alle Nebengebäude der anderen Fassung.
 */
function normFassung(f) {
  if (!f || typeof f !== 'object' || !f.haus) return {}; const q = normalize({ haus: f.haus, dach: f.dach, seiten: f.seiten, anbauten: f.anbauten, neben: f.neben }), d = Array.isArray(f.d) && f.d.length === 2 ? { d: f.d.map((v) => rund(zahl(v, -30, 30, 0))), nur: (Array.isArray(f.nur) ? f.nur : []).filter((v) => Number.isInteger(v) && v >= 0).slice(0, MAX_NEBEN) } : {};
  return { fassung: { haus: q.haus, dach: q.dach, seiten: q.seiten, anbauten: q.anbauten, neben: q.neben, ...d } };
}

/**
 * Zwischen „Wie in echt“ und „Vereinfacht“ wechseln, beim Haupthaus (nr = null) oder bei einem Nebengebäude. Was an den
 * Nebengebäuden eingestellt ist, bleibt dabei stehen; nur ihre Lage rückt mit, weil die Mitte des Haupthauses in beiden Fassungen
 * nicht dieselbe ist. Kleine Gebäude, die in der einen Fassung ein Anbau sind und in der anderen frei stehen, warten solange in
 * fassung.neben.
 */
export function andereFassung(p, nr = null) {
  const q = nr == null ? p : p.neben[nr], f = q && q.fassung; if (!f) return p; const flach = [q, f].some((x) => x.dach.form === 'flach' && !x.haus.echt), { ueber, deckung } = q.dach, dach = flach ? f.dach : { ...f.dach, ueber, deckung }, jetzt = { haus: q.haus, dach: q.dach, anbauten: q.anbauten };
  if (nr != null) return normalize({ ...p, neben: p.neben.map((n, i) => (i === nr ? { ...n, x: n.x + f.dx, y: n.y + f.dy, an: f.an, haus: f.haus, dach, anbauten: f.anbauten, fassung: { ...jetzt, dx: -f.dx, dy: -f.dy, an: n.an } } : n)) });
  const weg = f.d ? p.neben.filter((n) => f.nur.includes(n.nr)) : p.neben, bleibt = p.neben.filter((n) => !weg.includes(n)).map((n) => ({ ...n, x: n.x + f.d[0], y: n.y + f.d[1] }));
  return normalize({ ...p, haus: f.haus, dach, seiten: f.seiten, anbauten: f.anbauten, neben: [...f.neben, ...bleibt], fassung: { ...jetzt, seiten: p.seiten, neben: weg, ...(f.d ? { d: f.d.map((v) => -v), nur: f.neben.map((n) => n.nr) } : {}) } });
}

/** Neues Haus aus einer Vorlage. behalten: Angaben, die beim Wechsel stehen bleiben (Text, Garten, Größe …). */
export function ausVorlage(id, behalten = {}) {
  const v = VORLAGEN.find((x) => x.id === id) || VORLAGEN[0], o = v.o;
  return normalize({ ...DEFAULTS, ...o, farben: { ...DEFAULTS.farben, ...(o.farben || {}) }, garten: { ...DEFAULTS.garten, ...(o.garten || {}) }, ...behalten });
}

export const fmt = (v, n = 1) => (+v).toFixed(n).replace('.', ',');
/** Maßstab im Modellbau in Worten: „1:87 (H0)“, „1:42,5“. */
export const massstabText = (p) => { const m = p.modell.massstab, s = MASSSTAEBE.find((q) => q[0] === m); return `1:${fmt(m, m % 1 ? 1 : 0)}${s ? ` (${s[1]})` : ''}`; };
export function safeName(s) {
  const t = String(s).replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/Ä/g, 'Ae').replace(/Ö/g, 'Oe').replace(/Ü/g, 'Ue');
  return t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9._-]+/g, '_').replace(/^_+|_+$/g, '') || 'Haus';
}
export function standardCharge(d = new Date()) {
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-P1S`;
}
/** Kleiner Zufallsgenerator mit Startwert (mulberry32), damit dasselbe Haus immer gleich aussieht. */
export function zufall(start) {
  let a = (start * 2654435761) >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

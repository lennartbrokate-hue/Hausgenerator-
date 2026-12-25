// Beliebiges Haus aus einer Nummer: gleiche Nummer, gleiches Haus.
import { hangGedreht } from '../js/haus/hang.js';
import { dachauswahl, andereDachform, andereDachwerte } from '../js/haus/dachwahl.js';
import { normalize, zufall, DACHFORMEN, DECKUNGEN, FASSADEN, FENSTERARTEN, OEFFNUNGEN, GAUBEN, ANBAUTEN, ANBAUDACH, BAEUME, SCHICHTEN, SEITENFOLGE, NEIGUNG, NEBEN, VORDACH, GRENZE, AUTOS } from '../js/params.js';

export function haus(nr) {
  const r = zufall(nr * 7919 + 13), z = (a, b) => a + r() * (b - a), w = (o) => { const k = Array.isArray(o) ? o : Object.keys(o); return k[Math.floor(r() * k.length)]; }, ja = (p) => r() < p, form = w(DACHFORMEN), l = z(5, 18), b = z(5, 15), g = 1 + Math.floor(z(0, 3.4));
  const p = {
    groesse: Math.round(z(80, 180)), haus: { l, b, g, gh: z(2.4, 3.4), sh: z(0, 1), ks: ja(0.5) ? z(0, 1.6) : 0 }, dach: { form, neigung: z(...NEIGUNG[form]), dreh: Math.floor(z(0, 4)), ueber: z(0, 0.9), deckung: w(DECKUNGEN) },
    gauben: ja(0.6) ? Array.from({ length: 1 + Math.floor(z(0, 3)) }, () => ({ art: w(GAUBEN), seite: w(SEITENFOLGE), x: z(0.1, 0.9), b: z(1, 4.5) })) : [], schornstein: { an: ja(0.7), x: z(0.1, 0.9), y: z(0.15, 0.85) },
    fassade: { unten: w(FASSADEN), oben: w(FASSADEN), laeden: ja(0.3), fenster: w(FENSTERARTEN) }, seiten: {},
    anbauten: ja(0.6) ? Array.from({ length: 1 + Math.floor(z(0, 3)) }, () => ({ art: w(ANBAUTEN), seite: w(SEITENFOLGE), x: z(0, 1), b: z(2.5, 9), t: z(1.8, 7), h: z(2.2, 5), dach: w(ANBAUDACH) })) : [],
    balkone: ja(0.4) ? [{ seite: w(SEITENFOLGE), g: 1 + Math.floor(z(0, g)), x: z(0.2, 0.8), b: z(1.5, 5), t: z(0.9, 2.2) }] : [],
    garten: { rand: z(0.8, 3), weg: ja(0.8), terrasse: ja(0.6), hecke: ja(0.6), baeume: w(BAEUME), wuerfel: Math.ceil(z(1, 900)) }, licht: { teelicht: ja(0.9), gardinen: ja(0.8), wuerfel: Math.ceil(z(1, 900)) },
    text: { vorn: ja(0.6) ? w(['Familie Müller', 'Haus am See', 'Zuhause', 'Seit 1998']) : '', nummer: ja(0.6) ? w(['7', '12a', '134']) : '', unten1: ja(0.3) ? 'Zum Einzug' : '', unten2: '' }, druck: { schicht: w(SCHICHTEN) }, charge: '20261222-P1S',
  };
  for (const s of SEITENFOLGE) p.seiten[s] = ja(0.75) ? { auto: true, n: Math.floor(z(0, 6)), tuer: ja(s === 'v' ? 0.9 : 0.2) ? z(0.1, 0.9) : false } : { auto: false, n: 2, liste: Array.from({ length: Math.floor(z(1, 8)) }, () => ({ a: w(OEFFNUNGEN), g: Math.floor(z(0, g + 1)), x: z(0.05, 0.95), b: z(0.6, 3), h: z(0.6, 2.4), br: z(0, 1.4) })) };
  p.licht.kabel = ja(0.3);
  // Version 1.1: freistehende Gebäude, Dachfenster, Erker, Vordach, Zaun, Mauer, Auto, Schnee und Weihnachten
  const dach = (form = w(DACHFORMEN)) => ({ form, neigung: z(...NEIGUNG[form]), dreh: Math.floor(z(0, 4)), ueber: z(0, 0.8), deckung: w(DECKUNGEN) });
  if (ja(0.5)) p.neben = Array.from({ length: 1 + Math.floor(z(0, 3.4)) }, () => { const art = w(NEBEN), haus = art === 'haus', a = z(0, 6.28), d = z(6, 22); return { art, l: haus ? z(6, 13) : z(2.2, 7), b: haus ? z(6, 12) : z(2, 7), h: z(2, 3.4), g: 1 + Math.floor(z(0, 2.6)), gh: z(2.5, 3.1), sh: z(0, 0.6), ks: z(0, 1), x: Math.cos(a) * d, y: Math.sin(a) * d, w: ja(0.4) ? 0 : z(-90, 90), dach: haus ? dach() : ja(0.5) ? { form: 'flach' } : dach(), n: { v: Math.floor(z(0, 5)), r: Math.floor(z(0, 4)), h: Math.floor(z(0, 5)), l: Math.floor(z(0, 4)) }, tuer: ja(0.8) ? 'v' : '' }; });
  if (ja(0.2)) { const an = w(SEITENFOLGE); p.neben = [...(p.neben || []).slice(0, 3), { art: 'haus', an, l: an === 'l' || an === 'r' ? z(5, 10) : l * z(0.8, 1.2), b: an === 'l' || an === 'r' ? b * z(0.8, 1.2) : z(5, 10), x: z(-1, 1), y: z(-1, 1), g: ja(0.7) ? g : 1 + Math.floor(z(0, 3)), gh: p.haus.gh, sh: p.haus.sh, ks: p.haus.ks, dach: ja(0.6) ? { ...p.dach } : dach() }]; }
  if (ja(0.5)) p.dachfenster = Array.from({ length: 1 + Math.floor(z(0, 3)) }, () => ({ seite: w(SEITENFOLGE), x: z(0.05, 0.95), y: z(0.1, 0.9), b: z(0.6, 1.6), h: z(0.8, 1.8) }));
  p.anbauten = p.anbauten.map((q) => (q.art === 'erker' ? { ...q, b: z(2, 4), t: z(0.7, 2), h: z(2.3, 2.9), g: Math.floor(z(0, g)) } : q));
  p.neben = (p.neben || []).map((q) => (q.art === 'haus' && ja(0.4) ? { ...q, anbauten: [{ art: w(['anbau', 'garage', 'quer', 'winter', 'carport']), seite: w(SEITENFOLGE), x: z(0, 1), b: z(2.5, 7), t: z(1.8, 5), h: z(2.2, 4), dach: w(ANBAUDACH) }] } : q));
  if (ja(0.12)) p.haus.brand = w(SEITENFOLGE);
  // Version 1.4: Nachbarn verschiedener Höhe, eigene Dachneigung der Anbauten
  const q = zufall(nr * 3571 + 5); if (p.haus.brand && q() < 0.7) p.haus.nachbar = { [p.haus.brand]: 2 + 9 * q() }; p.neben = (p.neben || []).map((x) => (x.an && q() < 0.5 ? { ...x, g: 1, gh: 2.4 + 0.8 * q(), sh: 0, ks: 1.4 * q() } : x)); p.anbauten = p.anbauten.map((x) => (q() < 0.5 ? { ...x, neig: 5 + 70 * q() } : x));
  p.vordach = ja(0.4) ? w(VORDACH) : 'kein'; p.garten.grenze = w(GRENZE); p.garten.auto = ja(0.5) ? w(AUTOS) : 'kein'; p.winter = { schnee: ja(0.25), fenster: ja(0.3), kette: ja(0.3) };
  if (ja(0.35)) p.garten.hang = { x: z(-28, 28), y: z(-28, 28) }; // Version 1.2: Grundstück am Hang
  if (nr % 2) p.neben = p.neben.map((q, i) => eigenes(q, nr * 10 + i)); // Version 1.3: Nebengebäude mit eigenem Schornstein, eigener Fassade, Gauben, Fenstern von Hand …
  return normalize(p);
}
/** Einem Nebengebäude eigene Angaben geben, wie man sie nach dem Auswählen des Gebäudes in der Leiste einstellt. */
function eigenes(q, nr) {
  const r = zufall(nr * 6151 + 29), z = (a, b) => a + r() * (b - a), w = (o) => { const k = Array.isArray(o) ? o : Object.keys(o); return k[Math.floor(r() * k.length)]; }, ja = (p) => r() < p, mal = (p, n, fn) => (ja(p) ? Array.from({ length: 1 + Math.floor(z(0, n)) }, fn) : []), ort = () => ({ seite: w(SEITENFOLGE), x: z(0.08, 0.92) }), hs = q.art === 'haus';
  const liste = () => Array.from({ length: Math.floor(z(0, 5)) }, () => ({ a: w(OEFFNUNGEN), g: hs ? Math.floor(z(0, 3)) : 0, x: z(0.05, 0.95), b: z(0.6, 2.6), h: z(0.6, 2.2), br: z(0, 1.4) }));
  return { ...q, schornstein: { an: ja(0.5), x: z(0.1, 0.9), y: z(0.15, 0.85) }, ...(ja(0.6) ? { fassade: { unten: w(FASSADEN), oben: w(FASSADEN), laeden: ja(0.4), fenster: w(FENSTERARTEN) } } : {}), ...(ja(0.6) ? { seiten: Object.fromEntries(SEITENFOLGE.map((s) => [s, ja(0.5) && hs ? { auto: true, n: Math.floor(z(0, 5)), tuer: ja(0.4) ? z(0.1, 0.9) : false } : { auto: false, n: 2, liste: liste() }])) } : {}),
    ...(hs ? { gauben: mal(0.4, 2, () => ({ art: w(GAUBEN), ...ort(), b: z(1, 3) })), dachfenster: mal(0.4, 2, () => ({ ...ort(), y: z(0.1, 0.9), b: z(0.6, 1.4), h: z(0.8, 1.6) })), balkone: mal(0.3, 1, () => ({ ...ort(), g: 1, b: z(2, 4), t: z(1, 1.8) })), vordach: ja(0.4) ? w(VORDACH) : 'kein' } : {}) };
}

/** Bei jedem dritten Haus aus der Adresssuche ein oder zwei Dachteilen eine andere Form geben, wie in Schritt 3 der Oberfläche. */
function andereFormen(haus, nr) {
  if (!haus.echt || nr % 3) return haus; const r = zufall(nr * 7717 + 3), F = Object.keys(DACHFORMEN); let h = haus; for (let i = 0; i < 1 + Math.floor(r() * 1.8); i++) { const L = dachauswahl(h); if (!L.length) break; const { key } = L[i ? Math.floor(r() * L.length) : 0]; h = andereDachform(h, key, F[Math.floor(r() * F.length)]) || h; if (h.formen && h.formen[key] && r() < 0.3) h = andereDachwerte(h, key, r() < 0.5 ? { traufe: h.formen[key].traufe + r() - 0.3 } : { dreh: h.formen[key].dreh ? 0 : 1 }) || h; } return h;
}
/** Häuser aus der Adresssuche mit beliebigem Zubehör: q = Angaben der Suche (Adresssuche.angaben), nr = Nummer des Zufalls. */
export function ausSuche(q, nr) {
  const r = zufall(nr * 104729 + 7), z = (a, b) => a + r() * (b - a), w = (o) => { const k = Array.isArray(o) ? o : Object.keys(o); return k[Math.floor(r() * k.length)]; }, ja = (p) => r() < p, mal = (p, n, fn) => (ja(p) ? Array.from({ length: 1 + Math.floor(z(0, n)) }, fn) : []), ort = () => ({ seite: w(SEITENFOLGE), x: z(0.08, 0.92) }), auto = (n) => ({ v: { auto: true, n: n.v, tuer: z(0.2, 0.8) }, r: { auto: true, n: n.r }, h: { auto: true, n: n.h }, l: { auto: true, n: n.l } });
  const hang = ja(0.6) ? { x: z(-28, 28), y: z(-28, 28) } : { x: 0, y: 0 }, passend = ja(0.5), mitHang = (h, w = 0) => (h.echt && passend ? { ...h, echt: { ...h.echt, hang: hangGedreht(hang, w) } } : h); // passend: Hang aus der Suche, sonst von Hand
  q = { ...q, haus: andereFormen(q.haus, nr), neben: q.neben.map((n, i) => (n.haus && n.haus.echt ? { ...n, haus: andereFormen(n.haus, nr * 10 + i) } : n.echt ? (({ l, b, echt }) => ({ ...n, l, b, echt }))(andereFormen({ l: n.l, b: n.b, echt: n.echt }, nr * 10 + i)) : n)) };
  return normalize({
    groesse: ja(0.6) ? 120 : Math.round(z(90, 180)), haus: mitHang(q.haus), dach: { ...q.dach, ueber: z(0, 0.7), deckung: w(DECKUNGEN) }, neben: q.neben.map((n, i) => { const m = mitHang(n, n.w); return nr % 2 ? eigenes(m, nr * 10 + i) : m; }), anbauten: [...q.anbauten, ...mal(0.3, 2, () => ({ art: w(['anbau', 'garage', 'winter', 'carport', 'erker']), ...ort(), b: z(2.5, 6), t: z(1.2, 4), h: z(2.3, 3.2), dach: w(ANBAUDACH) }))], seiten: auto(q.achsen), quelle: 'Test',
    gauben: mal(0.4, 3, () => ({ art: w(GAUBEN), ...ort(), b: z(1, 3) })), dachfenster: mal(0.4, 3, () => ({ ...ort(), y: z(0.1, 0.9), b: z(0.6, 1.4), h: z(0.8, 1.6) })), balkone: mal(0.25, 2, () => ({ ...ort(), g: 1, b: z(2, 4), t: z(1, 1.8) })), schornstein: { an: ja(0.8), x: z(0.2, 0.8), y: z(0.2, 0.8) },
    fassade: { unten: w(FASSADEN), oben: w(FASSADEN), laeden: ja(0.3), fenster: w(FENSTERARTEN) }, vordach: ja(0.35) ? w(VORDACH) : 'kein', winter: { schnee: ja(0.25), fenster: ja(0.3), kette: ja(0.3) }, licht: { teelicht: true, kabel: ja(0.3), wuerfel: nr % 900 },
    garten: { rand: z(1, 2.6), hang, weg: ja(0.8), terrasse: ja(0.7), grenze: w(GRENZE), auto: ja(0.4) ? w(AUTOS) : 'kein', baeume: w(BAEUME), wuerfel: nr % 900 }, text: { vorn: ja(0.4) ? 'Zuhause' : '', nummer: ja(0.4) ? '12a' : '' }, druck: { schicht: w(SCHICHTEN) }, charge: '20261223-P1S',
  });
}

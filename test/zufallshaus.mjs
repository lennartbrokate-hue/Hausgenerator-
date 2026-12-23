// Beliebiges Haus aus einer Nummer: gleiche Nummer, gleiches Haus.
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
  if (ja(0.5)) p.neben = Array.from({ length: 1 + Math.floor(z(0, 3.4)) }, () => { const art = w(NEBEN), haus = art === 'haus', a = z(0, 6.28), d = z(6, 22); return { art, l: haus ? z(6, 13) : z(2.2, 7), b: haus ? z(6, 12) : z(2, 7), h: z(2, 3.4), g: 1 + Math.floor(z(0, 2.6)), gh: z(2.5, 3.1), sh: z(0, 0.6), ks: z(0, 1), x: Math.cos(a) * d, y: Math.sin(a) * d, w: ja(0.4) ? 0 : z(-90, 90), dach: haus ? dach() : ja(0.6) ? { form: 'flach' } : dach(w(['sattel', 'pult', 'walm'])), n: { v: Math.floor(z(0, 5)), r: Math.floor(z(0, 4)), h: Math.floor(z(0, 5)), l: Math.floor(z(0, 4)) }, tuer: ja(0.8) ? 'v' : '' }; });
  if (ja(0.2)) { const an = w(SEITENFOLGE); p.neben = [...(p.neben || []).slice(0, 3), { art: 'haus', an, l: an === 'l' || an === 'r' ? z(5, 10) : l * z(0.8, 1.2), b: an === 'l' || an === 'r' ? b * z(0.8, 1.2) : z(5, 10), x: z(-1, 1), y: z(-1, 1), g: ja(0.7) ? g : 1 + Math.floor(z(0, 3)), gh: p.haus.gh, sh: p.haus.sh, ks: p.haus.ks, dach: ja(0.6) ? { ...p.dach } : dach() }]; }
  if (ja(0.5)) p.dachfenster = Array.from({ length: 1 + Math.floor(z(0, 3)) }, () => ({ seite: w(SEITENFOLGE), x: z(0.05, 0.95), y: z(0.1, 0.9), b: z(0.6, 1.6), h: z(0.8, 1.8) }));
  p.anbauten = p.anbauten.map((q) => (q.art === 'erker' ? { ...q, b: z(2, 4), t: z(0.7, 2), h: z(2.3, 2.9), g: Math.floor(z(0, g)) } : q));
  p.neben = (p.neben || []).map((q) => (q.art === 'haus' && ja(0.4) ? { ...q, anbauten: [{ art: w(['anbau', 'garage', 'quer', 'winter', 'carport']), seite: w(SEITENFOLGE), x: z(0, 1), b: z(2.5, 7), t: z(1.8, 5), h: z(2.2, 4), dach: w(ANBAUDACH) }] } : q));
  if (ja(0.12)) p.haus.brand = w(SEITENFOLGE);
  p.vordach = ja(0.4) ? w(VORDACH) : 'kein'; p.garten.grenze = w(GRENZE); p.garten.auto = ja(0.5) ? w(AUTOS) : 'kein'; p.winter = { schnee: ja(0.25), fenster: ja(0.3), kette: ja(0.3) };
  return normalize(p);
}

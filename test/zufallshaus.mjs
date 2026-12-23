// Beliebiges Haus aus einer Nummer: gleiche Nummer, gleiches Haus.
import { normalize, zufall, DACHFORMEN, DECKUNGEN, FASSADEN, FENSTERARTEN, OEFFNUNGEN, GAUBEN, ANBAUTEN, ANBAUDACH, BAEUME, SCHICHTEN, SEITENFOLGE, NEIGUNG } from '../js/params.js';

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
  return normalize(p);
}

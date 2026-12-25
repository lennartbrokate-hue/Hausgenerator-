// fenstermasse.js – Maße der Dachfenster und ihrer Klickverbindung (mm). Reine Zahlen, damit auch der Bauplan sie kennt.
import { MODELL } from '../params.js';

export const KLICK = {
  rand: 0.8, // Dicke von Rand und Scheibe
  ueber: 1.0, // so weit liegt der Rand links, rechts und oben auf dem Dach
  unten: 0.8, // Auflage unten
  wand: 0.9, // Wand des Kragens, zwei Bahnen
  luft: 0.15, // Luft links und rechts
  luftOben: 0.25, // Luft unter dem Sturz: Dort hängt die Brücke beim Drucken etwas durch
  zunge: 0.9, spalt: 0.5, // Federzunge und Spalt dahinter
  haken: 0.5, // fester Haken oben
  nase: 0.35, // Rastnase an der Zunge: nach der Passprobe hier anpassen
  rippe: 0.3, // Klemmrippen an den Gaubenfenstern, so weit stehen sie seitlich vor (die Tasche hat 0,15 mm Luft)
};
export const MIN_B = 9, MIN_H = 11; // kleinstes Dachfenster, darunter wird die Zunge zu kurz

/** Dachfenster im Modellbau: flach in einer Tasche der Dachfläche, zum Kleben. auflage: Kante ringsum, an der es anliegt. */
function flacheMasse(b, h, a, tief) { return { b, h, bo: b - 2 * a, ho: h - 2 * a, mitte: h / 2 - a, ueber: a, unten: a, tief }; }
/** Was für Dachfenster gilt: kleinste Maße und wie daraus die Öffnung im Dach wird. */
export const fensterart = (p) => (p.modus === 'modell' ? { minB: 4.4, minH: 5.4, masse: (b, h) => flacheMasse(b, h, MODELL.auflage, MODELL.dach) } : { minB: MIN_B, minH: MIN_H, masse: fensterMasse });
/** Maße eines Fensters mit den Außenmaßen b × h (Rand außen); y = 0 ist die untere Kante der Öffnung. */
export function fensterMasse(b, h) {
  const K = KLICK, bo = b - 2 * K.ueber, ho = h - K.ueber - K.unten, bk = bo - 2 * K.luft;
  return { b, h, bo, ho, bk, x0: -bk / 2, x1: bk / 2, yz: 0.05, yk: 0.05 + K.zunge + K.spalt, yo: ho - K.luftOben, mitte: h / 2 - K.unten };
}

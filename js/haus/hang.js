// hang.js – das Gelände als schiefe Ebene: Höhe an jeder Stelle, Fenster und Türen am Hang, Untergeschoss auf der Talseite.
// z = 0 ist der Rasen vor der Haustür, bei Nebengebäuden vor ihrer Tür oder ihrem Tor. Reine Zahlen, mm.

import { DRUCK as D } from '../params.js';

/** So tief steht ein Gebäude unter der Rasenkante: in der Grundplatte. Im Modellbau ohne Platte steht es auf dem Boden. */
export const einstand = (p) => (p.modus === 'modell' && !p.modell.platte ? 0 : D.rasen);
/** Höhe des Geländes am Punkt (x, y) in der Lage des Gebäudes. */
export const gelaende = (P, x, y) => (P.hang ? P.hang.gx * x + P.hang.gy * y + P.hang.c : 0);
/** Angaben (Steigung nach rechts und hinten in %) als Ebene durch einen Punkt; null bei ebenem Gelände. */
export function hangEbene(h, [x, y]) { if (!h || (!h.x && !h.y)) return null; const gx = h.x / 100, gy = h.y / 100; return { gx, gy, c: -gx * x - gy * y }; }
/** Dieselbe Steigung im Achsenkreuz eines um w Grad gedrehten Gebäudes. */
export function hangGedreht(h, w) { if (!h) return h; const a = (w * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); return { x: h.x * c + h.y * s, y: -h.x * s + h.y * c }; }
/** Tiefste und höchste Stelle des Geländes vor einem Stück Wand, Abstand w von ihr. */
export function vorDerWand(P, r, u0, u1, w = 0.6) { if (!P.hang) return [0, 0]; const z = (u) => gelaende(P, r.o[0] + r.u[0] * u + r.n[0] * w, r.o[1] + r.u[1] * u + r.n[1] * w), a = z(u0), b = z(u1); return [Math.min(a, b), Math.max(a, b)]; }
/** So weit liegt die tiefste der Stellen unter dem Rasen an der Haustür. */
export const tiefe = (P, punkte) => (P.hang ? Math.max(0, ...punkte.map(([x, y]) => -gelaende(P, x, y))) : 0);

/** Fußboden des Geschosses g; −1 ist das Untergeschoss. */
export const fussboden = (P, g) => (P.p.haus.sh + g * P.p.haus.gh) * P.k;
/** Unterkante der Decke über dem Untergeschoss. */
export const kellerdecke = (P) => fussboden(P, 0) - Math.max(0.35 * P.k, 2.4);

/**
 * Öffnung an das Gelände anpassen: Fenster bleiben darüber, Türen stehen darauf. Ändert v0 und h; false = kein Platz.
 */
export function amHang(P, w, X) {
  if (!P.hang) return true; const { k } = P, tuer = X.a === 'tuer' || X.a === 'terrasse' || X.a === 'tor', [, hoch] = vorDerWand(P, w.r, X.u - X.b / 2 - 0.6, X.u + X.b / 2 + 0.6), unten = hoch + (tuer ? 0.2 : 1.6);
  if (X.v0 < unten) { const v0 = unten, rest = X.v1 - v0; if (rest < (tuer ? 1.7 * k : Math.max(5, 0.42 * (X.v1 - X.v0)))) return false; X.v0 = v0; X.h = rest; } return X.h >= 5;
}
/** Vor einer Tür über dem Gelände stehen Stufen: Darunter ist kein Platz für Fenster und Türen des Untergeschosses. */
export const nebenStufen = (L) => L.filter((o) => o.g >= 0 || !L.some((t) => t.g === 0 && (t.a === 'tuer' || t.a === 'terrasse') && Math.abs(t.u - o.u) < (t.b + o.b) / 2 + 2.4));
/** Führt eine Terrassentür im Erdgeschoss hier sinnvoll ins Freie? Hängt sie zu hoch über dem Garten oder steckt sie im Hang, wird sie ein Fenster. */
export function terrasseGeht(P, r, u) { if (!P.hang) return true; const [lo] = vorDerWand(P, r, u, u, 3), h = fussboden(P, 0) - lo; return h < 1.25 * P.k && h > -0.45 * P.k; }

/**
 * Fenster im Untergeschoss: Wo das Gelände tief genug unter dem Erdgeschoss liegt, ganze Fenster und auf Wunsch eine Tür in
 * den Garten, sonst schmale Kellerfenster. X = Achsen (Mitten längs der Wand), frei(u, b, v0, v1) prüft den Platz.
 */
export function kellerfenster(P, r, X, tuer, frei = () => true) {
  const out = []; if (!P.hang) return out; const { k, eng } = P, decke = kellerdecke(P), fuss = fussboden(P, -1); let offen = tuer;
  const nimm = (a, u, b, v0, h) => { if (h >= eng.h + 0.2 && frei(u, b, v0, v0 + h)) { out.push({ a, g: -1, u, b, h, br: Math.max(0, (v0 - fuss) / k) }); return true; } return false; };
  for (const u of X) {
    const hoch = vorDerWand(P, r, u - 0.7 * k, u + 0.7 * k)[1], platz = decke - hoch;
    if (offen && platz > 2.05 * k && nimm('terrasse', u, 1.9 * k, Math.max(fuss, hoch + 0.2), 2.0 * k)) { offen = false; continue; }
    if (platz > 1.55 * k + 1.6 && nimm('fenster', u, 1.1 * k, decke - 1.25 * k, 1.25 * k)) continue; const h = Math.min(Math.max(0.6 * k, eng.h + 0.6), platz - eng.sturz); nimm('fenster', u, 0.95 * k, decke - h, h);
  }
  return out;
}

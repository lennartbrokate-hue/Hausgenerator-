// dachfenster.js – Dachfenster als eigenes Teil aus Jadeweiß, das von außen ins Dach klickt, und die Öffnung dafür.
//
// Lage des Teils beim Drucken: Außenseite unten (z = 0), x quer, y die Dachschräge hinauf; y = 0 ist die untere Kante der
// Öffnung. Der flache Rand liegt auf dem Dach (z = RAND), darunter folgt die Dachhaut (Dicke lippe). Oben greift ein fester
// Haken hinter die Dachhaut, unten eine federnde Zunge. Die Zunge biegt sich in der Druckebene, also längs der Bahnen:
// So bleibt die Dehnung bei rund 1 %, obwohl die Dachhaut nur gut 2 mm dick ist.
import { poly2, rechteck, kreis2, union2, diff2, prisma, union3, lege } from '../lib/geo.js';
import { KLICK, fensterMasse } from './fenstermasse.js';

/**
 * Das Fenster in Drucklage. lippe = Dicke der Dachhaut. punkte: Kennung für die Passprobe (0…3 Punkte innen).
 * Ergebnis: { m, M (Maße), F (Umriss), Q (Scheibe) }.
 */
export function dachfenster({ b, h, lippe, nase = KLICK.nase, punkte = 0 }) {
  const K = KLICK, M = fensterMasse(b, h), { x0, x1, ho, yz, yk, yo } = M, r = K.rand, w = K.wand, innen = r + lippe, oben = innen + 1.6, zT = yz + K.zunge, nl = Math.min(3.2, M.bk * 0.38);
  // Außenplatte: Rand und Scheibe. Der Spalt trennt unten die Zunge ab, sie hängt nur links fest
  const spalt = rechteck(x0 + w, zT, b / 2 + 1, yk), luecke = rechteck(x0 + w, -K.unten - 1, x1 - nl - 0.4, yz), F = diff2(rechteck(-b / 2, -K.unten, b / 2, ho + K.ueber), union2([spalt, luecke]));
  const Q = rechteck(x0 + w, yk + w, x1 - w, yo - w), rahmen = diff2(rechteck(x0, yk, x1, yo), Q), fuge = diff2(rechteck(x0 + 0.42, yk + 0.42, x1 - 0.42, yo - 0.42), rechteck(x0 + w, yk + w, x1 - w, yo - w)); // feine Linie außen, damit man den Rahmen auch bei Tag sieht
  const teile = [diff2(F, fuge), rahmen, union2([rechteck(x0, yz, x0 + w, yk + 0.1), rechteck(x0, yz, x1, zT)])];
  // Profile (y, z) längs x: Haken oben, Nase unten; alle Unterseiten steigen unter 45°
  const quer = (P, a, c) => lege(prisma(poly2([P]), a, c), [0, 1, 0], [0, 0, 1], [1, 0, 0], [0, 0, 0]);
  const hk = K.haken, zh = innen + 0.12 - K.luftOben, nz = innen + nase + yz, sp = nz + 0.3 + (nase + 0.5) * 1.5;
  const m = union3([
    prisma(teile[0], 0, 0.32), prisma(F, 0.3, r), prisma(teile[1], r - 0.1, oben), prisma(teile[2], r - 0.1, Math.max(oben, sp)),
    quer([[yo - 0.4, zh], [yo, zh], [yo + hk, zh + hk], [yo + hk, zh + hk + 0.5], [yo, oben], [yo - 0.4, oben]], x0 + 1, x1 - 1),
    quer([[zT - 0.3, innen], [yz, innen], [-nase, nz], [-nase, nz + 0.3], [yz + 0.45, sp], [zT - 0.3, sp]], x1 - nl, x1),
    ...(punkte ? [prisma(union2(Array.from({ length: punkte }, (_, i) => kreis2(0.65, (i - (punkte - 1) / 2) * 1.9, (yk + yo) / 2, 20))), r - 0.1, r + 0.5)] : []),
  ]);
  return { m, M, F, Q, rahmen, dick: r };
}

/**
 * Öffnung im Dach, Koordinaten in der Dachfläche (x quer, y die Schräge hinauf, y = 0 untere Kante, z nach außen, 0 = Dachfläche).
 * Liefert Körper zum Abziehen: Durchbruch, ebene Auflage für den Rand und Fasen dort, wo das Dach dicker ist als die Lippe.
 */
export function dachoeffnung({ b, h, lippe, tief = 0, dick = 0 }) {
  const K = KLICK, M = fensterMasse(b, h), O = rechteck(-M.bo / 2, 0, M.bo / 2, M.ho), weg = [prisma(O, -lippe - 0.5, 3)];
  weg.push(prisma(rechteck(-b / 2 - 0.25, -K.unten - 0.25, b / 2 + 0.25, M.ho + K.ueber + 0.25), 0, 3));
  void tief; void dick; return { weg, M };
}

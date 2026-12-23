// zubehoer.js – kleine Teile rund ums Haus: Vordach, Zaun, Mauer und Auto. Alle liegen in ihrer Drucklage vor.
import { poly2, rechteck, rechtecke, rundRechteck, kreis2, union2, diff2, inter2, prisma, quader, huelle, union3, diff3, inter3, lege } from '../lib/geo.js';
import { DRUCK as D } from '../params.js';

/**
 * Vordach mit zwei Stützwinkeln und zwei Zapfen für die Hauswand. Flach: liegt mit der Oberseite auf dem Druckbett. Giebel und
 * Schräge stehen auf der Vorderkante, die Zapfen oben; die Stützwinkel wachsen mit 45° nach hinten.
 * Ergebnis: { m, achsen: [X, Y, Z, O] } mit den Achsen im Kreuz der Wand (u rechts, v hoch, w nach außen, Ursprung über der Tür).
 */
export function vordach(V) {
  const h = V.b / 2, t = V.t, d = 1.8, spalt = 0.15, tan = Math.tan((V.neig * Math.PI) / 180), cos = Math.cos((V.neig * Math.PI) / 180), zu = h - 3.2, st = V.st, zl = D.wand - 0.2, W = [];
  if (V.art === 'flach') { // x = −u, y = −w (hinten y = 0), z = −v + d
    const m = [prisma(rundRechteck(-h, -t, h, -spalt, 1.0), 0, d), quader(-h, -t * 0.5, 0, h, -spalt, d)];
    for (const e of [-1, 1]) { const x = e > 0 ? h - 1.9 : -h + 0.5; m.push(huelle([x, x + 1.4].flatMap((q) => [[q, -spalt, d - 0.2], [q, -t * 0.62, d - 0.2], [q, -spalt, d + st], [q, -spalt - 0.8, d + st]])), quader(e * zu - 1.95, -0.4, 0.05, e * zu + 1.95, zl, 1.75)); }
    return { m: union3(m), achsen: [[-1, 0, 0], [0, 0, -1], [0, -1, 0], [0, d, 0]] };
  }
  // x = u, y = v, z = t − w: steht auf der Vorderkante
  const zr = t - spalt; let F;
  if (V.art === 'giebel') {
    F = poly2([[[-h, 0], [0, h * tan], [h, 0], [h, d / cos], [0, h * tan + d / cos + 0.35], [-h, d / cos]]]); W.push(prisma(F, 0, zr));
    for (const e of [-1, 1]) { const x = e > 0 ? h - 1.6 : -h + 0.2; W.push(huelle([x, x + 1.4].flatMap((q) => [[q, 0.3, zr], [q, 0.3, zr - st - 0.3], [q, -st, zr], [q, -st, zr - 0.8]]))); }
  } else { // schräg: hinten höher
    const v = (z) => z * tan; W.push(huelle([-h, h].flatMap((x) => [[x, v(0), 0], [x, v(0) + d / cos, 0], [x, v(zr), zr], [x, v(zr) + d / cos, zr]])));
    for (const e of [-1, 1]) { const x = e > 0 ? h - 1.6 : -h + 0.2; W.push(huelle([x, x + 1.4].flatMap((q) => [[q, v(zr) + 0.3, zr], [q, v(zr - st) + 0.3, zr - st], [q, v(zr) - st, zr], [q, v(zr) - st, zr - 0.8]]))); }
  }
  for (const e of [-1, 1]) W.push(quader(e * zu - 1.95, V.zapfen - 0.85, zr - 0.15, e * zu + 1.95, V.zapfen + 0.85, zr + spalt + zl));
  return { m: union3(W), achsen: [[1, 0, 0], [0, 1, 0], [0, 0, -1], [0, 0, t]] };
}

export const GRENZMASS = { zaun: { dick: 1.4, tief: 2.0 }, mauer: { dick: 2.0, tief: 2.0 } }; // tief: so weit steckt der Streifen in der Nut (ab Rasenkante)
/** Zaunstreifen, liegend: x längs, y nach oben (0 = Unterkante in der Nut), Außenseite oben. */
export function zaun(l, h) {
  const { tief: u } = GRENZMASS.zaun, H = u + h, lb = 1.5, n = Math.max(2, Math.round((l - lb) / 2.8)), s = (l - lb) / n, latten = [], pf = Math.max(1, Math.round(n / 7)); // Latten 1,5 mm, Lücken 1,3 mm
  for (let i = 0; i <= n; i++) { const x = i * s, stark = i === 0 || i === n || (i % Math.max(2, Math.round(n / pf)) === 0 && n - i > 3), z = H + (stark ? 0.7 : 0); latten.push(poly2([[[x, 0], [x + lb, 0], [x + lb, z - lb / 2], [x + lb / 2, z], [x, z - lb / 2]]])); }
  return union3([prisma(union2([rechteck(0, 0, l, u + 0.7), rechteck(0, u + h * 0.24, l, u + h * 0.24 + 1.1), rechteck(0, u + h * 0.68, l, u + h * 0.68 + 1.1)]), 0, 1.0), prisma(union2(latten), 0, 1.4), prisma(rechteck(0, 0, l, u - 0.1), 0, 1.4)]);
}
/** Mauerstreifen, liegend, mit Fugen auf der Außenseite und einer Abdeckung. */
export function mauer(l, h, rnd) {
  const { tief: u, dick } = GRENZMASS.mauer, H = u + h, k = H - 1.5, f = [], r = Math.max(2, Math.round((k - u) / 2.3)), rh = (k - u) / r;
  for (let j = 0; j < r; j++) { if (j) f.push([0.6, u + j * rh - 0.22, l - 0.6, u + j * rh + 0.22]); for (let x = 1.6 + rnd() * 2.4 + (j & 1) * 1.4; x < l - 1.6; x += 3.2 + rnd() * 2.2) f.push([x - 0.22, u + j * rh, x + 0.22, u + (j + 1) * rh]); }
  return diff3(union3([prisma(rechteck(0, 0, l, H), 0, dick), prisma(rechteck(0, k, l, H), 0, dick + 0.5)]), prisma(inter2(rechtecke(f), rechteck(0.6, u, l - 0.6, k)), dick - 0.4, dick + 1));
}

/** Auto ohne Vorbild: Karosserie, Kabine und Räder als ein Block, vorn ist −y. a = { art, b, l, h } in mm. */
export function auto(a) {
  const { b, l, h } = a, x = b / 2, y = l / 2, bus = a.art === 'bus', zk = h * (bus ? 0.5 : 0.56), r = Math.min(h * 0.21, 0.078 * l), v = bus ? 0.13 : 0.3, hi = a.art === 'klein' ? 0.05 : a.art === 'kombi' ? 0.03 : 0.015, fu = 0.09 * h; // v, hi: Anteil der Haube vorn und hinten
  const rund = (e, z, q = 1) => { const c = Math.min(1.6, b * 0.12) * q, P = []; for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) for (const [dx, dy] of [[c, 0], [c * 0.3, c * 0.3], [0, c]]) P.push([sx * (x - e - dx), sy * (y - e - dy), z]); return P; };
  const teile = [huelle([...rund(0.5, 0), ...rund(0, 0.5 + fu), ...rund(0, zk * 0.72), ...rund(0.6, zk)])], ym = -y + l * v, yh = y - l * hi, ns = Math.min(h - zk, l * 0.1); // Kabine: Scheibe vorn schräg, hinten steiler
  const kab = (e, dz = 0) => { const xo = x - b * 0.13 - e, xu = x - b * 0.05 - e, a1 = ym + e * 1.3, a2 = ym + (bus ? 0.55 : 1.0) * (h - zk) + e * 0.6, b1 = yh - 0.4 - e * 1.2, b2 = yh - 0.4 - ns * (bus ? 0.12 : 0.5) - e * 0.6; return [[-xu, a1, zk - 0.7], [xu, a1, zk - 0.7], [xu, b1, zk - 0.7], [-xu, b1, zk - 0.7], [-xo, a2, h - dz], [xo, a2, h - dz], [xo, b2, h - dz], [-xo, b2, h - dz]]; };
  teile.push(huelle(kab(0))); let m = union3(teile); const weg = [], g = Math.max(0.9, h * 0.055), zo = h - g * 1.1, zs = zk + 0.35; // Fenster 0,4 mm tief: Körper minus um 0,4 mm geschrumpfte Kabine
  const kern = huelle(kab(0.4, -1)), schale = diff3(huelle(kab(-0.3, -2)), kern), band = quader(-99, -99, zs, 99, 99, zo), yA = ym + 0.2, stege = [];
  for (const q of bus ? [0.3, 0.62] : [0.47, 0.8]) stege.push(quader(-99, yA + (yh - yA) * q - g * 0.5, 0, 99, yA + (yh - yA) * q + g * 0.5, 99));
  for (const sx of [-1, 1]) for (const sy of [yA + (h - zk) * 0.35, yh - ns * 0.35]) stege.push(quader(sx * x - g * 1.9, sy - g * 0.6, 0, sx * x + g * 1.9, sy + g * 0.6, 99)); // Ecksäulen
  weg.push(diff3(inter3(schale, band), union3(stege)));
  // Radkästen und Räder an den Seiten, Scheinwerfer und Rücklichter als flache Mulden
  const seite = (cs, s, z0, z1) => lege(prisma(cs, z0, z1), [0, s, 0], [0, 0, 1], [s, 0, 0], [s * x, 0, 0]), dazu = [];
  for (const s of [-1, 1]) for (const q of [-y + l * 0.19, y - l * 0.19]) { weg.push(seite(union2([kreis2(r + 0.55, s * q, r, 28), rechteck(s * q - r - 0.55, -1, s * q + r + 0.55, r * 0.9)]), s, -0.45, 1)); dazu.push(seite(inter2(kreis2(r, s * q, r, 28), rechteck(-99, 0, 99, 99)), s, -0.6, 0), seite(diff2(kreis2(r * 0.52, s * q, r, 20), kreis2(r * 0.2, s * q, r, 12)), s, -0.1, 0.35)); }
  for (const s of [-1, 1]) { const q = s * (x - b * 0.17), lb = b * 0.1, z0 = zk * 0.5, z1 = zk * 0.74; weg.push(quader(q - lb, -y - 1, z0, q + lb, -y + 0.45, z1), quader(q - lb, y - 0.45, z0, q + lb, y + 1, z1)); }
  m = union3([diff3(m, union3(weg)), ...dazu]); return inter3(m, quader(-99, -99, 0, 99, 99, 99));
}

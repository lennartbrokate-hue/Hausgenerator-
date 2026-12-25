// dom.js – gemessene Höhen rund um eine Adresse: das digitale Oberflächenmodell (DOM) des Landes mit einem Punkt je
// Quadratmeter, aus Laserbefliegungen oder Luftbildern. Nur einige Länder geben es so frei, dass der Browser es laden darf
// (geprüft im Generator 3D-Shop am 23.12.2026). In den anderen Ländern bleibt es beim amtlichen Dach.
import { readGeoTiff, tiffPart } from './tiff.js';

const RAD = Math.PI / 180, JAHR = new Date().getFullYear();
const wcs1 = (name, format) => ([x0, y0, x1, y1], epsg) => `SERVICE=WCS&VERSION=1.0.0&REQUEST=GetCoverage&COVERAGE=${name}&CRS=EPSG:${epsg}&BBOX=${x0},${y0},${x1},${y1}&WIDTH=${x1 - x0}&HEIGHT=${y1 - y0}&FORMAT=${format}`;
const wcs2 = (name) => ([x0, y0, x1, y1]) => `SERVICE=WCS&VERSION=2.0.1&REQUEST=GetCoverage&COVERAGEID=${name}&FORMAT=image/tiff&SUBSET=x(${x0},${x1})&SUBSET=y(${y0},${y1})`;
const BB = { url: 'https://isk.geobasis-bb.de/ows/bdom_wcs', zone: 33, fragen: [wcs2('bb_bdom'), wcs1('bb_bdom', 'image/tiff')], nachweis: '© GeoBasis-DE/LGB, dl-de/by-2-0; © Geoportal Berlin, dl-de/zero-2-0 (Daten geändert)' };
/** Dienste nach dem Kürzel des Landes (ISO 3166-2). fragen: Schreibweisen der Anfrage, die der Reihe nach versucht werden. */
const DIENSTE = {
  'DE-MV': { url: 'https://www.geodaten-mv.de/dienste/dom_wcs', zone: 33, fragen: [wcs1('mv_dom1', 'GTiff')], nachweis: `© GeoBasis-DE/M-V ${JAHR} (Daten verändert), CC BY 4.0` },
  'DE-BB': BB, 'DE-BE': BB,
  'DE-NW': { url: 'https://www.wcs.nrw.de/geobasis/wcs_nw_dom', zone: 32, fragen: [wcs2('nw_dom')], nachweis: 'Geobasis NRW, dl-de/zero-2-0' },
};
const LAENDER = { 'Mecklenburg-Vorpommern': 'DE-MV', Brandenburg: 'DE-BB', Berlin: 'DE-BE', 'Nordrhein-Westfalen': 'DE-NW' };
/** Kürzel des Landes aus einer Antwort der Adresssuche. */
export const landVon = (a) => (a && (a['ISO3166-2-lvl4'] || LAENDER[a.state] || LAENDER[a.city])) || '';
export const hatHoehen = (land) => !!DIENSTE[land];

/** Breite und Länge (Grad, ETRS89/WGS 84) in UTM-Koordinaten [Ost, Nord] der Zone. Reihe nach Snyder, Fehler unter 1 cm. */
export function utm(lat, lon, zone) {
  const a = 6378137, f = 1 / 298.257222101, k0 = 0.9996, e2 = f * (2 - f), ep2 = e2 / (1 - e2), p = lat * RAD, l = (lon - (zone * 6 - 183)) * RAD, s = Math.sin(p), c = Math.cos(p), t = Math.tan(p), N = a / Math.sqrt(1 - e2 * s * s), T = t * t, C = ep2 * c * c, A = c * l;
  const M = a * ((1 - e2 / 4 - (3 * e2 ** 2) / 64 - (5 * e2 ** 3) / 256) * p - ((3 * e2) / 8 + (3 * e2 ** 2) / 32 + (45 * e2 ** 3) / 1024) * Math.sin(2 * p) + ((15 * e2 ** 2) / 256 + (45 * e2 ** 3) / 1024) * Math.sin(4 * p) - ((35 * e2 ** 3) / 3072) * Math.sin(6 * p));
  return [500000 + k0 * N * (A + ((1 - T + C) * A ** 3) / 6 + ((5 - 18 * T + T * T + 72 * C - 58 * ep2) * A ** 5) / 120), k0 * (M + N * t * ((A * A) / 2 + ((5 - T + 9 * C + 4 * C * C) * A ** 4) / 24 + ((61 - 58 * T + T * T + 600 * C - 330 * ep2) * A ** 6) / 720))];
}
/**
 * Umrechnung vom UTM-Gitter in das Meternetz des Lageplans (siehe inMeter in hausform.js): [Ost, Nord] → [x, y]. Auf den paar
 * hundert Metern ringsum genügt eine Drehung mit Streckung.
 */
export function insMeternetz(lat0, lon0, zone, kx, ky) {
  const P = (x, y) => utm(lat0 + y / ky, lon0 + x / kx, zone), [e0, n0] = P(0, 0), [e1, n1] = P(100, 0), [e2, n2] = P(0, 100), a = (e1 - e0) / 100, b = (e2 - e0) / 100, c = (n1 - n0) / 100, d = (n2 - n0) / 100, D = a * d - b * c;
  return { mitte: [e0, n0], um: (e, n) => { const p = e - e0, q = n - n0; return [(d * p - b * q) / D, (a * q - c * p) / D]; } };
}

/**
 * Höhen im Umkreis von m Metern um die Adresse o ({ lat, lon, land }). kx, ky: Meter je Grad im Lageplan. Ergebnis
 * { punkte: [[x, y, Höhe über dem Meer], …], nachweis }, oder null, wenn es keinen Dienst gibt oder er nicht antwortet.
 */
export async function hoehenUm(o, kx, ky, m = 52, zeit = 14000) {
  const D = DIENSTE[o.land]; if (!D) return null; const { mitte, um } = insMeternetz(o.lat, o.lon, D.zone, kx, ky), x0 = Math.floor(mitte[0] - m), y0 = Math.floor(mitte[1] - m), box = [x0, y0, x0 + 2 * m, y0 + 2 * m];
  for (const frage of D.fragen) {
    const c = new AbortController(), uhr = setTimeout(() => c.abort(), zeit); try {
      const r = await fetch(`${D.url}?${frage(box, 25800 + D.zone)}`, { mode: 'cors', signal: c.signal }); if (!r.ok) continue; const B = tiffPart(await r.arrayBuffer()), T = await readGeoTiff(B); if (T.width < 20 || T.height < 20) continue;
      const lage = Math.abs(T.x0 - x0) < 500 && Math.abs(T.y1 - box[3]) < 500, X = lage ? T.x0 : x0, Y = lage ? T.y1 : box[3], dx = lage ? T.dx : (2 * m) / T.width, dy = lage ? T.dy : (2 * m) / T.height, punkte = []; // fehlt die Georeferenz, gilt der bestellte Ausschnitt
      for (let j = 0; j < T.height; j++) for (let i = 0; i < T.width; i++) { const z = T.data[j * T.width + i]; if (Number.isFinite(z) && z > -100 && z < 3500) punkte.push([...um(X + (i + 0.5) * dx, Y - (j + 0.5) * dy), z]); }
      if (punkte.length > 0.5 * T.width * T.height) return { punkte, nachweis: D.nachweis };
    } catch (e) { /* nächste Schreibweise, sonst ohne Messwerte */ } finally { clearTimeout(uhr); }
  } return null;
}

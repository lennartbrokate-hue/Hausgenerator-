// gelaende.js – Gefälle des Grundstücks aus dem amtlichen Geländemodell (DGM5 des BKG, aus Laserscans, 5-m-Raster).
// Die Höhen kommen als Bildkacheln; Abruf und Kodierung wie im Generator 3D-Shop (Stadtkarte).
const QUELLE = 'https://sg.geodatenzentrum.de/gdz_basemapde_3d_gelaende/dgm5_rgb_tiles', Z = 15, PX = 512, RAD = Math.PI / 180;

/** Lage in Bildpunkten der Zoomstufe Z (Web-Mercator). */
export const bildpunkt = (lat, lon) => { const n = 2 ** Z * PX, s = Math.sin(lat * RAD); return [((lon + 180) / 360) * n, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n]; };
/** Höhe in m aus den drei Farbwerten; NaN, wo es keine Daten gibt. */
export const farbhoehe = (r, g, b) => { const h = -10000 + (r * 65536 + g * 256 + b) * 0.1; return h > 5000 || h < -500 ? NaN : h; };

async function kachel(x, y) {
  const c = new AbortController(), uhr = setTimeout(() => c.abort(), 12000);
  try {
    const r = await fetch(`${QUELLE}/${Z}/${x}/${y}.png`, { mode: 'cors', signal: c.signal }); if (!r.ok) return null;
    const B = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), el = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(B.width, B.height) : Object.assign(document.createElement('canvas'), { width: B.width, height: B.height }), g = el.getContext('2d', { willReadFrequently: true }); g.drawImage(B, 0, 0);
    return { b: B.width, h: B.height, d: g.getImageData(0, 0, B.width, B.height).data };
  } catch (e) { return null; } finally { clearTimeout(uhr); }
}

/**
 * Geländehöhen rund um einen Punkt: Funktion hoehe(x, y) mit x, y in Metern nach Osten und Norden, oder null, wenn der
 * Dienst nicht antwortet.
 */
export async function gelaendeUm(lat, lon, m = 60) {
  const [px, py] = bildpunkt(lat, lon), jeM = (2 ** Z * PX) / (40075016.686 * Math.cos(lat * RAD)), r = m * jeM + 2, T = new Map(), L = [];
  for (let x = Math.floor((px - r) / PX); x <= Math.floor((px + r) / PX); x++) for (let y = Math.floor((py - r) / PX); y <= Math.floor((py + r) / PX); y++) L.push(kachel(x, y).then((k) => { if (k) T.set(`${x},${y}`, k); }));
  await Promise.all(L); if (!T.size) return null;
  const punkt = (x, y) => { const k = T.get(`${Math.floor(x / PX)},${Math.floor(y / PX)}`); if (!k) return NaN; const i = Math.min(k.b - 1, Math.floor(((x % PX) * k.b) / PX)), j = Math.min(k.h - 1, Math.floor(((y % PX) * k.h) / PX)), o = (j * k.b + i) * 4; return farbhoehe(k.d[o], k.d[o + 1], k.d[o + 2]); };
  return (x, y) => { const a = px + x * jeM - 0.5, b = py - y * jeM - 0.5, i = Math.floor(a), j = Math.floor(b), u = a - i, v = b - j; return (punkt(i, j) * (1 - u) + punkt(i + 1, j) * u) * (1 - v) + (punkt(i, j + 1) * (1 - u) + punkt(i + 1, j + 1) * u) * v; };
}

/**
 * Gefälle rund um ein Haus: Ausgleichsebene durch die Geländehöhen im Rechteck [x0, y0, x1, y1] und einem Streifen von rand
 * Metern darum. Ergebnis { ost, nord } als Steigung (m je m), oder null ohne Daten.
 */
export function gefaelle(hoehe, [x0, y0, x1, y1], rand = 7) {
  let n = 0, sx = 0, sy = 0, sz = 0, xx = 0, xy = 0, yy = 0, xz = 0, yz = 0; const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
  for (let x = x0 - rand; x <= x1 + rand; x += 1.5) for (let y = y0 - rand; y <= y1 + rand; y += 1.5) { const z = hoehe(x, y); if (!Number.isFinite(z)) continue; const a = x - mx, b = y - my; n++; sx += a; sy += b; sz += z; xx += a * a; xy += a * b; yy += b * b; xz += a * z; yz += b * z; }
  if (n < 20) return null; const A = xx - (sx * sx) / n, B = xy - (sx * sy) / n, C = yy - (sy * sy) / n, P = xz - (sx * sz) / n, Q = yz - (sy * sz) / n, D = A * C - B * B; return D > 1e-6 ? { ost: (P * C - Q * B) / D, nord: (Q * A - P * B) / D } : null;
}

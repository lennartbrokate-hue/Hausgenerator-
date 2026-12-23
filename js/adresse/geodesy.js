// geodesy.js – Erdkoordinaten: ECEF (3D-Tiles) und Breite/Länge.
// Auszug aus dem Generator 3D-Shop (Stadtkarte, github.com/fbw159/Generator_3D-Shop, Version 3.2).

const A = 6378137.0;
const F = 1 / 298.257223563;
const E2 = F * (2 - F);
const B = A * (1 - F);
const EP2 = (A * A - B * B) / (B * B);
const D2R = Math.PI / 180;

/** ECEF (m) -> [lat, lon (Grad), h (m über Ellipsoid)], Bowring mit einer Verbesserung. */
export function ecefToGeo(x, y, z) {
  const lon = Math.atan2(y, x);
  const p = Math.hypot(x, y);
  let th = Math.atan2(z * A, p * B);
  let lat = Math.atan2(z + EP2 * B * Math.sin(th) ** 3, p - E2 * A * Math.cos(th) ** 3);
  // eine Verbesserung (Restfehler < 1 mm auf der Erdoberfläche)
  let s = Math.sin(lat);
  let N = A / Math.sqrt(1 - E2 * s * s);
  let h = p / Math.cos(lat) - N;
  lat = Math.atan2(z, p * (1 - (E2 * N) / (N + h)));
  s = Math.sin(lat);
  N = A / Math.sqrt(1 - E2 * s * s);
  h = Math.abs(lat) < 1.5 ? p / Math.cos(lat) - N : z / s - N * (1 - E2);
  return [lat / D2R, lon / D2R, h];
}

/** [lat, lon (Grad), h] -> ECEF (m). */
export function geoToEcef(lat, lon, h = 0) {
  const la = lat * D2R, lo = lon * D2R;
  const s = Math.sin(la), c = Math.cos(la);
  const N = A / Math.sqrt(1 - E2 * s * s);
  return [(N + h) * c * Math.cos(lo), (N + h) * c * Math.sin(lo), (N * (1 - E2) + h) * s];
}

// ---------------------------------------------------------------------------
// Transversale Mercator (UTM) nach Krüger, Reihe 6. Ordnung (Fehler < 1 mm)
// ---------------------------------------------------------------------------

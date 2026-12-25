// dachbild.js – das Dach eines Hauses aus der Adresssuche von oben als Zeichnung (SVG). Jeder Dachteil lässt sich darin antippen.
const Pf = (P) => P.map((R) => `M${R.map(([x, y]) => `${x.toFixed(2)} ${(-y).toFixed(2)}`).join('L')}z`).join('');
/** echt: Netz des Dachs; teile: Dachkörper aus dachauswahl; wahl: Schlüssel des gewählten; farbe: Dachfarbe. */
export function dachbild(echt, teile, wahl, farbe) {
  const X = echt.V.map((p) => p[0]), Y = echt.V.map((p) => p[1]), x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y), m = 0.06 * Math.max(x1 - x0, y1 - y0), s = Math.max(x1 - x0, y1 - y0) / 100;
  const F = echt.F.map(({ R, e }) => { const g = Math.hypot(e[0], e[1]), hell = g < 0.03 ? 0.1 : ((-e[1] * 0.8 + e[0] * 0.6) / g) * Math.min(1, g) * 0.26, d = Pf(R.map((r) => r.map((v) => echt.V[v]))); return `<path d="${d}" fill="${farbe}"/><path d="${d}" fill="${hell > 0 ? '#fff' : '#000'}" fill-opacity="${Math.abs(hell).toFixed(2)}" stroke="#fff" stroke-opacity=".75" stroke-width="${(0.7 * s).toFixed(3)}" stroke-linejoin="round"/>`; }).join('');
  const T = teile.map((k) => `<path class="teil${k.key === wahl ? ' an' : ''}" data-teil="${k.key}" d="${k.S.map(Pf).join('')}"/>`).join('');
  return `<svg viewBox="${(x0 - m).toFixed(2)} ${(-y1 - m).toFixed(2)} ${(x1 - x0 + 2 * m).toFixed(2)} ${(y1 - y0 + 2 * m).toFixed(2)}" role="img" aria-label="Das Dach von oben, vorn ist unten" style="--s:${s.toFixed(3)}px">${F}${T}</svg>`;
}

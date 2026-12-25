// lageplanbild.js – das Grundstück von oben als Zeichnung (SVG): Haus, Nebengebäude, Wege und Auto. Nebengebäude lassen sich
// darin verschieben (app.js). Maße in Millimetern des Modells, y nach unten.
import { farbeVon, anzeige } from './params.js';
import { gartenplan } from './haus/garten.js';
import { OHNE, eckig, punkt, drehe } from './haus/lage.js';

const Pf = (Q) => Q.map(([x, y]) => `${x.toFixed(2)},${(-y).toFixed(2)}`).join(' ');
/** Firstlinien eines Gebäudes in seiner Lage. */
function first(B, T) {
  const d = B.dach; if (!d || d.typ !== 'kappe') return ''; const q = d.dreh % 2, l = Math.max(0, d.ende.every((e) => e === 'walm') ? d.fx : d.a), p = [[-l, 0], [l, 0]].map(([x, y]) => punkt(T, q ? [y, x] : [x, y])); return l > 1 ? `<polyline points="${Pf(p)}" fill="none" stroke="rgba(255,255,255,.75)" stroke-width=".9"/>` : '';
}
/** Dach eines Hauses aus der Adresssuche: jede Fläche, je nach Himmelsrichtung heller oder dunkler. */
function flaechen(B, T, dach) {
  const F = B.echt.teile.slice().sort((a, b) => a.oben - b.oben).flatMap((t) => t.flaechen); return F.map((f) => { const n = drehe(T, f.n), l = f.t < 0.03 ? 0.12 : (n[1] * 0.8 - n[0] * 0.6) * Math.min(1, f.t) * 0.24, d = f.P.map((R) => `M${Pf(R.map((q) => punkt(T, q))).replace(/ /g, 'L')}z`).join(''); return `<path d="${d}" fill-rule="evenodd" fill="${dach}"/><path d="${d}" fill-rule="evenodd" fill="${l > 0 ? '#fff' : '#000'}" fill-opacity="${Math.abs(l).toFixed(2)}" stroke="rgba(255,255,255,.6)" stroke-width=".5" stroke-linejoin="round"/>`; }).join('');
}
/** Zeichnung des Grundstücks. wahl: Nummer des gewählten Nebengebäudes. */
export function lageplanbild(P, wahl = null) {
  const g = P.platte, G = gartenplan(P), p = P.p, F = (id) => anzeige(farbeVon(id).color), dach = F(p.farben.dach), ohne = p.modus === 'modell' && !p.modell.platte, m = ohne ? 8 : 3, vb = [g.x0 - m, -g.y1 - m, g.x1 - g.x0 + 2 * m, g.y1 - g.y0 + 2 * m];
  let S = ohne ? `<rect x="${vb[0]}" y="${vb[1]}" width="${vb[2]}" height="${vb[3]}" fill="#dfe6df"/>` : `<rect x="${g.x0}" y="${-g.y1}" width="${g.x1 - g.x0}" height="${g.y1 - g.y0}" rx="4" fill="${F(p.farben.platte)}"/><rect x="${g.x0}" y="${-g.y1}" width="${g.x1 - g.x0}" height="${g.y1 - G.y0}" rx="4" fill="${F(p.winter.schnee ? p.farben.schnee : p.farben.garten)}"/>`;
  for (const w of G.wege) S += `<polygon points="${Pf(w.Q)}" fill="${F(p.farben.platte)}"/>`;
  for (const h of G.hecken) S += `<polygon points="${Pf(eckig(h.r))}" fill="rgba(0,60,20,.35)"/>`; for (const q of G.grenze) S += `<line x1="${q.x}" y1="${-q.y}" x2="${q.x + q.u[0] * q.l}" y2="${-q.y - q.u[1] * q.l}" stroke="#fff" stroke-width="2"/>`;
  for (const b of G.baeume) S += `<circle cx="${b.x}" cy="${-b.y}" r="${b.r}" fill="rgba(0,70,25,.35)"/>`;
  if (P.wagen) S += `<polygon points="${Pf(P.wagen.Q)}" fill="#3a4148" stroke="#fff" stroke-width=".8" stroke-linejoin="round"/>`;
  const bau = (B, T) => { let s = ''; for (const A of [...B.anbauten, ...B.carports]) s += `<polygon points="${Pf(eckig([A.x0, A.y0, A.x1, A.y1], T))}" fill="${dach}" fill-opacity="${B.carports.includes(A) ? 0.55 : 0.85}" stroke="rgba(0,0,0,.35)" stroke-width=".5"/>`; if (B.echt) return s + flaechen(B, T, dach); if (B.dach) s += `<polygon points="${Pf(eckig(B.kasten, T))}" fill="${dach}" stroke="rgba(0,0,0,.45)" stroke-width=".6"/>${first(B, T)}`; return s; };
  S += bau(P, OHNE);
  for (const B of P.neben) { // der weiße Keil zeigt die Vorderseite (Tor oder Tür)
    const T = B.T, an = B.nr === wahl, b = Math.min(5, B.L * 0.22), [tx, h] = B.echt ? [B.tuer ? B.tuer[0] : 0, B.tuer ? B.tuer[1] + 1.2 : -B.B / 2] : [0, -B.B / 2]; S += `<g class="nb${an ? ' an' : ''}" data-i="${B.nr}"><polygon points="${Pf(eckig(B.kasten, T, 3))}" fill="transparent" ${an ? 'stroke="#0a2989" stroke-width="1.2" stroke-dasharray="3 2"' : ''}/>${bau(B, T)}<polygon points="${Pf([[tx - b, h + 1.2], [tx + b, h + 1.2], [tx, h + 1.2 + b * 1.1]].map((q) => punkt(T, q)))}" fill="#fff"/></g>`;
  }
  if (P.hang) { // Pfeil bergab, unten rechts in der Ecke
    const l = Math.hypot(P.hang.gx, P.hang.gy), u = [-P.hang.gx / l, -P.hang.gy / l], w = [-u[1], u[0]], c = [g.x1 - 15, G.y0 + 15], q = (a, b) => [c[0] + u[0] * a + w[0] * b, c[1] + u[1] * a + w[1] * b]; S += `<g><circle cx="${c[0]}" cy="${-c[1]}" r="10.5" fill="rgba(255,255,255,.86)"/><polygon points="${Pf([q(7, 0), q(0.5, 5), q(0.5, 1.6), q(-7, 1.6), q(-7, -1.6), q(0.5, -1.6), q(0.5, -5)])}" fill="#0a2989"/></g>`;
  }
  return { svg: `<svg viewBox="${vb.map((v) => v.toFixed(1)).join(' ')}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Grundstück von oben, vorn ist unten">${S}</svg>`, breit: vb[2] };
}

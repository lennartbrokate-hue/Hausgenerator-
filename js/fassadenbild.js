// fassadenbild.js – eine Hausseite als Zeichnung (SVG) zum Antippen und Verschieben der Fenster. Maße in Millimetern
// des Modells, y nach unten. Rechnet nur mit dem Bauplan, ohne Geometriekern. Häuser mit echtem Grundriss zeichnet echtbild:
// alle Wände und Dachflächen dieser Seite, von hinten nach vorn übereinander.
import { farbeVon, fmt, anzeige } from './params.js';
import { vorDerWand } from './haus/hang.js';
import { hoehe } from './haus/dachflaechen.js';
import { dachprofil, vorsprung } from './haus/plan.js';

const rBei = (linien, z) => Math.min(...linien.map((g) => g.r0 + (g.z0 - z) / g.t));
const P2 = (pts) => pts.map(([x, y]) => `${x.toFixed(2)},${(-y).toFixed(2)}`).join(' ');

/** Dach eines Anbaus in der Ansicht: von a bis b, Traufe auf z. vorn: Blick auf seine Außenwand, sonst von der Seite; links: Die Hauswand steht links. */
function anbauDach(A, a, b, z, vorn, links = true) {
  const d = A.d; if (!d || d.typ === 'platte') { const h = vorn && d && d.t ? A.tief * d.t : 0; return [[a - 1, z + h], [b + 1, z + h], [b + 1, z + h + 2.8], [a - 1, z + h + 2.8]]; }
  const Q = dachprofil(d); if (vorn) { const m = (a + b) / 2; return [...Q.slice().reverse().map(([r, h]) => [m - r, z + h]), ...Q.map(([r, h]) => [m + r, z + h]), [m + d.b + d.o, z], [m - d.b - d.o, z]]; }
  const hf = Q[0][1], raus = d.ende[1] === 'walm' ? [[d.o, 0], [d.o, d.c0], ...(d.knick ? [[rBei(d.xaussen, d.knick.z) - d.a, d.knick.z]] : []), [Math.max(-2 * d.a, rBei(d.xaussen, hf) - d.a), hf]] : [[vorsprung(d, 1), 0], [vorsprung(d, 1), hf]], P = [[-2 * d.a, 0], ...raus, [-2 * d.a, hf]]; return P.map(([x, h]) => [links ? b + x : a - x, z + h]);
}
/** Umriss des Dachs von dieser Seite: [[u, z], …]. */
function dachUmriss(P, s) {
  const d = P.dach, ci = P.eigen(s), len = P.R[s].len, m = len / 2, zT = P.zT;
  if (d.typ === 'platte') {
    const o = d.o, h = d.dick, H = d.hoch, l = -o, r = len + o;
    if (d.t === 0) return [[l, zT], [r, zT], [r, zT + h], [l, zT + h]];
    if (ci === 0) return [[l, zT - o * d.t], [r, zT - o * d.t], [r, zT + H + o * d.t + h], [l, zT + H + o * d.t + h]];
    if (ci === 2) return [[l, zT + H], [r, zT + H], [r, zT + H + o * d.t + h], [l, zT + H + o * d.t + h]];
    const f = (u) => (ci === 1 ? u : len - u) * d.t; return [[l, zT + f(l)], [r, zT + f(r)], [r, zT + f(r) + h], [l, zT + f(l) + h]];
  }
  const zs = [0, d.c0, ...(d.kw || []).filter(Boolean).map((q) => q.z).sort((a, b) => a - b), ...(d.knick ? [d.knick.z] : []), d.hf], ende = (i, z) => { const e = d.ende[i]; if (e === 'walm') return Math.max(0, rBei(d.xaussen, Math.max(z, d.c0))); if (e === 'krueppel') { const q = d.kw[i]; return z <= q.z ? d.a + q.og : d.a + q.og - (z - q.z) / q.t; } if (e === 'ueber') return d.a + d.og; return d.a; };
  if (ci === 0 || ci === 2) { const [li, re] = ci === 0 ? [0, 1] : [1, 0]; return [...zs.map((z) => [m + ende(re, z), zT + z]), ...zs.slice().reverse().map((z) => [m - ende(li, z), zT + z])]; }
  const hs = zs.filter((z) => z >= 0), r = (z) => Math.max(0, rBei(d.aussen, Math.max(z, d.c0))); return [...hs.map((z) => [m + r(z), zT + z]), ...hs.slice().reverse().map((z) => [m - r(z), zT + z])];
}

function oeffnung(o, an, nacht) {
  const x0 = o.u - o.b / 2, y0 = -o.v1, b = o.b, h = o.h, glas = nacht ? '#ffd685' : '#c9dbe6', rahmen = an ? '#0a2989' : '#7f8b95', f = `fill="${glas}" stroke="${rahmen}" stroke-width="${an ? 0.9 : 0.45}"`, l = (a, c, d, e) => `<line x1="${a}" y1="${c}" x2="${d}" y2="${e}" stroke="#fff" stroke-width=".9"/>`;
  let s;
  if (o.a === 'rund') s = `<circle cx="${o.u}" cy="${y0 + h / 2}" r="${b / 2}" ${f}/>${l(x0, y0 + h / 2, x0 + b, y0 + h / 2)}${l(o.u, y0, o.u, y0 + h)}`;
  else if (o.a === 'bogen') { const st = Math.min(b / 2, h * 0.42); s = `<path d="M${x0} ${y0 + h}V${y0 + st}Q${x0} ${y0} ${o.u} ${y0}T${x0 + b} ${y0 + st}V${y0 + h}z" ${f}/>${l(o.u, y0 + 0.6, o.u, y0 + h - 0.4)}${l(x0 + 0.4, y0 + st, x0 + b - 0.4, y0 + st)}`; }
  else if (o.a === 'tuer') s = `<rect x="${x0}" y="${y0}" width="${b}" height="${h}" fill="${nacht ? '#a77f4b' : '#b9c2c9'}" stroke="${rahmen}" stroke-width="${an ? 0.9 : 0.45}"/><rect x="${o.u - b * 0.26}" y="${y0 + 2}" width="${b * 0.52}" height="${h * 0.32}" fill="${glas}"/>`;
  else if (o.a === 'tor') { s = `<rect x="${x0}" y="${y0}" width="${b}" height="${h}" fill="${nacht ? '#a77f4b' : '#b9c2c9'}" stroke="${rahmen}" stroke-width="${an ? 0.9 : 0.45}"/>`; const n = Math.max(3, Math.round(h / 4.4)); for (let i = 1; i < n; i++) s += l(x0 + 0.6, y0 + (h * i) / n, x0 + b - 0.6, y0 + (h * i) / n); } else {
    s = `<rect x="${x0}" y="${y0}" width="${b}" height="${h}" ${f}/>`; const n = Math.max(o.a === 'terrasse' ? 2 : 2, Math.round(b / 9)); for (let i = 1; i < n; i++) s += l(x0 + (b * i) / n, y0 + 0.4, x0 + (b * i) / n, y0 + h - 0.4); if (o.a === 'fenster') s += l(x0 + 0.4, y0 + h * 0.38, x0 + b - 0.4, y0 + h * 0.38);
  }
  const p = 1.8; return `<g class="oe" data-nr="${o.nr}"><rect x="${x0 - p}" y="${y0 - p}" width="${b + 2 * p}" height="${h + 2 * p}" fill="${an ? 'rgba(10,41,137,.10)' : 'transparent'}" stroke="${an ? '#0a2989' : 'none'}" stroke-width=".5" stroke-dasharray="1.6 1.2" rx="1.2"/>${s}</g>`;
}

/** Boden, Maßlinie, Muster und Bildausschnitt um die Zeichnung S. grund: Geländelinie am Hang [z(X), von, bis, nur neben dem Haus?]. */
function blatt(P, S, { x0, x1, oben, len, zG, linie, nacht, rasen, opt, grund, extra }) {
  const tx = nacht ? '#c9d2da' : '#4b5a67', tief = grund ? Math.max(0, ...[0, len].map((u) => -grund[0](u))) : 0, unten = 6 + tief + 24 / Math.max(1.6, Math.min(6, (opt.breit || 600) / 160)), B = x1 - x0, H = oben + unten, bw = opt.breit || 600, bh = opt.hoch || 420, frei = opt.oben ?? 60, k = Math.min((bw - 16) / B, (bh - frei - 8) / H), vb = [x0 - (bw / k - B) / 2, -oben - (frei + (bh - frei - 8 - H * k) / 2) / k, bw / k, bh / k], m = tief + 5.4;
  const erde = nacht ? '#141a16' : '#dfe6df', l = vb[0], r = vb[0] + vb[2], y = (u) => (-grund[0](u)).toFixed(2), U = grund && [l, grund[1], grund[2], r].filter((u, i, A) => !i || u > A[i - 1]);
  const hangstueck = (L) => `<polygon points="${L.map((u) => `${u.toFixed(2)},${y(u)}`).join(' ')} ${L[L.length - 1].toFixed(2)},${vb[1] + vb[3]} ${L[0].toFixed(2)},${vb[1] + vb[3]}" fill="${erde}"/><polyline points="${L.map((u) => `${u.toFixed(2)},${(-grund[0](u) + 0.7).toFixed(2)}`).join(' ')}" fill="none" stroke="${rasen}" stroke-width="1.4" opacity="${nacht ? 0.5 : 1}"/>`;
  const boden = grund ? (grund[3] ? [[l, 0], [len, r]].filter((q) => q[1] > q[0]) : [U]).map(hangstueck).join('') : `<rect x="${vb[0]}" y="0" width="${vb[2]}" height="${vb[3]}" fill="${erde}"/><rect x="${vb[0]}" y="0" width="${vb[2]}" height="1.4" fill="${rasen}" opacity="${nacht ? 0.5 : 1}"/>`;
  const mass = `<g stroke="${tx}" stroke-width=".35"><line x1="0" x2="${len}" y1="${m}" y2="${m}"/><line x1="0" x2="0" y1="${m - 1.4}" y2="${m + 1.4}"/><line x1="${len}" x2="${len}" y1="${m - 1.4}" y2="${m + 1.4}"/></g><text x="${len / 2}" y="${(m + 17 / k).toFixed(2)}" text-anchor="middle" font-size="${(14 / k).toFixed(2)}" fill="${tx}">${fmt(len / P.k)} m</text>`;
  const defs = `<defs><clipPath id="c-u"><rect x="-99" y="${-Math.min(zG, 900)}" width="999" height="${Math.min(zG, 900) + 99}"/></clipPath><clipPath id="c-o"><rect x="-99" y="-999" width="999" height="${999 - zG}"/></clipPath>
    <pattern id="m-klinker" width="5.8" height="4.2" patternUnits="userSpaceOnUse"><path d="M0 .3H5.8M0 2.4H5.8M1.400 .3V2.400M4.300 2.400V4.200" stroke="${linie}" stroke-width=".35" opacity=".75"/></pattern>
    <pattern id="m-holz" width="6" height="2.3" patternUnits="userSpaceOnUse"><path d="M0 .3H6" stroke="${linie}" stroke-width=".4" opacity=".75"/></pattern>
    <pattern id="m-fachwerk" width="13" height="14" patternUnits="userSpaceOnUse"><path d="M0 .8H13M.8 0V14" stroke="${nacht ? '#5b4433' : '#b9ab97'}" stroke-width="1.500"/></pattern></defs>`;
  return { svg: `<svg viewBox="${vb.map((v) => v.toFixed(2)).join(' ')}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Hausseite">${defs}${grund ? '' : boden}${S}${grund ? boden : ''}${mass}<g class="hilfslinien"></g></svg>`, k, ...extra };
}

/** Zeichnung einer Seite. opt: { wahl (Nummer der Öffnung), nacht, breit, hoch (Fenster in px) }. */
export function fassadenbild(P, s, opt = {}) {
  if (P.echt) return echtbild(P, s, opt);
  const w = P.waende.find((x) => x.id === s), len = w.len, p = P.p, dachF = anzeige(farbeVon(p.farben.dach).color), rasen = anzeige(farbeVon(p.farben.garten).color), nacht = !!opt.nacht, U = dachUmriss(P, s), oben = Math.max(...U.map((q) => q[1]), ...w.umriss.map((q) => q[1])) + (p.schornstein.an ? 6 : 1);
  const r = P.R[s], pr = (x, y) => (x - r.o[0]) * r.u[0] + (y - r.o[1]) * r.u[1]; let x0 = Math.min(...U.map((q) => q[0])) - 4, x1 = Math.max(...U.map((q) => q[0])) + 4, S = '';
  const wand = nacht ? '#8d6f52' : '#f3f0e8', linie = nacht ? '#c9a777' : '#9aa4ac', mat = (m) => (m === 'putz' ? '' : `url(#m-${m})`);
  // Anbauten an den Nachbarseiten schauen seitlich hervor
  for (const A of [...P.anbauten, ...P.carports]) if (A.seite !== s) { const a = [pr(A.x0, A.y0), pr(A.x1, A.y1)].sort((q, z) => q - z), l = a[1] < 1 ? a : a[0] > len - 1 ? a : null, zu = A.stock ? A.unten : 0; if (l) { x0 = Math.min(x0, l[0] - 3); x1 = Math.max(x1, l[1] + 3); if (A.stock) S += `<polygon points="${P2(l[1] < 1 ? [[0, A.k0], [0, zu], [l[0], zu]] : [[len, A.k0], [len, zu], [l[1], zu]])}" fill="${nacht ? '#5b4a3b' : '#cfcabe'}" stroke="${linie}" stroke-width=".3"/>`; S += `<rect x="${l[0]}" y="${-A.z}" width="${l[1] - l[0]}" height="${A.z - zu}" fill="${nacht ? '#5b4a3b' : '#dcd8ce'}" stroke="${linie}" stroke-width=".3"/><polygon points="${P2(anbauDach(A, l[0], l[1], A.z, false, l[0] > len - 1))}" fill="${dachF}" stroke="rgba(0,0,0,.35)" stroke-width=".3"/>`; } }
  const kern = `<polygon points="${P2(U)}" fill="${dachF}" stroke="rgba(0,0,0,.35)" stroke-width=".3"/>`;
  if (p.schornstein.an) { const cx = pr(-P.L / 2 + p.schornstein.x * P.L, -P.B / 2 + p.schornstein.y * P.B), t = P.zT + (P.dach.typ === 'kappe' ? P.dach.hf : P.dach.hoch + P.dach.dick) + 4.5; S += `<rect x="${cx - 3.4}" y="${-t}" width="6.8" height="${t - P.zT}" fill="${dachF}" stroke="rgba(0,0,0,.35)" stroke-width=".3"/>`; }
  S += kern;
  const poly = [P2(w.umriss.map(([a, b]) => [a, P.hang ? b : Math.max(0, b)])), ...(w.zusatz || []).map((z) => P2(z))];
  for (const q of poly) S += `<polygon points="${q}" fill="${wand}" stroke="${linie}" stroke-width=".35"/>`;
  const zG = p.haus.g > 1 || w.oben.some((q) => q[1] > 1) ? P.zF[1] : 999; // Wechsel des Materials wie beim Bauen
  for (const q of poly) for (const [m, clip] of [[p.fassade.unten, 'u'], [zG === 999 ? 'putz' : p.fassade.oben, 'o']]) if (m !== 'putz') S += `<polygon points="${q}" fill="${mat(m)}" clip-path="url(#c-${clip})"/>`;
  if (P.zF[0] > 1.3) S += `<rect x="0" y="${-P.zF[0]}" width="${len}" height="${P.zF[0]}" fill="rgba(90,100,110,.18)"/>`;
  // Gauben
  for (const g of P.gauben.filter((q) => q.seite === s)) { if (g.art === 'quer') continue; if (g.art === 'zwerch') { const gz = g.d, q = [[gz.b + gz.o, gz.c0], [0, gz.hf]], a = q.map(([rr, z]) => [g.u + rr, P.zT + z]), l = q.slice().reverse().map(([rr, z]) => [g.u - rr, P.zT + z]); S += `<polyline points="${P2([...a, ...l])}" fill="none" stroke="${dachF}" stroke-width="2.2" stroke-linejoin="round"/>`; continue; }
    const z0 = P.zT + g.z0 - 0.4, z1 = P.zT + g.z0 + g.hw, h2 = g.b / 2; S += g.art === 'sattel' ? `<polygon points="${P2([[g.u - h2 - 1, z0], [g.u + h2 + 1, z0], [g.u + h2 + 1, z1 + 1], [g.u, z1 + h2 + 2.6], [g.u - h2 - 1, z1 + 1]])}" fill="${dachF}" stroke="rgba(0,0,0,.4)" stroke-width=".3"/>` : `<rect x="${g.u - h2 - 0.8}" y="${-z1 - 2}" width="${g.b + 1.6}" height="${z1 - z0 + 2}" fill="${dachF}" stroke="rgba(0,0,0,.4)" stroke-width=".3"/>`;
    for (let j = 0; j < g.n; j++) { const m = g.u - h2 + g.rahmenB + g.feld / 2 + j * (g.feld + g.steg); S += `<rect x="${m - g.feld / 2}" y="${-z1}" width="${g.feld}" height="${z1 - z0}" fill="${wand}"/><rect x="${m - g.feld / 2 + 1.8}" y="${-z1 + 1.8}" width="${g.feld - 3.6}" height="${z1 - z0 - 4}" fill="${nacht ? '#ffd685' : '#c9dbe6'}" stroke="#7f8b95" stroke-width=".4"/>`; } }
  for (const f of P.dachfenster.filter((q) => q.seite === s && !q.platte)) { const y0 = -(P.zT + f.oben), h = f.oben - f.unten, x = f.u - f.b / 2; S += `<g class="df" data-i="${f.i}"><rect x="${x - 2}" y="${y0 - 2}" width="${f.b + 4}" height="${h + 4}" fill="transparent"/><rect x="${x}" y="${y0}" width="${f.b}" height="${h}" fill="${wand}" stroke="rgba(0,0,0,.45)" stroke-width=".35"/><rect x="${x + 1.9}" y="${y0 + 1.6}" width="${f.b - 3.8}" height="${Math.max(1, h - 3.4)}" fill="${nacht ? '#ffd685' : '#c9dbe6'}" stroke="#7f8b95" stroke-width=".35"/></g>`; }
  if (w.nachbar) { const n = w.nachbar, z = Math.min(n.z, P.zT + 60); S += `<g pointer-events="none"><rect x="${n.u0}" y="${-z}" width="${n.u1 - n.u0}" height="${z}" fill="${nacht ? '#3c332b' : '#c4c9cc'}" fill-opacity=".8" stroke="${linie}" stroke-width=".35" stroke-dasharray="2 1.4"/><text x="${(n.u0 + n.u1) / 2}" y="${-z / 2}" text-anchor="middle" font-size="${Math.min(5, (n.u1 - n.u0) / 9)}" fill="${nacht ? '#f0e6d8' : '#5a6670'}">Nachbargebäude</text></g>`; }
  if (w.brand) S += `<text x="${len / 2}" y="${-P.zT / 2}" text-anchor="middle" font-size="${Math.min(6, len / 14)}" fill="${nacht ? '#f0e6d8' : '#5a6670'}">Hier steht das Nachbarhaus</text>`;
  // Anbauten auf dieser Seite verdecken die Wand
  for (const A of P.anbauten) if (A.seite === s && A.art === 'quer') { const m = (A.u0 + A.u1) / 2, g = A.d, h2 = g.b + g.o; S += `<polygon points="${P2([[m - h2, P.zT], [m + h2, P.zT], [m + h2, P.zT + g.c0], [m, P.zT + g.hf], [m - h2, P.zT + g.c0]])}" fill="${dachF}" stroke="rgba(0,0,0,.4)" stroke-width=".3"/><polygon points="${P2(P.waende.find((x) => x.anbau === A && x.lage === 'a').umriss.map(([a, b]) => [a + A.u0, Math.max(0, b)]))}" fill="${nacht ? '#6b5643' : '#e4e0d6'}" stroke="${linie}" stroke-width=".35"/><text x="${m}" y="${-A.z / 2}" text-anchor="middle" font-size="5" fill="${nacht ? '#f0e6d8' : '#5a6670'}">Querbau</text>`; }
  const gi = (A, x) => { const v = P.waende.find((q) => q.anbau === A && q.lage === 'a'); return v && v.oben.some((q) => q[1] > 0.5) ? `<polygon points="${P2([...v.oben, [v.len, -0.1], [0, -0.1]].map(([u, z]) => [x + u, A.z + z]))}" fill="${nacht ? '#5b4a3b' : '#dcd8ce'}"/>` : ''; }; // Giebelwand vor dem Dach
  for (const A of [...P.anbauten, ...P.carports]) if (A.seite === s && A.art !== 'quer') { const d = P.anbauten.includes(A) && A.form === 'pult' ? A.tief * Math.tan((A.neig * Math.PI) / 180) : 0, c = P.carports.includes(A), zu = A.stock ? A.unten : 0; if (A.stock) S += `<rect x="${A.u0}" y="${-zu}" width="${A.u1 - A.u0}" height="${zu - A.k0}" fill="${nacht ? '#4d3f33' : '#cfcabe'}" stroke="${linie}" stroke-width=".3"/>`; S += `<rect x="${A.u0}" y="${-A.z - d}" width="${A.u1 - A.u0}" height="${A.z + d - zu}" fill="${c ? 'rgba(120,130,140,.18)' : nacht ? '#5b4a3b' : '#dcd8ce'}" stroke="${linie}" stroke-width=".35" ${c ? 'stroke-dasharray="2 1.4"' : ''}/><polygon points="${P2(anbauDach(A, A.u0, A.u1, A.z, true))}" fill="${dachF}" stroke="rgba(0,0,0,.35)" stroke-width=".3"/>${gi(A, A.u0)}`; if (A.art === 'erker') { for (const o of P.waende.find((x) => x.anbau === A && x.lage === 'a').oeffnungen) S += oeffnung({ ...o, u: o.u + A.u0 }, false, nacht).replace('class="oe"', 'pointer-events="none"'); } else S += `<text x="${(A.u0 + A.u1) / 2}" y="${-A.z / 2}" text-anchor="middle" font-size="4.4" fill="${nacht ? '#f0e6d8' : '#5a6670'}">${{ garage: 'Garage', winter: 'Wintergarten', carport: 'Carport', quer: 'Querbau' }[A.art] || 'Anbau'}</text>`; }
  for (const o of w.oeffnungen) if (o.nr !== opt.wahl) S += oeffnung(o, false, nacht);
  for (const v of P.vordaecher.filter((q) => q.seite === s)) { const h = v.b / 2, a = v.u - h, b = v.u + h, r = v.hoch; S += `<g pointer-events="none"><polygon points="${P2(v.art === 'giebel' ? [[a, v.z], [v.u, v.z + r - 2.2], [b, v.z], [b, v.z + 2.2], [v.u, v.z + r], [a, v.z + 2.2]] : [[a, v.z], [b, v.z], [b, v.z + r], [a, v.z + r]])}" fill="${dachF}" stroke="rgba(0,0,0,.4)" stroke-width=".3"/>${[a + 0.9, b - 0.9].map((x) => `<line x1="${x}" x2="${x}" y1="${-v.z}" y2="${-v.z + v.st}" stroke="${dachF}" stroke-width="1.4"/>`).join('')}</g>`; }
  for (const q of P.balkone.filter((b) => b.seite === s)) { const h = Math.max(8, 0.95 * P.k), a = q.u - q.b / 2; S += `<g pointer-events="none"><rect x="${a}" y="${-q.z}" width="${q.b}" height="2" fill="${nacht ? '#a98a68' : '#e2ddd2'}" stroke="${linie}" stroke-width=".3"/>`; const n = Math.round(q.b / 2.6); for (let i = 0; i <= n; i++) S += `<line x1="${a + (q.b * i) / n}" x2="${a + (q.b * i) / n}" y1="${-q.z}" y2="${-q.z - h}" stroke="${linie}" stroke-width=".6"/>`; S += `<rect x="${a}" y="${-q.z - h}" width="${q.b}" height="1.2" fill="${linie}"/></g>`; }
  const an = w.oeffnungen.find((o) => o.nr === opt.wahl); if (an) S += oeffnung(an, true, nacht);
  return blatt(P, S, { x0, x1, oben, len, zG, linie, nacht, rasen, opt, grund: P.hang ? [(u) => vorDerWand(P, r, u, u)[0], 0, len] : null, extra: { wand: w, waende: [{ w, X0: 0, c: 1, t: 0 }] } });
}

const skal = (a, b) => a[0] * b[0] + a[1] * b[1];
/** Seite eines Hauses mit echtem Grundriss: Wände und Dachflächen auf die Seite projiziert, das Vordere verdeckt das Hintere. */
function echtbild(P, s, opt) {
  const p = P.p, R = P.R[s], len = R.len, nacht = !!opt.nacht, dachF = anzeige(farbeVon(p.farben.dach).color), rasen = anzeige(farbeVon(p.farben.garten).color), wand = nacht ? '#8d6f52' : '#f3f0e8', schatten = nacht ? '#6b5643' : '#dcd8ce', linie = nacht ? '#c9a777' : '#9aa4ac', glas = nacht ? '#ffd685' : '#c9dbe6', text = nacht ? '#f0e6d8' : '#5a6670';
  const X = (q) => skal([q[0] - R.o[0], q[1] - R.o[1]], R.u), T = (q) => skal([q[0] - R.o[0], q[1] - R.o[1]], R.n), ort = (r, u, w = 0) => [r.o[0] + r.u[0] * u + r.n[0] * w, r.o[1] + r.u[1] * u + r.n[1] * w], D = [], waende = []; let x0 = 0, x1 = len, oben = 0; // D: [Tiefe, Zeichnung]; Tiefe wächst zum Betrachter hin
  const zeig = (t, svg) => D.push([t, svg]), breit = (...L) => { for (const [x, z] of L) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); oben = Math.max(oben, z); } }, flaeche = (Q, fuell, mehr = '') => { breit(...Q); return `<polygon points="${P2(Q)}" fill="${fuell}" ${mehr}/>`; };
  const zG = P.zF[1], stoff = (Q) => [[p.fassade.unten, 'u'], [p.fassade.oben, 'o']].map(([m, c]) => (m === 'putz' ? '' : `<polygon points="${Q}" fill="url(#m-${m})" clip-path="url(#c-${c})"/>`)).join('');
  // Wände dieser Seite und schräge Wände daneben
  for (const w of P.waende) {
    if (!w.haupt) continue; const c = skal(w.r.u, R.u); if (c < 0.08) continue; const eigen = w.seite === s, X0 = X(w.r.o), t = Math.max(T(w.r.o), T(ort(w.r, w.len))), Q = w.umriss.map(([u, z]) => [X0 + c * u, P.hang ? z : Math.max(0, z)]), q = P2(Q); breit(...Q); let S = `<polygon points="${q}" fill="${eigen ? wand : schatten}" stroke="${linie}" stroke-width=".35"/>${stoff(q)}`; if (eigen) waende.push({ w, X0, c, t });
    if (P.zF[0] > 1.3) S += `<rect x="${X0}" y="${-P.zF[0]}" width="${c * w.len}" height="${P.zF[0] - (P.hang ? P.boden : 0)}" fill="rgba(90,100,110,.18)"/>`; if (w.brand) S += `<text x="${X0 + (c * w.len) / 2}" y="${-P.zT / 2}" text-anchor="middle" font-size="${Math.min(6, w.len / 14)}" fill="${text}">Hier steht das Nachbarhaus</text>`;
    const auf = (o) => ({ ...o, u: X0 + c * o.u, b: c * o.b }); for (const o of w.oeffnungen) if (!eigen) S += oeffnung(auf(o), false, nacht).replace('class="oe"', 'pointer-events="none"'); else if (o.nr !== opt.wahl) S += oeffnung(auf(o), false, nacht);
    if (P.hang) { const E = [-0.4, w.len + 0.4].map((u) => [X0 + c * u, vorDerWand(P, w.r, u, u)[0]]); S += `${flaeche([...E, [E[1][0], P.boden - 90], [E[0][0], P.boden - 90]], nacht ? '#141a16' : '#dfe6df')}<polyline points="${P2(E.map(([x, z]) => [x, z - 0.7]))}" fill="none" stroke="${rasen}" stroke-width="1.4" opacity="${nacht ? 0.5 : 1}"/>`; }
    zeig(t, S);
    for (const v of P.vordaecher.filter((q1) => q1.w === w)) { const h = v.b / 2, a = X0 + c * (v.u - h), b = X0 + c * (v.u + h), m = (a + b) / 2, r = v.hoch; zeig(t + 0.4, `<g pointer-events="none"><polygon points="${P2(v.art === 'giebel' ? [[a, v.z], [m, v.z + r - 2.2], [b, v.z], [b, v.z + 2.2], [m, v.z + r], [a, v.z + 2.2]] : [[a, v.z], [b, v.z], [b, v.z + r], [a, v.z + r]])}" fill="${dachF}" stroke="rgba(0,0,0,.4)" stroke-width=".3"/></g>`); }
    for (const q1 of P.balkone.filter((b) => b.w === w)) { const h = Math.max(8, 0.95 * P.k), a = X0 + c * (q1.u - q1.b / 2), b = c * q1.b, n = Math.max(2, Math.round(b / 2.6)); zeig(t + 0.5, `<g pointer-events="none"><rect x="${a}" y="${-q1.z}" width="${b}" height="2" fill="${nacht ? '#a98a68' : '#e2ddd2'}" stroke="${linie}" stroke-width=".3"/>${Array.from({ length: n + 1 }, (_, i) => `<line x1="${a + (b * i) / n}" x2="${a + (b * i) / n}" y1="${-q1.z}" y2="${-q1.z - h}" stroke="${linie}" stroke-width=".6"/>`).join('')}<rect x="${a}" y="${-q1.z - h}" width="${b}" height="1.2" fill="${linie}"/></g>`); }
  }
  // Dachflächen, Überstände und Stirnseiten; dunkler, wenn sie schräg zur Seite fallen
  const K = P.kamin, tief = new Map();
  for (const E of P.echt.teile) {
    const dick = (e) => (E.typ === 'platte' ? E.dz : e.art === 'traufe' ? e.dick ?? E.c0 : E.H * Math.hypot(1, e.f.t));
    for (const f of E.flaechen) { const c = f.t < 0.02 ? 0 : skal(f.n, R.n); if (c <= 0.02) continue; const t = Math.max(...f.P[0].map(T)), d = f.P.map((r) => `M${P2(r.map((q) => [X(q), hoehe(f.e, q)])).replace(/ /g, 'L')}z`).join(''); tief.set(f, t); breit(...f.P[0].map((q) => [X(q), hoehe(f.e, q)])); zeig(t, `<path d="${d}" fill-rule="evenodd" fill="${dachF}" stroke="rgba(0,0,0,.35)" stroke-width=".3" stroke-linejoin="round"/>${c < 0.92 ? `<path d="${d}" fill-rule="evenodd" fill="rgba(0,0,0,${((1 - c) * 0.28).toFixed(2)})"/>` : ''}`); }
    for (const q of E.decken || []) if (tief.has(q.f)) zeig(Math.max(...q.Q.map(T)), flaeche(q.Q.map((c) => [X(c), hoehe(q.f.e, c)]), dachF));
    for (const g of E.grate || []) if (g.art === 'stufe' && !g.wand && skal(g.n, R.n) * (g.hoch === g.f ? 1 : -1) > 0.05) { const h = g.hoch, l = h === g.f ? g.g : g.f, Q = [[X(g.A), hoehe(h.e, g.A)], [X(g.B), hoehe(h.e, g.B)], [X(g.B), hoehe(l.e, g.B)], [X(g.A), hoehe(l.e, g.A)]]; zeig(Math.max(T(g.A), T(g.B)) + 0.01, flaeche(Q, dachF) + flaeche(Q, 'rgba(0,0,0,.12)')); } // Absatz im Dach
    for (const e of [...E.rand, ...(E.innen || []), ...(E.virtuell || [])]) {
      if (e.art === 'wand' || e.art === 'unter') continue; const cn = skal(e.n, R.n), dd = Math.max(0, e.d || 0), eck = (q, vor) => { const k1 = q && q.d > 0 ? (vor ? q.u[0] * e.u[1] - q.u[1] * e.u[0] : e.u[0] * q.u[1] - e.u[1] * q.u[0]) : 0; return k1 > 0.2 ? q.d : 0; }, a = [e.A[0] - e.u[0] * eck(e.vor, true), e.A[1] - e.u[1] * eck(e.vor, true)], b = [e.B[0] + e.u[0] * eck(e.nach, false), e.B[1] + e.u[1] * eck(e.nach, false)], a1 = [a[0] + e.n[0] * dd, a[1] + e.n[1] * dd], b1 = [b[0] + e.n[0] * dd, b[1] + e.n[1] * dd], z = (q) => hoehe(e.f.e, q), h = dick(e), t = Math.max(T(e.A), T(e.B)) + 0.05;
      if (tief.has(e.f) && dd > 0.1) zeig(t, flaeche([a, b, b1, a1].map((q) => [X(q), z(q)]), dachF)); if (cn > 0.05) zeig(t + 0.05, flaeche([[X(a1), z(a1)], [X(b1), z(b1)], [X(b1), z(b1) - h], [X(a1), z(a1) - h]], dachF, 'stroke="rgba(0,0,0,.3)" stroke-width=".25"'));
      if (cn > 0.05 && e.hebt) zeig(t + 0.04, flaeche([[X(e.A), e.oa], [X(e.B), e.ob], [X(b1), e.zsb + 0.5], [X(a1), e.zsa + 0.5]], schatten)); // Schräge unter einer höheren Traufe
    }
  }
  if (K) { const f = K.T.flaechen.find((q) => tief.has(q) && innen([K.x, K.y], q.P[0])), b = Math.abs(R.u[0]) > 0.5 ? K.b : K.t, x = X([K.x, K.y]); zeig(f ? tief.get(f) + 0.01 : T([K.x, K.y]), flaeche([[x - b / 2, K.zu], [x + b / 2, K.zu], [x + b / 2, K.hoch], [x - b / 2, K.hoch]], dachF, 'stroke="rgba(0,0,0,.35)" stroke-width=".3"')); }
  // Gauben und Dachfenster auf Flächen, die hierher zeigen
  for (const g of P.gauben.filter((q) => q.seite === s)) {
    const x = g.X, b = g.b, z0 = g.z0 - 0.4, z1 = g.z0 + g.hw, h2 = b / 2; let S = g.art === 'sattel' ? flaeche([[x - h2 - 1, z0], [x + h2 + 1, z0], [x + h2 + 1, z1 + 1], [x, z1 + h2 + 2.6], [x - h2 - 1, z1 + 1]], dachF, 'stroke="rgba(0,0,0,.4)" stroke-width=".3"') : flaeche([[x - h2 - 0.8, z0], [x + h2 + 0.8, z0], [x + h2 + 0.8, z1 + 2], [x - h2 - 0.8, z1 + 2]], dachF, 'stroke="rgba(0,0,0,.4)" stroke-width=".3"');
    for (let j = 0; j < g.n; j++) { const m = x - h2 + g.rahmenB + g.feld / 2 + j * (g.feld + g.steg); S += `<rect x="${m - g.feld / 2}" y="${-z1}" width="${g.feld}" height="${z1 - z0}" fill="${wand}"/><rect x="${m - g.feld / 2 + 1.8}" y="${-z1 + 1.8}" width="${g.feld - 3.6}" height="${z1 - z0 - 4}" fill="${glas}" stroke="#7f8b95" stroke-width=".4"/>`; } zeig(T(ort(g.r, g.u)) + 0.2, S);
  }
  for (const f of P.dachfenster.filter((q) => q.seite === s && q.r)) { const y0 = -f.oben, h = f.oben - f.unten, x = f.X - f.b / 2; zeig(T(f.r.o) + 0.2, `<g class="df" data-i="${f.i}"><rect x="${x - 2}" y="${y0 - 2}" width="${f.b + 4}" height="${h + 4}" fill="transparent"/><rect x="${x}" y="${y0}" width="${f.b}" height="${h}" fill="${wand}" stroke="rgba(0,0,0,.45)" stroke-width=".35"/><rect x="${x + 1.9}" y="${y0 + 1.6}" width="${f.b - 3.8}" height="${Math.max(1, h - 3.4)}" fill="${glas}" stroke="#7f8b95" stroke-width=".35"/></g>`); }
  // Anbauten und Carports
  for (const A of [...P.anbauten, ...P.carports]) {
    const E = [[A.x0, A.y0], [A.x1, A.y0], [A.x1, A.y1], [A.x0, A.y1]], a = Math.min(...E.map(X)), b = Math.max(...E.map(X)), t = Math.max(...E.map(T)), c = P.carports.includes(A), vorn = A.seite === s, d = vorn && !c && A.form === 'pult' ? A.tief * Math.tan((A.neig * Math.PI) / 180) : 0, zu = A.stock ? A.unten : P.hang ? P.boden : 0;
    let S = `${flaeche([[a, zu], [b, zu], [b, A.z + d], [a, A.z + d]], c ? 'rgba(120,130,140,.18)' : schatten, `stroke="${linie}" stroke-width=".35" ${c ? 'stroke-dasharray="2 1.4"' : ''}`)}${flaeche(anbauDach(A, a, b, A.z, vorn || skal(A.r.n, R.n) < -0.9, skal(A.r.n, R.u) > 0), dachF, 'stroke="rgba(0,0,0,.35)" stroke-width=".3"')}`; const vw = P.waende.find((w) => w.anbau === A && skal(w.r.n, R.n) > 0.9); if (vw && vw.lage === 'a' && vw.oben.some((q) => q[1] > 0.5)) S += flaeche([...vw.oben, [vw.len, -0.1], [0, -0.1]].map(([u, z]) => [X(ort(vw.r, u)), A.z + z]), schatten);
    if (vw && A.art === 'erker') for (const o of vw.oeffnungen) S += oeffnung({ ...o, u: X(ort(vw.r, o.u)) }, false, nacht).replace('class="oe"', 'pointer-events="none"'); else if (b - a > 12) S += `<text x="${(a + b) / 2}" y="${-(A.z + zu) / 2}" text-anchor="middle" font-size="4.4" fill="${text}">${{ garage: 'Garage', winter: 'Wintergarten', carport: 'Carport' }[A.art] || 'Anbau'}</text>`;
    zeig(t, S);
  }
  let S = D.map((q, i) => [q[0], i, q[1]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((q) => q[2]).join(''); for (const { w, X0, c } of waende) { const an = w.oeffnungen.find((o) => o.nr === opt.wahl); if (an) S += oeffnung({ ...an, u: X0 + c * an.u, b: c * an.b }, true, nacht); }
  // Gelände vor der vordersten Wand links und rechts
  const rand = (e) => waende.slice().sort((a, b) => e * (a.X0 + (e > 0 ? 0 : a.c * a.w.len) - b.X0 - (e > 0 ? 0 : b.c * b.w.len)))[0], gz = (x, W1) => (W1 ? vorDerWand(P, W1.w.r, (x - W1.X0) / W1.c, (x - W1.X0) / W1.c)[0] : 0), mitte = (l, r) => (x) => (x <= len / 2 ? gz(x, l) : gz(x, r));
  return blatt(P, S, { x0: x0 - 4, x1: x1 + 4, oben: oben + 1, len, zG, linie, nacht, rasen, opt, grund: P.hang ? [mitte(rand(1), rand(-1)), 0, len, true] : null, extra: { waende: waende.sort((a, b) => b.t - a.t) } });
}
const innen = (p, R) => { let c = false; for (let i = 0, j = R.length - 1; i < R.length; j = i++) { const a = R[i], b = R[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) c = !c; } return c; };

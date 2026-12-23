// fassadenbild.js – eine Hausseite als Zeichnung (SVG) zum Antippen und Verschieben der Fenster. Maße in Millimetern
// des Modells, y nach unten. Rechnet nur mit dem Bauplan, ohne Geometriekern.
import { farbeVon, fmt, anzeige } from './params.js';

const rBei = (linien, z) => Math.min(...linien.map((g) => g.r0 + (g.z0 - z) / g.t));
const P2 = (pts) => pts.map(([x, y]) => `${x.toFixed(2)},${(-y).toFixed(2)}`).join(' ');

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
  const zs = [0, d.c0, ...(d.kw ? [d.kw.z] : []), ...(d.knick ? [d.knick.z] : []), d.hf], ende = (i, z) => { const e = d.ende[i]; if (e === 'walm') return Math.max(0, rBei(d.xaussen, Math.max(z, d.c0))); if (e === 'krueppel') return z <= d.kw.z ? d.a + d.og : d.a + d.og - (z - d.kw.z) / d.kw.t; if (e === 'ueber') return d.a + d.og; return d.a; };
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

/** Zeichnung einer Seite. opt: { wahl (Nummer der Öffnung), nacht, breit, hoch (Fenster in px) }. */
export function fassadenbild(P, s, opt = {}) {
  const w = P.waende.find((x) => x.id === s), len = w.len, p = P.p, dachF = anzeige(farbeVon(p.farben.dach).color), rasen = anzeige(farbeVon(p.farben.garten).color), nacht = !!opt.nacht, U = dachUmriss(P, s), oben = Math.max(...U.map((q) => q[1]), ...w.umriss.map((q) => q[1])) + (p.schornstein.an ? 6 : 1);
  const r = P.R[s], pr = (x, y) => (x - r.o[0]) * r.u[0] + (y - r.o[1]) * r.u[1]; let x0 = Math.min(...U.map((q) => q[0])) - 4, x1 = Math.max(...U.map((q) => q[0])) + 4, S = '';
  const wand = nacht ? '#8d6f52' : '#f3f0e8', linie = nacht ? '#c9a777' : '#9aa4ac', mat = (m) => (m === 'putz' ? '' : `url(#m-${m})`);
  // Anbauten an den Nachbarseiten schauen seitlich hervor
  for (const A of [...P.anbauten, ...P.carports]) if (A.seite !== s) { const a = [pr(A.x0, A.y0), pr(A.x1, A.y1)].sort((q, z) => q - z), l = a[1] < 1 ? a : a[0] > len - 1 ? a : null, zu = A.stock ? A.unten : 0; if (l) { x0 = Math.min(x0, l[0] - 3); x1 = Math.max(x1, l[1] + 3); if (A.stock) S += `<polygon points="${P2(l[1] < 1 ? [[0, A.k0], [0, zu], [l[0], zu]] : [[len, A.k0], [len, zu], [l[1], zu]])}" fill="${nacht ? '#5b4a3b' : '#cfcabe'}" stroke="${linie}" stroke-width=".3"/>`; S += `<rect x="${l[0]}" y="${-A.z}" width="${l[1] - l[0]}" height="${A.z - zu}" fill="${nacht ? '#5b4a3b' : '#dcd8ce'}" stroke="${linie}" stroke-width=".3"/><rect x="${l[0] - 1}" y="${-A.z - 2.8}" width="${l[1] - l[0] + 2}" height="2.8" fill="${dachF}"/>`; } }
  const kern = `<polygon points="${P2(U)}" fill="${dachF}" stroke="rgba(0,0,0,.35)" stroke-width=".3"/>`;
  if (p.schornstein.an) { const cx = pr(-P.L / 2 + p.schornstein.x * P.L, -P.B / 2 + p.schornstein.y * P.B), t = P.zT + (P.dach.typ === 'kappe' ? P.dach.hf : P.dach.hoch + P.dach.dick) + 4.5; S += `<rect x="${cx - 3.4}" y="${-t}" width="6.8" height="${t - P.zT}" fill="${dachF}" stroke="rgba(0,0,0,.35)" stroke-width=".3"/>`; }
  S += kern;
  const poly = [P2(w.umriss.map(([a, b]) => [a, Math.max(0, b)])), ...(w.zusatz || []).map((z) => P2(z))];
  for (const q of poly) S += `<polygon points="${q}" fill="${wand}" stroke="${linie}" stroke-width=".35"/>`;
  const zG = p.haus.g > 1 || w.oben.some((q) => q[1] > 1) ? P.zF[1] : 999; // Wechsel des Materials wie beim Bauen
  for (const q of poly) for (const [m, clip] of [[p.fassade.unten, 'u'], [zG === 999 ? 'putz' : p.fassade.oben, 'o']]) if (m !== 'putz') S += `<polygon points="${q}" fill="${mat(m)}" clip-path="url(#c-${clip})"/>`;
  if (P.zF[0] > 1.3) S += `<rect x="0" y="${-P.zF[0]}" width="${len}" height="${P.zF[0]}" fill="rgba(90,100,110,.18)"/>`;
  // Gauben
  for (const g of P.gauben.filter((q) => q.seite === s)) { if (g.art === 'quer') continue; if (g.art === 'zwerch') { const gz = g.d, q = [[gz.b + gz.o, gz.c0], [0, gz.hf]], a = q.map(([rr, z]) => [g.u + rr, P.zT + z]), l = q.slice().reverse().map(([rr, z]) => [g.u - rr, P.zT + z]); S += `<polyline points="${P2([...a, ...l])}" fill="none" stroke="${dachF}" stroke-width="2.2" stroke-linejoin="round"/>`; continue; }
    const z0 = P.zT + g.z0 - 0.4, z1 = P.zT + g.z0 + g.hw, h2 = g.b / 2; S += g.art === 'sattel' ? `<polygon points="${P2([[g.u - h2 - 1, z0], [g.u + h2 + 1, z0], [g.u + h2 + 1, z1 + 1], [g.u, z1 + h2 + 2.6], [g.u - h2 - 1, z1 + 1]])}" fill="${dachF}" stroke="rgba(0,0,0,.4)" stroke-width=".3"/>` : `<rect x="${g.u - h2 - 0.8}" y="${-z1 - 2}" width="${g.b + 1.6}" height="${z1 - z0 + 2}" fill="${dachF}" stroke="rgba(0,0,0,.4)" stroke-width=".3"/>`;
    for (let j = 0; j < g.n; j++) { const m = g.u - h2 + g.rahmenB + g.feld / 2 + j * (g.feld + g.steg); S += `<rect x="${m - g.feld / 2}" y="${-z1}" width="${g.feld}" height="${z1 - z0}" fill="${wand}"/><rect x="${m - g.feld / 2 + 1.8}" y="${-z1 + 1.8}" width="${g.feld - 3.6}" height="${z1 - z0 - 4}" fill="${nacht ? '#ffd685' : '#c9dbe6'}" stroke="#7f8b95" stroke-width=".4"/>`; } }
  for (const f of P.dachfenster.filter((q) => q.seite === s && !q.platte)) { const y0 = -(P.zT + f.oben), h = f.oben - f.unten, x = f.u - f.b / 2; S += `<g class="df" data-i="${f.i}"><rect x="${x - 2}" y="${y0 - 2}" width="${f.b + 4}" height="${h + 4}" fill="transparent"/><rect x="${x}" y="${y0}" width="${f.b}" height="${h}" fill="${wand}" stroke="rgba(0,0,0,.45)" stroke-width=".35"/><rect x="${x + 1.9}" y="${y0 + 1.6}" width="${f.b - 3.8}" height="${Math.max(1, h - 3.4)}" fill="${nacht ? '#ffd685' : '#c9dbe6'}" stroke="#7f8b95" stroke-width=".35"/></g>`; }
  if (P.brand.has(s)) S += `<text x="${len / 2}" y="${-P.zT / 2}" text-anchor="middle" font-size="${Math.min(6, len / 14)}" fill="${nacht ? '#f0e6d8' : '#5a6670'}">Hier steht das Nachbarhaus</text>`;
  // Anbauten auf dieser Seite verdecken die Wand
  for (const A of P.anbauten) if (A.seite === s && A.art === 'quer') { const m = (A.u0 + A.u1) / 2, g = A.d, h2 = g.b + g.o; S += `<polygon points="${P2([[m - h2, P.zT], [m + h2, P.zT], [m + h2, P.zT + g.c0], [m, P.zT + g.hf], [m - h2, P.zT + g.c0]])}" fill="${dachF}" stroke="rgba(0,0,0,.4)" stroke-width=".3"/><polygon points="${P2(P.waende.find((x) => x.anbau === A && x.lage === 'a').umriss.map(([a, b]) => [a + A.u0, Math.max(0, b)]))}" fill="${nacht ? '#6b5643' : '#e4e0d6'}" stroke="${linie}" stroke-width=".35"/><text x="${m}" y="${-A.z / 2}" text-anchor="middle" font-size="5" fill="${nacht ? '#f0e6d8' : '#5a6670'}">Querbau</text>`; }
  for (const A of [...P.anbauten, ...P.carports]) if (A.seite === s && A.art !== 'quer') { const d = P.anbauten.includes(A) && A.form === 'pult' ? A.tief * Math.tan((A.neig * Math.PI) / 180) : 0, c = P.carports.includes(A), zu = A.stock ? A.unten : 0; if (A.stock) S += `<rect x="${A.u0}" y="${-zu}" width="${A.u1 - A.u0}" height="${zu - A.k0}" fill="${nacht ? '#4d3f33' : '#cfcabe'}" stroke="${linie}" stroke-width=".3"/>`; S += `<rect x="${A.u0}" y="${-A.z - d}" width="${A.u1 - A.u0}" height="${A.z + d - zu}" fill="${c ? 'rgba(120,130,140,.18)' : nacht ? '#5b4a3b' : '#dcd8ce'}" stroke="${linie}" stroke-width=".35" ${c ? 'stroke-dasharray="2 1.4"' : ''}/><rect x="${A.u0 - 1}" y="${-A.z - d - 2.8}" width="${A.u1 - A.u0 + 2}" height="2.8" fill="${dachF}"/>`; if (A.art === 'erker') { for (const o of P.waende.find((x) => x.anbau === A && x.lage === 'a').oeffnungen) S += oeffnung({ ...o, u: o.u + A.u0 }, false, nacht).replace('class="oe"', 'pointer-events="none"'); } else S += `<text x="${(A.u0 + A.u1) / 2}" y="${-A.z / 2}" text-anchor="middle" font-size="4.4" fill="${nacht ? '#f0e6d8' : '#5a6670'}">${{ garage: 'Garage', winter: 'Wintergarten', carport: 'Carport', quer: 'Querbau' }[A.art] || 'Anbau'}</text>`; }
  for (const o of w.oeffnungen) if (o.nr !== opt.wahl) S += oeffnung(o, false, nacht);
  for (const v of P.vordaecher.filter((q) => q.seite === s)) { const h = v.b / 2, a = v.u - h, b = v.u + h, r = v.hoch; S += `<g pointer-events="none"><polygon points="${P2(v.art === 'giebel' ? [[a, v.z], [v.u, v.z + r - 2.2], [b, v.z], [b, v.z + 2.2], [v.u, v.z + r], [a, v.z + 2.2]] : [[a, v.z], [b, v.z], [b, v.z + r], [a, v.z + r]])}" fill="${dachF}" stroke="rgba(0,0,0,.4)" stroke-width=".3"/>${[a + 0.9, b - 0.9].map((x) => `<line x1="${x}" x2="${x}" y1="${-v.z}" y2="${-v.z + v.st}" stroke="${dachF}" stroke-width="1.4"/>`).join('')}</g>`; }
  for (const q of P.balkone.filter((b) => b.seite === s)) { const h = Math.max(8, 0.95 * P.k), a = q.u - q.b / 2; S += `<g pointer-events="none"><rect x="${a}" y="${-q.z}" width="${q.b}" height="2" fill="${nacht ? '#a98a68' : '#e2ddd2'}" stroke="${linie}" stroke-width=".3"/>`; const n = Math.round(q.b / 2.6); for (let i = 0; i <= n; i++) S += `<line x1="${a + (q.b * i) / n}" x2="${a + (q.b * i) / n}" y1="${-q.z}" y2="${-q.z - h}" stroke="${linie}" stroke-width=".6"/>`; S += `<rect x="${a}" y="${-q.z - h}" width="${q.b}" height="1.2" fill="${linie}"/></g>`; }
  const an = w.oeffnungen.find((o) => o.nr === opt.wahl); if (an) S += oeffnung(an, true, nacht);
  // Boden, Maß und Bildausschnitt
  const tx = nacht ? '#c9d2da' : '#4b5a67', unten = 6 + 24 / Math.max(1.6, Math.min(6, (opt.breit || 600) / 160)), B = x1 - x0, H = oben + unten, bw = opt.breit || 600, bh = opt.hoch || 420, frei = opt.oben ?? 60, k = Math.min((bw - 16) / B, (bh - frei - 8) / H), vb = [x0 - (bw / k - B) / 2, -oben - (frei + (bh - frei - 8 - H * k) / 2) / k, bw / k, bh / k];
  const boden = `<rect x="${vb[0]}" y="0" width="${vb[2]}" height="${vb[3]}" fill="${nacht ? '#141a16' : '#dfe6df'}"/><rect x="${vb[0]}" y="0" width="${vb[2]}" height="1.4" fill="${rasen}" opacity="${nacht ? 0.5 : 1}"/>`;
  const mass = `<g stroke="${tx}" stroke-width=".35"><line x1="0" x2="${len}" y1="5.4" y2="5.4"/><line x1="0" x2="0" y1="4" y2="6.800"/><line x1="${len}" x2="${len}" y1="4" y2="6.800"/></g><text x="${len / 2}" y="${(5.4 + 17 / k).toFixed(2)}" text-anchor="middle" font-size="${(14 / k).toFixed(2)}" fill="${tx}">${fmt(len / P.k)} m</text>`;
  const defs = `<defs><clipPath id="c-u"><rect x="-99" y="${-Math.min(zG, 900)}" width="999" height="${Math.min(zG, 900)}"/></clipPath><clipPath id="c-o"><rect x="-99" y="-999" width="999" height="${999 - zG}"/></clipPath>
    <pattern id="m-klinker" width="5.8" height="4.2" patternUnits="userSpaceOnUse"><path d="M0 .3H5.8M0 2.4H5.8M1.400 .3V2.400M4.300 2.400V4.200" stroke="${linie}" stroke-width=".35" opacity=".75"/></pattern>
    <pattern id="m-holz" width="6" height="2.3" patternUnits="userSpaceOnUse"><path d="M0 .3H6" stroke="${linie}" stroke-width=".4" opacity=".75"/></pattern>
    <pattern id="m-fachwerk" width="13" height="14" patternUnits="userSpaceOnUse"><path d="M0 .8H13M.8 0V14" stroke="${nacht ? '#5b4433' : '#b9ab97'}" stroke-width="1.500"/></pattern></defs>`;
  return { svg: `<svg viewBox="${vb.map((v) => v.toFixed(2)).join(' ')}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Hausseite">${defs}${boden}${S}${mass}<g class="hilfslinien"></g></svg>`, k, wand: w };
}

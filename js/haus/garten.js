// garten.js – Lageplan der Grundplatte: Wege, Einfahrt, Terrasse, Hecken und Bäume. Reine Zahlen ohne Geometriekern.
import { DRUCK as D, zufall } from '../params.js';
import { ort } from './plan.js';

const spanne = (r, u0, u1, w0, w1) => { const a = ort(r, u0, w0), b = ort(r, u1, w1); return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])]; };
const schnitt = (a, b, l = 0) => a[0] < b[2] + l && a[2] > b[0] - l && a[1] < b[3] + l && a[3] > b[1] - l;
const abstand = (x, y, r) => { const dx = Math.max(r[0] - x, 0, x - r[2]), dy = Math.max(r[1] - y, 0, y - r[3]); return Math.hypot(dx, dy); };

export function gartenplan(P) {
  const { p, k, platte: G, dach } = P, g = p.garten, rnd = zufall(g.wuerfel * 7 + 3);
  const o = dach.o + 0.6, haus = [-P.L / 2, -P.B / 2, P.L / 2, P.B / 2], y0 = G.y0 + G.schrift; // y0: Vorderkante des Gartens über dem Schriftstreifen
  const bau = [haus, ...P.anbauten.map((A) => [A.x0, A.y0, A.x1, A.y1]), ...P.carports.map((A) => [A.x0, A.y0, A.x1, A.y1])];
  const dachflaechen = [[haus[0] - o, haus[1] - o, haus[2] + o, haus[3] + o], ...bau.slice(1).map((r) => [r[0] - 1.8, r[1] - 1.8, r[2] + 1.8, r[3] + 1.8])];
  const wege = [], stufen = [], rand = [G.x0, y0, G.x1, G.y1], bisRand = (r, u0, u1) => { const q = spanne(r, u0, u1, 0, 400); return [Math.max(q[0], G.x0), Math.max(q[1], G.y0), Math.min(q[2], G.x1), Math.min(q[3], G.y1)]; };
  const frei = (r, ausser = -1) => !bau.some((b, i) => i !== ausser && schnitt(r, b, -0.2));
  // Stufen vor Türen: gehören zum Haus
  for (const w of P.waende) for (const f of w.oeffnungen) {
    if (f.g !== 0 || (f.a !== 'tuer' && f.a !== 'terrasse') || f.v0 < 1) continue;
    const zwei = f.a === 'tuer' && f.v0 > 3.4, t = 4; let u0 = f.u - f.b / 2 - 1.6, u1 = f.u + f.b / 2 + 1.6;
    // Pfosten eines Carports: Stufe daneben enden lassen; steht er mitten davor, bekommt sie ein Loch (bau.js)
    for (const [x, y] of P.pfosten) { const dx = x - w.r.o[0], dy = y - w.r.o[1], pu = dx * w.r.u[0] + dy * w.r.u[1], pw = dx * w.r.n[0] + dy * w.r.n[1]; if (pw < 0 || pw > 10 || pu + 2.2 < u0 || pu - 2.2 > u1) continue; if (pu > f.u + f.b * 0.25) u1 = pu - 2.2; else if (pu < f.u - f.b * 0.25) u0 = pu + 2.2; }
    stufen.push({ r: w.r, u0, u1, t, z: f.v0 - 0.2 }); if (zwei) stufen.push({ r: w.r, u0, u1, t: t + 3.4, z: (f.v0 - 0.2) / 2 });
  }
  const tuer = P.waende.flatMap((w) => w.oeffnungen.filter((f) => f.a === 'tuer' && f.g === 0).map((f) => ({ w, f })))[0];
  if (g.weg && tuer) { const b = Math.max(9, 1.3 * k) / 2, r = bisRand(tuer.w.r, tuer.f.u - b, tuer.f.u + b); if (frei(r)) wege.push({ art: 'weg', r }); }
  if (g.weg) {
    P.anbauten.forEach((A, i) => { if (A.art !== 'garage') return; for (const w of P.waende.filter((q) => q.anbau === A)) for (const f of w.oeffnungen.filter((q) => q.a === 'tor')) { const r = bisRand(w.r, f.u - f.b / 2 - 1.2, f.u + f.b / 2 + 1.2); if (frei(r, i + 1)) wege.push({ art: 'einfahrt', r }); } });
    P.carports.forEach((A) => { const r = [A.x0 + 0.6, A.y0, A.x1 - 0.6, A.y1]; const v = [r[0], G.y0, r[2], A.y0]; wege.push({ art: 'einfahrt', r: frei(v) && A.seite !== 'h' ? [r[0], G.y0, r[2], r[3]] : A.seite === 'h' ? [r[0], r[1], r[2], G.y1] : r }); });
  }
  if (g.terrasse) for (const w of P.waende.filter((q) => q.haupt)) for (const f of w.oeffnungen.filter((q) => q.a === 'terrasse' && q.g === 0)) {
    const b = Math.max(f.b * 1.7, 3.6 * k) / 2, t = Math.max(11, Math.min(3 * k, P.rand - (g.hecke ? 5 : 2))), r = spanne(w.r, Math.max(1, f.u - b), Math.min(w.len - 1, f.u + b), 0, t);
    r[0] = Math.max(r[0], G.x0 + 1.5); r[2] = Math.min(r[2], G.x1 - 1.5); r[1] = Math.max(r[1], y0 + 1.5); r[3] = Math.min(r[3], G.y1 - 1.5);
    if (frei(r) && !wege.some((q) => q.art === 'terrasse' && schnitt(q.r, r))) wege.push({ art: 'terrasse', r });
  }
  // Balkontüren und Fensterflächen dürfen Bäume nicht verdecken
  const hecken = [], hb = 2.8, hoch = Math.max(5.5, Math.min(9, 0.75 * k)), e = 0.9, sperre = [...dachflaechen, ...P.balkone.map((q) => spanne(q.w.r, q.u - q.b / 2 - 0.8, q.u + q.b / 2 + 0.8, 0, q.t + 0.8)), ...wege.map((w) => w.r), ...stufen.map((s) => spanne(s.r, s.u0 - 0.6, s.u1 + 0.6, 0, s.t + 0.6))];
  if (g.hecke) {
    const linie = (x0, yy0, x1, yy1, hh) => { // Hecke in Stücken, Lücken an Wegen und zu nahen Dächern
      const quer = x1 - x0 > yy1 - yy0, von = quer ? x0 : yy0, bis = quer ? x1 : yy1; let a = null;
      const zu = (s) => { const r = quer ? [s, yy0, s + 0.5, yy1] : [x0, s, x1, s + 0.5]; return sperre.some((q) => schnitt(r, q, 0.8)); };
      for (let s = von; s <= bis + 1e-6; s += 0.5) { const z = s > bis - 0.5 || zu(s); if (!z && a == null) a = s; if (z && a != null) { if (s - a > 5) hecken.push({ r: quer ? [a, yy0, s, yy1] : [x0, a, x1, s], quer, h: hh }); a = null; } }
    };
    linie(G.x0 + e, G.y1 - e - hb, G.x1 - e, G.y1 - e, hoch); linie(G.x0 + e, y0 + e, G.x0 + e + hb, G.y1 - e - hb, hoch); linie(G.x1 - e - hb, y0 + e, G.x1 - e, G.y1 - e - hb, hoch);
    linie(G.x0 + e + hb, y0 + e, G.x1 - e - hb, y0 + e + hb, Math.max(4.4, hoch * 0.62));
  }
  // Bäume und Büsche auf freien Flecken, Ecken zuerst
  const baeume = [], ziel = { keine: 0, wenige: 4, viele: 10 }[g.baeume], fest = [...sperre, ...hecken.map((q) => q.r)];
  if (ziel) {
    const K = []; for (let i = 0; i < 420; i++) { const x = G.x0 + 3 + rnd() * (G.x1 - G.x0 - 6), y = y0 + 3 + rnd() * (G.y1 - y0 - 6), dx = Math.min(x - G.x0, G.x1 - x), dy = Math.min(y - y0, G.y1 - y); K.push({ x, y, ecke: Math.max(dx, dy) + (y < haus[1] && x > haus[0] && x < haus[2] ? 30 : 0) + rnd() * 26 }); }
    K.sort((a, b) => a.ecke - b.ecke);
    for (const q of K) {
      if (baeume.length >= ziel) break;
      const r = Math.min(...fest.map((s) => abstand(q.x, q.y, s)), ...baeume.map((t) => Math.hypot(t.x - q.x, t.y - q.y) - t.r), q.x - G.x0, G.x1 - q.x, q.y - y0, G.y1 - q.y) - 0.6;
      if (r < 2.8) continue;
      const vor = q.y < haus[1] - 1 && q.x > haus[0] - 4 && q.x < haus[2] + 4, z = rnd(), R = Math.min(r, vor ? 3.6 : 8.5, r > 6 ? 8.5 : 6);
      const art = R < 4 || vor ? 'busch' : z < 0.5 ? 'tanne' : 'laub'; baeume.push({ x: q.x, y: q.y, r: art === 'busch' ? Math.min(R, 3.8) : R, art, h: Math.min(Math.max(20, P.zT * 0.95), art === 'tanne' ? R * (3.4 + rnd() * 0.8) : art === 'laub' ? R * (2.7 + rnd() * 0.4) : 0), z: rnd() });
    }
  }
  return { wege, stufen, hecken, baeume, rand, y0, haus, bau };
}

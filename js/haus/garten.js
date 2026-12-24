// garten.js – Lageplan der Grundplatte: Wege, Einfahrten, Terrasse, Hecke, Zaun oder Mauer, Bäume. Reine Zahlen ohne Geometriekern.
// Alles sind konvexe Vielecke auf dem Grundstück, damit auch gedrehte Gebäude ihren Platz behalten.
import { zufall } from '../params.js';
import { ort } from './plan.js';
import { dachrand } from './grundstueck.js';
import { vorDerWand } from './hang.js';
import { OHNE, eckig, feld, vorWand, weiter, punkt, zuNah, punktAbstand } from './lage.js';

const spanne = (r, u0, u1, w0, w1) => { const a = ort(r, u0, w0), b = ort(r, u1, w1); return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])]; };

export function gartenplan(P) {
  const { p, k, platte: G } = P, g = p.garten, rnd = zufall(g.wuerfel * 7 + 3), y0 = G.y0 + G.schrift; // y0: Vorderkante des Gartens über dem Schriftstreifen
  const rand = [G.x0, y0, G.x1, G.y1], haus = [-P.L / 2, -P.B / 2, P.L / 2, P.B / 2], alle = [{ B: P, T: OHNE }, ...P.neben.map((B) => ({ B, T: B.T }))];
  // Grundrisse und Dachflächen aller Gebäude; ein Erker im Obergeschoss steht nicht auf dem Boden
  const bau = [], daecher = [];
  for (const { B, T } of alle) {
    const nimm = (r, an) => bau.push({ B, an, Q: eckig(r, T) });
    if (B.echt) for (const q of B.stuecke) { bau.push({ B, an: null, Q: q.Q.map((c) => punkt(T, c)) }); daecher.push(weiter(q.Q, q.o + 0.6).map((c) => punkt(T, c))); }
    else if (B.dach) { const o = dachrand(B), h = [-B.L / 2, -B.B / 2, B.L / 2, B.B / 2]; nimm(h, null); daecher.push(eckig([h[0] - o.l - 0.6, h[1] - o.v - 0.6, h[2] + o.r + 0.6, h[3] + o.h + 0.6], T)); }
    for (const A of [...B.anbauten, ...B.carports]) { const r = [A.x0, A.y0, A.x1, A.y1]; if (!A.stock) nimm(r, A); daecher.push(eckig(r, T, 1.8)); }
    for (const q of B.vordaecher) daecher.push(feld(q.w.r, q.u - q.b / 2 - 0.6, q.u + q.b / 2 + 0.6, -0.6, q.t + 0.6, T));
  }
  const frei = (Q, ausser = null) => !bau.some((b) => !(ausser && b.an === ausser) && zuNah(b.Q, Q, -0.2)), wege = [], dazu = (art, r, T) => wege.push({ art, r, T, Q: eckig(r, T) });
  /** Streifen von einer Wand nach außen bis zum Rand der Platte oder bis kurz vor das nächste Gebäude. */
  const streifen = (art, T, w, u0, u1, an = null, mind = 0) => { // mind: so lang ist er auf jeden Fall (unter einem Carport)
    let l = 6; const weit = Math.max(G.x1 - G.x0, G.y1 - G.y0) * 1.5, Q = (x) => feld(w.r, u0, u1, 0.1, x, T);
    while (l < weit && frei(Q(l), an)) l += 4; if (l < weit) { l -= 4; while (l > 6 && !frei(Q(l + 1), an)) l -= 1; l = Math.max(l, mind); if (l < 12) return; }
    if (w.echt) { dazu(art, [u0, -l, u1, 0], vorWand(w.r, T)); return; } const r = spanne(w.r, u0, u1, 0, l); if (T === OHNE) { r[0] = Math.max(r[0], G.x0); r[1] = Math.max(r[1], G.y0); r[2] = Math.min(r[2], G.x1); r[3] = Math.min(r[3], G.y1); } dazu(art, r, T);
  };
  if (g.weg) {
    for (const { B, T } of alle) { // Weg zur Haustür
      const t = B.waende.flatMap((w) => w.oeffnungen.filter((f) => f.a === 'tuer' && f.g === 0).map((f) => ({ w, f })))[0];
      if (t && !(B.klein && B !== P)) { const b = Math.max(9, 1.3 * k) / 2; streifen('weg', T, t.w, t.f.u - b, t.f.u + b, t.w.anbau || null); }
    }
    for (const { B, T } of alle) {
      for (const w of B.waende) for (const f of w.oeffnungen) if (f.a === 'tor' && f.g === 0) streifen('einfahrt', T, w, f.u - f.b / 2 - 1.2, f.u + f.b / 2 + 1.2, w.anbau || null);
      for (const A of B.carports) { // unter dem Carport und nach vorn, hinter dem Haus nach hinten
        const l = A.x1 - A.x0, w = { r: A.seite === 'h' ? { o: [A.x1, A.y0], u: [-1, 0], n: [0, 1], len: l } : { o: [A.x0, A.y1], u: [1, 0], n: [0, -1], len: l } }; streifen('einfahrt', T, w, 0.6, l - 0.6, A, A.y1 - A.y0);
      }
    }
  }
  if (P.wagen && g.weg) { // endet die Einfahrt vor dem Auto oder ist sie schmaler, bekommt es einen eigenen Stellplatz
    const { T, b, l, Q } = P.wagen; if (!wege.some((w) => w.art === 'einfahrt' && Q.every(([x, y]) => punktAbstand(x, y, w.Q) < 0.01))) dazu('einfahrt', [-b / 2 - 1, -l / 2 - 1, b / 2 + 1, l / 2 + 1], T);
  }
  const parkt = (Q) => !!P.hang && !!P.wagen && zuNah(P.wagen.Q, Q, 0.5); // am Hang liegt die Terrasse waagerecht, dort kann kein Auto schräg stehen
  if (g.terrasse) for (const w of P.waende.filter((q) => q.haupt)) for (const f of w.oeffnungen.filter((q) => q.a === 'terrasse' && q.g <= 0 && (!P.hang || (P.hang && q.v0 - vorDerWand(P, w.r, q.u, q.u, 3)[0] < 1.4 * k)))) {
    const b = Math.max(f.b * 1.7, 3.6 * k) / 2, t = Math.max(11, Math.min(3 * k, P.rand - (g.grenze !== 'keine' ? 5 : 2))); if (w.echt) { const u0 = Math.max(1, f.u - b), u1 = Math.min(w.len - 1, f.u + b); let l = t; while (l > 6 && !frei(feld(w.r, u0, u1, 0.1, l + 1))) l -= 1; if (l > 6 && !wege.some((q) => zuNah(q.Q, feld(w.r, u0, u1, 0.1, l), 0)) && !parkt(feld(w.r, u0, u1, 0.1, l))) { dazu('terrasse', [u0, -l, u1, 0], vorWand(w.r)); wege[wege.length - 1].tuer = ort(w.r, f.u, 2); } continue; } const r = spanne(w.r, Math.max(1, f.u - b), Math.min(w.len - 1, f.u + b), 0, t);
    r[0] = Math.max(r[0], G.x0 + 1.5); r[2] = Math.min(r[2], G.x1 - 1.5); r[1] = Math.max(r[1], y0 + 1.5); r[3] = Math.min(r[3], G.y1 - 1.5);
    const Q = eckig(r); if (frei(Q) && !parkt(Q) && !wege.some((q) => q.art === 'terrasse' && zuNah(q.Q, Q, 0))) { dazu('terrasse', r, OHNE); wege[wege.length - 1].tuer = ort(w.r, f.u, 2); }
  }
  // Balkontüren und Fensterflächen dürfen Bäume nicht verdecken
  const sperre = [...daecher, ...wege.map((w) => w.Q)]; if (P.wagen) sperre.push(P.wagen.Q);
  for (const { B, T } of alle) { for (const q of B.balkone) sperre.push(feld(q.w.r, q.u - q.b / 2 - 0.8, q.u + q.b / 2 + 0.8, 0, q.t + 0.8, T)); for (const s of B.stufen) sperre.push(feld(s.r, s.u0 - 0.6, s.u1 + 0.6, 0, s.t + 0.6, T)); }
  const hecken = [], grenze = [], hoch = Math.max(5.5, Math.min(9, 0.75 * k)), e = 0.9, art = g.grenze;
  if (art !== 'keine') {
    const hb = art === 'hecke' ? 2.8 : 3.0, zh = art === 'zaun' ? Math.max(6, Math.min(10, 0.95 * k)) : Math.max(6, Math.min(11, 1.05 * k));
    const linie = (x0, yy0, x1, yy1, hh, aussen) => { // in Stücken, Lücken an Wegen und zu nahen Dächern
      const quer = x1 - x0 > yy1 - yy0, von = quer ? x0 : yy0, bis = quer ? x1 : yy1; let a = null;
      const zu = (s) => { const Q = eckig(quer ? [s, yy0, s + 0.5, yy1] : [x0, s, x1, s + 0.5]); return sperre.some((q) => zuNah(Q, q, 0.8)); };
      for (let s = von; s <= bis + 1e-6; s += 0.5) {
        const z = s > bis - 0.5 || zu(s); if (!z && a == null) a = s; if (!z || a == null) continue;
        if (art === 'hecke') { if (s - a > 5) hecken.push({ r: quer ? [a, yy0, s, yy1] : [x0, a, x1, s], quer, h: hh }); } else if (s - a > 9) { // Streifen: Anfang und Richtung so, dass die Außenseite außen liegt
          const m = quer ? (yy0 + yy1) / 2 : (x0 + x1) / 2, l = s - a - 0.6, u = { v: [1, 0], r: [0, 1], h: [-1, 0], l: [0, -1] }[aussen], vor = u[0] + u[1] > 0, q0 = vor ? a + 0.3 : s - 0.3; grenze.push({ art, u, l, h: zh, x: quer ? q0 : m, y: quer ? m : q0 });
        }
        a = null;
      }
    };
    linie(G.x0 + e, G.y1 - e - hb, G.x1 - e, G.y1 - e, hoch, 'h'); linie(G.x0 + e, y0 + e, G.x0 + e + hb, G.y1 - e - hb, hoch, 'l'); linie(G.x1 - e - hb, y0 + e, G.x1 - e, G.y1 - e - hb, hoch, 'r');
    linie(G.x0 + e + hb, y0 + e, G.x1 - e - hb, y0 + e + hb, Math.max(4.4, hoch * 0.62), 'v');
  }
  // Bäume und Büsche auf freien Flecken, Ecken zuerst
  const streif = grenze.map((q) => { const n = [q.u[1], -q.u[0]], d = 1.4; return [[q.x - n[0] * d, q.y - n[1] * d], [q.x + n[0] * d, q.y + n[1] * d], [q.x + q.u[0] * q.l + n[0] * d, q.y + q.u[1] * q.l + n[1] * d], [q.x + q.u[0] * q.l - n[0] * d, q.y + q.u[1] * q.l - n[1] * d]]; });
  const baeume = [], ziel = { keine: 0, wenige: 4, viele: 10 }[g.baeume], fest = [...sperre, ...hecken.map((q) => eckig(q.r)), ...streif];
  if (ziel) {
    const K = [], H = Math.max(...alle.filter((x) => x.B.dach).map((x) => x.B.zT)) * 0.95; for (let i = 0; i < 420; i++) { const x = G.x0 + 3 + rnd() * (G.x1 - G.x0 - 6), y = y0 + 3 + rnd() * (G.y1 - y0 - 6), dx = Math.min(x - G.x0, G.x1 - x), dy = Math.min(y - y0, G.y1 - y); K.push({ x, y, ecke: Math.max(dx, dy) + (y < haus[1] && x > haus[0] && x < haus[2] ? 30 : 0) + rnd() * 26 }); }
    K.sort((a, b) => a.ecke - b.ecke);
    for (const q of K) {
      if (baeume.length >= ziel) break;
      const r = Math.min(...fest.map((s) => punktAbstand(q.x, q.y, s)), ...baeume.map((t) => Math.hypot(t.x - q.x, t.y - q.y) - t.r), q.x - G.x0, G.x1 - q.x, q.y - y0, G.y1 - q.y) - 0.6;
      if (r < 2.8) continue;
      const vor = q.y < haus[1] - 1 && q.x > haus[0] - 4 && q.x < haus[2] + 4, z = rnd(), R = Math.min(r, vor ? 3.6 : 8.5, r > 6 ? 8.5 : 6);
      const art = R < 4 || vor ? 'busch' : z < 0.5 ? 'tanne' : 'laub'; baeume.push({ x: q.x, y: q.y, r: art === 'busch' ? Math.min(R, 3.8) : R, art, h: Math.min(Math.max(20, H), art === 'tanne' ? R * (3.4 + rnd() * 0.8) : art === 'laub' ? R * (2.7 + rnd() * 0.4) : 0), z: rnd() });
    }
  }
  return { wege, hecken, grenze, baeume, rand, y0, haus };
}

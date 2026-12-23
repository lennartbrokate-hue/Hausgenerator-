// suche.js – „Dein Haus über die Adresse“: Adresse suchen, Gebäude auf dem Lageplan antippen, Vorderseite wählen, übernehmen.
import { adresse, strassen, gebaeude, QUELLE, NACHWEIS_ADRESSE } from './gebaeude.js';
import { inMeter, auswerten, angaben, seitenmitte, gleichVorn, nebenAngaben, gebaeudeart } from './hausform.js';
import { fmt, MAX_NEBEN, NEBEN } from '../params.js';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const drin = (x, y, R) => { let c = false; for (let i = 0, j = R.length - 1; i < R.length; j = i++) { const a = R[i], b = R[j]; if ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const strecke = (x, y, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l)) : 0; return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy); };
const zuGebaeude = (x, y, g) => { let d = 1e9; for (const f of g.F) { if (drin(x, y, f[0])) return 0; for (let i = 0; i < f[0].length; i++) d = Math.min(d, strecke(x, y, f[0][i], f[0][(i + 1) % f[0].length])); } return d; };
const grund = (g) => g.F.reduce((s, f) => s + Math.abs(f[0].reduce((q, a, i, R) => { const b = R[(i + 1) % R.length]; return q + (a[0] * b[1] - b[0] * a[1]) / 2; }, 0)), 0);
/** Abstand zweier Gebäude (Ecken gegen Kanten). */
const abstand = (a, b) => { let d = 1e9; for (const [p, q] of [[a, b], [b, a]]) for (const f of p.F) for (const [x, y] of f[0]) d = Math.min(d, zuGebaeude(x, y, q)); return d; };

const SEITE = ['v', 'r', 'h', 'l'];

export class Adresssuche {
  constructor({ form, feld, ziel, melde, nimm }) {
    Object.assign(this, { form, feld, ziel, melde, nimm, lauf: 0 });
    form.addEventListener('submit', (e) => { e.preventDefault(); this.suche(feld.value.trim()); });
    ziel.addEventListener('click', (e) => this.klick(e));
  }
  sage(t) { this.ziel.innerHTML = `<p class="hint">${esc(t)}</p>`; }

  async suche(q) {
    if (q.length < 5) { this.sage('Bitte Straße, Hausnummer und Ort eingeben.'); return; }
    const n = ++this.lauf; this.form.querySelector('button').disabled = true; this.sage('Suche die Adresse …');
    try {
      this.L = await adresse(q); if (n !== this.lauf) return;
      if (!this.L.length) this.sage('Diese Adresse ist nicht zu finden. Probier es mit Straße, Hausnummer und Ort. Sonst gib die Maße in Schritt 2 selbst ein.');
      else if (this.L.length === 1 || (this.L[0].genau && !this.L.slice(1).some((x) => x.genau))) await this.lade(this.L[0]);
      else this.ziel.innerHTML = `<div class="trefferliste">${this.L.map((o, i) => `<button type="button" data-i="${i}">${esc(o.text)}</button>`).join('')}</div>`;
    } catch (e) { this.sage(`Das hat nicht geklappt: ${e.message}. Versuch es gleich noch einmal oder gib die Maße in Schritt 2 selbst ein.`); } finally { this.form.querySelector('button').disabled = false; }
  }

  async lade(o) {
    const n = ++this.lauf; this.o = o; this.sage('Lade die 3D-Gebäude …');
    try {
      const W = strassen(o.lat, o.lon), G = await gebaeude(o.lat, o.lon, 45, (t) => { if (n === this.lauf) this.sage(t); }); if (n !== this.lauf) return;
      if (!G.length) { this.sage('An dieser Adresse gibt es noch kein amtliches 3D-Gebäude, bei Neubauten kommt das vor. Gib die Maße in Schritt 2 selbst ein.'); return; }
      this.G = G.map((g) => inMeter(g, o.lat, o.lon)); this.W = []; const da = this.G.map((g, i) => ({ i, d: zuGebaeude(0, 0, g), a: grund(g) })).sort((p, q) => p.d + (p.a < 30 ? 12 : 0) - (q.d + (q.a < 30 ? 12 : 0)));
      this.waehle(da[0].i); this.zeige(); if (window.matchMedia('(max-width: 900px)').matches) this.form.scrollIntoView({ block: 'start', behavior: 'smooth' });
      const w = await Promise.race([W, new Promise((ok) => setTimeout(() => ok([]), 9500))]); if (n !== this.lauf || !w.length) return;
      const ky = 110574, kx = 111320 * Math.cos((o.lat * Math.PI) / 180); this.W = w.map((s) => ({ ...s, P: s.P.map(([la, lo]) => [(lo - o.lon) * kx, (la - o.lat) * ky]) })); if (!this.selbst) this.vorneRaten(); this.zeige();
    } catch (e) { if (n === this.lauf) this.sage(`Die 3D-Gebäude sind gerade nicht zu laden: ${e.message}. Versuch es später noch einmal oder gib die Maße in Schritt 2 selbst ein.`); }
  }

  /** Mit einem Gebäude neu anfangen. */
  waehle(i) { this.gewaehlt = [i]; this.vorn = 0; this.selbst = false; this.rechne(); this.vorneRaten(); }
  get haupt() { return this.gewaehlt[0]; }
  /** Einzelauswertung eines Gebäudes, zwischengespeichert. */
  einzeln(i) { this.E ||= new Map(); if (!this.E.has(this.G[i])) this.E.set(this.G[i], auswerten(this.G[i])); return this.E.get(this.G[i]); }
  /** Gewählte Gebäude aufteilen: Kleine, die am Haus stehen, werden Anbauten, die anderen stehen frei auf dem Grundstück. */
  rechne() {
    const [h, ...rest] = this.gewaehlt; let A = auswerten(this.G[h]); const an = [], frei = [];
    for (const i of rest) { const g = this.G[i]; if (abstand(g, this.G[h]) < 1.2 && grund(g) < 75 && this.einzeln(i).dach.first < Math.max(4.8, A.dach.traufe + 0.5)) { const B = auswerten(this.G[h], [...an, i].map((x) => this.G[x])); if (B.an.filter((q) => q.eigen).length > an.length) { an.push(i); A = B; continue; } } frei.push(i); }
    this.A = A; this.an = an; this.frei = frei;
  }
  seite(s, raus = 0) { return seitenmitte(this.A, s, raus); }
  /** Welche der Gebäude L stehen an der Seite s von A Wand an Wand? (mindestens die Hälfte der Seite) */
  daneben(A, s, L) { return L.filter((i) => { let n = 0; for (let j = 0; j < 9; j++) { const [x, y] = seitenmitte(A, s, 0.6, (j + 0.5) / 9); if (this.G[i].F.some((r) => drin(x, y, r[0]))) n++; } return n >= 5; }); }
  /** Steht an dieser Seite des Haupthauses ein anderes Haus Wand an Wand (Doppelhaus, Reihenhaus)? Dort hat es keine Fenster. */
  angebaut(s) { return this.daneben(this.A, s, this.G.map((_, i) => i).filter((i) => i !== this.haupt && !this.an.includes(i))).length > 0; }
  /** Vorderseite eines Nebengebäudes: Garagen mit der schmalen Seite, sonst die Seite zur nächsten Straße. */
  vornVon(A) {
    const klein = gebaeudeart(A) !== 'haus', S = [0, 1, 2, 3].filter((s) => { const b = s % 2 ? A.b : A.l, t = s % 2 ? A.l : A.b; return !klein || (b >= 2.2 && !(b > 1.35 * t && t >= 2.4)); }), L = S.length ? S : [0, 1, 2, 3];
    const W = this.W.filter((w) => !/footway|path|cycleway|track/.test(w.art)), [vx, vy] = this.seite(this.vorn), [mx, my] = this.seite(this.vorn, -1), nach = (s) => { const [x, y] = seitenmitte(A, s), [a, b] = seitenmitte(A, s, 1); return (x - a) * (vx - mx) + (y - b) * (vy - my); }; // zeigt sie in dieselbe Richtung wie die Haustür?
    const weg = (s) => { const [x, y] = seitenmitte(A, s, 1); let d = 60; for (const w of W) for (let i = 0; i + 1 < w.P.length; i++) d = Math.min(d, strecke(x, y, w.P[i], w.P[i + 1])); return d; };
    return L.map((s) => ({ s, z: weg(s) + 3 * nach(s) + (this.zugebaut(A, s) ? 40 : 0) })).sort((a, b) => a.z - b.z)[0].s;
  }
  /** Ist direkt vor einer Seite ein anderes Gebäude? */
  zugebaut(A, s) { const [x, y] = seitenmitte(A, s, 1.6); return this.G.some((g) => g.F.some((r) => drin(x, y, r[0]))); }
  /** Seiten von Gebäude i (im Modell: v, r, h, l), an denen ein etwa gleich hohes Haus Wand an Wand steht, ob gewählt oder nicht. */
  brand(A, vorn, ohne) { const alle = this.G.map((_, i) => i).filter((i) => !ohne.includes(i)); return [0, 1, 2, 3].filter((s) => this.daneben(A, s, alle).some((j) => this.einzeln(j).dach.traufe > A.dach.traufe - 1.5)).map((s) => SEITE[(s - vorn + 4) % 4]).join(''); }
  /** Alle Angaben für den Baukasten: Haupthaus mit Anbauten und die freistehenden Gebäude. */
  angaben() {
    const p = angaben(this.A, this.vorn, this.brand(this.A, this.vorn, [this.haupt, ...this.an])); SEITE.forEach((k, i) => { if (this.angebaut((this.vorn + i) % 4)) p.achsen[k] = 0; });
    p.neben = this.frei.slice(0, MAX_NEBEN).map((i) => {
      const A = this.einzeln(i); let an = ''; if (gebaeudeart(A) === 'haus') for (let s = 0; s < 4; s++) if (!an && this.daneben(this.A, s, [i]).length && Math.abs(A.dach.traufe - this.A.dach.traufe) < 4) an = SEITE[(s - this.vorn + 4) % 4];
      const v = an ? gleichVorn(A, this.A, this.vorn) : this.vornVon(A), n = nebenAngaben(A, v, this.A, this.vorn, an, this.brand(A, v, [i])), alle = this.G.map((_, j) => j).filter((j) => j !== i);
      if (n.n) for (let s = 0; s < 4; s++) if (this.daneben(A, s, alle).length) n.n[SEITE[(s - v + 4) % 4]] = 0; return n;
    });
    return p;
  }
  /** Vorn ist die Seite zur nächsten Straße, am liebsten zu der aus der Adresse. */
  vorneRaten() {
    const frei = [0, 1, 2, 3].filter((s) => !this.angebaut(s)), nah = (S) => { let best = null; for (const s of frei.length ? frei : [0, 1, 2, 3]) { const [x, y] = this.seite(s); for (const w of S) for (let i = 0; i + 1 < w.P.length; i++) { const d = strecke(x, y, w.P[i], w.P[i + 1]); if (!best || d < best.d) best = { d, s }; } } return best; };
    const eigen = this.W.filter((w) => w.name && w.name === this.o.strasse), b = nah(eigen.length ? eigen : this.W.filter((w) => !/footway|path|cycleway|track/.test(w.art))); if (b) this.vorn = b.s; else { let tief = 1e9; for (const s of frei.length ? frei : [0, 1, 2, 3]) { const y = this.seite(s)[1]; if (y < tief) { tief = y; this.vorn = s; } } }
  }

  zeige() {
    const { A } = this, m = [0, 1, 2, 3].map((s) => this.seite(s)), alleP = this.gewaehlt.flatMap((i) => this.G[i].F.flatMap((f) => f[0])), X = alleP.map((q) => q[0]), Y = alleP.map((q) => q[1]), cx = (Math.min(...X) + Math.max(...X)) / 2, cy = (Math.min(...Y) + Math.max(...Y)) / 2, r = Math.max(24, (Math.max(...X) - Math.min(...X)) / 2.24 + 7, (Math.max(...Y) - Math.min(...Y)) / 2 + 7), vb = [cx - r * 1.12, -cy - r, r * 2.24, r * 2], pf = (P) => 'M' + P.map(([x, y]) => `${x.toFixed(2)} ${(-y).toFixed(2)}`).join('L') + 'z';
    const gr = Math.max(1, r / 23), breit = (a) => ({ motorway: 9, primary: 7, secondary: 6.5, tertiary: 6, residential: 5, unclassified: 5, living_street: 4.5, service: 3.2 }[a] || 1.8);
    const str = this.W.map((w) => `<path class="str" d="${'M' + w.P.map(([x, y]) => `${x.toFixed(2)} ${(-y).toFixed(2)}`).join('L')}" stroke-width="${breit(w.art)}"/>`).join(''), namen = [], da = new Set();
    for (const w of this.W) { if (!w.name || da.has(w.name)) continue; let b = null; for (let i = 0; i + 1 < w.P.length; i++) for (const t of [0.25, 0.5, 0.75]) { const x = w.P[i][0] + (w.P[i + 1][0] - w.P[i][0]) * t, y = w.P[i][1] + (w.P[i + 1][1] - w.P[i][1]) * t, d = Math.max(Math.abs(x - cx) / 1.12, Math.abs(y - cy)); if (d < r * 0.82 && (!b || d < b.d)) b = { d, x, y, w: (-Math.atan2(w.P[i + 1][1] - w.P[i][1], w.P[i + 1][0] - w.P[i][0]) * 180) / Math.PI }; } if (!b) continue; da.add(w.name); let a = b.w; if (a > 90) a -= 180; if (a < -90) a += 180; namen.push(`<text style="font-size:${(2.1 * gr).toFixed(2)}px" x="${b.x}" y="${-b.y + 0.7 * gr}" text-anchor="middle" transform="rotate(${a.toFixed(1)} ${b.x} ${-b.y})">${esc(w.name)}</text>`); }
    const haus = this.G.map((g, i) => `<path class="g ${i === this.haupt ? 'haupt' : this.gewaehlt.includes(i) ? 'dazu' : ''}" data-g="${i}" fill-rule="nonzero" d="${g.F.map((f) => pf(f[0])).join('')}"/>`).join('');
    const pfeile = [0, 1, 2, 3].map((s) => { const raus = 3.4 * gr + Math.max(0, ...A.an.filter((q) => q.s === s && Math.abs(q.x - 0.5) * (s % 2 ? A.b : A.l) < q.b / 2 + 1.5).map((q) => q.t)), [x, y] = this.seite(s, raus), [a, b] = this.seite(s, raus - 1), w = (Math.atan2(-(b - y), a - x) * 180) / Math.PI, an = s === this.vorn; return `<g class="p" data-s="${s}" transform="translate(${x.toFixed(2)} ${(-y).toFixed(2)}) scale(${gr.toFixed(3)})"><circle r="3.2" fill="transparent"/><path class="pfeil ${an ? 'an' : ''}" d="M1.9 0-1.2-1.7-.5 0-1.2 1.700z" transform="rotate(${w.toFixed(1)}) scale(${an ? 1.25 : 0.95})"/></g>`; }).join('');
    const q = this.angaben(), F = { sattel: 'Satteldach', krueppel: 'Krüppelwalm', walm: 'Walmdach', zelt: 'Zeltdach', mansard: 'Mansarddach', pult: 'Pultdach', flach: 'Flachdach' }, mehr = [...q.anbauten.map(() => 'Anbau'), ...q.neben.map((n) => NEBEN[n.art])], zahl = {}; for (const n of mehr) zahl[n] = (zahl[n] || 0) + 1;
    const dabei = Object.entries(zahl).map(([n, z]) => (z > 1 ? `${z} × ${n}` : n)).join(', '), haeuser = this.gewaehlt.filter((i) => gebaeudeart(this.einzeln(i)) === 'haus');
    const wechsel = haeuser.length > 1 ? `<div class="seg umbruch" id="hausWahl"><span>Dein Haus:</span>${haeuser.slice().sort((a, b) => a - b).map((i) => { const E = this.einzeln(i); return `<button type="button" data-h="${i}" aria-pressed="${i === this.haupt}">${fmt(E.l, 0)} × ${fmt(E.b, 0)} m</button>`; }).join('')}</div>` : '';
    this.ziel.innerHTML = `<div class="lageplan"><svg viewBox="${vb.map((v) => v.toFixed(2)).join(' ')}" role="img" aria-label="Lageplan, Norden ist oben">${str}${haus}${namen.join('')}${pfeile}</svg><div class="plantext"><b>${esc(this.o.text)}</b><br>${fmt(q.haus.l)} × ${fmt(q.haus.b)} m, ${F[q.dach.form]}${q.dach.neigung ? ` ${q.dach.neigung}°` : ''}${dabei ? `<br>Dazu: ${dabei}` : ''}${wechsel}<br><span class="hint">Tippe alle Gebäude an, die mit aufs Modell sollen: Garage, Schuppen, Nachbarhaus. Noch einmal tippen nimmt sie wieder weg. Dunkelblau ist dein Haus, der gelbe Pfeil zeigt, wo vorn ist. Zum Ändern tippst du einen anderen Pfeil an.</span><button type="button" class="btn primary" id="hausNehmen">${this.gewaehlt.length > 1 ? `Diese ${this.gewaehlt.length} Gebäude nehmen` : 'Dieses Haus nehmen'}</button></div></div><p class="hint">${QUELLE.html}. ${NACHWEIS_ADRESSE}.</p>`;
  }

  alsHaupthaus(i) { this.gewaehlt = [i, ...this.gewaehlt.filter((x) => x !== i)]; this.selbst = false; this.rechne(); this.vorneRaten(); this.zeige(); }
  klick(e) {
    const t = e.target.closest('[data-i]'); if (t) { this.lade(this.L[+t.dataset.i]); return; }
    const p = e.target.closest('.p'); if (p) { this.vorn = +p.dataset.s; this.selbst = true; this.zeige(); return; }
    const hw = e.target.closest('[data-h]'); if (hw) { this.alsHaupthaus(+hw.dataset.h); return; }
    const g = e.target.closest('[data-g]');
    if (g) { // antippen nimmt ein Gebäude dazu oder wieder weg; ohne das Haupthaus rückt das nächste nach
      const i = +g.dataset.g, L = this.gewaehlt, alt = this.haupt; if (L.includes(i)) { if (L.length === 1) return; this.gewaehlt = L.filter((x) => x !== i); } else if (this.frei.length >= MAX_NEBEN) { this.melde(`Mehr als ${MAX_NEBEN} Nebengebäude passen nicht aufs Modell.`, true); return; } else this.gewaehlt = [...L, i];
      if (this.haupt !== alt) { const n = this.gewaehlt.findIndex((x) => gebaeudeart(this.einzeln(x)) === 'haus'); this.alsHaupthaus(this.gewaehlt[Math.max(0, n)]); return; } this.rechne(); this.zeige(); return;
    }
    if (e.target.closest('#hausNehmen')) { const h = this.angaben(); this.nimm({ ...h, quelle: `Amtliche 3D-Gebäude LoD2 (basemap.de), ${QUELLE.nachweis}` }); this.melde('Maße und Dach übernommen. Fenster, Gauben und Farben stellst du in den Schritten 3 bis 7 ein.'); }
  }
}

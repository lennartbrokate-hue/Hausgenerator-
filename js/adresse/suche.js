// suche.js – „Dein Haus über die Adresse“: Adresse suchen, Gebäude auf dem Lageplan antippen, Vorderseite wählen, übernehmen.
import { adresse, strassen, gebaeude, QUELLE, NACHWEIS_ADRESSE } from './gebaeude.js';
import { inMeter, auswerten, angaben } from './hausform.js';
import { fmt } from '../params.js';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const drin = (x, y, R) => { let c = false; for (let i = 0, j = R.length - 1; i < R.length; j = i++) { const a = R[i], b = R[j]; if ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const strecke = (x, y, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l)) : 0; return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy); };
const zuGebaeude = (x, y, g) => { let d = 1e9; for (const f of g.F) { if (drin(x, y, f[0])) return 0; for (let i = 0; i < f[0].length; i++) d = Math.min(d, strecke(x, y, f[0][i], f[0][(i + 1) % f[0].length])); } return d; };
const grund = (g) => g.F.reduce((s, f) => s + Math.abs(f[0].reduce((q, a, i, R) => { const b = R[(i + 1) % R.length]; return q + (a[0] * b[1] - b[0] * a[1]) / 2; }, 0)), 0);
/** Abstand zweier Gebäude (Ecken gegen Kanten). */
const abstand = (a, b) => { let d = 1e9; for (const [p, q] of [[a, b], [b, a]]) for (const f of p.F) for (const [x, y] of f[0]) d = Math.min(d, zuGebaeude(x, y, q)); return d; };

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

  waehle(i) { this.haupt = i; this.dazu = new Set(); this.vorn = 0; this.selbst = false; this.rechne(); this.vorneRaten(); }
  rechne() { this.A = auswerten(this.G[this.haupt], [...this.dazu].map((i) => this.G[i])); }
  /** Mitte einer Seite des Haupthauses und ihre Richtung nach außen, in Metern auf dem Lageplan. */
  seite(s, raus = 0) { const { t, h } = this.A, m = [[(h[0] + h[2]) / 2, h[1] - raus], [h[2] + raus, (h[1] + h[3]) / 2], [(h[0] + h[2]) / 2, h[3] + raus], [h[0] - raus, (h[1] + h[3]) / 2]][s], c = Math.cos(t), z = Math.sin(t); return [m[0] * c - m[1] * z, m[0] * z + m[1] * c]; }
  /** Steht an dieser Seite ein anderes Haus Wand an Wand (Doppelhaus, Reihenhaus)? Dort hat das Haus keine Fenster. */
  angebaut(s) {
    const { t, h } = this.A, c = Math.cos(t), z = Math.sin(t), G = this.G.filter((g, i) => i !== this.haupt && !this.dazu.has(i)); let n = 0;
    for (let i = 0; i < 9; i++) { const f = (i + 0.5) / 9, [x, y] = [[h[0] + (h[2] - h[0]) * f, h[1] - 0.6], [h[2] + 0.6, h[1] + (h[3] - h[1]) * f], [h[0] + (h[2] - h[0]) * f, h[3] + 0.6], [h[0] - 0.6, h[1] + (h[3] - h[1]) * f]][s], X = x * c - y * z, Y = x * z + y * c; if (G.some((g) => g.F.some((r) => drin(X, Y, r[0])))) n++; }
    return n >= 5;
  }
  angaben() { const p = angaben(this.A, this.vorn); ['v', 'r', 'h', 'l'].forEach((k, i) => { if (this.angebaut((this.vorn + i) % 4)) p.achsen[k] = 0; }); return p; }
  /** Vorn ist die Seite zur nächsten Straße, am liebsten zu der aus der Adresse. */
  vorneRaten() {
    const nah = (S) => { let best = null; for (let s = 0; s < 4; s++) { const [x, y] = this.seite(s); for (const w of S) for (let i = 0; i + 1 < w.P.length; i++) { const d = strecke(x, y, w.P[i], w.P[i + 1]); if (!best || d < best.d) best = { d, s }; } } return best; };
    const eigen = this.W.filter((w) => w.name && w.name === this.o.strasse), b = nah(eigen.length ? eigen : this.W.filter((w) => !/footway|path|cycleway|track/.test(w.art))); if (b) this.vorn = b.s; else { let tief = 1e9; for (let s = 0; s < 4; s++) { const y = this.seite(s)[1]; if (y < tief) { tief = y; this.vorn = s; } } }
  }

  zeige() {
    const { A } = this, m = [0, 1, 2, 3].map((s) => this.seite(s)), cx = m.reduce((q, p) => q + p[0], 0) / 4, cy = m.reduce((q, p) => q + p[1], 0) / 4, r = Math.max(20, Math.hypot(A.l, A.b) * 0.95), vb = [cx - r * 1.12, -cy - r, r * 2.24, r * 2], pf = (P) => 'M' + P.map(([x, y]) => `${x.toFixed(2)} ${(-y).toFixed(2)}`).join('L') + 'z';
    const breit = (a) => ({ motorway: 9, primary: 7, secondary: 6.5, tertiary: 6, residential: 5, unclassified: 5, living_street: 4.5, service: 3.2 }[a] || 1.8);
    const str = this.W.map((w) => `<path class="str" d="${'M' + w.P.map(([x, y]) => `${x.toFixed(2)} ${(-y).toFixed(2)}`).join('L')}" stroke-width="${breit(w.art)}"/>`).join(''), namen = [], da = new Set();
    for (const w of this.W) { if (!w.name || da.has(w.name)) continue; let b = null; for (let i = 0; i + 1 < w.P.length; i++) for (const t of [0.25, 0.5, 0.75]) { const x = w.P[i][0] + (w.P[i + 1][0] - w.P[i][0]) * t, y = w.P[i][1] + (w.P[i + 1][1] - w.P[i][1]) * t, d = Math.max(Math.abs(x - cx) / 1.12, Math.abs(y - cy)); if (d < r * 0.82 && (!b || d < b.d)) b = { d, x, y, w: (-Math.atan2(w.P[i + 1][1] - w.P[i][1], w.P[i + 1][0] - w.P[i][0]) * 180) / Math.PI }; } if (!b) continue; da.add(w.name); let a = b.w; if (a > 90) a -= 180; if (a < -90) a += 180; namen.push(`<text x="${b.x}" y="${-b.y + 0.7}" text-anchor="middle" transform="rotate(${a.toFixed(1)} ${b.x} ${-b.y})">${esc(w.name)}</text>`); }
    const haus = this.G.map((g, i) => `<path class="g ${i === this.haupt ? 'haupt' : this.dazu.has(i) ? 'dazu' : ''}" data-g="${i}" fill-rule="nonzero" d="${g.F.map((f) => pf(f[0])).join('')}"/>`).join('');
    const pfeile = [0, 1, 2, 3].map((s) => { const raus = 3.4 + Math.max(0, ...A.an.filter((q) => q.s === s && Math.abs(q.x - 0.5) * (s % 2 ? A.b : A.l) < q.b / 2 + 1.5).map((q) => q.t)), [x, y] = this.seite(s, raus), [a, b] = this.seite(s, raus - 1), w = (Math.atan2(-(b - y), a - x) * 180) / Math.PI, an = s === this.vorn; return `<g class="p" data-s="${s}" transform="translate(${x.toFixed(2)} ${(-y).toFixed(2)})"><circle r="3.2" fill="transparent"/><path class="pfeil ${an ? 'an' : ''}" d="M1.9 0-1.2-1.7-.5 0-1.2 1.700z" transform="rotate(${w.toFixed(1)}) scale(${an ? 1.25 : 0.95})"/></g>`; }).join('');
    const q = this.angaben(), F = { sattel: 'Satteldach', krueppel: 'Krüppelwalm', walm: 'Walmdach', zelt: 'Zeltdach', mansard: 'Mansarddach', pult: 'Pultdach', flach: 'Flachdach' };
    this.ziel.innerHTML = `<div class="lageplan"><svg viewBox="${vb.map((v) => v.toFixed(2)).join(' ')}" role="img" aria-label="Lageplan, Norden ist oben">${str}${haus}${namen.join('')}${pfeile}</svg><div class="plantext"><b>${esc(this.o.text)}</b><br>${fmt(q.haus.l)} × ${fmt(q.haus.b)} m, ${F[q.dach.form]}${q.dach.neigung ? ` ${q.dach.neigung}°` : ''}${q.anbauten.length ? `, ${q.anbauten.length === 1 ? 'ein Anbau' : `${q.anbauten.length} Anbauten`}` : ''}<br><span class="hint">Falsches Haus? Tippe auf das richtige. Gehört die Garage daneben dazu, tippe sie auch an. Der gelbe Pfeil zeigt, wo vorn ist. Zum Ändern tippst du einen anderen Pfeil an.</span><button type="button" class="btn primary" id="hausNehmen">Dieses Haus nehmen</button></div></div><p class="hint">${QUELLE.html}. ${NACHWEIS_ADRESSE}.</p>`;
  }

  klick(e) {
    const t = e.target.closest('[data-i]'); if (t) { this.lade(this.L[+t.dataset.i]); return; }
    const p = e.target.closest('.p'); if (p) { this.vorn = +p.dataset.s; this.selbst = true; this.zeige(); return; }
    const g = e.target.closest('[data-g]');
    if (g) { const i = +g.dataset.g; if (i === this.haupt) return; if (this.dazu.has(i)) this.dazu.delete(i); else if (abstand(this.G[i], this.G[this.haupt]) < 1.2 && grund(this.G[i]) < 75) this.dazu.add(i); else { this.waehle(i); this.zeige(); return; } this.rechne(); this.zeige(); return; }
    if (e.target.closest('#hausNehmen')) { const h = this.angaben(); this.nimm({ ...h, quelle: `Amtliche 3D-Gebäude LoD2 (basemap.de), ${QUELLE.nachweis}` }); this.melde('Maße und Dach übernommen. Fenster, Gauben und Farben stellst du in den Schritten 3 bis 7 ein.'); }
  }
}

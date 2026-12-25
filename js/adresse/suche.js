// suche.js – „Dein Haus über die Adresse“: Adresse suchen, Gebäude auf dem Lageplan antippen, Vorderseite wählen, übernehmen.
import { adresse, strassen, gebaeude, QUELLE, NACHWEIS_ADRESSE } from './gebaeude.js';
import { gelaendeUm, gefaelle } from './gelaende.js';
import { hoehenUm, hatHoehen } from './dom.js';
import { ausrichten, nachmessen } from './laserdach.js';
import { inMeter, meterJeGrad, auswerten, angaben, seitenmitte, gleichVorn, nebenAngaben, gebaeudeart, echtDaten, hauptkoerper, hoeheAn, abweichung, abweichungKlein } from './hausform.js';
import { dachauswahl } from '../haus/dachwahl.js';
import { fmt, MAX_NEBEN, NEBEN, DACHFORMEN, hangText, normHang } from '../params.js';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const drin = (x, y, R) => { let c = false; for (let i = 0, j = R.length - 1; i < R.length; j = i++) { const a = R[i], b = R[j]; if ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const strecke = (x, y, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l)) : 0; return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy); };
const zuGebaeude = (x, y, g) => { let d = 1e9; for (const f of g.F) { if (drin(x, y, f[0])) return 0; for (let i = 0; i < f[0].length; i++) d = Math.min(d, strecke(x, y, f[0][i], f[0][(i + 1) % f[0].length])); } return d; };
const grund = (g) => g.F.reduce((s, f) => s + Math.abs(f[0].reduce((q, a, i, R) => { const b = R[(i + 1) % R.length]; return q + (a[0] * b[1] - b[0] * a[1]) / 2; }, 0)), 0);
const hoch = (g) => Math.max(...g.F.flatMap((f) => f[0].map((q) => q[2])));
/** Abstand zweier Gebäude (Ecken gegen Kanten). */
const abstand = (a, b) => { let d = 1e9; for (const [p, q] of [[a, b], [b, a]]) for (const f of p.F) for (const [x, y] of f[0]) d = Math.min(d, zuGebaeude(x, y, q)); return d; };

const SEITE = ['v', 'r', 'h', 'l'], EBEN = { x: 0, y: 0 };
const GENAU = 0.045; // weicht das Haus aus dem Baukasten auf mehr als diesem Anteil der Fläche ab oder fehlt ihm eine Dachfläche, gelten die echten Dachflächen
/** Das Dach in Worten, mit allen Teilen, die sich in Schritt 3 ändern lassen. */
export function dachText(haus, dach) {
  const grad = (w) => (w ? ` ${Math.round(w)}°` : ''); if (!haus.echt) return `${DACHFORMEN[dach.form]}${grad(dach.neigung)}`; const L = dachauswahl(haus), k = L[0], n = haus.echt.F.length; if (!k || k.guete < 0.7) return n === 1 ? 'Dach mit einer Fläche' : `Dach mit ${n} Flächen`;
  const mehr = L.slice(1, 4).map((q) => `${q.name} mit ${DACHFORMEN[q.form]}`); return `${DACHFORMEN[k.form]}${grad(k.neigung)}${mehr.length ? `, ${mehr.join(', ')}${L.length > 4 ? ` und ${L.length - 4 > 1 ? `${L.length - 4} weitere Dachteile` : 'ein weiteres Dachteil'}` : ''}` : ''}`;
}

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
    const n = ++this.lauf; this.o = o; this.G = null; this.W = []; this.wege = undefined; this.dom = undefined; this.geprueft = new Map(); this.wartet = 0; this.sage('Lade die 3D-Gebäude …');
    try {
      strassen(o, (w) => { if (n === this.lauf) this.strassenDa(w); }); const H = gelaendeUm(o.lat, o.lon).catch(() => null), M = hoehenUm(o, ...meterJeGrad(o.lat)).catch(() => null), G = await gebaeude(o.lat, o.lon, 45, (t) => { if (n === this.lauf) this.sage(t); }); if (n !== this.lauf) return;
      if (!G.length) { this.sage('An dieser Adresse gibt es noch kein amtliches 3D-Gebäude, bei Neubauten kommt das vor. Gib die Maße in Schritt 2 selbst ein.'); return; }
      // Tiefgaragen und Podeste stehen in den Daten wie flache Gebäude, sie fallen weg
      this.G = G.map((g) => inMeter(g, o.lat, o.lon)).filter((g, i, L) => hoch(g) > 1.4 || L.length === 1); this.hoehe = undefined; const da = this.G.map((g, i) => ({ i, d: zuGebaeude(0, 0, g), a: grund(g) })).sort((p, q) => p.d + (p.a < 30 ? 12 : 0) - (q.d + (q.a < 30 ? 12 : 0)));
      this.waehle(da[0].i); this.zeige(); if (window.matchMedia('(max-width: 900px)').matches) this.form.scrollIntoView({ block: 'start', behavior: 'smooth' });
      M.then((d) => { if (n === this.lauf) this.messwerteDa(d); }); // ebenso die gemessenen Dachhöhen
      H.then((h) => { if (n !== this.lauf) return; this.hoehe = h; this.zeige(); }); // Das Gelände kommt nach, sobald es da ist; null: Dienst antwortet nicht
    } catch (e) { if (n === this.lauf) this.sage(`Die 3D-Gebäude sind gerade nicht zu laden: ${e.message}. Versuch es später noch einmal oder gib die Maße in Schritt 2 selbst ein.`); }
  }

  /** Die Straßen sind da (w leer: kein Dienst antwortet). Kommen sie nach den Gebäuden, dreht sich die Vorderseite noch zur Straße. */
  strassenDa(w) {
    const { o } = this, ky = 110574, kx = 111320 * Math.cos((o.lat * Math.PI) / 180); this.W = w.map((s) => ({ ...s, P: s.P.map(([la, lo]) => [(lo - o.lon) * kx, (la - o.lat) * ky]) })); this.wege = w.length > 0;
    if (!this.G) return; if (!this.selbst) this.vorneRaten(); if (this.wartet) this.nehmen(); else this.zeige();
  }

  /** Die Höhen aus der Laserbefliegung sind da (null: gibt es hier nicht oder der Dienst antwortet nicht). Die Dächer der gewählten Gebäude werden daran geprüft. */
  messwerteDa(d) { if (d) try { d.punkte = ausrichten(this.G, d.punkte); } catch (e) { /* dann so, wie sie sind */ } this.dom = d; if (d) { this.rechne(); if (!this.selbst) this.vorneRaten(); } if (this.wartet) this.nehmen(); else this.zeige(); }
  /** Dach des Gebäudes i mit den Messwerten vergleichen und ersetzen, wenn eine andere Form deutlich besser passt. */
  messen(i) {
    const g = this.G[i]; if (!this.dom || this.geprueft.has(g)) return; let r = null; try { r = nachmessen(g, this.dom.punkte, this.G.filter((x) => x !== g)); } catch (e) { /* dann bleibt das amtliche Dach */ } if (r && r.F) this.G[i] = { ...g, F: r.F, laser: true }; this.geprueft.set(this.G[i], r ? r.urteil : 'fehlt');
  }

  /** Mit einem Gebäude neu anfangen. */
  waehle(i) { this.gewaehlt = [i]; this.vorn = 0; this.selbst = false; this.rechne(); this.vorneRaten(); }
  get haupt() { return this.gewaehlt[0]; }
  /** Einzelauswertung eines Gebäudes, zwischengespeichert. */
  einzeln(i) { this.E ||= new Map(); if (!this.E.has(this.G[i])) this.E.set(this.G[i], auswerten(this.G[i])); return this.E.get(this.G[i]); }
  /** Gewählte Gebäude aufteilen: Kleine, die am Haus stehen, werden Anbauten, die anderen stehen frei auf dem Grundstück. */
  rechne() {
    for (const i of this.gewaehlt) this.messen(i); const [h, ...rest] = this.gewaehlt; let A = auswerten(this.G[h]); const an = [], frei = [];
    for (const i of rest) { const g = this.G[i]; if (abstand(g, this.G[h]) < 1.2 && grund(g) < 75 && this.einzeln(i).dach.first < Math.max(4.8, A.dach.traufe + 0.5)) { const B = auswerten(this.G[h], [...an, i].map((x) => this.G[x])); if (B.an.filter((q) => q.eigen).length > an.length) { an.push(i); A = B; continue; } } frei.push(i); }
    this.A = A; this.an = an; this.frei = frei;
  }
  seite(s, raus = 0) { return seitenmitte(this.A, s, raus); }
  /** Welche der Gebäude L stehen an der Seite s von A Wand an Wand? (mindestens die Hälfte der Seite) */
  daneben(A, s, L) { return L.filter((i) => { let n = 0; for (let j = 0; j < 9; j++) { const [x, y] = seitenmitte(A, s, 0.6, (j + 0.5) / 9); if (this.G[i].F.some((r) => drin(x, y, r[0]))) n++; } return n >= 5; }); }
  /** Steht Gebäude i Wand an Wand neben einem anderen Haus, das mit aufs Modell kommt? Doppelhäuser sollen aus einem Guss sein: beide Hälften wie in echt, sonst passen Traufe und First nicht zueinander. */
  paar(i) { const L = [this.haupt, ...this.frei].filter((j) => j !== i && gebaeudeart(this.einzeln(j)) === 'haus'); return gebaeudeart(this.einzeln(i)) === 'haus' && [0, 1, 2, 3].some((s) => this.daneben(this.einzeln(i), s, L).length > 0); }
  /** Steht an dieser Seite des Haupthauses ein anderes Haus Wand an Wand (Doppelhaus, Reihenhaus)? Dort hat es keine Fenster. */
  angebaut(s) { return this.daneben(this.A, s, this.G.map((_, i) => i).filter((i) => i !== this.haupt && !this.an.includes(i))).length > 0; }
  /** Vorderseite von Nebengebäude i: Garagen mit der schmalen Seite, sonst die Seite zur nächsten Straße. Ohne Straßen zeigt es am liebsten in dieselbe Richtung wie dein Haus. */
  vornVon(i) {
    const A = this.einzeln(i), klein = gebaeudeart(A) !== 'haus', S = [0, 1, 2, 3].filter((s) => { const b = s % 2 ? A.b : A.l, t = s % 2 ? A.l : A.b; return !klein || (b >= 2.2 && !(b > 1.35 * t && t >= 2.4)); }), L = S.length ? S : [0, 1, 2, 3];
    const W = this.fahrwege(!klein), [vx, vy] = this.seite(this.vorn), [mx, my] = this.seite(this.vorn, -1), nach = (s) => { const [x, y] = seitenmitte(A, s), [a, b] = seitenmitte(A, s, 1); return (x - a) * (vx - mx) + (y - b) * (vy - my); }; // zeigt sie in dieselbe Richtung wie die Haustür?
    const weg = (s) => { const [x, y] = seitenmitte(A, s, 1); let d = 60; for (const w of W) for (let i = 0; i + 1 < w.P.length; i++) d = Math.min(d, strecke(x, y, w.P[i], w.P[i + 1])); return d; };
    return L.map((s) => ({ s, z: weg(s) + (W.length ? 1 : 3) * nach(s) + (this.zugebaut(i, s) ? 40 : 0) })).sort((a, b) => a.z - b.z)[0].s;
  }
  /** Straßen, zu denen ein Haus zeigen kann. nurStrassen: ohne Zufahrten, wenn es in der Nähe auch richtige Straßen gibt. */
  fahrwege(nurStrassen) { const L = this.W.filter((w) => !/footway|path|cycleway|track|bridleway|corridor/.test(w.art)), S = nurStrassen ? L.filter((w) => w.art !== 'service') : []; return S.length ? S : L; }
  /** Ist direkt vor der Seite s von Gebäude i ein anderes Gebäude? Der eigene Vorbau zählt nicht. */
  zugebaut(i, s) { const [x, y] = seitenmitte(this.einzeln(i), s, 1.6); return this.G.some((g, j) => j !== i && g.F.some((r) => drin(x, y, r[0]))); }
  /** Seiten von Gebäude i (im Modell: v, r, h, l), an denen ein etwa gleich hohes Haus Wand an Wand steht, ob gewählt oder nicht. */
  brand(A, vorn, ohne) { const alle = this.G.map((_, i) => i).filter((i) => !ohne.includes(i)); return [0, 1, 2, 3].filter((s) => this.daneben(A, s, alle).some((j) => this.einzeln(j).dach.traufe > A.dach.traufe - 1.5)).map((s) => SEITE[(s - vorn + 4) % 4]).join(''); }
  /** Höhe der Gebäude, die an den Seiten in brand (v, r, h, l) neben Gebäude i stehen, in m über dem Rasen dort: { v: 5.2, … }. */
  nachbarhoehe(i, A, vorn, brand) {
    const out = {}, g = this.G[i]; for (const k of brand) { const s = (SEITE.indexOf(k) + vorn) % 4; let z = 0; this.G.forEach((q, j) => { if (j !== i) for (let n = 0; n < 9; n++) for (const w of [0.4, 0.8]) z = Math.max(z, hoeheAn(q.F, ...seitenmitte(A, s, w, (n + 0.5) / 9)) + (q.base || 0) - (g.base || 0)); }); if (z > 0.5) out[k] = Math.round(z * 100) / 100; } return out;
  }
  /** Verdeckt ein Nachbar die Seite s von Gebäude i fast bis zur Traufe? Dann hat es dort keine Fenster. Eine niedrige Garage lässt darüber welche zu. */
  verdeckt(i, A, s, L) { return this.daneben(A, s, L).length > 0 && (this.nachbarhoehe(i, A, 0, SEITE[s])[SEITE[s]] || 0) > A.dach.traufe - 1.2; }
  /** Steigung des Geländes am Haupthaus in % nach rechts und hinten, wenn die gewählte Seite vorn ist. Unter 0,5 m Höhenunterschied am Haus gilt es als eben. */
  hang() {
    if (!this.hoehe) return EBEN; const P = this.G[this.haupt].F.flatMap((f) => f[0]), X = P.map((q) => q[0]), Y = P.map((q) => q[1]), g = gefaelle(this.hoehe, [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)]); if (!g) return EBEN;
    const w = this.A.t + (this.vorn * Math.PI) / 2, c = Math.cos(w), s = Math.sin(w), r = (v) => Math.round(v * 200) / 2, x = g.ost * c + g.nord * s, y = -g.ost * s + g.nord * c, [l, b] = this.vorn % 2 ? [this.A.b, this.A.l] : [this.A.l, this.A.b]; return Math.abs(x) * l + Math.abs(y) * b < 0.5 || Math.hypot(x, y) < 0.02 ? EBEN : normHang({ x: r(x), y: r(y) });
  }
  /** Grundriss und Dachflächen eines Gebäudes, wie sie in den Daten stehen; vorn = seine Vorderseite. Zwischengespeichert. */
  echt(i, A, vorn) { this.X ||= new Map(); const g = this.G[i], K = `${vorn}|${A.t.toFixed(4)}`; let M = this.X.get(g); if (!M) this.X.set(g, (M = new Map())); if (!M.has(K)) { const E = echtDaten(g, A.t, vorn, this.G.filter((x) => x !== g)); if (E && g.laser) E.echt.laser = true; M.set(K, E); } return M.get(K); }
  /**
   * Alle Angaben für den Baukasten: Haupthaus mit Anbauten, freistehende Gebäude, Hang. Trifft keine Form aus dem Baukasten das
   * Dach, kommen Grundriss und Dachflächen aus den Daten; die jeweils andere Fassung liegt in fassung bereit (siehe normFassung).
   */
  angaben() {
    const hang = this.hang(), brand = this.brand(this.A, this.vorn, [this.haupt, ...this.an]), E = this.echt(this.haupt, this.A, this.vorn), p = angaben(this.A, this.vorn, brand, hang, { K: hauptkoerper(E, this.A, this.vorn), nachbar: this.nachbarhoehe(this.haupt, this.A, this.vorn, brand) }), rest = this.G.map((_, i) => i).filter((i) => i !== this.haupt && !this.an.includes(i)); SEITE.forEach((k, i) => { if (this.verdeckt(this.haupt, this.A, (this.vorn + i) % 4, rest)) p.achsen[k] = 0; });
    if (!E) return { ...p, neben: this.nebenan(this.frei, hang, null), hang };
    const achse = (w) => Math.min(8, Math.max(1, Math.round(w / 3.2))), echt = { haus: { ...p.haus, l: Math.round(E.l * 100) / 100, b: Math.round(E.b * 100) / 100, brand: '', echt: { ...E.echt, hang } }, dach: { ...p.dach, ueber: 0.4, deckung: 'pfannen' }, anbauten: [], achsen: { v: achse(E.l), h: achse(E.l), r: achse(E.b), l: achse(E.b) } };
    const genau = this.paar(this.haupt) || abweichung(p, this.A, this.vorn, E) > GENAU, M = seitenmitte(this.A, 0, (this.A.h[1] - this.A.h[3]) / 2), v = genau ? 1 : -1, x = v * (E.mitte[0] - M[0]), y = v * (E.mitte[1] - M[1]), w = this.A.t + (this.vorn * Math.PI) / 2, c = Math.cos(w), s = Math.sin(w), anders = (L) => this.nebenan(L, hang, E.mitte);
    return { ...(genau ? echt : p), neben: genau ? anders([...this.an, ...this.frei]) : this.nebenan(this.frei, hang, null), hang, fassung: { ...(genau ? p : echt), neben: genau ? [] : anders(this.an), nur: genau ? this.an : [], d: [x * c + y * s, y * c - x * s] } };
  }
  /** Die übrigen gewählten Gebäude an ihrem Platz, jedes mit seiner zweiten Fassung; mitteH: Mitte des Haupthauses, wenn sein echter Grundriss gilt. */
  nebenan(liste, hang, mitteH) {
    // stoesst: Es berührt ein anderes Haus nur mit einem Teil einer Seite, das kann der Baukasten nicht
    return liste.slice(0, MAX_NEBEN).map((i) => {
      const A = this.einzeln(i); let an = ''; if (gebaeudeart(A) === 'haus') for (let s = 0; s < 4; s++) if (!an && this.daneben(this.A, s, [i]).length && Math.abs(A.dach.traufe - this.A.dach.traufe) < 4) an = SEITE[(s - this.vorn + 4) % 4];
      const v = an ? gleichVorn(A, this.A, this.vorn) : this.vornVon(i), E = this.echt(i, A, v), brand = this.brand(A, v, [i]), mehr = { hang, mitteH, K: hauptkoerper(E, A, v), nachbar: this.nachbarhoehe(i, A, v, brand) }, als = (echt) => nebenAngaben(A, v, this.A, this.vorn, an, brand, { ...mehr, mitteA: echt ? echt.mitte : null, echt }), n0 = als(null), stoesst = E && !an && (E.echt.nb || []).some(([x0, y0, x1, y1]) => { const x = y1 - y0, y = x0 - x1; return !n0.brand.includes(Math.abs(x) > Math.abs(y) ? (x > 0 ? 'r' : 'l') : y > 0 ? 'h' : 'v'); }), n1 = E ? als(E) : null, [n, m] = E && (stoesst || this.paar(i) || (n0.art === 'haus' ? abweichung(angaben(A, v, '', EBEN, { K: mehr.K }), A, v, E) : abweichungKlein(n0, A, v, E) / 2) > GENAU) ? [n1, n0] : [n0, n1], alle = this.G.map((_, j) => j).filter((j) => j !== i);
      if (n.n) for (let s = 0; s < 4; s++) if (this.verdeckt(i, A, s, alle)) n.n[SEITE[(s - v + 4) % 4]] = 0; return { ...n, nr: i, ...(m ? { fassung: { ...m, dx: m.x - n.x, dy: m.y - n.y } } : {}) };
    });
  }
  /** Vorn ist die Seite zur nächsten Straße, am liebsten zu der aus der Adresse. */
  vorneRaten() {
    const frei = [0, 1, 2, 3].filter((s) => !this.angebaut(s)), nah = (S) => { let best = null; for (const s of frei.length ? frei : [0, 1, 2, 3]) { const [x, y] = this.seite(s); for (const w of S) for (let i = 0; i + 1 < w.P.length; i++) { const d = strecke(x, y, w.P[i], w.P[i + 1]); if (!best || d < best.d) best = { d, s }; } } return best; };
    const eigen = this.W.filter((w) => w.name && w.name === this.o.strasse), b = nah(eigen.length ? eigen : this.fahrwege(true)); if (b) this.vorn = b.s; else { let tief = 1e9; for (const s of frei.length ? frei : [0, 1, 2, 3]) { const y = this.seite(s)[1]; if (y < tief) { tief = y; this.vorn = s; } } }
  }

  /** Woher die Dachform kommt, für den Text neben dem Lageplan. */
  woher() {
    if (this.dom) return { neu: 'Dachform per Laser nachgemessen und verbessert', stimmt: 'Dachform per Laser geprüft, sie stimmt', unklar: 'Die Laserdaten passen nicht gut zu diesem Dach. Stimmt die Form nicht, änderst du sie in Schritt 3.' }[this.geprueft.get(this.G[this.haupt])] || 'Zu diesem Dach gibt es keine Laserdaten. Stimmt die Form nicht, änderst du sie in Schritt 3.'; if (this.dom === undefined && hatHoehen(this.o.land)) return 'Laserdaten zum Prüfen der Dachform werden geladen …';
    return `${hatHoehen(this.o.land) ? 'Die Laserdaten sind gerade nicht zu laden. ' : ''}Stimmt die Dachform nicht, änderst du sie in Schritt 3.`;
  }
  zeige() {
    const { A } = this, m = [0, 1, 2, 3].map((s) => this.seite(s)), alleP = this.gewaehlt.flatMap((i) => this.G[i].F.flatMap((f) => f[0])), X = alleP.map((q) => q[0]), Y = alleP.map((q) => q[1]), cx = (Math.min(...X) + Math.max(...X)) / 2, cy = (Math.min(...Y) + Math.max(...Y)) / 2, r = Math.max(24, (Math.max(...X) - Math.min(...X)) / 2.24 + 7, (Math.max(...Y) - Math.min(...Y)) / 2 + 7), vb = [cx - r * 1.12, -cy - r, r * 2.24, r * 2], pf = (P) => 'M' + P.map(([x, y]) => `${x.toFixed(2)} ${(-y).toFixed(2)}`).join('L') + 'z';
    const gr = Math.max(1, r / 23), breit = (a) => ({ motorway: 9, primary: 7, secondary: 6.5, tertiary: 6, residential: 5, unclassified: 5, living_street: 4.5, service: 3.2 }[a] || 1.8);
    const str = this.W.map((w) => `<path class="str" d="${'M' + w.P.map(([x, y]) => `${x.toFixed(2)} ${(-y).toFixed(2)}`).join('L')}" stroke-width="${breit(w.art)}"/>`).join(''), namen = [], da = new Set();
    for (const w of this.W) { if (!w.name || da.has(w.name)) continue; let b = null; for (let i = 0; i + 1 < w.P.length; i++) for (const t of [0.25, 0.5, 0.75]) { const x = w.P[i][0] + (w.P[i + 1][0] - w.P[i][0]) * t, y = w.P[i][1] + (w.P[i + 1][1] - w.P[i][1]) * t, d = Math.max(Math.abs(x - cx) / 1.12, Math.abs(y - cy)); if (d < r * 0.82 && (!b || d < b.d)) b = { d, x, y, w: (-Math.atan2(w.P[i + 1][1] - w.P[i][1], w.P[i + 1][0] - w.P[i][0]) * 180) / Math.PI }; } if (!b) continue; da.add(w.name); let a = b.w; if (a > 90) a -= 180; if (a < -90) a += 180; namen.push(`<text style="font-size:${(2.1 * gr).toFixed(2)}px" x="${b.x}" y="${-b.y + 0.7 * gr}" text-anchor="middle" transform="rotate(${a.toFixed(1)} ${b.x} ${-b.y})">${esc(w.name)}</text>`); }
    const haus = this.G.map((g, i) => `<path class="g ${i === this.haupt ? 'haupt' : this.gewaehlt.includes(i) ? 'dazu' : ''}" data-g="${i}" fill-rule="nonzero" d="${g.F.map((f) => pf(f[0])).join('')}"/>`).join('');
    const offen = [0, 1, 2, 3].filter((s) => s === this.vorn || !this.angebaut(s)), pfeile = offen.map((s) => { const raus = 3.4 * gr + Math.max(0, ...A.an.filter((q) => q.s === s && Math.abs(q.x - 0.5) * (s % 2 ? A.b : A.l) < q.b / 2 + 1.5).map((q) => q.t)), [x, y] = this.seite(s, raus), [a, b] = this.seite(s, raus - 1), w = (Math.atan2(-(b - y), a - x) * 180) / Math.PI, an = s === this.vorn; return `<g class="p" data-s="${s}" transform="translate(${x.toFixed(2)} ${(-y).toFixed(2)}) scale(${gr.toFixed(3)})"><circle r="3.2" fill="transparent"/><path class="pfeil ${an ? 'an' : ''}" d="M1.9 0-1.2-1.7-.5 0-1.2 1.700z" transform="rotate(${w.toFixed(1)}) scale(${an ? 1.25 : 0.95})"/></g>`; }).join('');
    const q = this.angaben(), mehr = [...q.anbauten.map(() => 'Anbau'), ...q.neben.map((n) => NEBEN[n.art])], zahl = {}; for (const n of mehr) zahl[n] = (zahl[n] || 0) + 1;
    const dabei = Object.entries(zahl).map(([n, z]) => (z > 1 ? `${z} × ${n}` : n)).join(', '), haeuser = this.gewaehlt.filter((i) => gebaeudeart(this.einzeln(i)) === 'haus').sort((a, b) => a - b);
    const wechsel = haeuser.length > 1 ? `<div class="seg umbruch" id="hausWahl"><span>Dein Haus:</span>${haeuser.map((i, n) => `<button type="button" data-h="${i}" aria-pressed="${i === this.haupt}">Nr. ${n + 1}</button>`).join('')}</div>` : '', nummern = haeuser.length > 1 ? haeuser.map((i, n) => { const [x, y] = seitenmitte(this.einzeln(i), 0, (this.einzeln(i).h[1] - this.einzeln(i).h[3]) / 2); return `<text class="nr" style="font-size:${(3.4 * gr).toFixed(2)}px" x="${x.toFixed(2)}" y="${(1.2 * gr - y).toFixed(2)}" text-anchor="middle">${n + 1}</text>`; }).join('') : '';
    this.ziel.innerHTML = `<div class="lageplan"><svg viewBox="${vb.map((v) => v.toFixed(2)).join(' ')}" role="img" aria-label="Lageplan, Norden ist oben">${str}${haus}${namen.join('')}${nummern}${pfeile}</svg><div class="plantext"><b>${esc(this.o.text)}</b><br>${fmt(q.haus.l)} × ${fmt(q.haus.b)} m, ${dachText(q.haus, q.dach)}<br>${this.woher()}<br>${this.hoehe === undefined ? 'Gelände wird geladen …' : !this.hoehe ? 'Das Gelände ist gerade nicht zu laden. Einen Hang stellst du in Schritt 6 ein.' : q.hang.x || q.hang.y ? esc(hangText(q.hang, q.haus.l, q.haus.b)) : 'Grundstück fast eben'}${dabei ? `<br>Dazu: ${dabei}` : ''}${wechsel}<br>${this.selbst || this.wege ? '' : this.wege === undefined ? 'Straßen werden geladen …<br>' : '<b class="achtung">Die Straßen sind gerade nicht zu laden. Tippe den Pfeil an, der zu deiner Straße zeigt.</b><br>'}<span class="hint">Tippe alle Gebäude an, die mit aufs Modell sollen: Garage, Schuppen, Nachbarhaus. Noch einmal tippen nimmt sie wieder weg. Dunkelblau ist dein Haus. Der gelbe Pfeil zeigt zur Straße, auf dieser Seite sitzt die Haustür. Zum Ändern tippst du einen anderen Pfeil an.</span><button type="button" class="btn primary" id="hausNehmen" ${this.wartet ? 'disabled' : ''}>${this.wartet ? `Einen Moment, ${this.wege === undefined && !this.selbst ? 'die Straße lädt' : 'die Laserdaten laden'} noch …` : this.gewaehlt.length > 1 ? `Diese ${this.gewaehlt.length} Gebäude nehmen` : 'Dieses Haus nehmen'}</button></div></div><p class="hint">${QUELLE.html}. ${this.dom ? `Dachhöhen: ${esc(this.dom.nachweis)}. ` : ''}${NACHWEIS_ADRESSE}.</p>`;
  }

  alsHaupthaus(i) { this.gewaehlt = [i, ...this.gewaehlt.filter((x) => x !== i)]; this.selbst = false; this.rechne(); this.vorneRaten(); this.zeige(); }
  /** Übernehmen. Wo die Haustür hinkommt, steht erst mit der Straße fest, und die Dachform erst mit den Messwerten. Deshalb höchstens 9 s auf beide warten. */
  nehmen(jetzt = false) {
    if (!jetzt && ((this.wege === undefined && !this.selbst) || (this.dom === undefined && hatHoehen(this.o.land)))) { this.wartet ||= setTimeout(() => this.nehmen(true), 9000); this.zeige(); return; } clearTimeout(this.wartet); this.wartet = 0;
    const h = this.angaben(); this.zeige(); this.nimm({ ...h, quelle: `Amtliche 3D-Gebäude LoD2${h.hang.x || h.hang.y ? ' und Geländemodell DGM5' : ''} (basemap.de), ${QUELLE.nachweis}${this.gewaehlt.some((i) => this.G[i].laser) ? `. Dachhöhen: ${this.dom.nachweis}` : ''}` }); const was = h.hang.x || h.hang.y ? 'Maße, Dach und Hang übernommen.' : 'Maße und Dach übernommen.'; if (this.wege || this.selbst) this.melde(`${was} Alles andere stellst du in den Schritten 3 bis 7 ein.`); else this.melde(`${was} Die Straßen waren nicht zu laden: Sieh nach, ob die Haustür auf der richtigen Seite sitzt.`, true);
  }
  klick(e) {
    if (e.target.closest('#hausNehmen')) { this.nehmen(); return; } clearTimeout(this.wartet); this.wartet = 0;
    const t = e.target.closest('[data-i]'); if (t) { this.lade(this.L[+t.dataset.i]); return; }
    const p = e.target.closest('.p'); if (p) { this.vorn = +p.dataset.s; this.selbst = true; this.zeige(); return; }
    const hw = e.target.closest('[data-h]'); if (hw) { this.alsHaupthaus(+hw.dataset.h); return; }
    const g = e.target.closest('[data-g]');
    if (g) { // antippen nimmt ein Gebäude dazu oder wieder weg; ohne das Haupthaus rückt das nächste nach
      const i = +g.dataset.g, L = this.gewaehlt, alt = this.haupt; if (L.includes(i)) { if (L.length === 1) return; this.gewaehlt = L.filter((x) => x !== i); } else if (this.an.length + this.frei.length >= MAX_NEBEN) { this.melde(`Neben deinem Haus passen höchstens ${MAX_NEBEN} Gebäude aufs Modell.`, true); return; } else this.gewaehlt = [...L, i];
      if (this.haupt !== alt) { const n = this.gewaehlt.findIndex((x) => gebaeudeart(this.einzeln(x)) === 'haus'); this.alsHaupthaus(this.gewaehlt[Math.max(0, n)]); return; } this.rechne(); this.zeige(); return;
    }
  }
}

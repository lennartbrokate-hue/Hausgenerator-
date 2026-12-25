// nachbarn.js – was steht Wand an Wand neben einem Haus, und wie hoch reicht es dort? Davon hängt ab, ob das Dach auf dieser
// Seite abfällt (Walm über einer niedrigen Garage) oder mit einem geraden Giebel endet, und wo noch Platz für Fenster ist.
import { dachhoehe, dachhub } from './dachkoerper.js';
import { hoehe } from './dachflaechen.js';
import { drin } from './vieleck.js';
import { lage, punkt, zurueck } from './lage.js';

/** Dach eines Hauses aus dem Baukasten als Dachkörper (Meter, Mitte bei 0). */
function koerper(haus, dach) {
  const { form, neigung } = dach, a = haus.l / 2, b = haus.b / 2, laengs = haus.l >= haus.b ? 0 : 1; return { r: [-a, -b, a, b], form, neigung, traufe: haus.sh + haus.g * haus.gh + haus.ks, dreh: ['walm', 'zelt', 'mansard'].includes(form) ? laengs : dach.dreh };
}
/** Höhe des Dachs am Punkt (x, y) in Metern über dem Rasen des Hauses; −1 daneben. */
export function dachAm({ haus, dach }, x, y) {
  if (haus.echt) { const { V, F } = haus.echt, f = F.find((q) => drin([x, y], q.R.map((r) => r.map((v) => V[v])))); return f ? hoehe(f.e, [x, y]) : -1; }
  return Math.abs(x) > haus.l / 2 || Math.abs(y) > haus.b / 2 ? -1 : dachhoehe([koerper(haus, dach)], [x, y]);
}
/**
 * Dach von B, wie es an einer gemeinsamen Wand aussieht: Dort endet ein Walmdach mit geradem Giebel, sein First läuft bis an die
 * Wand (siehe dachplan). quer: 0, wenn die Wand links oder rechts von B steht, 1 vorn oder hinten.
 */
function anWand({ haus, dach }, quer) {
  const K = koerper(haus, dach), { form } = dach; if (!['walm', 'zelt', 'krueppel', 'mansard'].includes(form)) return K;
  const dreh = form === 'krueppel' ? dach.dreh % 2 : quer; return { ...K, form: form === 'mansard' ? form : 'walm', dreh, zu: dreh ? { v: 'wand', h: 'wand' } : { l: 'wand', r: 'wand' } };
}

/**
 * Wo steht das Gebäude B (Angaben mit haus und dach) an der Wand mit dem Achsenkreuz r? { u0, u1, z, oben } in mm: Stück der Wand,
 * Höhe seines Dachs direkt dahinter und Höhe insgesamt, beides über dem Rasen des Hauses mit der Wand. null: gar nicht.
 * weit: so weit hinter der Wand zählt es noch. nach: Punkt vor der Wand (mm) → Punkt in der Lage von B (mm). z0: Rasen von B.
 */
export function kontakt(r, B, k, weit, nach, z0 = 0) {
  const n = Math.max(8, Math.round(r.len / 3)), L = [], p0 = nach(r.o), p1 = nach([r.o[0] + r.n[0], r.o[1] + r.n[1]]), K = B.haus.echt ? null : anWand(B, Math.abs(p1[0] - p0[0]) >= Math.abs(p1[1] - p0[1]) ? 0 : 1); let z = -1;
  for (let i = 0; i <= n; i++) for (const w of [1.2, Math.max(2, weit)]) { const u = 0.3 + ((r.len - 0.6) * i) / n, q = nach([r.o[0] + r.u[0] * u + r.n[0] * w, r.o[1] + r.u[1] * u + r.n[1] * w]).map((v) => v / k), da = dachAm(B, ...q); if (da < 0) continue; L.push(u); z = Math.max(z, K ? dachhoehe([K], q) : da); }
  if (z < 0) return null; const spitze = K ? K.traufe + dachhub(K) : Math.max(...B.haus.echt.F.flatMap((f) => f.R.flat().map((v) => hoehe(f.e, B.haus.echt.V[v])))); const s = r.len / n, haut = 3.4 + (B.haus.echt ? 0 : B.dach.ueber * k * Math.tan((B.dach.neigung * Math.PI) / 180) * (B.dach.form === 'flach' ? 0 : 1)); return { u0: Math.max(0, Math.min(...L) - s), u1: Math.min(r.len, Math.max(...L) + s), z: z * k + haut + z0, oben: spitze * k + haut + z0 };
}

/**
 * Höhen H längs einer Wand (je Stück der Länge d eine) zu Strecken zusammenfassen, auf denen der Dachrand gerade verläuft:
 * [[von, bis, Höhe am Anfang, Höhe am Ende], …]. Was niedriger als 1,8 m ist, zählt nicht als Nachbar.
 */
export function strecken(H, d) {
  const out = [], n = H.length; for (let i = 0; i < n; i++) {
    if (H[i] <= 1.8) continue; let j = i; while (j + 1 < n && H[j + 1] > 1.8 && H.slice(i, j + 2).every((h, q) => Math.abs(h - H[i] - ((H[j + 1] - H[i]) * q) / (j + 1 - i)) < 0.3)) j++; const st = j > i ? (H[j] - H[i]) / (j - i) / 2 : 0; if ((j + 1 - i) * d > 0.3) out.push([i * d, (j + 1) * d, H[i] - st, H[j] + st]); i = j;
  } return out;
}

/**
 * Häuser aus der Adresssuche kennen von den Nachbarn Wand an Wand nur die Höhe aus den Daten (echt.nb, nachbar). Steht so ein
 * Nachbar mit auf dem Modell und hat jemand seine Höhe oder sein Dach geändert, gilt seine neue. p: Angaben in Metern; ohne
 * solche Änderung kommen sie unverändert zurück.
 */
export function mitNachbarhoehen(p) {
  // Dach jedes Gebäudes jetzt und in den Daten, beides über einem Punkt des Grundstücks
  const alle = [[p, 0, 0, 0], ...p.neben.map((q) => [q, q.x, q.y, q.w])].map(([q, x, y, w]) => {
    const f = !q.haus.echt && q.fassung && q.fassung.haus.echt ? q.fassung : null, E = q.haus.basis || (f && (f.haus.basis || f.haus.echt)), T = lage(x, y, w), T0 = !f ? T : q === p ? lage(-(f.d || [0, 0])[0], -(f.d || [0, 0])[1], 0) : lage(x + f.dx, y + f.dy, w), jetzt = { haus: q.haus, dach: q.dach }, vorher = { haus: { echt: E } };
    return { q, T, ab: f ? 0.6 : 0.3, einfach: !!f, anders: !!E && q.art !== 'carport', jetzt: (P) => dachAm(jetzt, ...zurueck(T, P)), vorher: (P) => dachAm(vorher, ...zurueck(T0, P)) };
  }); if (!alle.some((a) => a.anders)) return p;
  /** So viel höher ist der Nachbar von X am Punkt P als in den Daten; −∞: Er steht nicht mehr da. 0: niemand oder wie in den Daten. */
  const mehr = (X, P) => { for (const Y of alle) { if (Y === X || !Y.anders) continue; const v = Y.vorher(P); if (v <= 0) continue; const z = Y.jetzt(P), d = z > 0 ? z - v : Y.einfach ? 0 : -Infinity; return Math.abs(d) < Y.ab ? 0 : d; } return 0; }; // die vereinfachte Fassung weicht von sich aus etwas ab
  const neu = alle.map((X) => {
    const H = X.q.haus, { nb } = H.echt || {}; if (nb) {
      let da = false; const L = nb.flatMap((s) => {
        const [x0, y0, x1, y1, h0, h1] = s, l = Math.hypot(x1 - x0, y1 - y0), n = Math.max(2, Math.round(l / 0.5)), u = [(x1 - x0) / l, (y1 - y0) / l], D = Array.from({ length: n }, (_, i) => mehr(X, punkt(X.T, [x0 + (u[0] * l * (i + 0.5)) / n + u[1] * 0.35, y0 + (u[1] * l * (i + 0.5)) / n - u[0] * 0.35]))); if (D.every((d) => !d)) return [s]; da = true;
        return strecken(D.map((d, i) => (d === -Infinity ? 0 : h0 + ((h1 - h0) * (i + 0.5)) / n + d)), l / n).map(([a, b, za, zb]) => [x0 + u[0] * a, y0 + u[1] * a, x0 + u[0] * b, y0 + u[1] * b, za, zb].map((v) => Math.round(v * 100) / 100));
      }); return da ? { ...H, echt: { ...H.echt, nb: L } } : H;
    }
    if (H.echt || !H.nachbar) return H; let da = false; const nachbar = { ...H.nachbar }; // Haus aus dem Baukasten: eine Höhe je Seite
    for (const s of Object.keys(nachbar)) { const D = []; for (let i = 0; i < 9; i++) { const f = (i + 0.5) / 9 - 0.5, w = 0.5, P = s === 'v' ? [f * H.l, -H.b / 2 - w] : s === 'h' ? [f * H.l, H.b / 2 + w] : s === 'r' ? [H.l / 2 + w, f * H.b] : [-H.l / 2 - w, f * H.b], d = mehr(X, punkt(X.T, P)); if (d) D.push(d); } const d = D.length > 4 ? Math.max(...D) : 0; if (!d) continue; da = true; nachbar[s] = Math.max(0, d === -Infinity ? 0 : Math.round((nachbar[s] + d) * 100) / 100); } return da ? { ...H, nachbar } : H;
  }); if (neu.every((H, i) => H === alle[i].q.haus)) return p;
  return { ...p, haus: neu[0], neben: p.neben.map((q, i) => (neu[i + 1] === q.haus ? q : { ...q, haus: neu[i + 1] })) };
}

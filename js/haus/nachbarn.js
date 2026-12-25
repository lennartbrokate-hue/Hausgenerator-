// nachbarn.js – was steht Wand an Wand neben einem Haus, und wie hoch reicht es dort? Davon hängt ab, ob das Dach auf dieser
// Seite abfällt (Walm über einer niedrigen Garage) oder mit einem geraden Giebel endet, und wo noch Platz für Fenster ist.
import { dachhoehe, dachhub } from './dachkoerper.js';
import { hoehe } from './dachflaechen.js';
import { drin } from './vieleck.js';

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

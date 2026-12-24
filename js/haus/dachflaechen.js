// dachflaechen.js – Netz aus Dachflächen: { V: [[x, y], …], F: [{ R: [[Ecke, …], …], e: [a, b, c] }, …] }.
// Die Höhe einer Fläche ist z = a·x + b·y + c. Ringe laufen gegen den Uhrzeigersinn, Löcher im Uhrzeigersinn: Das Innere
// liegt immer links. Nachbarflächen teilen sich ihre Ecken. Reine Zahlen; Meter in der Adresssuche, Millimeter im Bauplan.

export const hoehe = (e, p) => e[0] * p[0] + e[1] * p[1] + e[2];
export const kanten = (f) => f.R.flatMap((R) => R.map((a, i) => [a, R[(i + 1) % R.length]]));
export const schl = (a, b) => a * 100003 + b;
/** Wem gehört welche gerichtete Kante? gegen(a, b) = Nachbarfläche an der Kante a→b; doppelt = von zwei Flächen beanspruchte Kanten. */
export function kantenkarte(N) {
  const M = new Map(), doppelt = []; N.F.forEach((f, i) => { for (const [a, b] of kanten(f)) { const s = schl(a, b); if (M.has(s)) doppelt.push([M.get(s), i]); else M.set(s, i); } }); return { M, doppelt, gegen: (a, b) => M.get(schl(b, a)) };
}
/** Zusammenhängende Dächer: Nummern der Flächen je Dach. Getrennt wird, wo an der gemeinsamen Kante eine Stufe ist. */
export function dachteile(N, stufe) {
  const { gegen } = kantenkarte(N), par = N.F.map((_, i) => i), find = (i) => { while (par[i] !== i) i = par[i]; return i; };
  N.F.forEach((f, i) => { for (const [a, b] of kanten(f)) { const j = gegen(a, b); if (j == null || j <= i) continue; const g = N.F[j].e; if (Math.abs(hoehe(f.e, N.V[a]) - hoehe(g, N.V[a])) < stufe && Math.abs(hoehe(f.e, N.V[b]) - hoehe(g, N.V[b])) < stufe) { const u = find(i), v = find(j); if (u !== v) par[v] = u; } } });
  const T = new Map(); N.F.forEach((_, i) => { const r = find(i); if (!T.has(r)) T.set(r, []); T.get(r).push(i); }); return [...T.values()];
}
/** Gerichtete Kanten zu Ringen verketten. An Berührpunkten geht es so weit links wie möglich weiter, das hält Ringe einfach. */
export function verkette(K, V) {
  const von = new Map(); for (const [a, b] of K) { if (!von.has(a)) von.set(a, []); von.get(a).push(b); } const out = [];
  for (const [a0, L0] of von) while (L0.length) {
    const R = [a0]; let a = a0, b = L0.pop(), n = 0;
    while (b !== a0 && n++ < 4000) { R.push(b); const L = von.get(b); if (!L || !L.length) return null; let best = 0; if (L.length > 1) { const w0 = Math.atan2(V[b][1] - V[a][1], V[b][0] - V[a][0]); let g = -9; L.forEach((c, i) => { let w = Math.atan2(V[c][1] - V[b][1], V[c][0] - V[b][0]) - w0; while (w <= -Math.PI) w += 2 * Math.PI; while (w > Math.PI) w -= 2 * Math.PI; if (w > g) { g = w; best = i; } }); } a = b; b = L.splice(best, 1)[0]; }
    out.push(R);
  }
  return out;
}

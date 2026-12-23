// Flächen suchen, die flacher als grenze Grad über Luft hängen: zusammenhängende Flecken mit Breite, Länge und Ort.
// Aufruf für die Haustypen: node --import ./test/register.mjs test/ueberhang.mjs efh friesen …
export function flecken(N, grenze = 39) {
  const { positions: p, indices: I } = N, n = I.length / 3, nz = -Math.cos((grenze * Math.PI) / 180), key = new Map(), par = [], T = [];
  const find = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
  for (let t = 0; t < n; t++) {
    const [a, b, c] = [I[t * 3] * 3, I[t * 3 + 1] * 3, I[t * 3 + 2] * 3], e1 = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]], e2 = [p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]], x = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], l = Math.hypot(...x);
    if (l < 1e-9 || x[2] / l > nz || Math.min(p[a + 2], p[b + 2], p[c + 2]) < 0.05) continue; const id = T.length; par.push(id); T.push({ A: l / 2, v: [a, b, c], nz: x[2] / l });
    for (const v of [a, b, c]) { const k = `${p[v].toFixed(2)},${p[v + 1].toFixed(2)},${p[v + 2].toFixed(2)}`; if (key.has(k)) { const r = find(key.get(k)), s = find(id); if (r !== s) par[r] = s; } else key.set(k, id); }
  }
  const G = new Map(); T.forEach((t, i) => { const r = find(i); (G.get(r) || G.set(r, []).get(r)).push(t); }); const pk = (v) => `${p[v].toFixed(2)},${p[v + 1].toFixed(2)},${p[v + 2].toFixed(2)}`;
  return [...G.values()].map((g) => {
    const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], rand = new Map(); let A = 0, m = 0;
    for (const t of g) { A += t.A; m += t.nz * t.A; t.v.forEach((v, i) => { for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], p[v + k]); b[k + 3] = Math.max(b[k + 3], p[v + k]); } const w = t.v[(i + 1) % 3], e = [pk(v), pk(w)].sort().join('|'); if (rand.has(e)) rand.delete(e); else rand.set(e, Math.hypot(p[v] - p[w], p[v + 1] - p[w + 1], p[v + 2] - p[w + 2])); }); }
    const U = [...rand.values()].reduce((x, y) => x + y, 0);
    // breit: mittlere Breite des Flecks (bei einem Rechteck 8 × 30 mm sind das 6,3 mm, bei einem schmalen Ring dessen Breite)
    return { A, b, w: Math.min(b[3] - b[0], b[4] - b[1]), l: Math.max(b[3] - b[0], b[4] - b[1]), breit: U ? (2 * A) / U : 0, winkel: 90 - (Math.asin(-m / A) * 180) / Math.PI, umriss: () => g.map((t) => t.v.map((v) => [p[v], p[v + 1]]).reverse()) };
  }).sort((x, y) => y.w - x.w || y.A - x.A);
}
if (process.argv[1].endsWith('ueberhang.mjs') && process.argv[2]) {
  await import('./laden.mjs'); const { ausVorlage } = await import('../js/params.js'), { modell } = await import('../js/modell.js'), { freeAll } = await import('../js/lib/geo.js');
  for (const id of process.argv.slice(2)) { const M = modell(ausVorlage(id, { text: { vorn: 'Zuhause', nummer: '7' }, charge: '1' }), { fein: true }); console.log('==', id); for (const t of M.teile) { if (t.gruppe === 'platte') continue; const F = flecken(t).filter((f) => f.A > 0.3 && f.w > 0.7); for (const f of F.slice(0, 8)) console.log(`   ${t.id}: ${f.w.toFixed(1)} × ${f.l.toFixed(1)} mm, ${f.A.toFixed(1)} mm², im Mittel ${f.breit.toFixed(1)} mm breit, ${f.winkel.toFixed(0)}° bei z ${f.b[2].toFixed(1)}`); } freeAll(); }
}

// Übernommen aus dem Generator 3D-Shop (Stadtkarte, github.com/fbw159/Generator_3D-Shop, Version 3.2), unverändert.
// roofs.js – aus den Dachdreiecken eines Gebäudes (3D Tiles) wieder Dachflächen machen.
//
// 3D Tiles liefern Dreiecke. Für den Generator (lod2.js) sind ebene Dachflächen mit Umriss besser:
// weniger Prismen, keine Haarrisse zwischen den Dreiecken. Benachbarte Dreiecke mit (fast) gleicher
// Ebene werden zusammengefasst; die Kanten, die nur ein Dreieck der Gruppe hat, ergeben den Umriss
// (und Löcher). Klappt das Verketten nicht, bleiben die Dreiecke einzeln erhalten.

const VQ = 50; // Punkte auf 2 cm zusammenfassen

/**
 * tris: Array/Float64Array, je Dreieck 9 Zahlen [lat, lon, h, lat, lon, h, lat, lon, h], Dächer nach
 * oben gerichtet (gegen den Uhrzeigersinn von oben gesehen). Rückgabe: Dachflächen
 * [[ring, loch, …], …], Ring = [lat, lon, h, …] (erster Ring = Umriss).
 */
export function mergeRoofFaces(tris, { maxAngleDeg = 2.5 } = {}) {
  const nT = Math.floor(tris.length / 9);
  if (!nT) return [];
  const lat0 = tris[0], lon0 = tris[1];
  const ky = 110574, kx = 111320 * Math.cos((lat0 * Math.PI) / 180);
  // Punkte zusammenfassen
  const keyToV = new Map();
  const V = []; // [x, y, z, lat, lon, h]
  const triV = new Int32Array(nT * 3);
  const vid = (lat, lon, h) => {
    const x = (lon - lon0) * kx, y = (lat - lat0) * ky;
    const k = Math.round(x * VQ) + ',' + Math.round(y * VQ) + ',' + Math.round(h * VQ);
    let i = keyToV.get(k);
    if (i == null) { i = V.length; V.push([x, y, h, lat, lon, h]); keyToV.set(k, i); }
    return i;
  };
  const normals = new Float64Array(nT * 3);
  const ok = new Uint8Array(nT);
  for (let t = 0; t < nT; t++) {
    const o = t * 9;
    const a = vid(tris[o], tris[o + 1], tris[o + 2]), b = vid(tris[o + 3], tris[o + 4], tris[o + 5]), c = vid(tris[o + 6], tris[o + 7], tris[o + 8]);
    triV[t * 3] = a; triV[t * 3 + 1] = b; triV[t * 3 + 2] = c;
    if (a === b || b === c || a === c) continue;
    const A = V[a], B = V[b], C = V[c];
    const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const L = Math.hypot(nx, ny, nz);
    if (L < 2e-4 || nz <= 0.02 * L) continue; // ohne Fläche, senkrecht oder nach unten
    normals[t * 3] = nx / L; normals[t * 3 + 1] = ny / L; normals[t * 3 + 2] = nz / L;
    ok[t] = 1;
  }
  // Nachbarn über gemeinsame Kanten, zusammenfassen bei gleicher Ebene
  const parent = Int32Array.from({ length: nT }, (_, i) => i);
  const find = (i) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
  const edgeTri = new Map();
  const ekey = (p, q) => (p < q ? p + ':' + q : q + ':' + p);
  const cosMax = Math.cos((maxAngleDeg * Math.PI) / 180);
  for (let t = 0; t < nT; t++) {
    if (!ok[t]) continue;
    for (let k = 0; k < 3; k++) {
      const p = triV[t * 3 + k], q = triV[t * 3 + ((k + 1) % 3)];
      const key = ekey(p, q);
      const prev = edgeTri.get(key);
      if (prev == null) { edgeTri.set(key, t); continue; }
      if (prev < 0) continue;
      const d = normals[t * 3] * normals[prev * 3] + normals[t * 3 + 1] * normals[prev * 3 + 1] + normals[t * 3 + 2] * normals[prev * 3 + 2];
      if (d >= cosMax) { const r1 = find(t), r2 = find(prev); if (r1 !== r2) parent[r1] = r2; }
      edgeTri.set(key, -1); // Kante von zwei Dreiecken benutzt
    }
  }
  const groups = new Map();
  for (let t = 0; t < nT; t++) if (ok[t]) { const r = find(t); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(t); }
  const faces = [];
  const ringOut = (ids) => {
    const out = new Array(ids.length * 3);
    ids.forEach((i, k) => { const v = V[i]; out[k * 3] = v[3]; out[k * 3 + 1] = v[4]; out[k * 3 + 2] = v[5]; });
    return out;
  };
  const triFace = (t) => [ringOut([triV[t * 3], triV[t * 3 + 1], triV[t * 3 + 2]])];
  for (const ts of groups.values()) {
    if (ts.length === 1) { faces.push(triFace(ts[0])); continue; }
    // Randkanten: gerichtete Kanten, deren Gegenkante nicht in der Gruppe liegt
    const count = new Map();
    for (const t of ts) for (let k = 0; k < 3; k++) {
      const key = ekey(triV[t * 3 + k], triV[t * 3 + ((k + 1) % 3)]);
      count.set(key, (count.get(key) || 0) + 1);
    }
    const out = new Map(); // Startpunkt -> [Endpunkte]
    let nEdges = 0;
    for (const t of ts) for (let k = 0; k < 3; k++) {
      const p = triV[t * 3 + k], q = triV[t * 3 + ((k + 1) % 3)];
      if (count.get(ekey(p, q)) !== 1) continue;
      if (!out.has(p)) out.set(p, []);
      out.get(p).push(q);
      nEdges++;
    }
    const rings = [];
    let failed = false;
    let used = 0;
    for (const [start, list] of out) {
      while (list.length) {
        const ring = [start];
        let cur = list.pop();
        used++;
        let guard = 0;
        while (cur !== start && guard++ < 100000) {
          ring.push(cur);
          const nx = out.get(cur);
          if (!nx || !nx.length) { failed = true; break; }
          cur = nx.pop();
          used++;
        }
        if (failed) break;
        if (ring.length >= 3) rings.push(ring);
      }
      if (failed) break;
    }
    if (failed || used !== nEdges || !rings.length) { for (const t of ts) faces.push(triFace(t)); continue; }
    // Umriss zuerst (größte Fläche), Löcher danach
    const area = (r) => { let s = 0; for (let i = 0; i < r.length; i++) { const p = V[r[i]], q = V[r[(i + 1) % r.length]]; s += p[0] * q[1] - q[0] * p[1]; } return s / 2; };
    const withA = rings.map((r) => ({ r, a: area(r) })).sort((x, y) => Math.abs(y.a) - Math.abs(x.a));
    if (withA[0].a <= 0) { for (const t of ts) faces.push(triFace(t)); continue; }
    // mehrere getrennte Umrisse in einer Ebene: je eigene Fläche
    const outers = withA.filter((x) => x.a > 0), holes = withA.filter((x) => x.a < 0);
    if (outers.length === 1) {
      faces.push([ringOut(outers[0].r), ...holes.map((h) => ringOut(h.r))]);
    } else {
      for (const o of outers) {
        const own = holes.filter((h) => inside(V, h.r[0], o.r));
        faces.push([ringOut(o.r), ...own.map((h) => ringOut(h.r))]);
      }
    }
  }
  return faces;
}

function inside(V, pi, ring) {
  const [x, y] = V[pi];
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = V[ring[i]], b = V[ring[j]];
    if ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}

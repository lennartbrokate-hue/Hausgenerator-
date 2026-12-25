// gebaeude.js – Adresse suchen und die amtlichen 3D-Gebäude rund um einen Punkt laden (nur Deutschland).
// Der Abruf der 3D-Gebäude stammt aus dem Generator 3D-Shop (Stadtkarte, laserdata.js, Version 3.2), gekürzt auf basemap.de.
import { collectContents, parseContent } from './tiles3d.js';
import { ecefToGeo } from './geodesy.js';
import { mergeRoofFaces } from './roofs.js';
import { landVon } from './dom.js';

const D2R = Math.PI / 180;
export const QUELLE = {
  id: 'basemap-de', url: 'https://sgx.geodatenzentrum.de/gdz_basemapde_3d_gebaeude/lod2_4326_null.json', idProps: ['gml_id'], dach: ['surface', 'roof'],
  nachweis: `© GeoBasis-DE / BKG ${new Date().getFullYear()} (Daten verändert), CC BY 4.0`,
  // auf der Seite mit den Links, die die Nutzungsbedingungen von basemap.de verlangen
  html: `© GeoBasis-DE / <a href="https://www.bkg.bund.de" target="_blank" rel="noopener">BKG</a> ${new Date().getFullYear()} (Daten verändert), <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>`,
};
export const NACHWEIS_ADRESSE = 'Adressen und Straßen © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap-Mitwirkende</a> (ODbL)';
const STRASSEN = ['https://overpass.private.coffee/api/interpreter', 'https://overpass-api.de/api/interpreter'];

async function hole(url, { zeit = 30000, init } = {}) {
  const c = new AbortController(), uhr = setTimeout(() => c.abort(), zeit);
  try { const r = await fetch(url, { ...(init || {}), signal: c.signal, mode: 'cors' }); if (!r.ok) throw new Error(`${new URL(url).host} antwortet mit ${r.status}`); return r; } catch (e) { if (e.name === 'AbortError') throw new Error(`${new URL(url).host} antwortet nicht`); if (e instanceof TypeError) throw new Error(`${new URL(url).host} ist nicht erreichbar`); throw e; } finally { clearTimeout(uhr); }
}
const memo = new Map();
const json = (url) => { if (!memo.has(url)) { const p = hole(url).then((r) => r.text()).then(JSON.parse); p.catch(() => memo.delete(url)); memo.set(url, p); } return memo.get(url); };

const warte = (ms) => new Promise((ok) => setTimeout(ok, ms));
let zuletzt = 0; // Nominatim erlaubt höchstens eine Anfrage je Sekunde
async function nominatim(frage) {
  await warte(Math.max(0, zuletzt + 1100 - Date.now())); zuletzt = Date.now(); const r = await hole(`https://nominatim.openstreetmap.org/search?${new URLSearchParams({ format: 'jsonv2', countrycodes: 'de', 'accept-language': 'de', ...frage })}`, { init: { headers: { Accept: 'application/json' } }, zeit: 15000 }); return r.json();
}
/** Adresse über Nominatim suchen: [{ text, lat, lon, genau, strasse, ort, land }]. Nur auf Knopfdruck, nie beim Tippen (Nutzungsregeln). */
export async function adresse(q) {
  const L = await nominatim({ q, addressdetails: 1, limit: 5 });
  return L.map((o) => { const a = o.address || {}, ort = a.city || a.town || a.village || a.municipality || a.hamlet || '', kurz = [[a.road || a.pedestrian || a.hamlet, a.house_number].filter(Boolean).join(' '), [a.postcode, ort].filter(Boolean).join(' ')].filter(Boolean).join(', '); return { text: kurz || o.display_name, lat: +o.lat, lon: +o.lon, genau: !!a.house_number, strasse: a.road || a.pedestrian || '', nummer: a.house_number || '', ort, land: landVon(a) }; }).filter((o, i, A) => A.findIndex((x) => x.text === o.text) === i);
}

/**
 * Straßen rund um eine Adresse o: Zur eigenen zeigt die Haustür, die übrigen helfen beim Zurechtfinden. Der zweite Server wird
 * erst gefragt, wenn der erste nach 2,5 s nichts geliefert hat. Antwortet nach 4 s noch keiner, kommt wenigstens der Verlauf der
 * eigenen Straße aus der Adresssuche. da(Straßen) wird aufgerufen, sobald etwas da ist, auch zweimal; mit einer leeren Liste,
 * wenn gar nichts kommt.
 */
export async function strassen(o, da, m = 90) {
  let voll = false, etwas = false; const q = `[out:json][timeout:12];way(around:${m},${o.lat.toFixed(6)},${o.lon.toFixed(6)})[highway][highway!~"^(steps|proposed|construction)$"];out tags geom;`;
  const eine = async (url) => { const r = await hole(url, { zeit: 14000, init: { method: 'POST', body: new URLSearchParams({ data: q }) } }), L = ((await r.json()).elements || []).filter((e) => e.geometry).map((e) => ({ name: (e.tags || {}).name || '', art: (e.tags || {}).highway, P: e.geometry.map((g) => [g.lat, g.lon]) })); if (!L.length) throw new Error('keine Straßen'); voll = true; return L; };
  const erste = eine(STRASSEN[0]), zweite = Promise.race([warte(2500), erste.catch(() => {})]).then(() => { if (voll) throw new Error('nicht mehr nötig'); return eine(STRASSEN[1]); }), beide = Promise.any([erste, zweite]).then((L) => { da(L); return true; }, () => false);
  await Promise.race([warte(4000), beide]); if (!voll && o.strasse) {
    const w = 0.009, L = await nominatim({ q: [o.strasse, o.ort].filter(Boolean).join(', '), polygon_geojson: 1, dedupe: 0, limit: 40, bounded: 1, viewbox: [o.lon - w * 1.6, o.lat - w, o.lon + w * 1.6, o.lat + w].map((v) => v.toFixed(5)).join() }).catch(() => []);
    const S = L.filter((x) => (x.category || x.class) === 'highway' && x.geojson && x.geojson.type === 'LineString').map((x) => ({ name: o.strasse, art: x.type, P: x.geojson.coordinates.map(([lo, la]) => [la, lo]) })); if (S.length && !voll) { etwas = true; da(S); }
  }
  if (!(await beide) && !etwas) da([]);
}

/** Gebäude im Umkreis von m Metern: [{ id, base, faces }], faces = Dachflächen aus Ringen [Breite, Länge, Höhe, …]. */
export async function gebaeude(lat, lon, m = 45, sage = () => {}) {
  const dLat = m / 111000, dLon = m / (111000 * Math.cos(lat * D2R)), box = [lat - dLat, lon - dLon, lat + dLat, lon + dLon];
  sage('Suche die 3D-Gebäude …'); const L = await collectContents(QUELLE.url, box, { fetchJson: json });
  if (!L.length) return []; if (L.length > 60) throw new Error('Der Ausschnitt ist zu groß');
  const alle = new Map(); let fertig = 0;
  const eine = async (c) => { const buf = await (await hole(c.url, { zeit: 45000 })).arrayBuffer(); sammle(parseContent(buf, { transform: c.transform, up: c.up }), alle); sage(`Lade die 3D-Gebäude … ${++fertig} von ${L.length}`); };
  const Q = L.slice(); await Promise.all(Array.from({ length: Math.min(4, Q.length) }, async () => { while (Q.length) await eine(Q.shift()); }));
  return fertigen(alle, box);
}
export function fertigen(alle, box) {
  const out = [];
  for (const b of alle.values()) { const t = b.tris; if (!t.length) continue; let s = 90, w = 180, n = -90, o = -180; for (let i = 0; i < t.length; i += 3) { s = Math.min(s, t[i]); n = Math.max(n, t[i]); w = Math.min(w, t[i + 1]); o = Math.max(o, t[i + 1]); } if (box && (n < box[0] || s > box[2] || o < box[1] || w > box[3])) continue; const faces = mergeRoofFaces(t); if (faces.length) out.push({ id: b.id, base: b.base, faces }); }
  return out;
}
/** Dachdreiecke je Gebäude sammeln. */
export function sammle(netze, alle) {
  for (const m of netze) {
    const P = m.pos, I = m.idx, n = P.length / 3, G = new Float64Array(n * 3); for (let i = 0; i < n; i++) { const g = ecefToGeo(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); G[i * 3] = g[0]; G[i * 3 + 1] = g[1]; G[i * 3 + 2] = g[2]; }
    const props = m.props || {}, ids = props[QUELLE.idProps[0]], art = props[QUELLE.dach[0]];
    for (let t = 0; t < I.length; t += 3) {
      const [a, b, c] = [I[t], I[t + 1], I[t + 2]], f = m.fid ? Math.round(m.fid[a]) : 0, id = ids && ids[f] ? String(ids[f]) : `ohne:${m.node || ''}:${f}`; let B = alle.get(id); if (!B) { B = { id, base: Infinity, tris: [], da: new Set() }; alle.set(id, B); }
      B.base = Math.min(B.base, G[a * 3 + 2], G[b * 3 + 2], G[c * 3 + 2]); if (art && art[f] !== QUELLE.dach[1]) continue;
      const e1 = [0, 1, 2].map((k) => P[b * 3 + k] - P[a * 3 + k]), e2 = [0, 1, 2].map((k) => P[c * 3 + k] - P[a * 3 + k]), N = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], l = Math.hypot(...N); if (l < 1e-6) continue;
      const la = G[a * 3] * D2R, lo = G[a * 3 + 1] * D2R, hoch = (N[0] * Math.cos(la) * Math.cos(lo) + N[1] * Math.cos(la) * Math.sin(lo) + N[2] * Math.sin(la)) / l; if (Math.abs(hoch) < (art ? 0.02 : 0.2)) continue;
      const tri = []; for (const q of hoch > 0 ? [a, b, c] : [a, c, b]) tri.push(G[q * 3], G[q * 3 + 1], G[q * 3 + 2]);
      const key = [0, 3, 6].map((i) => `${Math.round(tri[i] * 1e7)}:${Math.round(tri[i + 1] * 1e7)}:${Math.round(tri[i + 2] * 100)}`).sort().join('|'); if (B.da.has(key)) continue; B.da.add(key); B.tris.push(...tri);
    }
  }
}

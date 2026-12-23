// Übernommen aus dem Generator 3D-Shop (Stadtkarte, github.com/fbw159/Generator_3D-Shop, Version 3.2), unverändert.
// tiles3d.js – 3D-Gebäude aus 3D Tiles lesen (OGC-Standard, z. B. basemap.de, swisstopo, 3D BAG).
//
// 1. collectContents: Tileset-Bäume (auch verschachtelte Tilesets) für einen Ausschnitt durchgehen
//    und alle Inhaltsdateien sammeln, deren Hüllkörper den Ausschnitt schneidet.
// 2. parseContent: eine Inhaltsdatei (b3dm, glb, cmpt) lesen – glTF mit Knoten-Transformationen,
//    RTC_CENTER, Quantisierung (KHR_mesh_quantization) sowie meshopt- und Draco-Kompression.
//    Jedes Dreieck bekommt sein Objekt (Gebäude-ID) und die Angabe, ob es zum Dach gehört.
//
// Alle Koordinaten werden nach ECEF (m) gerechnet; laserdata.js macht daraus Dachflächen in lat/lon.
import { ecefToGeo, geoToEcef } from './geodesy.js';

const D2R = Math.PI / 180;

// ---------------------------------------------------------------------------
// 4×4-Matrizen (spaltenweise, wie in glTF und 3D Tiles)
// ---------------------------------------------------------------------------
export const IDENT = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
export function mul(a, b) {
  const o = new Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  }
  return o;
}
function apply(m, x, y, z) {
  return [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
}
function trs(t = [0, 0, 0], q = [0, 0, 0, 1], s = [1, 1, 1]) {
  const [x, y, z, w] = q;
  const xx = x * x, yy = y * y, zz = z * z, xy = x * y, xz = x * z, yz = y * z, wx = w * x, wy = w * y, wz = w * z;
  return [
    (1 - 2 * (yy + zz)) * s[0], 2 * (xy + wz) * s[0], 2 * (xz - wy) * s[0], 0,
    2 * (xy - wz) * s[1], (1 - 2 * (xx + zz)) * s[1], 2 * (yz + wx) * s[1], 0,
    2 * (xz + wy) * s[2], 2 * (yz - wx) * s[2], (1 - 2 * (xx + yy)) * s[2], 0,
    t[0], t[1], t[2], 1,
  ];
}
// glTF ist „y oben“, 3D Tiles „z oben“: Drehung um die x-Achse
const Y_UP_TO_Z_UP = [1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1];

// ---------------------------------------------------------------------------
// Hüllkörper gegen den Ausschnitt [süd, west, nord, ost] (Grad) prüfen
// ---------------------------------------------------------------------------
function boxLatLon(bv, m) {
  if (bv.region) {
    const r = bv.region;
    return [r[1] / D2R, r[0] / D2R, r[3] / D2R, r[2] / D2R];
  }
  let pts = [];
  if (bv.box) {
    const b = bv.box;
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
      pts.push([b[0] + sx * b[3] + sy * b[6] + sz * b[9], b[1] + sx * b[4] + sy * b[7] + sz * b[10], b[2] + sx * b[5] + sy * b[8] + sz * b[11]]);
    }
  } else if (bv.sphere) {
    const s = bv.sphere;
    for (const d of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) pts.push([s[0] + d[0] * s[3], s[1] + d[1] * s[3], s[2] + d[2] * s[3]]);
  } else return null;
  pts = pts.map((p) => apply(m, p[0], p[1], p[2]));
  let s = 90, w = 180, n = -90, e = -180;
  for (const p of pts) {
    if (Math.hypot(p[0], p[1], p[2]) < 1e6) return null; // keine Erdkoordinaten -> nicht prüfbar
    const g = ecefToGeo(p[0], p[1], p[2]);
    s = Math.min(s, g[0]); n = Math.max(n, g[0]); w = Math.min(w, g[1]); e = Math.max(e, g[1]);
  }
  // Box bzw. Kugel um den Mittelpunkt etwas großzügiger (Krümmung)
  const pad = 0.0005;
  return [s - pad, w - pad, n + pad, e + pad];
}
function hits(bb, q) {
  return !bb || !(bb[2] < q[0] || bb[0] > q[2] || bb[3] < q[1] || bb[1] > q[3]);
}

function resolveUrl(base, rel) {
  try { return new URL(rel, base).toString(); } catch (e) { return base.replace(/[^/]*$/, '') + rel; }
}

/**
 * Alle Inhaltsdateien eines Tilesets, die den Ausschnitt bbox = [s, w, n, e] berühren.
 * fetchJson(url) -> Objekt. Rückgabe [{ url, transform }]. Bei Verfeinerung „REPLACE“ zählen nur die
 * feinsten Kacheln; bei „ADD“ (Gebäude verteilt über alle Ebenen) alle.
 */
export async function collectContents(rootUrl, bbox, { fetchJson, maxJson = 400, onJson } = {}) {
  const out = [];
  const seen = new Set();
  let nJson = 0;
  const queue = [];
  const visit = async (node, baseUrl, parentM, parentRefine) => {
    const m = node.transform ? mul(parentM, node.transform) : parentM;
    const refine = (node.refine || node['refine:'] || parentRefine || 'ADD').toUpperCase();
    if (node.boundingVolume && !hits(boxLatLon(node.boundingVolume, m), bbox)) return;
    const kids = (node.children || []).filter((c) => !c.boundingVolume || hits(boxLatLon(c.boundingVolume, c.transform ? mul(m, c.transform) : m), bbox));
    const content = node.content || (node.contents && node.contents[0]);
    const uri = content && (content.uri || content.url);
    if (uri) {
      const cb = content.boundingVolume ? boxLatLon(content.boundingVolume, m) : null;
      const u = resolveUrl(baseUrl, uri);
      if (/\.json(\?|$)/i.test(u)) queue.push({ url: u, m, refine });
      else if (hits(cb, bbox) && !(refine === 'REPLACE' && kids.length) && !seen.has(u)) { seen.add(u); out.push({ url: u, transform: m }); }
    }
    for (const c of kids) await visit(c, baseUrl, m, refine);
  };
  queue.push({ url: rootUrl, m: IDENT, refine: 'ADD' });
  while (queue.length) {
    const batch = queue.splice(0, 6);
    const docs = await Promise.all(batch.map(async (q) => {
      if (++nJson > maxJson) throw new Error('Zu viele Teil-Tilesets für diesen Ausschnitt – bitte einen kleineren Ausschnitt wählen.');
      const j = await fetchJson(q.url);
      if (onJson) onJson(nJson);
      return { q, j };
    }));
    for (const { q, j } of docs) {
      const up = (j.asset && j.asset.gltfUpAxis) || 'Y';
      await visit(j.root, q.url, q.m, q.refine);
      for (const o of out) if (o.up == null) o.up = up;
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Inhalte lesen
// ---------------------------------------------------------------------------
const td = new TextDecoder();
const COMP_SIZE = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
const TYPE_N = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

function readGlb(u8, byteOffset = 0) {
  const dv = new DataView(u8.buffer, u8.byteOffset + byteOffset);
  if (dv.getUint32(0, true) !== 0x46546c67) throw new Error('kein glTF');
  const len = dv.getUint32(8, true);
  let o = 12, json = null, bin = null;
  while (o < len) {
    const cl = dv.getUint32(o, true), ct = dv.getUint32(o + 4, true);
    const start = u8.byteOffset + byteOffset + o + 8;
    if (ct === 0x4e4f534a) json = JSON.parse(td.decode(new Uint8Array(u8.buffer, start, cl)));
    else if (ct === 0x004e4942) bin = new Uint8Array(u8.buffer, start, cl);
    o += 8 + cl;
  }
  return { json, bin };
}

/** Bytes einer bufferView (meshopt-dekomprimiert, falls nötig). */
function viewBytes(g, bin, vi, ctx) {
  const cache = ctx.views || (ctx.views = new Map());
  if (cache.has(vi)) return cache.get(vi);
  const v = g.bufferViews[vi];
  const ext = v.extensions && v.extensions.EXT_meshopt_compression;
  let bytes;
  if (ext) {
    if (!ctx.decoders || !ctx.decoders.meshopt) throw new Error('meshopt-Dekoder fehlt');
    const src = new Uint8Array(bin.buffer, bin.byteOffset + (ext.byteOffset || 0), ext.byteLength);
    const dst = new Uint8Array(ext.count * ext.byteStride);
    ctx.decoders.meshopt.decodeGltfBuffer(dst, ext.count, ext.byteStride, src, ext.mode, ext.filter || 'NONE');
    bytes = { u8: dst, stride: ext.byteStride };
  } else {
    if (v.buffer !== 0 && v.buffer != null && !(g.buffers[v.buffer] && g.buffers[v.buffer].uri == null)) throw new Error('externe glTF-Puffer werden nicht unterstützt');
    bytes = { u8: new Uint8Array(bin.buffer, bin.byteOffset + (v.byteOffset || 0), v.byteLength), stride: v.byteStride || 0 };
  }
  cache.set(vi, bytes);
  return bytes;
}

/** Accessor als Float64Array (Komponenten hintereinander), normiert, wenn verlangt. */
function readAccessor(g, bin, ai, ctx) {
  const a = g.accessors[ai];
  const n = TYPE_N[a.type], cs = COMP_SIZE[a.componentType];
  const out = new Float64Array(a.count * n);
  if (a.bufferView == null) return out;
  const { u8, stride: st } = viewBytes(g, bin, a.bufferView, ctx);
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const stride = st || n * cs;
  const base = a.byteOffset || 0;
  const norm = a.normalized;
  for (let i = 0; i < a.count; i++) {
    for (let k = 0; k < n; k++) {
      const o = base + i * stride + k * cs;
      let v;
      switch (a.componentType) {
        case 5126: v = dv.getFloat32(o, true); break;
        case 5125: v = dv.getUint32(o, true); break;
        case 5123: v = dv.getUint16(o, true); if (norm) v /= 65535; break;
        case 5122: v = dv.getInt16(o, true); if (norm) v = Math.max(v / 32767, -1); break;
        case 5121: v = dv.getUint8(o); if (norm) v /= 255; break;
        case 5120: v = dv.getInt8(o); if (norm) v = Math.max(v / 127, -1); break;
        default: v = 0;
      }
      out[i * n + k] = v;
    }
  }
  return out;
}

function decodeDraco(g, bin, prim, ctx) {
  const ext = prim.extensions.KHR_draco_mesh_compression;
  const dr = ctx.decoders && ctx.decoders.draco;
  if (!dr) throw new Error('Draco-Dekoder fehlt');
  const { u8 } = viewBytes(g, bin, ext.bufferView, ctx);
  const decoder = new dr.Decoder();
  const buffer = new dr.DecoderBuffer();
  buffer.Init(new Int8Array(u8.buffer, u8.byteOffset, u8.byteLength), u8.byteLength);
  const mesh = new dr.Mesh();
  const st = decoder.DecodeBufferToMesh(buffer, mesh);
  try {
    if (!st.ok() || mesh.ptr === 0) throw new Error('Draco: ' + st.error_msg());
    const nf = mesh.num_faces(), np = mesh.num_points();
    const ia = new dr.DracoInt32Array();
    const idx = new Uint32Array(nf * 3);
    for (let f = 0; f < nf; f++) {
      decoder.GetFaceFromMesh(mesh, f, ia);
      idx[f * 3] = ia.GetValue(0); idx[f * 3 + 1] = ia.GetValue(1); idx[f * 3 + 2] = ia.GetValue(2);
    }
    dr.destroy(ia);
    const attr = (name) => {
      const id = ext.attributes[name];
      if (id == null) return null;
      const at = decoder.GetAttributeByUniqueId(mesh, id);
      const nc = at.num_components();
      const fa = new dr.DracoFloat32Array();
      decoder.GetAttributeFloatForAllPoints(mesh, at, fa);
      const o = new Float64Array(np * nc);
      for (let i = 0; i < np * nc; i++) o[i] = fa.GetValue(i);
      dr.destroy(fa);
      return o;
    };
    const pos = attr('POSITION');
    const fid = attr('_BATCHID') || attr('BATCHID') || attr('_FEATURE_ID_0');
    return { pos, idx, fid };
  } finally {
    dr.destroy(mesh); dr.destroy(buffer); dr.destroy(decoder);
  }
}

/** Eigenschaftstabelle aus EXT_structural_metadata: { name: Array }. */
function propertyTable(g, bin, ti, ctx) {
  const md = g.extensions && g.extensions.EXT_structural_metadata;
  if (!md || !md.propertyTables || !md.propertyTables[ti]) return null;
  const pt = md.propertyTables[ti];
  const cls = md.schema && md.schema.classes && md.schema.classes[pt.class];
  const out = {};
  for (const [name, p] of Object.entries(pt.properties || {})) {
    const def = (cls && cls.properties && cls.properties[name]) || {};
    try {
      const { u8 } = viewBytes(g, bin, p.values, ctx);
      if (def.type === 'STRING') {
        const ob = viewBytes(g, bin, p.stringOffsets, ctx).u8;
        const ot = p.stringOffsetType || 'UINT32';
        const odv = new DataView(ob.buffer, ob.byteOffset, ob.byteLength);
        const off = (i) => (ot === 'UINT16' ? odv.getUint16(i * 2, true) : ot === 'UINT8' ? odv.getUint8(i) : odv.getUint32(i * 4, true));
        const arr = new Array(pt.count);
        for (let i = 0; i < pt.count; i++) arr[i] = td.decode(u8.subarray(off(i), off(i + 1)));
        out[name] = arr;
      } else if (def.type === 'SCALAR') {
        const ct = def.componentType || 'FLOAT32';
        const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
        const sz = { INT8: 1, UINT8: 1, INT16: 2, UINT16: 2, INT32: 4, UINT32: 4, FLOAT32: 4, FLOAT64: 8, INT64: 8, UINT64: 8 }[ct] || 4;
        const arr = new Array(pt.count);
        for (let i = 0; i < pt.count; i++) {
          const o = i * sz;
          arr[i] = ct === 'FLOAT32' ? dv.getFloat32(o, true) : ct === 'FLOAT64' ? dv.getFloat64(o, true) : ct === 'INT32' ? dv.getInt32(o, true)
            : ct === 'UINT32' ? dv.getUint32(o, true) : ct === 'INT16' ? dv.getInt16(o, true) : ct === 'UINT16' ? dv.getUint16(o, true)
              : ct === 'INT8' ? dv.getInt8(o) : ct === 'UINT8' ? dv.getUint8(o) : Number(dv.getBigInt64(o, true));
        }
        out[name] = arr;
      }
    } catch (e) { /* Eigenschaft überspringen */ }
  }
  return out;
}

/** Batch-Tabelle (b3dm) als { name: Array }. */
function batchTable(json, binU8, n) {
  const out = {};
  if (!json) return out;
  for (const [k, v] of Object.entries(json)) {
    if (Array.isArray(v)) out[k] = v;
    else if (v && typeof v === 'object' && v.byteOffset != null && binU8) {
      const cs = COMP_SIZE[{ BYTE: 5120, UNSIGNED_BYTE: 5121, SHORT: 5122, UNSIGNED_SHORT: 5123, UNSIGNED_INT: 5125, FLOAT: 5126 }[v.componentType]] || 4;
      const nc = TYPE_N[v.type] || 1;
      if (nc !== 1) continue;
      const dv = new DataView(binU8.buffer, binU8.byteOffset + v.byteOffset);
      const arr = new Array(n);
      for (let i = 0; i < n; i++) {
        const o = i * cs;
        arr[i] = v.componentType === 'FLOAT' ? dv.getFloat32(o, true) : v.componentType === 'DOUBLE' ? dv.getFloat64(o, true)
          : v.componentType === 'UNSIGNED_INT' ? dv.getUint32(o, true) : v.componentType === 'INT' ? dv.getInt32(o, true)
            : v.componentType === 'UNSIGNED_SHORT' ? dv.getUint16(o, true) : v.componentType === 'SHORT' ? dv.getInt16(o, true) : dv.getUint8(o);
      }
      out[k] = arr;
    }
  }
  return out;
}

/**
 * Inhaltsdatei lesen. opts: { transform (Kachel, 4×4), up ('Y'|'Z'), decoders: { draco, meshopt } }.
 * Rückgabe: Liste von Netzen { pos: Float64Array (ECEF, je Punkt 3), idx: Uint32Array, fid: Float64Array|null,
 *   props: { name: Array } | null } – fid zeigt in props (Gebäude-ID, Flächenart …).
 */
export function parseContent(buf, opts = {}) {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const magic = td.decode(u8.subarray(0, 4));
  const tileM = opts.transform || IDENT;
  if (magic === 'cmpt') {
    const n = dv.getUint32(12, true);
    let o = 16;
    const all = [];
    for (let i = 0; i < n; i++) {
      const len = dv.getUint32(o + 8, true);
      all.push(...parseContent(u8.subarray(o, o + len), opts));
      o += len;
    }
    return all;
  }
  let gltf, rtc = null, props = null;
  if (magic === 'b3dm') {
    const ftj = dv.getUint32(12, true), ftb = dv.getUint32(16, true), btj = dv.getUint32(20, true), btb = dv.getUint32(24, true);
    let o = 28;
    const ft = ftj ? JSON.parse(td.decode(u8.subarray(o, o + ftj))) : {};
    o += ftj + ftb;
    const bt = btj ? JSON.parse(td.decode(u8.subarray(o, o + btj))) : null;
    const btBin = btb ? u8.subarray(o + btj, o + btj + btb) : null;
    o += btj + btb;
    if (ft.RTC_CENTER) rtc = Array.isArray(ft.RTC_CENTER) ? ft.RTC_CENTER : null;
    props = batchTable(bt, btBin, ft.BATCH_LENGTH || 0);
    gltf = readGlb(u8, o);
  } else if (magic === 'glTF') {
    gltf = readGlb(u8, 0);
  } else {
    return []; // pnts, i3dm: keine Gebäude
  }
  const g = gltf.json, bin = gltf.bin;
  if (g.extensions && g.extensions.CESIUM_RTC && g.extensions.CESIUM_RTC.center) rtc = g.extensions.CESIUM_RTC.center;
  const ctx = { decoders: opts.decoders };
  const up = (opts.up || 'Y').toUpperCase();
  let base = tileM;
  if (rtc) base = mul(base, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, rtc[0], rtc[1], rtc[2], 1]);
  if (up === 'Y') base = mul(base, Y_UP_TO_Z_UP);
  const meshes = [];
  const walk = (ni, parentM) => {
    const nd = g.nodes[ni];
    const local = nd.matrix ? nd.matrix : trs(nd.translation, nd.rotation, nd.scale);
    const m = mul(parentM, local);
    if (nd.mesh != null) {
      for (const prim of g.meshes[nd.mesh].primitives) {
        if (prim.mode != null && prim.mode !== 4) continue; // nur Dreiecke
        let pos, idx, fid = null, table = props;
        if (prim.extensions && prim.extensions.KHR_draco_mesh_compression) {
          ({ pos, idx, fid } = decodeDraco(g, bin, prim, ctx));
        } else {
          if (prim.attributes.POSITION == null) continue;
          pos = readAccessor(g, bin, prim.attributes.POSITION, ctx);
          idx = prim.indices != null ? Uint32Array.from(readAccessor(g, bin, prim.indices, ctx)) : Uint32Array.from({ length: pos.length / 3 }, (_, i) => i);
          const fa = prim.attributes._BATCHID ?? prim.attributes.BATCHID ?? null;
          const mf = prim.extensions && prim.extensions.EXT_mesh_features;
          if (mf && mf.featureIds && mf.featureIds.length) {
            const f0 = mf.featureIds.find((f) => f.attribute != null) || mf.featureIds[0];
            if (f0.attribute != null && prim.attributes['_FEATURE_ID_' + f0.attribute] != null) fid = readAccessor(g, bin, prim.attributes['_FEATURE_ID_' + f0.attribute], ctx);
            if (f0.propertyTable != null) table = propertyTable(g, bin, f0.propertyTable, ctx) || table;
          } else if (fa != null) fid = readAccessor(g, bin, fa, ctx);
        }
        // in ECEF umrechnen
        const P = new Float64Array(pos.length);
        for (let i = 0; i < pos.length; i += 3) {
          const q = apply(m, pos[i], pos[i + 1], pos[i + 2]);
          P[i] = q[0]; P[i + 1] = q[1]; P[i + 2] = q[2];
        }
        meshes.push({ pos: P, idx, fid, props: table, node: nd.name || null });
      }
    }
    for (const c of nd.children || []) walk(c, m);
  };
  const scene = g.scenes ? g.scenes[g.scene || 0] : { nodes: g.nodes.map((_, i) => i) };
  for (const ni of scene.nodes) walk(ni, base);
  return meshes;
}

export { ecefToGeo, geoToEcef };

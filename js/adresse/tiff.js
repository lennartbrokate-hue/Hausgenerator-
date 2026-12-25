// tiff.js – kleiner GeoTIFF-Leser für die Höhenraster der Vermessungsämter (Antworten eines WCS).
// Auszug aus dem Generator 3D-Shop (Stadtkarte, github.com/fbw159/Generator_3D-Shop, Stand 23.12.2026).
//
// Liest das erste Bild einer TIFF-Datei (klassisch oder BigTIFF) als Float32-Raster, ein Kanal: Streifen oder Kacheln,
// unkomprimiert, LZW, Deflate oder PackBits, Prädiktor 2 (ganzzahlig) und 3 (Gleitkomma), Ganzzahlen 8/16/32 Bit und
// Gleitkomma 32/64 Bit. Georeferenz aus ModelTiepoint/ModelPixelScale oder ModelTransformation, EPSG aus den GeoKeys, NoData
// aus dem GDAL-Tag. NoData und unsinnige Werte werden zu NaN.
const FFLATE = 'https://cdn.jsdelivr.net/npm/fflate@0.8.2/esm/browser.js'; // gleiche Version wie in vendor.js, hier ohne den Geometriekern

const TYPE_SIZE = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8, 16: 8, 17: 8, 18: 8 };

function readIfd(dv, le, off, big) {
  const tags = {};
  const n = big ? Number(dv.getBigUint64(off, le)) : dv.getUint16(off, le);
  const entry = big ? 20 : 12;
  const first = off + (big ? 8 : 2);
  for (let i = 0; i < n; i++) {
    const e = first + i * entry;
    const tag = dv.getUint16(e, le), type = dv.getUint16(e + 2, le);
    const cnt = big ? Number(dv.getBigUint64(e + 4, le)) : dv.getUint32(e + 4, le);
    const sz = (TYPE_SIZE[type] || 1) * cnt;
    const inline = big ? 8 : 4;
    const vo = sz <= inline ? e + (big ? 12 : 8) : big ? Number(dv.getBigUint64(e + 12, le)) : dv.getUint32(e + 8, le);
    tags[tag] = readValues(dv, le, vo, type, cnt);
  }
  return tags;
}

function readValues(dv, le, o, type, cnt) {
  if (type === 2) {
    let s = '';
    for (let i = 0; i < cnt; i++) { const c = dv.getUint8(o + i); if (c) s += String.fromCharCode(c); }
    return s;
  }
  const out = new Array(cnt);
  for (let i = 0; i < cnt; i++) {
    switch (type) {
      case 1: case 7: out[i] = dv.getUint8(o + i); break;
      case 6: out[i] = dv.getInt8(o + i); break;
      case 3: out[i] = dv.getUint16(o + 2 * i, le); break;
      case 8: out[i] = dv.getInt16(o + 2 * i, le); break;
      case 4: out[i] = dv.getUint32(o + 4 * i, le); break;
      case 9: out[i] = dv.getInt32(o + 4 * i, le); break;
      case 5: out[i] = dv.getUint32(o + 8 * i, le) / dv.getUint32(o + 8 * i + 4, le); break;
      case 10: out[i] = dv.getInt32(o + 8 * i, le) / dv.getInt32(o + 8 * i + 4, le); break;
      case 11: out[i] = dv.getFloat32(o + 4 * i, le); break;
      case 12: out[i] = dv.getFloat64(o + 8 * i, le); break;
      case 16: out[i] = Number(dv.getBigUint64(o + 8 * i, le)); break;
      case 17: out[i] = Number(dv.getBigInt64(o + 8 * i, le)); break;
      case 18: out[i] = Number(dv.getBigUint64(o + 8 * i, le)); break;
      default: out[i] = 0;
    }
  }
  return out;
}

/** TIFF-LZW (MSB zuerst, 9–12 Bit, „early change“). */
function lzwDecode(input, expected) {
  // Jeder Tabelleneintrag ist ein Stück, das schon in der Ausgabe steht (Anfang und Länge): Statt Ketten
  // rückwärts aufzulösen, wird es dort abgeschrieben. Codes kommen aus einem Bitpuffer (seit 3.2, etwa
  // doppelt so schnell wie vorher – hilft bei den großen Höhenrastern).
  const out = new Uint8Array(expected);
  const at = new Int32Array(4097), len = new Uint16Array(4097);
  let op = 0, ip = 0, acc = 0, nb = 0;
  let next = 258, width = 9, prevAt = -1, prevLen = 0;
  const n = input.length;
  while (op < expected) {
    while (nb < width && ip < n) { acc = ((acc << 8) | input[ip++]) & 0xffffff; nb += 8; }
    if (nb < width) break;
    const code = (acc >> (nb - width)) & ((1 << width) - 1);
    nb -= width;
    if (code === 257) break;
    if (code === 256) { next = 258; width = 9; prevAt = -1; continue; }
    const start = op;
    let l;
    if (code < 256) { out[op++] = code; l = 1; }
    else if (code < next) {
      let s = at[code];
      l = len[code];
      for (let e = Math.min(expected, op + l); op < e;) out[op++] = out[s++];
    } else {
      // KwKwK: Code ist der gerade entstehende Eintrag (voriges Stück und dessen erstes Byte)
      if (prevAt < 0) break;
      let s = prevAt;
      l = prevLen + 1;
      for (let e = Math.min(expected, op + prevLen); op < e;) out[op++] = out[s++];
      if (op < expected) out[op++] = out[prevAt];
    }
    if (prevAt >= 0 && next < 4096) { at[next] = prevAt; len[next] = prevLen + 1; next++; }
    prevAt = start; prevLen = l;
    if (next + 1 >= (1 << width) && width < 12) width++;
  }
  return out;
}

function packBits(input, expected) {
  const out = new Uint8Array(expected);
  let ip = 0, op = 0;
  while (ip < input.length && op < expected) {
    const n = (input[ip++] << 24) >> 24;
    if (n >= 0) { for (let i = 0; i <= n && op < expected; i++) out[op++] = input[ip++]; }
    else if (n !== -128) { const b = input[ip++]; for (let i = 0; i < 1 - n && op < expected; i++) out[op++] = b; }
  }
  return out;
}

let Z = null;
/** Deflate-Bibliothek erst laden, wenn eine Datei sie braucht. */
async function mitDeflate(comp) { if ((comp === 8 || comp === 32946) && !Z) Z = await import(FFLATE); }
function inflate(bytes) {
  try { return Z.unzlibSync(bytes); } catch (e) { return Z.inflateSync(bytes); }
}

/** Prädiktor rückgängig machen; buf = Bytes eines Blocks (w × h Pixel, bps Bytes je Pixel). */
function unpredict(buf, w, h, bps, pred, le, fmt) {
  if (pred === 2) {
    const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    for (let y = 0; y < h; y++) {
      const row = y * w * bps;
      for (let x = 1; x < w; x++) {
        const o = row + x * bps, p = o - bps;
        if (bps === 1) buf[o] = (buf[o] + buf[p]) & 255;
        else if (bps === 2) dv.setUint16(o, (dv.getUint16(o, le) + dv.getUint16(p, le)) & 0xffff, le);
        else if (bps === 4) dv.setUint32(o, (dv.getUint32(o, le) + dv.getUint32(p, le)) >>> 0, le);
      }
    }
  } else if (pred === 3 && fmt === 3) {
    // Gleitkomma-Prädiktor: Bytes je Zeile differenziert und nach Stelle umsortiert (höchstwertiges zuerst)
    const rowLen = w * bps, tmp = new Uint8Array(rowLen);
    for (let y = 0; y < h; y++) {
      const row = buf.subarray(y * rowLen, (y + 1) * rowLen);
      for (let i = 1; i < rowLen; i++) row[i] = (row[i] + row[i - 1]) & 255;
      for (let x = 0; x < w; x++) {
        for (let b = 0; b < bps; b++) {
          const src = row[b * w + x];
          tmp[x * bps + (le ? bps - 1 - b : b)] = src;
        }
      }
      row.set(tmp);
    }
  }
}

/** Kompressionen, die decodeBlock kann (1 ohne, 5 LZW, 8 und 32946 Deflate, 32773 PackBits). */
const TIFF_COMP = [1, 5, 8, 32946, 32773];

/** Einen Block (Kachel oder Streifen) entpacken und den Prädiktor rückgängig machen. */
function decodeBlock(raw, { comp, pred, bw, rows, pixBytes, le, fmt }) {
  const expected = bw * rows * pixBytes;
  let buf;
  if (comp === 1) buf = raw.slice(0, expected);
  else if (comp === 5) buf = lzwDecode(raw, expected);
  else if (comp === 32773) buf = packBits(raw, expected);
  else buf = inflate(raw);
  if (buf.length < expected) { const b2 = new Uint8Array(expected); b2.set(buf); buf = b2; }
  if (pred > 1) unpredict(buf, bw, rows, pixBytes, pred, le, fmt);
  return buf;
}

/** Eckpunkt, Pixelgröße und EPSG-Code aus den TIFF-Angaben (t: Tag -> Werte). */
function georef(t, opts = {}) {
  let x0 = 0, y1 = 0, dx = 1, dy = 1;
  const keys = t[34735] || [];
  let epsg = null, pixelIsPoint = false;
  for (let i = 4; i + 3 < keys.length; i += 4) {
    const id = keys[i], loc = keys[i + 1], val = keys[i + 3];
    if (loc !== 0) continue;
    if (id === 3072 || (id === 2048 && !epsg)) epsg = val;
    if (id === 1025) pixelIsPoint = val === 2;
  }
  if (t[34264]) {
    const m = t[34264];
    dx = m[0]; dy = -m[5]; x0 = m[3]; y1 = m[7];
  } else if (t[33922] && t[33550]) {
    const tp = t[33922], sc = t[33550];
    dx = sc[0]; dy = sc[1];
    x0 = tp[3] - tp[0] * dx; y1 = tp[4] + tp[1] * dy;
  }
  if (pixelIsPoint && !opts.ignorePixelIsPoint) { x0 -= dx / 2; y1 += dy / 2; }
  return { x0, y1, dx, dy, epsg: epsg && epsg !== 32767 ? epsg : (opts.epsg || null) };
}

/**
 * TIFF aus einer mehrteiligen WCS-Antwort (multipart/related: Beschreibung in XML, dann das Bild) herausholen.
 * Eine einfache Antwort kommt unverändert zurück.
 */
export function tiffPart(arrayBuffer) {
  const u = new Uint8Array(arrayBuffer);
  if (u[0] !== 0x2d || u[1] !== 0x2d) return arrayBuffer; // beginnt nicht mit „--“
  for (let i = 0; i + 6 < u.length; i++) {
    // Leerzeile vor dem Inhalt eines Teils (\r\n\r\n oder, bei MapServer, \n\n), dahinter der Anfang eines TIFF
    if (u[i] !== 10 || (u[i + 1] !== 10 && (u[i + 1] !== 13 || u[i + 2] !== 10))) continue;
    const o = i + (u[i + 1] === 10 ? 2 : 3), a = u[o], b = u[o + 1], c = u[o + 2], d = u[o + 3];
    if ((a === 0x49 && b === 0x49 && (c === 42 || c === 43) && d === 0) || (a === 0x4d && b === 0x4d && c === 0 && (d === 42 || d === 43))) return arrayBuffer.slice(o);
  }
  return arrayBuffer;
}

/**
 * GeoTIFF lesen. Rückgabe { width, height, data: Float32Array (Zeilen von oben), nodata,
 *   x0, y1 (linke obere Ecke des Rasters), dx, dy (Pixelgröße, positiv), epsg }.
 */
export async function readGeoTiff(arrayBuffer, opts = {}) {
  const u8 = new Uint8Array(arrayBuffer);
  const dv = new DataView(arrayBuffer);
  const bo = dv.getUint16(0, false);
  if (bo !== 0x4949 && bo !== 0x4d4d) throw new Error('keine TIFF-Datei');
  const le = bo === 0x4949;
  const ver = dv.getUint16(2, le);
  const big = ver === 43;
  if (ver !== 42 && !big) throw new Error('unbekannte TIFF-Version ' + ver);
  const ifdOff = big ? Number(dv.getBigUint64(8, le)) : dv.getUint32(4, le);
  const t = readIfd(dv, le, ifdOff, big);
  const W = t[256][0], H = t[257][0];
  const bits = (t[258] || [8])[0], spp = (t[277] || [1])[0], fmt = (t[339] || [1])[0];
  const comp = (t[259] || [1])[0], pred = (t[317] || [1])[0], planar = (t[284] || [1])[0];
  if (!TIFF_COMP.includes(comp)) throw new Error(`TIFF-Kompression ${comp} wird nicht unterstützt`);
  await mitDeflate(comp);
  const bps = bits / 8;
  const pixBytes = planar === 1 ? bps * spp : bps;
  const tiled = !!t[322];
  const bw = tiled ? t[322][0] : W, bh = tiled ? t[323][0] : (t[278] ? Math.min(t[278][0], H) : H);
  const offs = tiled ? t[324] : t[273], cnts = tiled ? t[325] : t[279];
  const across = Math.ceil(W / bw), down = Math.ceil(H / bh);
  const data = new Float32Array(W * H).fill(NaN);
  const nodataStr = t[42113];
  const nodata = nodataStr != null && nodataStr !== '' ? parseFloat(nodataStr) : opts.nodata ?? null;
  const read = (bdv, o) => {
    if (fmt === 3) return bps === 4 ? bdv.getFloat32(o, le) : bdv.getFloat64(o, le);
    if (fmt === 2) return bps === 1 ? bdv.getInt8(o) : bps === 2 ? bdv.getInt16(o, le) : bdv.getInt32(o, le);
    return bps === 1 ? bdv.getUint8(o) : bps === 2 ? bdv.getUint16(o, le) : bdv.getUint32(o, le);
  };
  const nBlocks = across * down; // nur Kanal 1 (bei planar 2 sind das die ersten Blöcke)
  for (let bi = 0; bi < nBlocks; bi++) {
    const off = offs[bi], cnt = cnts[bi];
    if (!cnt) continue;
    const bx = (bi % across) * bw, by = Math.floor(bi / across) * bh;
    const rows = tiled ? bh : Math.min(bh, H - by);
    const buf = decodeBlock(u8.subarray(off, off + cnt), { comp, pred, bw, rows, pixBytes, le, fmt });
    const bdv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    for (let y = 0; y < rows; y++) {
      const gy = by + y;
      if (gy >= H) break;
      for (let x = 0; x < bw; x++) {
        const gx = bx + x;
        if (gx >= W) continue;
        let v = read(bdv, (y * bw + x) * pixBytes);
        if ((nodata != null && v === nodata) || !Number.isFinite(v) || v < -1000 || v > 1e5) v = NaN;
        data[gy * W + gx] = v;
      }
    }
  }
  return { width: W, height: H, data, nodata, ...georef(t, opts) };
}

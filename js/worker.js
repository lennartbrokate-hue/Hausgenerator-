// worker.js – rechnet im Hintergrund, damit die Oberfläche flüssig bleibt.
// Nachrichten: build (Vorschau und Richtwerte), export3mf, exportStl, report.
import { ManifoldModule, FONT_URLS } from './vendor.js';
import { initGeo, freeAll } from './lib/geo.js';
import { registerFont } from './lib/text.js';
import { modell, vorschau } from './modell.js';
import { richtwerte, pruefen, projektdatei, stlZip, bericht, zusammenbau, einsatzliste, dateiname } from './export.js';
import { standardCharge } from './params.js';

let M = null, bereit = null;
const post = (msg, transfer) => self.postMessage(msg, transfer || []);
function start() {
  bereit ||= (async () => {
    await initGeo(ManifoldModule, null);
    await Promise.all(Object.entries(FONT_URLS).map(async ([id, f]) => { const r = await fetch(f.url); if (!r.ok) throw new Error('Schrift nicht geladen: ' + f.label); registerFont(id, f.label, await r.arrayBuffer()); }));
  })();
  return bereit;
}

self.onmessage = async (ev) => {
  const m = ev.data;
  try {
    await start();
    if (m.type === 'build') {
      const t0 = performance.now(); M = modell(m.params); const V = vorschau(M), t1 = performance.now(), tr = [];
      const teile = M.teile.map((t) => {
        const o = { id: t.id, gruppe: t.gruppe, name: t.name, farbe: t.farbe, dunkel: t.dunkel, lage: t.lage, positions: t.positions.slice(), indices: t.indices.slice() }; tr.push(o.positions.buffer, o.indices.buffer);
        const K = V.koerper[t.id]; if (K) { Object.assign(o, K); tr.push(K.positionsHaus.buffer, K.rest.buffer, ...K.waende.flatMap((w) => [w.positions.buffer, w.uv.buffer]), ...(K.bilder || []).map((b) => b.data.buffer)); }
        if (V.fronten[t.id]) { o.bild = V.fronten[t.id].bild; o.uv = V.fronten[t.id].uv; tr.push(o.bild.data.buffer, o.uv.buffer); }
        return o;
      });
      const H = M.teile.find((t) => t.id === 'haus').kasten, rw = richtwerte(M), probleme = pruefen(M), bau = zusammenbau(M), einsaetze = einsatzliste(M); freeAll();
      post({ type: 'built', id: m.id, ms: t1 - t0, teile, platten: M.platten, filamente: M.filamente, hinweise: M.hinweise, probleme, rw, zusammenbau: bau, datei: dateiname(M), mass: [H[3] - H[0], H[4] - H[1], V.oben - V.unten], lampen: V.lampen, kerzen: V.kerzen, kerzeZ: V.kerzeZ, platte: V.platte, umriss: V.umriss, oben: V.oben, unten: V.unten, massstab: 1000 / M.P.k, groesse: M.P.groesse, lichtHoehe: M.P.lichtHoehe, modell: !!M.mo, einsaetze, dunkel: M.P.neben.filter((B) => B.dunkel).map((B) => B.name) }, tr); M = null;
    } else {
      // Für die Dateien noch einmal bauen: mit Chargennummer, vereinfachten und genau geprüften Netzen
      const p = { ...m.params, charge: m.params.charge || standardCharge() }, X = modell(p, { fein: true }), probleme = pruefen(X, true); freeAll();
      if (m.type === 'export3mf') { const r = projektdatei(X, m.thumbs || null); post({ type: 'file', id: m.id, bytes: r.bytes, probleme }, [r.bytes.buffer]); } else if (m.type === 'exportStl') { const bytes = stlZip(X); post({ type: 'file', id: m.id, bytes, probleme }, [bytes.buffer]); } else if (m.type === 'report') post({ type: 'file', id: m.id, text: bericht(X, probleme, richtwerte(X)), probleme });
    }
  } catch (e) { freeAll(); post({ type: 'error', id: m.id, message: (e && e.message) || String(e), stack: e && e.stack }); }
};

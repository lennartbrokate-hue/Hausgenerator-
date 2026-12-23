// Gemeinsamer Start der Node-Tests: Geometriekern und Schriften laden.
import fs from 'node:fs';
import { ManifoldModule } from '../js/vendor.js';
import { initGeo } from '../js/lib/geo.js';
import { registerFont } from '../js/lib/text.js';
const NM = process.env.NODE_MODULES || new URL('../node_modules', import.meta.url).pathname;
await initGeo(ManifoldModule, null);
for (const [id, g] of [['fira-xb', 800], ['fira-b', 700]]) {
  const b = fs.readFileSync(`${NM}/@fontsource/fira-sans/files/fira-sans-latin-${g}-normal.woff`);
  registerFont(id, id, b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
}

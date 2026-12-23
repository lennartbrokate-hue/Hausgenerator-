// Dachfenster: Sitzt jedes ohne Durchdringung im Dach, halten Haken und Zunge es fest und ist der Weg fürs Licht frei?
// Alle Dachformen und Neigungen, mit Ziegeln und Reet, mit und ohne Schnee. Aufruf: node --import ./test/register.mjs test/klick_test.mjs
import './laden.mjs';
import { ausVorlage } from '../js/params.js';
import { baue } from '../js/haus/bau.js';
import { inter3, vol3, kasten3, prisma, kreis2, freeAll, union3 } from '../js/lib/geo.js';
const formen = [['sattel', 15], ['sattel', 28], ['sattel', 42], ['sattel', 58], ['walm', 22], ['walm', 45], ['krueppel', 48], ['mansard', 68], ['zelt', 28], ['pult', 12], ['pult', 28], ['flach', 0]]; let mist = 0, zahl = 0;
for (const [form, neigung] of formen) for (const deckung of ['pfannen', 'reet']) for (const schnee of [false, true]) {
  const p = ausVorlage('efh', { gauben: [], dach: { form, neigung, ueber: 0.4, deckung }, winter: { schnee }, dachfenster: [{ seite: 'v', x: 0.3, y: 0.3 }, { seite: 'h', x: 0.6, y: 0.7 }, { seite: 'r', x: 0.5, y: 0.4 }] }), R = baue(p), D = R.teile.find((t) => t.id === 'dach'), S = R.teile.find((t) => t.id === 'dach-schnee'), W = (S ? union3([D.m, S.m]) : D.m).transform(D.lage), da = R.teile.filter((x) => x.id.startsWith('fenster'));
  if (da.length < 2) { mist++; console.log(`${form} ${neigung}°: nur ${da.length} Dachfenster`); }
  for (const t of da) {
    const L = t.lage, n = [-L[8], -L[9], -L[10]], F = t.m.transform(L), raus = (d) => vol3(inter3(F.translate(n.map((v) => v * d)), W)), c = kasten3(t.m), licht = vol3(inter3(prisma(kreis2(1.5, 0, (c[1] + c[4]) / 2 + 0.6, 24), 5.2, 14).transform(L), W)); zahl++;
    if (Math.abs(raus(0)) > 0.02 || raus(0.6) < 0.5 || licht > 1) { mist++; console.log(`${form} ${neigung}° ${deckung}${schnee ? ' mit Schnee' : ''}, ${t.id}: Sitz ${raus(0).toFixed(2)}, Halt ${raus(0.6).toFixed(2)}, im Lichtweg ${licht.toFixed(1)} mm³`); }
  }
  freeAll();
}
console.log(mist ? `${mist} Punkte offen` : `${zahl} Dachfenster sitzen, halten und lassen Licht durch`); process.exitCode = mist ? 1 : 0;

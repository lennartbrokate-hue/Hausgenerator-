// app.js – Oberfläche: Baukasten, Fassadenansicht zum Verschieben der Fenster, Vorschau mit Licht, Downloads.
// Gerechnet wird in worker.js, die Fassadenzeichnung kommt direkt aus dem Bauplan.
import { Buehne } from './preview.js';
import { fassadenbild } from './fassadenbild.js';
import { lageplanbild } from './lageplanbild.js';
import { bauplan, nebenbau, wandhoehe, GEGENUEBER } from './haus/plan.js';
import { firstlage, dachseiten, passt, stelleAuf, wandBei } from './haus/echtplan.js';
import { eckig } from './haus/lage.js';
import { gelaende } from './haus/hang.js';
import { dachauswahl, andereDachform, andereDachwerte, andereHoehen, zuTief } from './haus/dachwahl.js';
import { fensterart } from './haus/fenstermasse.js';
import { dachbild } from './dachbild.js';
import { Adresssuche } from './adresse/suche.js';
import { mitHaustuer } from './adresse/hausform.js';
import {
  VERSION, PALETTE, HAUSFARBE, KLAR, MODI, MASSSTAEBE, SEITEN, DACHFORMEN, NEIGUNG, NEIGUNG_ECHT, DECKUNGEN, FASSADEN, FENSTERARTEN, OEFFNUNGEN, GAUBEN, ANBAUTEN, ANBAUDACH, ANBAUNEIGUNG, BAEUME, SCHICHTEN, VORLAGEN, NEBEN, NEBENMASSE, VORDACH, GRENZE, AUTOS,
  MAX_GAUBEN, MAX_ANBAUTEN, MAX_BALKONE, MAX_OEFFNUNGEN, MAX_NEBEN, MAX_DACHFENSTER, farbeVon, anzeige, ausVorlage, andereFassung, normalize, normNeben, normOeffnung, fmt, hangText, massstabText, safeName, standardCharge, wandfarben, modellfarbe,
} from './params.js';

const $ = (id) => document.getElementById(id);
const KEY = 'hausgenerator.projekt';
const S = { p: null, erg: null, sicht: 'haus', licht: false, offen: false, seite: 'v', wahl: null, nb: null, farbe: null, worker: null, lauf: 0, uhr: null, alt: [], gruppe: null, buehne: null, bereit: false, plan: null, frist: 0, fehler: false, teil: null, teile: [] };
const klein = () => window.matchMedia('(max-width: 900px)').matches;
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const GEBAEUDE = /^(haus|dach|gauben|dachfenster|schornstein|fassade|seiten|anbauten|balkone|vordach)(\.|$)/;
/** Entsteht gerade ein Modell für die Modellbahn (sonst ein Lichthaus)? */
const modellbau = () => S.p.modus === 'modell';
/** Das Gebäude, das die Schritte 2 bis 5 ändern: dein Haus (S.nb = null) oder eines daneben. Beide haben dieselben Angaben. */
const bau = () => (S.nb == null ? S.p : S.p.neben[S.nb]);
/** Sein Bauplan. */
const plan = () => (S.nb == null ? S.plan : S.plan.nebenBau[S.nb]);
/** Der gewählte Dachteil eines Hauses aus der Adresssuche (Schlüssel S.teil, siehe haus/dachwahl.js). */
const dachteil = () => S.teile.find((k) => k.key === S.teil);
/** Dach eines Hauses aus der Adresssuche ändern; fn bekommt das Haus und liefert das neue oder null. */
const dachAendern = (fn) => { const q = bau(), h = fn(q.haus); if (h) q.haus = h; else melde('Das geht auf diesem Grundriss nicht. Das Dach bleibt, wie es war.', true); };
const lies = (o, k) => k.split('.').reduce((q, x) => (q == null ? undefined : q[x]), o);
const hole = (k) => { if (k.startsWith('teil.')) return (dachteil() || {})[k.slice(5)]; const v = lies(GEBAEUDE.test(k) ? bau() : S.p, k); return v === undefined && k.startsWith('fassade.') ? lies(S.p, k) : v; }; // ohne eigene Fassade gilt die vom Haupthaus
/** Bei Häusern aus der Adresssuche gehen Wände und Dach mit, wenn sich Geschosse, Geschosshöhe oder Sockel ändern. */
const HOEHE = /^haus\.(g|gh|sh)$/, hoehen = (w) => { const kl = S.nb != null && bau().art !== 'haus', G = { g: [1, 4], gh: kl ? [1.9, 6] : [2.3, 4], sh: [0, 1.5] }; dachAendern((H) => andereHoehen(H, Object.fromEntries(Object.entries(w).map(([k, v]) => [k, Math.round(Math.min(G[k][1], Math.max(G[k][0], v)) * 100) / 100])))); };
const setze = (k, v) => { if (k.startsWith('teil.')) { dachAendern((H) => andereDachwerte(H, S.teil, { [k.slice(5)]: v })); return; } if (HOEHE.test(k) && bau().haus.echt) { hoehen({ [k.slice(5)]: v }); return; } const t = k.split('.'), l = t.pop(); t.reduce((o, x) => o[x], GEBAEUDE.test(k) ? bau() : S.p)[l] = v; };
const nebenName = (i) => { const L = S.p.neben, a = L[i].art, n = L.slice(0, i + 1).filter((q) => q.art === a).length + (a === 'haus' ? 1 : 0); return n > 1 ? `${NEBEN[a]} ${n}` : NEBEN[a]; };
const hm = (s) => { const m = Math.round(s / 60); return m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min` : `${m} min`; };
const WEG = '<svg viewBox="0 0 24 24"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/></svg>';

// ---------------------------------------------------------------------------
// Laden, Speichern, Zurücknehmen
// ---------------------------------------------------------------------------
const kurz = () => JSON.stringify(S.p);
function sichern() { try { localStorage.setItem(KEY, JSON.stringify({ p: S.p })); } catch (e) { /* privates Fenster */ } }
const zuLink = (o) => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const ausLink = (s) => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))));
function laden() {
  const m = location.hash.match(/^#h=(.+)$/);
  if (m) { try { S.p = normalize(ausLink(m[1])); history.replaceState(null, '', location.pathname + location.search); return; } catch (e) { melde('Der Link ist unvollständig. Es geht mit deinem letzten Stand weiter.', true); } }
  try { const o = JSON.parse(localStorage.getItem(KEY) || 'null'); if (o && o.p) { S.p = normalize(o.p); return; } } catch (e) { /* neu anfangen */ }
  S.p = ausVorlage('efh');
}
/** Jede Änderung läuft hier durch: merken, anzeigen, neu rechnen. gruppe: Züge am selben Regler zählen als eine Änderung. */
function aendere(fn, { gruppe = null, sofort = false } = {}) {
  const vorher = kurz(), jetzt = performance.now(); fn(); S.p = normalize(S.p);
  if (kurz() !== vorher) { const g = S.gruppe; if (!(gruppe && g && g.k === gruppe && jetzt - g.t < 1500)) { S.alt.push(vorher); if (S.alt.length > 80) S.alt.shift(); } S.gruppe = gruppe ? { k: gruppe, t: jetzt } : null; }
  sichern(); zeigeAlles(); rechne(sofort ? 0 : 160);
}
function zurueck() { const v = S.alt.pop(); if (!v) return; S.gruppe = null; S.wahl = null; S.p = normalize(JSON.parse(v)); if (S.nb != null && !S.p.neben[S.nb]) S.nb = null; sichern(); zeigeAlles(); rechne(0); }
let toastUhr = null;
function melde(t, schlecht = false) { const el = $('toast'); el.textContent = t; el.classList.toggle('bad', schlecht); el.hidden = false; clearTimeout(toastUhr); toastUhr = setTimeout(() => { el.hidden = true; }, schlecht ? 6500 : 2800); }

// ---------------------------------------------------------------------------
// Bausteine der Leiste
// ---------------------------------------------------------------------------
const regler = (k, t, h, min, max, step, e = '') => { const n = step >= 1 ? 0 : step >= 0.1 ? 1 : 2, frac = !e; return `<div class="regler" data-k="${k}" data-n="${n}" ${frac ? 'data-anteil="1"' : ''}><div class="kopfz"><span>${t}${h ? `<small>${h}</small>` : ''}</span>${frac ? '' : `<label class="wert"><input type="text" inputmode="decimal" aria-label="${esc(t)}" autocomplete="off"><em>${e}</em></label>`}</div><input type="range" min="${min}" max="${max}" step="${step}" aria-label="${esc(t)}"></div>`; };
const zahl = (k, t, h, min, max) => `<div class="zahlzeile" data-z="${k}" data-min="${min}" data-max="${max}"><span>${t}${h ? `<small>${h}</small>` : ''}</span><div class="zahl"><button data-d="-1" aria-label="${esc(t)}: weniger">−</button><b></b><button data-d="1" aria-label="${esc(t)}: mehr">+</button></div></div>`;
const knoepfe = (o) => Object.entries(o).map(([v, t]) => `<button data-v="${v}" aria-pressed="false">${t}</button>`).join('');
const wahlfeld = (k, o, cls = '') => `<div class="seg ${cls}" data-wahl="${k}">${knoepfe(o)}</div>`;
const DACHBILD = {
  sattel: 'M5 31V18l9-10 9 10v13zM14 8h27l11 10M23 18h29M23 31h29V18', krueppel: 'M5 31V18l5.500-6h7L23 18v13zM10.500 12l5-5h24M17.500 12l-2-5M39.500 7 52 18H23M23 31h29V18', walm: 'M5 31V18h18v13zM5 18l13-10 5 10M18 8h20l14 10H23M23 31h29V18',
  zelt: 'M5 31V18h18v13zM5 18 28.500 6 52 18M28.500 6 23 18h29M23 31h29V18', mansard: 'M5 31V19h18v12zM5 19l3-8 12 0 3 8M8 11l11-5h16l14 5H20M49 11l3 8H23M23 31h29V19', pult: 'M5 31V20l18-9v20zM5 20h2M23 11h29v20H23M5 20l3-2', flach: 'M5 31V14h18v17zM23 14h29v17H23M5 14l5-5h47l-5 5M57 9v17l-5 5',
};
function baueLeiste() {
  for (const el of document.querySelectorAll('[data-regler]')) { const d = el.dataset; el.outerHTML = regler(d.regler, d.t, d.h, +d.min, +d.max, +d.step, d.e).replace('class="regler"', `class="regler" ${el.id ? `id="${el.id}"` : ''}`); }
  for (const el of document.querySelectorAll('[data-zahl]')) { const d = el.dataset; el.outerHTML = zahl(d.zahl, d.t, d.h, +d.min, +d.max).replace('class="zahlzeile"', `class="zahlzeile" ${el.id ? `id="${el.id}"` : ''}`); }
  $('dachform').innerHTML = Object.entries(DACHFORMEN).map(([v, t]) => `<button class="opt" data-v="${v}" aria-pressed="false"><svg viewBox="0 0 60 36" aria-hidden="true"><path d="${DACHBILD[v]}"/></svg><span>${t}</span></button>`).join(''); $('dachform').dataset.wahl = 'dach.form';
  $('massstaebe').innerHTML = MASSSTAEBE.map(([m, n]) => `<button data-v="${m}" aria-pressed="false">1:${m}<small>${n}</small></button>`).join(''); const wert = $('rMassstab').querySelector('.wert'); wert.insertAdjacentHTML('afterbegin', '<em>1 :</em>'); wert.lastElementChild.remove();
  for (const [id, o] of [['modus', MODI], ['deckung', DECKUNGEN], ['matUnten', FASSADEN], ['matOben', FASSADEN], ['fensterart', FENSTERARTEN], ['baeume', BAEUME], ['schicht', SCHICHTEN], ['vordach', VORDACH], ['grenze', GRENZE], ['auto', AUTOS]]) $(id).innerHTML = knoepfe(o);
  $('seite').innerHTML = knoepfe(SEITEN);
  $('vorlagen').innerHTML = VORLAGEN.map((v) => `<button class="opt" data-v="${v.id}"><img src="bilder/vorlagen/${v.id}.jpg" alt="" loading="lazy" width="236" height="200"><span>${v.label}</span></button>`).join('');
  $('gaubeNeu').innerHTML = Object.entries(GAUBEN).map(([v, t]) => `<button class="btn quiet small" data-v="${v}">+ ${t}</button>`).join('');
  $('anbauNeu').innerHTML = [...Object.entries(ANBAUTEN), ['balkon', 'Balkon']].map(([v, t]) => `<button class="btn quiet small" data-v="${v}">+ ${t}</button>`).join('');
  $('nebenNeu').innerHTML = Object.entries(NEBEN).map(([v, t]) => `<button class="btn quiet small" data-v="${v}">+ ${t}</button>`).join('');
  for (const i of [2, 3, 4, 5]) document.querySelector(`#st${i} > summary b`).insertAdjacentHTML('afterend', '<em class="wem" data-wem hidden></em>'); // Name des Gebäudes, wenn gerade nicht dein Haus dran ist
}

/** Werte in alle Regler, Zahlen, Haken und Felder schreiben (das gerade benutzte Feld bleibt unberührt). */
function werte(wurzel = $('inhalt')) {
  const aktiv = document.activeElement;
  for (const el of wurzel.querySelectorAll('.regler[data-k]')) { const v = hole(el.dataset.k); if (v == null) continue; const [t, r] = [el.querySelector('input[type=text]'), el.querySelector('input[type=range]')]; if (t && aktiv !== t) t.value = fmt(v, +el.dataset.n); if (+r.value !== v) r.value = v; }
  for (const el of wurzel.querySelectorAll('.zahlzeile')) { const v = hole(el.dataset.z); el.querySelector('b').textContent = v; const [m, p] = el.querySelectorAll('button'); m.disabled = v <= +el.dataset.min; p.disabled = v >= +el.dataset.max; }
  for (const el of wurzel.querySelectorAll('[data-haken]')) el.checked = !!hole(el.dataset.haken);
  for (const el of wurzel.querySelectorAll('[data-wahl]')) { const v = String(hole(el.dataset.wahl)); for (const b of el.querySelectorAll('[data-v]')) b.setAttribute('aria-pressed', b.dataset.v === v); }
  for (const el of wurzel.querySelectorAll('[data-text]')) if (aktiv !== el) el.value = hole(el.dataset.text) || '';
}

// ---------------------------------------------------------------------------
// Anzeige
// ---------------------------------------------------------------------------
const liste = (id, schl, html) => { const el = $(id); if (el.dataset.schl === schl) return; el.dataset.schl = schl; el.innerHTML = html(); };
const FACH = { dach: 'Dach', platte: 'Platte', garten: 'Garten', schnee: 'Schnee', balkon: 'Balkon', carport: 'Carport', grenze: 'Zaun', auto: 'Auto' }, MODELLFACH = { sockel: 'Sockel', rahmen: 'Rahmen', glas: 'Scheiben', tuer: 'Haustür', tor: 'Garagentor', laden: 'Läden', balken: 'Balken', dachfenster: 'Dachfenster' };
/** Lichthaus oder Modellbau: Was nur in einem der beiden gilt oder nur mit Grundplatte, ist sonst ausgeblendet (data-nur). */
function zeigeModus() {
  const p = S.p, P = S.plan, mo = modellbau(), mit = !mo || p.modell.platte, da = { licht: !mo, modell: mo, platte: mit, ohneplatte: !mit }; for (const e of document.querySelectorAll('[data-nur]')) e.hidden = !da[e.dataset.nur];
  for (const i of $('vorlagen').querySelectorAll('img')) { const s = `bilder/vorlagen/${i.closest('.opt').dataset.v}${mo ? '_modell' : ''}.jpg`; if (i.getAttribute('src') !== s) i.src = s; }
  $('st6Titel').textContent = mit ? 'Garten, Hang, Winter, Schrift' : 'Grundplatte, Hang, Schnee'; $('btnMassstab').hidden = !P.zuGross; if (!mo) return; const m = p.modell.massstab; $('rMassstab').dataset.n = m % 1 ? 1 : 0;
  $('modellMass').textContent = `Dein Haus wird ${fmt(P.L, 0)} × ${fmt(P.B, 0)} mm groß${mit ? `, die Grundplatte ${fmt(P.platte.x1 - P.platte.x0, 0)} × ${fmt(P.platte.y1 - P.platte.y0, 0)} mm` : ''}.`; if (P.zuGross) $('btnMassstab').textContent = `Maßstab 1:${P.zuGross.ab} nehmen`;
}

// ---------------------------------------------------------------------------
// Welches Gebäude ist dran?
// ---------------------------------------------------------------------------
/** Ring um das gewählte Nebengebäude, innen und außen, in der Lage des Modells. */
function markierung() { const P = S.plan, B = S.nb == null ? null : P.neben.find((q) => q.nr === S.nb); return B ? [3.2, 5.8].map((d) => eckig(B.kasten, B.T, d).map(([x, y]) => [x, y, gelaende(P, x, y) + 1.1])) : null; }
function zeigeBauwahl() {
  const L = S.p.neben, name = S.nb == null ? '' : nebenName(S.nb); $('bauwahl').hidden = !L.length; document.body.classList.toggle('mehrere', L.length > 0);
  liste('bauChips', L.map((_, i) => nebenName(i)).join('|'), () => ['Dein Haus', ...L.map((_, i) => nebenName(i))].map((t, i) => `<button type="button" data-bau="${i - 1}" aria-pressed="false">${t}</button>`).join(''));
  for (const b of $('bauChips').children) b.setAttribute('aria-pressed', +b.dataset.bau === (S.nb ?? -1)); for (const e of document.querySelectorAll('[data-wem]')) { e.textContent = name; e.hidden = !name; } $('typWem').textContent = `für ${name}`; $('typWem').hidden = S.nb == null || bau().art !== 'haus';
  if (S.gezeigt !== S.nb) { S.gezeigt = S.nb; const c = $('bauChips'), b = c.querySelector('[aria-pressed="true"]'); if (b) c.scrollTo({ left: b.offsetLeft - (c.clientWidth - b.offsetWidth) / 2, behavior: 'smooth' }); } // auf dem Handy rollt der gewählte Name ins Bild
  if (S.buehne) S.buehne.markiere(markierung());
}
/** Ein anderes Gebäude in die Leiste holen: i = Nummer in neben, null = dein Haus. */
function waehleBau(i, sagen = false) {
  if (i != null && !S.p.neben[i]) i = null; const neu = S.nb !== i; S.nb = i; S.wahl = null; S.teil = null; S.gruppe = null; zeigeAlles(); if (neu && S.erg) S.buehne.blinke(i == null ? 0 : i + 1);
  if (sagen && neu) melde(i == null ? 'Du bearbeitest jetzt dein Haus.' : `Du bearbeitest jetzt: ${nebenName(i)}`);
}

function zeigeAlles() {
  const p = S.p; S.plan = bauplan(p); if (S.nb != null && !p.neben[S.nb]) S.nb = null; const q = bau(), P = plan(), H = q.haus, D = q.dach, nb = S.nb != null, kl = nb && q.art !== 'haus', cp = nb && q.art === 'carport', mo = modellbau(); zeigeBauwahl(); zeigeModus();
  // Maße
  const echt = !!P.echt, spanne = (k, min, max) => { const r = document.querySelector(`[data-k="${k}"] input[type=range]`); r.min = min; r.max = max; };
  liste('bauArt', nb ? `${S.nb}` : '', () => (nb ? `<p class="sublabel">Was ist es?</p>${wahlfeld(`neben.${S.nb}.art`, NEBEN)}` : '')); $('bauArt').hidden = !nb;
  const druckbar = (mm) => Math.ceil((mm / S.plan.k) * 20 - 1e-6) / 20; // kleinstes Maß, das der Drucker in diesem Maßstab noch schafft
  for (const k of ['l', 'b']) spanne(`haus.${k}`, nb ? Math.max(1.8, kl ? druckbar(15) : 0) : echt ? 3 : 4, echt ? 45 : kl ? (k === 'l' ? 9 : 12) : 24); spanne('haus.gh', kl ? Math.max(1.9, druckbar(13)) : 2.3, kl ? Math.max(4, Math.ceil(H.gh)) : 4); $('rKs').hidden = echt || kl; $('zG').hidden = $('rSh').hidden = kl;
  const gh = $('rGh').querySelector('.kopfz > span'); gh.innerHTML = kl ? 'Höhe der Wände' : 'Geschosshöhe<small>von Fußboden zu Fußboden</small>';
  // Dach
  $('st3').hidden = $('st4').hidden = cp; if (cp) { $('hoeheHinweis').textContent = 'Ein Carport hat ein flaches Dach auf vier Pfosten. Dach und Fassade gibt es bei ihm nicht.'; if (S.sicht === 'fassade') setTimeout(() => sicht('haus'), 0); }
  else {
  const zwei = !!q.fassung && (echt || !!q.fassung.haus.echt), flaechen = echt ? H.echt.F.length : 0, flachDach = echt ? !dachseiten(P, 0.03).length : D.form === 'flach'; $('fassung').hidden = !echt && !zwei; $('fassungWahl').hidden = !zwei; for (const b of $('fassungWahl').children) b.setAttribute('aria-pressed', (b.dataset.v === 'echt') === echt);
  const DT = zeigeDachwahl(q, echt), quelle = echt && (H.basis || H.echt).laser ? 'Der Grundriss kommt aus amtlichen Daten, das Dach ist per Laser nachgemessen.' : 'Grundriss und Dach kommen aus amtlichen Daten.';
  if (echt || zwei) $('fassungHinweis').innerHTML = echt ? `${quelle} Stimmt eine Dachform nicht, tippe hier die richtige an.${!zwei && nb ? ' <button type="button" class="link" id="kasten">Vereinfachen</button>' : ''}` : 'Rechteckiges Haus aus dem Baukasten. Hier lassen sich auch Länge, Tiefe und Geschosse frei ändern.';
  $('dachform').hidden = echt;
  const sp = NEIGUNG[D.form], rn = $('rNeigung'); rn.hidden = echt || D.form === 'flach'; const r = rn.querySelector('input[type=range]'); r.min = sp[0]; r.max = sp[1];
  liste('dachrichtung', echt ? 'echt' : D.form, () => (echt ? '' : D.form === 'sattel' || D.form === 'krueppel' ? `<p class="sublabel">Giebel</p>${wahlfeld('dach.dreh', { 0: 'an den Seiten', 1: 'vorn und hinten' })}` : D.form === 'pult' ? `<p class="sublabel">Dach fällt ab nach</p>${wahlfeld('dach.dreh', { 0: 'vorn', 1: 'rechts', 2: 'hinten', 3: 'links' })}` : ''));
  $('deckung').hidden = $('deckung').previousElementSibling.hidden = flachDach; $('kaminOrt').hidden = !q.schornstein.an;
  const gaubenGehen = !kl && (echt ? dachseiten(P, 0.42).length > 0 : D.form !== 'flach' && D.form !== 'pult'); for (const e of [$('gauben'), $('gaubeNeu'), $('gauben').previousElementSibling]) e.hidden = !gaubenGehen; $('gaubeNeu').hidden = !gaubenGehen || q.gauben.length >= MAX_GAUBEN; for (const b of $('gaubeNeu').children) b.hidden = echt && b.dataset.v === 'zwerch';
  const seiten = echt ? SEITEN : D.form === 'sattel' || D.form === 'krueppel' ? (D.dreh % 2 ? { l: 'Links', r: 'Rechts' } : { v: 'Vorn', h: 'Hinten' }) : SEITEN;
  liste('gauben', q.gauben.map((g) => g.art).join() + Object.keys(seiten).join(''), () => q.gauben.map((g, i) => `<div class="karte" data-liste="gauben" data-i="${i}"><div class="titel"><b>${GAUBEN[g.art]}</b><button class="weg" aria-label="Gaube entfernen">${WEG}</button></div>${wahlfeld(`gauben.${i}.seite`, seiten)}${regler(`gauben.${i}.x`, 'Lage links – rechts', '', 0.05, 0.95, 0.01)}${regler(`gauben.${i}.b`, 'Breite', '', 1, 6, 0.1, 'm')}<p class="hint fehlt" data-fehlt hidden></p></div>`).join(''));
  // Dachfenster: auf Dächern mit Giebeln nur auf den Dachflächen, auf Flach- und Pultdach ohne Seite
  const ohneSeite = echt ? flachDach : D.form === 'flach' || D.form === 'pult'; $('dachfensterNeu').hidden = q.dachfenster.length >= MAX_DACHFENSTER; $('fensterTeil').hidden = kl;
  liste('dachfenster', `${q.dachfenster.length}|${ohneSeite}|${Object.keys(seiten).join('')}`, () => q.dachfenster.map((f, i) => `<div class="karte" data-liste="dachfenster" data-i="${i}"><div class="titel"><b>Dachfenster${q.dachfenster.length > 1 ? ` ${i + 1}` : ''}</b><button class="weg" aria-label="Dachfenster entfernen">${WEG}</button></div>${ohneSeite ? '' : wahlfeld(`dachfenster.${i}.seite`, seiten)}${regler(`dachfenster.${i}.x`, 'Lage links – rechts', '', 0.03, 0.97, 0.01)}${regler(`dachfenster.${i}.y`, ohneSeite ? 'Lage vorn – hinten' : 'Lage unten – oben', '', 0, 1, 0.01)}${regler(`dachfenster.${i}.b`, 'Breite', '', 0.5, 2.4, 0.05, 'm')}${regler(`dachfenster.${i}.h`, ohneSeite ? 'Tiefe' : 'Höhe', ohneSeite ? '' : 'die Schräge hinauf', 0.7, 2.4, 0.05, 'm')}<p class="hint fehlt" data-fehlt hidden></p></div>`).join(''));
  const ob = P.zT / P.k + (P.dach.typ === 'platte' ? P.dach.hoch : P.dach.hf) / P.k; $('hoeheHinweis').textContent = echt ? `Höchster Punkt ${fmt(ob)} m über dem Rasen. ${zuTief(H) ? 'Tiefer geht es nicht, ein Teil des Dachs reicht schon fast bis zum Boden.' : H.ur ? 'Wände und Dach sind höher oder niedriger als in den amtlichen Daten.' : `Die Höhe kommt aus den amtlichen Daten. Änderst du ${kl ? 'die Höhe der Wände' : 'Geschosse, Geschosshöhe oder Sockel'}, geht das Dach mit.`}` : `Traufe ${fmt(P.zT / P.k)} m, höchster Punkt ${fmt(ob)} m über dem Rasen.`;
  // An der Traufe steht ein Nachbarhaus: kein Überstand, der Regler hätte keine Wirkung
  const ohneRand = !echt && !!P.dach && D.ueber > 0 && P.dach.o === 0; $('rUeber').hidden = ohneRand; $('ueberHinweis').hidden = !ohneRand;
  // Fassade
  const eigen = !nb || !!q.fassade, F = q.fassade || p.fassade; $('wieHaus').hidden = !nb; $('fassadeWieHaus').checked = !eigen; $('fassadeEigen').hidden = !eigen;
  const ohneOben = H.g === 1 && P.waende.filter((w) => w.haupt).every((w) => w.oben.every((q) => q[1] < 1)); for (const e of [$('matOben'), $('matObenT')]) e.hidden = ohneOben; $('hakenLaeden').hidden = F.unten === 'fachwerk' && (ohneOben || F.oben === 'fachwerk'); $('matUntenT').textContent = ohneOben ? 'Wände' : 'Erdgeschoss'; $('matObenT').textContent = H.g > 1 ? 'Obergeschoss und Giebel' : 'Giebel';
  zeigeSeite();
  const sum = { 3: echt ? (DT && (DT[0].neu || DT[0].guete > 0.7) ? `${DACHFORMEN[DT[0].form]}${DT.length > 1 ? `, ${DT.length} Teile` : ''}` : `${flaechen === 1 ? 'eine Fläche' : `${flaechen} Flächen`} wie in echt`) : `${DACHFORMEN[D.form]}${D.form === 'flach' ? '' : ` ${D.neigung}°`}`, 4: nb && !q.fassade ? 'wie dein Haus' : ohneOben || F.unten === F.oben ? FASSADEN[F.unten] : `${FASSADEN[F.unten]}, ${FASSADEN[F.oben]}` }; for (const [i, t] of Object.entries(sum)) document.querySelector(`[data-sum="${i}"]`).textContent = t;
  }
  // Anbauten und Balkone
  $('amHaus').hidden = kl;
  const etage = Object.fromEntries(Array.from({ length: H.g }, (_, i) => [i, i ? `${i}. Stock` : 'Erdgeschoss']));
  liste('anbauten', `${q.anbauten.map((a) => a.art + a.dach).join()}|${H.g}`, () => q.anbauten.map((a, i) => `<div class="karte" data-liste="anbauten" data-i="${i}"><div class="titel"><b>${ANBAUTEN[a.art]}</b><button class="weg" aria-label="${ANBAUTEN[a.art]} entfernen">${WEG}</button></div>${wahlfeld(`anbauten.${i}.seite`, SEITEN)}${a.art === 'erker' && H.g > 1 ? wahlfeld(`anbauten.${i}.g`, etage) : ''}${regler(`anbauten.${i}.x`, 'Lage an der Wand', '', 0, 1, 0.01)}${regler(`anbauten.${i}.b`, 'Breite', 'entlang der Hauswand', 2, a.art === 'erker' ? 6 : 14, 0.1, 'm')}${a.art === 'erker' ? regler(`anbauten.${i}.t`, 'Tiefe', 'vom Haus weg', 0.7, 2.2, 0.05, 'm') : regler(`anbauten.${i}.t`, 'Tiefe', 'vom Haus weg', 1.8, 10, 0.1, 'm')}${a.art === 'quer' ? '' : regler(`anbauten.${i}.h`, 'Höhe der Wände', '', 2.2, a.art === 'erker' ? 4 : 8, 0.1, 'm')}${a.art === 'carport' || a.art === 'quer' ? '' : `<p class="sublabel">Dachform</p>${wahlfeld(`anbauten.${i}.dach`, ANBAUDACH, 'umbruch drei')}${a.dach === 'flach' ? '' : regler(`anbauten.${i}.neig`, 'Dachneigung', '', ANBAUNEIGUNG[a.dach][0], ANBAUNEIGUNG[a.dach][1], 1, '°')}<p class="hint" data-dachhinweis hidden></p>`}<p class="hint fehlt" data-fehlt hidden></p></div>`).join(''));
  for (const h of $('anbauten').querySelectorAll('[data-dachhinweis]')) { // Unter der Dachkante des Hauses ist nicht immer Platz für das gewünschte Dach (siehe anbautenPlan)
    const i = +h.parentElement.dataset.i, a = q.anbauten[i], A = P.anbauten.find((x) => x.i === i), anders = !!A && A.form !== a.dach, flacher = !!A && !anders && a.dach !== 'flach' && A.neig < a.neig - 0.5; h.hidden = !anders && !flacher;
    h.textContent = anders ? `${DACHFORMEN[a.dach]} passt hier nicht unter die Dachkante deines Hauses. Gebaut wird: ${DACHFORMEN[A.form]}${A.form === 'flach' ? '' : `, ${A.neig}°`}.` : flacher ? `Gebaut mit ${A.neig}°, damit das Dach unter die Dachkante deines Hauses passt.` : '';
  }
  const geschoss = (g) => (g >= H.g ? 'Dach' : `${g}. Stock`), stock = Object.fromEntries(Array.from({ length: H.g }, (_, i) => [i + 1, geschoss(i + 1)]));
  liste('balkone', q.balkone.length + '|' + H.g, () => q.balkone.map((b, i) => `<div class="karte" data-liste="balkone" data-i="${i}"><div class="titel"><b>Balkon</b><button class="weg" aria-label="Balkon entfernen">${WEG}</button></div>${wahlfeld(`balkone.${i}.seite`, SEITEN)}${H.g > 0 ? wahlfeld(`balkone.${i}.g`, stock) : ''}${regler(`balkone.${i}.x`, 'Lage links – rechts', '', 0.05, 0.95, 0.01)}${regler(`balkone.${i}.b`, 'Breite', '', 1.4, 8, 0.1, 'm')}${regler(`balkone.${i}.t`, 'Tiefe', '', 0.8, 2.4, 0.1, 'm')}<p class="hint fehlt" data-fehlt hidden></p></div>`).join(''));
  for (const b of $('anbauNeu').children) b.hidden = echt && b.dataset.v === 'quer' ? true : b.dataset.v === 'balkon' ? q.balkone.length >= MAX_BALKONE : q.anbauten.length >= MAX_ANBAUTEN;
  // Freistehende Gebäude
  liste('neben', `${!!p.haus.echt}|${p.neben.map((n) => `${n.art}${n.an}${!!n.haus.echt}`).join()}`, () => p.neben.map((n, i) => `<div class="karte" data-liste="neben" data-i="${i}"><div class="titel"><b>${nebenName(i)}</b><button type="button" class="btn quiet small" data-bau="${i}" aria-pressed="false">Bearbeiten</button><button class="weg" aria-label="${nebenName(i)} entfernen">${WEG}</button></div>${n.art === 'haus' && !p.haus.echt && !n.haus.echt ? wahlfeld(`neben.${i}.an`, { '': 'Frei', l: 'Links dran', r: 'Rechts dran', ...(n.an === 'h' ? { h: 'Hinten dran' } : n.an === 'v' ? { v: 'Vorn dran' } : {}) }) : ''}${n.an ? '' : regler(`neben.${i}.w`, 'Drehung', '', -180, 180, 1, '°')}${n.art === 'carport' ? '' : '<p class="hint">Maße, Dachform und Fenster änderst du über „Bearbeiten“.</p>'}</div>`).join(''));
  for (const [i, el] of [...$('neben').children].entries()) { const an = S.nb === i, b = el.querySelector('[data-bau]'); el.classList.toggle('an', an); b.setAttribute('aria-pressed', an); b.textContent = an ? 'Wird bearbeitet' : 'Bearbeiten'; } for (const b of $('nebenNeu').children) b.hidden = p.neben.length >= MAX_NEBEN; zeichneGrundstueck();
  // Farben
  zeigeFarben(); $('charge').placeholder = standardCharge(); if (!mo) $('massstab').textContent = `Maßstab etwa 1:${Math.round(1000 / S.plan.k / 5) * 5}. Die Grundplatte wird ${Math.round(S.plan.platte.x1 - S.plan.platte.x0)} × ${Math.round(S.plan.platte.y1 - S.plan.platte.y0)} mm groß.`;
  $('hangHinweis').textContent = S.plan.hang ? `${hangText(p.garten.hang, p.haus.l, p.haus.b)}. Auf der Talseite bekommt das Haus ein Untergeschoss mit Fenstern.` : 'Das Grundstück ist eben.';
  $('hoeheZurueck').hidden = !H.ur; zeigeGruende(q, P); werte();
  const sum = { 1: mo ? `Modellbau 1:${fmt(p.modell.massstab, p.modell.massstab % 1 ? 1 : 0)}` : 'Lichthaus', 2: `${fmt(H.l)} × ${fmt(H.b)} m${kl ? '' : `, ${H.g === 1 ? '1 Geschoss' : `${H.g} Geschosse`}`}`, 5: [...q.anbauten.map((a) => ANBAUTEN[a.art]), ...q.balkone.map(() => 'Balkon'), ...(nb ? [] : p.neben.map((n) => NEBEN[n.art]))].join(', ') || 'keine', 6: [...(mo ? [p.modell.platte ? 'mit Grundplatte' : 'ohne Grundplatte'] : []), S.plan.hang ? 'am Hang' : '', mo && !p.modell.platte ? '' : p.text.vorn || (p.text.nummer && !mo ? `Nr. ${p.text.nummer}` : '')].filter(Boolean).join(', '), 7: mo ? `Schichten ${fmt(+p.druck.schicht, 2)} mm` : `${S.plan.groesse} mm` };
  for (const [i, t] of Object.entries(sum)) document.querySelector(`[data-sum="${i}"]`).textContent = t;
  $('btnZurueck').disabled = !S.alt.length;
  if (S.sicht === 'fassade') zeichneFassade();
}

/**
 * Was eingestellt ist, aber nicht aufs Modell passt, sagt es direkt an seinem Regler: „Dafür ist das Dach zu flach“. Die Gründe
 * stehen im Bauplan. Im Ergebnis unten stehen sie noch einmal zusammen.
 */
function zeigeGruende(q, P) {
  const p = S.p, L = (P.hinweise || []).map((h) => h.text), alle = S.plan.hinweise.map((h) => h.text), such = (T, r) => T.find((t) => r.test(t)) || '', kurz = (t) => { const s = t.replace(/^[^:]{3,48}: /, ''); return s ? s[0].toUpperCase() + s.slice(1) : ''; };
  const karten = (id, name, da) => { for (const e of $(id).children) { const i = +e.dataset.i, x = q[id][i], n = name(x), f = e.querySelector('[data-fehlt]'), da1 = !x || da(x, i), t = kurz(L.find((q) => q.startsWith(`${n}:`)) || (id === 'gauben' && such(L, /^Gauben/)) || ''); f.hidden = da1 && !t; f.textContent = da1 ? t : `Fehlt im Modell. ${t || 'Dort ist kein Platz.'}`; } }, wo = (s) => SEITEN[s].toLowerCase();
  if (P.dach) {
    karten('gauben', (g) => `${GAUBEN[g.art]} ${wo(g.seite)}`, (g, i) => P.gauben.some((x) => x.i === i)); karten('dachfenster', (f) => (P.dach.typ === 'platte' ? 'Dachfenster' : `Dachfenster ${wo(f.seite)}`), (f, i) => P.dachfenster.some((x) => x.i === i));
    karten('anbauten', (a) => `${a.art === 'quer' ? 'Querbau' : ANBAUTEN[a.art]} ${wo(a.seite)}`, (a, i) => P.anbauten.concat(P.carports).some((x) => x.i === i)); karten('balkone', (b) => `Balkon ${wo(b.seite)}`, (b, i) => P.balkone.some((x) => x.i === i));
    for (const e of $('anbauten').children) { const A = P.anbauten.find((x) => x.i === +e.dataset.i), a = q.anbauten[+e.dataset.i], f = e.querySelector('[data-fehlt]'); if (A && f.hidden && A.form !== 'quer' && !A.stock && !P.hang && A.z / P.k < a.h - 0.06) { f.hidden = false; f.textContent = `Gebaut mit ${fmt(A.z / P.k)} m hohen Wänden, damit das Dach unter die Dachkante deines Hauses passt.`; } }
    const { minB, minH } = fensterart(p); for (const e of $('dachfenster').children) for (const [k, m, mm] of [['b', 0.5, minB], ['h', 0.7, minH]]) { const r = e.querySelector(`[data-k$=".${k}"] input[type=range]`); r.min = Math.min(2, Math.max(m, Math.ceil((mm / P.k) * 20 - 1e-6) / 20)); }
  }
  const gross = [S.plan, ...S.plan.neben].some((B) => B.waende.some((w) => w.oeffnungen.some((o) => !['tuer', 'tor', 'rund'].includes(o.a) && o.h > 9 && o.b > 8))), zuKlein = 'In dieser Größe sind die Fenster dafür zu klein. Mach das Haus in Schritt 7 größer.';
  const G = {
    vordach: P.dach && q.vordach !== 'kein' && !P.vordaecher.length ? kurz(such(L, /Vordach/)) || 'Neben der Haustür ist dafür kein Platz.' : '',
    terrasse: p.garten.terrasse && !S.plan.waende.some((w) => w.haupt && w.oeffnungen.some((o) => o.a === 'terrasse' && o.g <= 0)) ? 'Die Terrasse beginnt an einer Terrassentür im Erdgeschoss. Hinten ist dafür kein Platz, du kannst in Schritt 4 selbst eine setzen.' : '',
    auto: p.garten.auto !== 'kein' && !S.plan.wagen ? 'Dafür fehlt eine freie Einfahrt vor einem Garagentor oder ein Carport.' : '', groesse: alle.filter((t) => /^(Mit .* passt das Haus nur|Das Haus ist so hoch|Das Haus wird .* damit das Teelicht)/.test(t)).join(' '),
    licht: p.licht.teelicht ? such(alle, /Teelichtplatz|Für ein Teelicht/) : '', kabel: p.licht.kabel ? such(alle, /Kabelausgang/) : '', figuren: p.licht.gardinen && !gross ? zuKlein : '', weihnacht: p.winter.fenster && !gross ? zuKlein : '', zugross: S.plan.zuGross ? such(alle, /So große Teile druckt der P1S nicht/) : '',
  }; for (const e of document.querySelectorAll('[data-grund]')) { const t = G[e.dataset.grund]; e.textContent = t; e.hidden = !t; }
}

/** Schritt 3 bei einem Haus aus der Adresssuche: einen Dachteil antippen und ihm eine andere Form geben. Liefert die Dachteile. */
function zeigeDachwahl(q, echt) {
  $('dachwahl').hidden = !echt; S.teile = echt ? dachauswahl(q.haus) : []; const L = S.teile; if (!L.length) { $('dachwahl').hidden = true; return null; } if (!L.some((k) => k.key === S.teil)) S.teil = L[0].key; const k = dachteil();
  $('dachteil').hidden = L.length < 2; if (L.length > 1) {
    $('dachbild').innerHTML = dachbild(q.haus.echt, L, S.teil, anzeige(farbeVon(S.p.farben.dach).color)); liste('teilChips', L.map((x) => x.key + x.name).join('|'), () => L.map((x) => `<button type="button" data-teil="${x.key}">${x.name}</button>`).join('')); for (const b of $('teilChips').children) b.setAttribute('aria-pressed', b.dataset.teil === S.teil);
  }
  liste('teilform', k.alt, () => [['', k.alt, 'Original', DACHFORMEN[k.alt]], ...Object.entries(DACHFORMEN).map(([v, t]) => [v, v, t, ''])].map(([v, bild, t, dazu]) => `<button type="button" class="opt" data-v="${v}"><svg viewBox="0 0 60 36" aria-hidden="true"><path d="${DACHBILD[bild]}"/></svg><span>${t}${dazu ? `<small>${dazu}</small>` : ''}</span></button>`).join(''));
  for (const b of $('teilform').children) b.setAttribute('aria-pressed', b.dataset.v === (k.neu ? k.form : ''));
  liste('teilwerte', k.neu ? `${k.key}|${k.form}` : '', () => { if (!k.neu) return ''; const N = NEIGUNG_ECHT[k.form]; return `${N[1] ? regler('teil.neigung', 'Dachneigung', '', N[0], N[1], 1, '°') : ''}${k.form === 'pult' ? `<p class="sublabel">Dach fällt ab nach</p>${wahlfeld('teil.dreh', { 0: 'vorn', 1: 'rechts', 2: 'hinten', 3: 'links' })}` : k.quer || ['flach', 'zelt'].includes(k.form) ? '' : `<p class="sublabel">Der First läuft von</p>${wahlfeld('teil.dreh', { 0: 'links nach rechts', 1: 'vorn nach hinten' })}`}${regler('teil.traufe', 'Höhe der Traufe', 'Dachkante über der Wand', 1.8, Math.ceil(Math.max(5, k.traufe + 3)), 0.05, 'm')}`; });
  return L;
}

/**
 * Farbfelder, die gerade etwas bewirken: Schlüssel in den Angaben → { name, farbe (was man sieht), jetzt (was gewählt ist), extra
 * (besondere Werte mit Farbe und Name), wo (Schritt 4: wand, Schritt 7: druck) }.
 */
function farbfelder() {
  const p = S.p, mo = modellbau(), platte = !mo || p.modell.platte, B = [p, ...p.neben], plaene = [S.plan, ...S.plan.neben], dachF = farbeVon(p.farben.dach), wandF = mo ? farbeVon(wandfarben(p).oben) : HAUSFARBE, L = {};
  const extra = [['haus', wandF.color, 'Wie Wände'], ['dach', dachF.color, 'Wie Dach']], dazu = (k, name, mit = []) => { const jetzt = p.farben[k]; L[`farben.${k}`] = { name, jetzt, farbe: jetzt === 'haus' ? wandF : jetzt === 'dach' ? dachF : farbeVon(jetzt), extra: mit, wo: 'druck' }; };
  dazu('dach', FACH.dach);
  if (mo) {
    const oeffnung = (a) => plaene.some((q) => q.waende.some((w) => w.oeffnungen.some((o) => o.a === a))), fassaden = B.map((q) => q.fassade || p.fassade), F = p.modell.farben, rahmen = ['rahmen', farbeVon(F.rahmen).color, 'Wie Rahmen'];
    const da = { sockel: plaene.some((q) => q.zF && q.zF[0] > 1.3), rahmen: true, glas: true, tuer: oeffnung('tuer'), tor: oeffnung('tor'), laden: fassaden.some((f) => f.laeden), balken: fassaden.some((f) => [f.unten, f.oben].includes('fachwerk')), dachfenster: plaene.some((q) => q.dachfenster.length > 0) };
    const mit = { sockel: [['wand', farbeVon(wandfarben(p).unten).color, 'Wie Wände']], glas: [['klar', KLAR.color, 'Transparent'], ['offen', '#ffffff', 'Ohne, für Folie']], tuer: [rahmen], tor: [rahmen], dachfenster: [rahmen] };
    for (const [k, name] of Object.entries(MODELLFACH)) if (da[k]) L[`modell.farben.${k}`] = { name, jetzt: F[k], farbe: k === 'sockel' ? farbeVon(wandfarben(p).sockel) : F[k] === 'offen' ? { color: '#ffffff' } : farbeVon(modellfarbe(p, k)), extra: mit[k] || [], wo: 'druck' };
  }
  if (platte) { dazu('platte', FACH.platte); if (!p.winter.schnee) dazu('garten', FACH.garten); } if (p.winter.schnee) dazu('schnee', FACH.schnee);
  if (B.some((q) => q.balkone.length)) dazu('balkon', FACH.balkon, extra); if (p.neben.some((n) => n.art === 'carport') || B.some((q) => q.anbauten.some((a) => a.art === 'carport'))) dazu('carport', FACH.carport, extra);
  if (platte && ['zaun', 'mauer'].includes(p.garten.grenze)) dazu('grenze', GRENZE[p.garten.grenze], extra); if (platte && p.garten.auto !== 'kein') dazu('auto', FACH.auto, extra);
  if (mo && plan().dach) { // Wände: je Gebäude eigene Farben
    const F = bau().fassade || p.fassade, { modell } = p, W = wandfarben({ fassade: F, modell }), eins = $('matOben').hidden, feld = (k, name, farbe) => { L[`fassade.${k}`] = { name, jetzt: F[k] || '', farbe: farbeVon(farbe), extra: [['', farbeVon(wandfarben({ fassade: { ...F, [k]: '' }, modell })[k === 'farbe' ? 'unten' : 'oben']).color, 'Passend']], wo: 'wand' }; };
    feld('farbe', eins ? 'Wände' : $('matUntenT').textContent, W.unten); if (!eins) feld('farbeOben', bau().haus.g > 1 ? 'Oben' : 'Giebel', W.oben);
  }
  return L;
}
function zeigeFarben() {
  const F = farbfelder(), offen = F[S.farbe] || null; if (!offen) S.farbe = null;
  for (const [felder, palette, wo] of [['faecher', 'palette', 'druck'], ['wandfaecher', 'wandpalette', 'wand']]) {
    $(felder).innerHTML = Object.entries(F).filter(([, f]) => f.wo === wo).map(([k, f]) => `<button class="fach" data-k="${k.replace('farben.', '').replace(/^fassade\./, '')}" data-farbe="${k}" aria-expanded="${S.farbe === k}"><i style="--c:${f.farbe.color}"></i>${f.name}</button>`).join('');
    const Q = $(palette); Q.hidden = !offen || offen.wo !== wo; if (Q.hidden) { Q.innerHTML = ''; continue; }
    Q.innerHTML = [...offen.extra, ...PALETTE.map((c) => [c.id, c.color, c.label])].map(([id, c, l]) => `<button data-id="${id}" aria-pressed="${id === offen.jetzt}"><i style="--c:${c}"></i>${esc(l)}</button>`).join('') + `<label><i></i>Andere<input type="color" value="${offen.farbe.color.toLowerCase()}"></label>`;
    Q.querySelector('input').addEventListener('change', (e) => faerbe(e.target.value));
  }
  if (modellbau()) $('farbHinweis').textContent = `${S.p.modell.farben.glas === 'offen' ? 'Die Rahmen bleiben offen, dahinter klebst du klare Folie. ' : ''}Die Farben der Wände stellst du in Schritt 4 ein, für jedes Gebäude einzeln.`;
}
/** Dem offenen Farbfeld eine Farbe geben und es schließen. */
const faerbe = (wert) => { const k = S.farbe; S.farbe = null; aendere(() => setze(k, wert)); };

// ---------------------------------------------------------------------------
// Fenster und Türen einer Seite
// ---------------------------------------------------------------------------
/** Fenster und Türen des Gebäudes. Bei Garage und Schuppen sitzen sie nach Regel (im Bauplan), bis man etwas ändert. */
const oeffnungen = () => bau().seiten || plan().p.seiten;
function zeigeSeite() {
  const s = S.seite, q = bau(), e = oeffnungen()[s], P = plan(), nb = S.nb != null; for (const b of $('seite').children) b.setAttribute('aria-pressed', b.dataset.v === s);
  const o = S.wahl != null ? (e.auto ? P.auto(s) : e.liste)[S.wahl] : null; if (!o) S.wahl = null;
  const arten = Object.fromEntries(Object.entries(OEFFNUNGEN).map(([k, v]) => [k, v.label])), boden = o && ['tuer', 'tor', 'terrasse'].includes(o.a), echt = !!P.echt, neb = nb ? GEGENUEBER[q.an] === s : !echt && S.p.neben.some((n) => n.an === s), brand = !echt && q.haus.brand.includes(s), dicht = (neb || brand) && P.waende.some((w) => w.id === s && w.brand), schl = `${S.nb}|${!!q.seiten}|${s}|${echt}|${neb}|${brand}|${dicht}|${e.auto}|${e.tuer == null}|${S.wahl}|${o ? o.a : ''}|${e.auto ? '' : e.liste.length}`;
  liste('seitenfeld', schl, () => (neb || echt ? '' : `<label class="haken"><input type="checkbox" id="mitNachbar" ${brand ? 'checked' : ''}> Nachbarhaus Wand an Wand <small>glatte Wand ohne Fenster</small></label>`) + (neb && !dicht ? `<p class="hint">Hier steht ${nb ? 'dein Haus' : 'das Nachbarhaus aus Schritt 5'}. Fenster gibt es darüber und daneben.</p>` : '') + (dicht ? `<p class="hint">${neb ? (nb ? 'Hier steht dein Haus. ' : 'Hier steht das Nachbarhaus aus Schritt 5. ') : ''}An dieser Wand gibt es keine Fenster.</p>` : (o ? `<div class="karte"><div class="titel"><b>${arten[o.a]}</b><button class="btn quiet small" id="oKopie">Kopie</button><button class="weg" id="oWeg" aria-label="Löschen">${WEG}</button></div>
      <div class="seg umbruch" id="oArt">${knoepfe(arten)}</div><div id="oMasse"></div></div>` : '')
    + (e.auto ? `${zahl(`seiten.${s}.n`, 'Fenster je Geschoss', '', 0, 8)}<label class="haken"><input type="checkbox" id="mitTuer" ${e.tuer == null ? '' : 'checked'}> Haustür auf dieser Seite</label>${e.tuer == null ? '' : `${regler(`seiten.${s}.tuer`, 'Haustür links – rechts', '', 0.05, 0.95, 0.01)}<p class="hint fehlt" data-tuer hidden></p>`}` : `<div class="knopfreihe" id="oNeu">${Object.entries(arten).map(([k, t]) => `<button class="btn quiet small" data-v="${k}">+ ${t}</button>`).join('')}</div>${q.seiten ? '<button class="btn quiet small" id="oAuto">Wieder selbst verteilen lassen</button>' : ''}`)
    + `<p class="hint">${e.auto ? 'Tippe in der Fassade auf ein Fenster, um es zu verschieben, zu ändern oder zu löschen.' : 'Fenster in der Fassade antippen und ziehen.'}</p>`));
  const ft = $('seitenfeld').querySelector('[data-tuer]'); if (ft) { const da = P.waende.some((w) => w.haupt && w.seite === s && w.oeffnungen.some((q) => q.a === 'tuer')); ft.hidden = da; ft.textContent = da ? '' : 'Eine Haustür passt an diese Seite nicht, die Dachkante ist zu niedrig oder ein Anbau steht davor.'; }
  if (o && !dicht) {
    const M = $('oMasse'), zeile = (k, t, min, max, st) => `<div class="regler" data-o="${k}" data-n="2"><div class="kopfz"><span>${t}</span><label class="wert"><input type="text" inputmode="decimal" autocomplete="off" aria-label="${t}"><em>m</em></label></div><input type="range" min="${min}" max="${max}" step="${st}" aria-label="${t}"></div>`, m = o.a + S.wahl + s;
    if (M.dataset.m !== m) { M.dataset.m = m; M.innerHTML = zeile('b', 'Breite', 0.5, 6, 0.05) + (o.a === 'rund' ? '' : zeile('h', 'Höhe', 0.5, 3, 0.05)) + (boden ? '' : zeile('br', 'Brüstung über dem Fußboden', 0, 2.2, 0.05)); }
    for (const q of M.querySelectorAll('.regler')) { const v = o[q.dataset.o], [t, r] = [q.querySelector('input[type=text]'), q.querySelector('input[type=range]')]; if (document.activeElement !== t) t.value = fmt(v, 2); if (+r.value !== v) r.value = v; }
    for (const b of $('oArt').children) b.setAttribute('aria-pressed', b.dataset.v === o.a);
  }
}
/** Fenster je Geschoss: Verteilt sich die Zahl auf mehrere Wände, ändert nicht jeder Schritt etwas. Dann gleich zum nächsten, der etwas ändert. */
function mehrFenster(k, d, min, max) {
  const s = k.split('.')[1], bild = () => plan().waende.filter((w) => w.haupt && w.seite === s).map((w) => w.oeffnungen.map((o) => `${o.a}${o.g}${o.u.toFixed(1)}`).join()).join('|'), vorher = bild(), v0 = hole(k); let v = v0; aendere(() => { do { v += d; setze(k, v); S.p = normalize(S.p); S.plan = bauplan(S.p); } while (bild() === vorher && v + d >= min && v + d <= max); if (bild() === vorher) setze(k, v = v0); });
  if (v === v0) melde(d > 0 ? 'Mehr Fenster passen auf diese Seite nicht.' : 'Weniger geht hier nicht.', true);
}
/** Freie Stelle für eine neue Öffnung an einem Haus mit echtem Grundriss: die Wände dieser Seite der Reihe nach, von der Mitte nach außen. */
function freieStelle(a) {
  const P = plan(), { k } = P, d = OEFFNUNGEN[a]; for (let g = 0; g <= bau().haus.g; g++) for (const w of P.waende.filter((q) => q.haupt && q.seite === S.seite).sort((x, y) => x.nr - y.nr)) for (let i = 0; i < 2 * w.len; i++) { const u = w.len / 2 + (i & 1 ? 1 : -1) * Math.ceil(i / 2), v0 = P.zF[g] + Math.max(d.br * k, 1.4); if (!passt(P, w, u, d.b * k, v0, v0 + d.h * k, false) || w.oeffnungen.some((o) => Math.abs(o.u - u) < ((o.b / k + d.b) / 2 + 0.25) * k && v0 < o.v1 + 1.6 && v0 + d.h * k > o.v0 - 1.6)) continue; return lageAuf(w, u, { g }); } return null;
}
/** Angaben für eine Öffnung an der Stelle u der Wand w; die Nummer der Wand steht nur dabei, wenn eine andere davor liegt. */
function lageAuf(w, u, mehr = {}) { if (!w.echt) return { ...mehr, x: u / w.len, w: undefined }; const x = stelleAuf(plan(), w, u), q = wandBei(plan(), S.seite, x); return { ...mehr, x, w: q && q.w === w ? undefined : w.nr }; }
const gmax = () => (bau().haus.echt ? 6 : bau().haus.g); // höchstes Geschoss, in dem ein Fenster sitzen kann
/** Eine Seite von Hand bearbeiten: Aus der Automatik wird eine feste Liste. */
function handarbeit(fn, opt) { const s = S.seite; aendere(() => { const q = bau(), P = plan(); q.seiten ||= JSON.parse(JSON.stringify(P.p.seiten)); const e = q.seiten[s]; if (e.auto) q.seiten[s] = { ...e, auto: false, liste: P.auto(s).map((o) => normOeffnung(o, gmax())) }; fn(q.seiten[s].liste, q.seiten[s]); }, opt); }
function neueOeffnung(a) {
  const P = plan(), H = bau().haus, e = oeffnungen()[S.seite]; if ((e.liste || []).length >= MAX_OEFFNUNGEN) { melde('Mehr Öffnungen passen auf diese Seite nicht.', true); return; }
  // freie Stelle suchen: Erdgeschoss zuerst, von der Mitte nach außen
  const da = e.auto ? P.auto(S.seite) : e.liste, W = P.R[S.seite].len / P.k, d = OEFFNUNGEN[a]; let ort = null; if (P.echt) ort = freieStelle(a);
  else for (let g = 0; g < H.g && !ort; g++) for (let i = 0; i < 44 && !ort; i++) { const x = 0.5 + ((i & 1 ? 1 : -1) * Math.ceil(i / 2)) / 44; if (x * W < d.b / 2 + 0.35 || x * W > W - d.b / 2 - 0.35) continue; if (!da.some((o) => o.g === g && Math.abs(o.x - x) * W < (o.b + d.b) / 2 + 0.25)) ort = { g, x }; }
  if (!ort) { melde(`Für ${d.label} ist hier kein Platz mehr. Schieb erst etwas zur Seite.`, true); return; }
  handarbeit((L) => { L.push(normOeffnung({ a, ...ort, b: d.b, h: d.h, br: d.br }, gmax())); S.wahl = L.length - 1; });
}

function zeichneFassade() {
  const el = $('fassade'); if (!S.plan || el.hidden || !plan().dach) return; const B = fassadenbild(plan(), S.seite, { wahl: S.wahl, nacht: S.licht, breit: el.clientWidth, hoch: el.clientHeight, oben: klein() ? 58 : 76 }); S.bild = B; el.innerHTML = B.svg;
}
/** Ziehen in der Fassade: waagerecht frei mit Rasten an Nachbarn, senkrecht über Brüstung und Geschoss. */
function verdrahteFassade() {
  const el = $('fassade'); let z = null;
  const nr = (e) => { const g = e.target.closest('.oe'); return g ? +g.dataset.nr : null; };
  el.addEventListener('pointerdown', (e) => {
    const d = e.target.closest('.df'); if (d) { z = { id: e.pointerId, x: e.clientX, y: e.clientY, df: +d.dataset.i, g: d, los: false }; try { el.setPointerCapture(e.pointerId); } catch (x) { /* Test ohne echten Zeiger */ } e.preventDefault(); return; }
    const n = nr(e); if (n == null) { if (S.wahl != null) { S.wahl = null; zeigeSeite(); werte($('seitenfeld')); zeichneFassade(); } return; }
    const L = S.bild.waende.find((q) => q.w.oeffnungen.some((x) => x.nr === n)); if (!L) return; const { w } = L, o = w.oeffnungen.find((q) => q.nr === n); if (S.wahl !== n) { S.wahl = n; zeigeSeite(); werte($('seitenfeld')); zeichneFassade(); }
    z = { id: e.pointerId, x: e.clientX, y: e.clientY, o, L, los: false }; try { el.setPointerCapture(e.pointerId); } catch (x) { /* Test ohne echten Zeiger */ } e.preventDefault();
  });
  const ziel = (e) => {
    const { k } = S.bild, P = plan(), H = bau().haus, M = P.k, { o } = z, X = z.L.X0 + z.L.c * o.u + (e.clientX - z.x) / k, V = (o.v0 + o.v1) / 2 - (e.clientY - z.y) / k, G = P.echt ? 7 : H.g;
    // die vorderste Wand unter dem Finger, sonst bleibt es bei der bisherigen
    const N = S.bild.waende.find((q) => { const u1 = (X - q.X0) / q.c; return u1 > 3 && u1 < q.w.len - 3 && V < P.zT + wandhoehe(q.w.oben, u1) - 1 && !(q.w.zu || []).some(([a, c, y0, y1]) => u1 > a && u1 < c && V > y0 && V < y1); }) || z.L, { w } = N; let u = (X - N.X0) / N.c; const rast = [], andere = w.oeffnungen.filter((q) => q !== o);
    for (const q of [...andere.map((a) => a.u), w.len / 2]) if (Math.abs(q - u) < 5 / k + 0.6) { u = q; rast.push(['u', N.X0 + N.c * q]); break; }
    const ecke = o.a === 'tor' ? Math.min(P.eng.tor, P.eng.ecke) : P.eng.ecke; u = Math.min(Math.max(u, o.b / 2 + ecke), w.len - o.b / 2 - ecke);
    const v0 = o.v0 - (e.clientY - z.y) / k, steht = ['tuer', 'tor', 'terrasse'].includes(o.a); const boden = (i) => (H.sh + i * H.gh) * M; let g = 0; for (let i = 1; i <= G; i++) if (v0 >= boden(i) - 0.35 * H.gh * M) g = i; if (P.hang && (steht ? v0 < boden(-1) + 0.5 * H.gh * M : v0 + o.h < boden(0) - 0.4)) g = -1; // Untergeschoss auf der Talseite
    let br = steht ? 0 : Math.max(0, (v0 - boden(g)) / M); const gl = andere.find((q) => q.g === g && !['tuer', 'tor', 'terrasse'].includes(q.a) && Math.abs(q.br - br) < 0.14); if (!steht && gl) { br = gl.br; rast.push(['v', boden(g) + br * M]); } br = Math.round(br * 20) / 20;
    return { X: N.X0 + N.c * u, lage: lageAuf(w, u, { g, br }), v0: boden(g) + br * M, rast };
  };
  el.addEventListener('pointermove', (e) => {
    if (!z || e.pointerId !== z.id) return; if (!z.los && Math.hypot(e.clientX - z.x, e.clientY - z.y) < 5) return; z.los = true;
    if (z.df != null) { z.g.setAttribute('transform', `translate(${((e.clientX - z.x) / S.bild.k).toFixed(2)} ${((e.clientY - z.y) / S.bild.k).toFixed(2)})`); return; }
    const t = ziel(e), g = el.querySelector(`.oe[data-nr="${z.o.nr}"]`), H = el.querySelector('.hilfslinien'); if (!g) return; g.classList.add('zieht'); g.setAttribute('transform', `translate(${(t.X - z.L.X0 - z.L.c * z.o.u).toFixed(2)} ${(z.o.v0 - t.v0).toFixed(2)})`);
    H.innerHTML = t.rast.map(([a, q]) => (a === 'u' ? `<line x1="${q}" x2="${q}" y1="-400" y2="0"` : `<line x1="-200" x2="600" y1="${-q}" y2="${-q}"`) + ' stroke="#ec008c" stroke-width=".35" stroke-dasharray="2 1.5"/>').join('');
  });
  const ende = (e) => { if (!z || e.pointerId !== z.id) return;
    if (z.df != null) { // Dachfenster: waagerecht längs der Wand, senkrecht die Schräge hinauf
      const { df, los } = z, dx = (e.clientX - z.x) / S.bild.k, dy = (z.y - e.clientY) / S.bild.k, P = plan(), F = P.dachfenster.find((f) => f.i === df); z = null; if (!los || e.type !== 'pointerup' || !F) { zeichneFassade(); return; }
      aendere(() => Object.assign(bau().dachfenster[df], P.echt ? { x: (F.X + dx) / P.R[F.seite].len, y: (F.l0 + F.M.ho / 2 + dy / F.s) / F.lang } : { x: (F.u + dx) / P.R[F.seite].len, y: (F.basis + F.l0 + F.M.ho / 2 + dy / F.s) / F.summe })); return;
    }
    const t = z.los && e.type === 'pointerup' ? ziel(e) : null, n = z.o.nr; z = null; if (!t) { if (e.type !== 'pointerup') zeichneFassade(); return; } handarbeit((L) => { if (L[n]) Object.assign(L[n], t.lage); }); if (!plan().waende.some((w) => w.haupt && w.seite === S.seite && w.oeffnungen.some((o) => o.nr === n))) { zurueck(); melde('Dort ist kein Platz dafür. Es bleibt an der alten Stelle.', true); } };
  el.addEventListener('pointerup', ende); el.addEventListener('pointercancel', ende);
}

// ---------------------------------------------------------------------------
// Grundstück von oben: Nebengebäude verschieben
// ---------------------------------------------------------------------------
function zeichneGrundstueck() {
  const el = $('grundstueck'), da = S.p.neben.length > 0; el.hidden = !da; if (!da || S.zieht) return; const B = lageplanbild(S.plan, S.nb); S.karte = B; el.innerHTML = `${B.svg}<p class="hint">Von oben, vorn ist unten. Zieh ein Gebäude dorthin, wo es stehen soll. Antippen wählt es zum Bearbeiten aus.</p>`;
}
/** Gebäude so festhalten, wie sie im Modell stehen (auch wenn sie dafür zusammengerückt sind). */
const festhalten = () => { const P = S.plan; for (const B of P.neben) Object.assign(S.p.neben[B.nr], { x: B.T.x / P.k, y: B.T.y / P.k }); };
function verdrahteGrundstueck() {
  const el = $('grundstueck'); let z = null; const mm = (e) => { const f = S.karte.breit / el.querySelector('svg').getBoundingClientRect().width; return [(e.clientX - z.x) * f, -(e.clientY - z.y) * f]; };
  el.addEventListener('touchstart', (e) => { if (e.target.closest('.nb')) e.preventDefault(); }, { passive: false }); // auf einem Gebäude zieht der Finger, daneben rollt er die Seite
  el.addEventListener('pointerdown', (e) => { const g = e.target.closest('.nb'); if (!g) return; z = { id: e.pointerId, i: +g.dataset.i, x: e.clientX, y: e.clientY, g, los: false }; try { el.setPointerCapture(e.pointerId); } catch (x) { /* Test ohne echten Zeiger */ } e.preventDefault(); });
  el.addEventListener('pointermove', (e) => { if (!z || e.pointerId !== z.id) return; if (!z.los && Math.hypot(e.clientX - z.x, e.clientY - z.y) < 5) return; z.los = S.zieht = true; const [dx, dy] = mm(e); z.g.classList.add('zieht'); z.g.setAttribute('transform', `translate(${dx.toFixed(1)} ${(-dy).toFixed(1)})`); });
  const ende = (e) => {
    if (!z || e.pointerId !== z.id) return; const { i, los } = z, d = los ? mm(e) : null; S.zieht = false; z = null; if (!los || e.type !== 'pointerup') { waehleBau(i, true); return; } if (S.nb !== i) S.wahl = null; S.nb = i;
    aendere(() => { const n = S.p.neben[i], k = S.plan.k; festhalten(); if (n.an) { const quer = n.an === 'l' || n.an === 'r'; if (Math.abs(quer ? d[0] : d[1]) > 12) n.an = ''; } n.x += d[0] / k; n.y += d[1] / k; });
  };
  el.addEventListener('pointerup', ende); el.addEventListener('pointercancel', ende);
}
/** Aus einer Garage ein Haus machen und umgekehrt: Die Maße bleiben, was nicht zur neuen Art passt, fällt weg. */
function andereArt(i, art) {
  if (S.p.neben[i].art === art) return; S.wahl = null; aendere(() => {
    const n = S.p.neben[i], H = n.haus, klein = art !== 'haus', war = n.art !== 'haus', hoch = klein ? (war ? H.gh : H.sh + H.g * H.gh + H.ks) : H.gh;
    S.p.neben[i] = { ...n, art, haus: ((gh) => ({ ...H, gh, ...(klein ? { g: 1, sh: 0, ks: 0 } : {}), ...(H.ur ? { ur: { g: 1, gh: gh - (H.sh + H.g * H.gh - H.ur.sh - H.ur.g * H.ur.gh), sh: 0 } } : {}) }))(klein ? Math.min(hoch, 4) : Math.max(2.5, hoch)), seiten: undefined, schornstein: { ...n.schornstein, an: !klein && n.schornstein.an } };
  });
}
/** Zwischen „Wie in echt“ und „Vereinfacht“ wechseln. Häuser, die man von Hand Wand an Wand gestellt hat, haben noch keine eigene Lage und bekommen vorher die aus dem Modell. */
function wechsleFassung() { const P = S.plan; if (S.nb == null && !P.echt) for (const B of P.neben) if (B.q.an && !B.q.x && !B.q.y) Object.assign(S.p.neben[B.nr], { x: B.T.x / P.k, y: B.T.y / P.k }); S.p = andereFassung(S.p, S.nb); }
/** Einen Schritt der Leiste öffnen und hinrollen. */
function oeffne(id) { const d = $(id); if (!d.open) d.open = true; setTimeout(() => d.firstElementChild.scrollIntoView({ block: 'start', behavior: 'smooth' }), 60); }
function neuesNebengebaeude(a) {
  const p = S.p, H = p.haus, M = NEBENMASSE[a], tief = (s) => Math.max(0, ...p.anbauten.filter((q) => q.seite === s && q.art !== 'erker').map((q) => q.t)), da = (s) => p.neben.some((n) => (s === 'r' ? n.x > H.l / 2 : n.x < -H.l / 2) || n.an === s), s = !da('r') ? 'r' : !da('l') ? 'l' : 'h', ab = 2.6;
  const ort = s === 'h' ? { x: (p.neben.length % 2 ? -1 : 1) * H.l * 0.25, y: H.b / 2 + tief('h') + ab + M.b / 2 } : { x: (s === 'r' ? 1 : -1) * (H.l / 2 + tief(s) + ab + M.l / 2), y: a === 'schuppen' ? H.b / 2 - M.b / 2 : 0 };
  p.neben.push({ art: a, ...M, ...ort, w: 0, ...(a === 'haus' ? { l: H.l, b: H.b, g: H.g, gh: H.gh, sh: H.sh, ks: H.ks, dach: { ...p.dach } } : {}) }); S.nb = p.neben.length - 1; S.wahl = null;
}

// ---------------------------------------------------------------------------
// Rechnen
// ---------------------------------------------------------------------------
function neuerWorker() { S.worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }); S.worker.onerror = (e) => { $('busy').hidden = true; melde('Der Rechenprozess startet nicht: ' + (e.message || 'Browser zu alt oder keine Verbindung'), true); }; }
/** Auftrag an den Rechenprozess. Antwortet er nicht (Fehler im Programm), wird er beendet und neu gestartet. */
function sende(msg, transfer = []) {
  return new Promise((ok, nein) => {
    const id = ++S.lauf, w = S.worker; let uhr = 0; const ende = () => { clearTimeout(uhr); w.removeEventListener('message', h); };
    const h = (ev) => { const m = ev.data; if (m.id !== id) return; ende(); if (m.type === 'error') nein(new Error(m.message)); else ok(m); };
    uhr = setTimeout(() => { ende(); w.terminate(); neuerWorker(); nein(Object.assign(new Error('Die Berechnung dauert zu lange.'), { haengt: true })); }, S.frist || (S.erg && msg.type === 'build' ? 75000 : 240000)); // beim ersten Mal laden Geometriekern und Schriften mit, Dateien rechnen länger als die Vorschau
    w.addEventListener('message', h); w.postMessage({ ...msg, id }, transfer);
  });
}
/** Neu rechnen; kommt während einer Rechnung eine Änderung, läuft danach genau eine weitere. */
function rechne(warte = 160) {
  clearTimeout(S.uhr);
  S.uhr = setTimeout(async () => {
    if (S.rechnet) { S.nochmal = true; return; }
    S.rechnet = true; const spaet = setTimeout(() => { $('busyText').textContent = 'Baue das Haus …'; $('busy').hidden = false; }, 420);
    try { do { S.nochmal = false; const e = await sende({ type: 'build', params: S.p }), halten = !!S.erg; S.erg = e; S.fehler = false; zeigeErgebnis(); if (S.sicht !== 'fassade') S.buehne.zeige(S.erg, S.sicht, halten); else S.veraltet = true; } while (S.nochmal); } catch (e) { const weg = S.erg && S.alt.length > 0 && !S.fehler; S.fehler = true; if (weg) zurueck(); melde(weg ? 'Dieses Haus lässt sich so nicht berechnen. Die letzte Änderung ist zurückgenommen.' : 'Fehler beim Rechnen: ' + e.message, true); } finally { clearTimeout(spaet); $('busy').hidden = true; S.rechnet = false; }
  }, warte);
}
const titel = () => S.p.text.vorn.trim() || 'Mein Haus';

function zeigeErgebnis() {
  const e = S.erg, rw = e.rw, P = e.platte;
  const mo = e.modell, garten = `${fmt(P.x1 - P.x0, 0)} × ${fmt(P.y1 - P.y0, 0)} mm`;
  const zeilen = [...(mo ? [['Maßstab', massstabText(S.p)]] : []), ['Haus', `${fmt(e.mass[0], 0)} × ${fmt(e.mass[1], 0)} mm, ${fmt(e.mass[2], 0)} mm hoch`], ...(mo ? (S.p.modell.platte ? [['Grundplatte', garten]] : []) : [['Mit Garten', `${garten}, Maßstab etwa 1:${Math.round(e.massstab)}`]]), ...(e.lichtHoehe ? [['Licht', `${['', 'ein LED-Teelicht', 'zwei LED-Teelichter', 'drei LED-Teelichter', 'vier LED-Teelichter', 'fünf LED-Teelichter'][e.kerzen.length] || `${e.kerzen.length} LED-Teelichter`} bis Ø 40 mm, im Haus höchstens ${Math.floor(e.lichtHoehe - 1)} mm hoch${e.dunkel.length ? `. Ohne Licht: ${e.dunkel.join(', ')}` : ''}`]] : []), ['Druckplatten', rw.platten.map((q) => `${q.name} (${hm(q.zeit)}, ${q.g} g)`).join(', ')], ['Farbwechsel', mo ? rw.wechselBei.map(([n, z]) => `${z}× ${n}`).join(', ') || 'keiner' : rw.wechsel === 1 ? 'einer, bei der Grundplatte' : `${rw.wechsel}, je einer bei ${rw.wechselBei.slice(0, -1).map((q) => q[0]).join(', ')} und ${rw.wechselBei[rw.wechselBei.length - 1][0]}`], ['Zusammen', `etwa ${hm(rw.zeit)} und ${rw.g} g`]];
  $('stats').innerHTML = zeilen.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('');
  const w = [...e.hinweise.map((h) => h.text), ...e.probleme.filter((x) => !(S.plan.zuGross && /Druckbett|gesperrten Ecke|Reinigungslinie|Druckraum/.test(x))).map((x) => 'Prüfung: ' + x)]; $('warns').innerHTML = w.map((x) => `<li>${esc(x)}</li>`).join('');
  $('bau').innerHTML = e.zusammenbau.map((x) => `<li>${esc(x)}</li>`).join(''); $('dlBild').textContent = mo ? 'Bild (.png)' : 'Bild bei Licht (.png)';
  $('einsaetze').hidden = !e.einsaetze.length; $('einsatzliste').innerHTML = e.einsaetze.map((q) => `<dt>${q.zahl}× ${esc(q.name)}</dt><dd>${fmt(q.b)} × ${fmt(q.h)} mm, ${esc(q.orte)}</dd>`).join(''); $('ergebnis').hidden = false; $('btnLaden').disabled = false;
  $('fussTitel').textContent = titel(); $('fussText').textContent = `etwa ${hm(rw.zeit)}, ${rw.g} g`;
  $('legende').innerHTML = e.filamente.map((c) => `<span><i class="spule" style="--c:${c.color}"></i>${esc(c.label)}</span>`).join('');
}

function sicht(v) {
  const neu = S.sicht !== v; S.sicht = v; const f = v === 'fassade'; $('three').hidden = f; $('fassade').hidden = !f; $('legende').hidden = f; $('btnOffen').hidden = v !== 'haus'; $('btnMitte').hidden = f; nacht();
  for (const b of $('ansicht').children) b.setAttribute('aria-pressed', b.dataset.v === v); if (f) { zeichneFassade(); return; } S.buehne.groesse(); if (S.erg && (neu || S.veraltet)) { S.buehne.zeige(S.erg, v, false); S.veraltet = false; }
}
const nacht = () => { $('three').closest('.buehne').classList.toggle('nacht', S.licht && S.sicht !== 'platte'); };
function licht(an) { S.licht = an; $('btnLicht').setAttribute('aria-pressed', an); $('btnLicht').querySelector('span').textContent = an ? 'Licht aus' : 'Licht an'; if (S.sicht === 'platte') sicht('haus'); nacht(); S.buehne.schalte(an); if (S.sicht === 'fassade') zeichneFassade(); }
function offen(auf) { S.offen = auf; $('btnOffen').setAttribute('aria-pressed', auf); $('btnOffen').title = auf ? 'Dach aufsetzen' : 'Dach abnehmen'; $('btnOffen').setAttribute('aria-label', $('btnOffen').title); S.buehne.oeffne(auf); }

// ---------------------------------------------------------------------------
// Dateien
// ---------------------------------------------------------------------------
function lade(bytes, datei, typ) { const url = URL.createObjectURL(new Blob([bytes], { type: typ })), a = document.createElement('a'); a.href = url; a.download = datei; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 8000); }
async function datei(art) {
  if (!S.erg) return; const mo = modellbau(), zu = S.plan.zuGross, hell = mo && !S.licht; if (art === '3mf' && zu) { melde(`Im Maßstab 1:${fmt(S.p.modell.massstab, S.p.modell.massstab % 1 ? 1 : 0)} passt dein Haus nicht auf das Druckbett. Ab 1:${zu.ab} geht es, in Schritt 1 stellst du das um. Die STL-Teile kannst du trotzdem laden.`, true); return; }
  $('busyText').textContent = 'Datei wird geschrieben …'; $('busy').hidden = false;
  try {
    const n = S.erg.datei;
    if (art === '3mf' || art === 'png') {
      const v = S.sicht; if (v !== 'haus') sicht('haus');
      const gross = await S.buehne.bild(art === 'png' ? 1600 : 512, { licht: art === 'png' ? !hell : !mo, halten: art === 'png' }), kleinB = art === 'png' ? null : await S.buehne.bild(128, { licht: !mo }); if (v !== 'haus') sicht(v);
      if (art === 'png') { lade(gross, `${n}${hell ? '' : '_beleuchtet'}.png`, 'image/png'); return; }
      lade((await sende({ type: 'export3mf', params: S.p, thumbs: [gross, kleinB] })).bytes, n + '.3mf', 'model/3mf'); melde('Projektdatei geladen. In Bambu Studio mit „Projekt öffnen“ laden.');
    } else if (art === 'stl') lade((await sende({ type: 'exportStl', params: S.p })).bytes, n + '_STL.zip', 'application/zip');
    else lade(new TextEncoder().encode((await sende({ type: 'report', params: S.p })).text), n + '_Pruefbericht.txt', 'text/plain');
  } catch (e) { melde('Die Datei konnte nicht erstellt werden: ' + e.message, true); } finally { $('busy').hidden = true; }
}

// ---------------------------------------------------------------------------
// Verdrahtung
// ---------------------------------------------------------------------------
const alsZahl = (t) => { const v = parseFloat(String(t).replace(',', '.')); return Number.isFinite(v) ? v : null; };
function verdrahte() {
  $('ver').textContent = VERSION; const L = $('inhalt');
  const m = location.hostname.match(/^([\w-]+)\.github\.io$/), teil = location.pathname.split('/')[1]; if (m && teil) $('hilfe').href = `https://github.com/${m[1]}/${teil}#readme`; else $('hilfe').hidden = true;
  // Regler und Zahlenfelder
  const setzeRegler = (el, v) => { if (v == null) return; if (el.dataset.o) { const k = el.dataset.o; handarbeit((A) => { if (A[S.wahl]) A[S.wahl][k] = v; }, { gruppe: 'o' + S.wahl + k }); } else { const k = el.dataset.k; aendere(() => setze(k, v), { gruppe: k }); } };
  L.addEventListener('input', (e) => { const el = e.target.closest('.regler'); if (el && e.target.type === 'range') setzeRegler(el, +e.target.value); });
  L.addEventListener('change', (e) => { const el = e.target.closest('.regler'); if (el && e.target.type === 'text') { const v = alsZahl(e.target.value); e.target.blur(); setzeRegler(el, v); zeigeAlles(); } else if (e.target.dataset.haken) aendere(() => setze(e.target.dataset.haken, e.target.checked)); else if (e.target.id === 'fassadeWieHaus') { S.wahl = null; aendere(() => { const q = bau(); if (e.target.checked) delete q.fassade; else q.fassade = { ...S.p.fassade }; }); } else if (e.target.id === 'mitNachbar') { S.wahl = null; aendere(() => { const H = bau().haus; H.brand = e.target.checked ? H.brand + S.seite : H.brand.replace(S.seite, ''); }); } else if (e.target.id === 'mitTuer') aendere(() => { bau().seiten[S.seite].tuer = e.target.checked ? 0.5 : false; }); });
  L.addEventListener('focusin', (e) => { if (e.target.matches('.wert input')) e.target.select(); });
  L.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('.wert input')) e.target.blur(); });
  const uhr = new Map(); L.addEventListener('input', (e) => { const k = e.target.dataset.text; if (!k) return; clearTimeout(uhr.get(k)); uhr.set(k, setTimeout(() => aendere(() => setze(k, e.target.value), { gruppe: k }), 420)); });
  L.addEventListener('click', (e) => {
    const dt = e.target.closest('[data-teil]'); if (dt) { S.teil = dt.dataset.teil; S.gruppe = null; zeigeAlles(); return; }
    const b = e.target.closest('button'); if (!b) return; if (b.closest('#teilform')) { aendere(() => dachAendern((H) => andereDachform(H, S.teil, b.dataset.v || null))); return; }
    const z = b.closest('.zahlzeile'); if (z && b.dataset.d) { const k = z.dataset.z; if (/^seiten\..\.n$/.test(k)) mehrFenster(k, +b.dataset.d, +z.dataset.min, +z.dataset.max); else aendere(() => setze(k, hole(k) + +b.dataset.d)); return; }
    if (b.id === 'hoeheZurueck') { const { ur } = bau().haus; if (ur) aendere(() => hoehen(ur)); return; }
    const gb = b.dataset.bau; if (gb != null) { const i = +gb < 0 ? null : +gb; waehleBau(i); if (b.closest('#neben')) oeffne('st2'); return; }
    const w = b.closest('[data-wahl]'); if (w && b.dataset.v != null) { const k = w.dataset.wahl, alt = hole(k); if (/^neben\.\d+\.art$/.test(k)) { andereArt(+k.split('.')[1], b.dataset.v); return; } aendere(() => { setze(k, typeof alt === 'number' ? +b.dataset.v : b.dataset.v); if (k === 'dach.form') delete bau().dach.neigung; if (/^anbauten\.\d+\.dach$/.test(k)) delete bau().anbauten[+k.split('.')[1]].neig; if (/^neben\.\d+\.an$/.test(k)) { const n = hole(k.slice(0, -3)); if (n.an) Object.assign(n, { x: 0, y: 0, w: 0 }); else { festhalten(); n.x += Math.sign(n.x) * 2; } } }); return; } // Wand an Wand: bündig mit dem Haus; wieder frei: ein Stück daneben
    if (b.id === 'kasten') { aendere(() => { delete bau().haus.echt; }); return; }
    const c = b.closest('.karte[data-liste]'); if (c && b.classList.contains('weg')) { const i = +c.dataset.i, L = c.dataset.liste; if (L !== 'neben') { aendere(() => bau()[L].splice(i, 1)); return; } aendere(() => { S.p.neben.splice(i, 1); if (S.nb === i) { S.nb = null; S.wahl = null; } else if (S.nb > i) S.nb--; }); return; }
    if (b.id === 'oWeg') { const n = S.wahl; S.wahl = null; handarbeit((A) => A.splice(n, 1)); } else if (b.id === 'oKopie') { const n = S.wahl; handarbeit((A) => { const P = plan(), q = { ...A[n] }, W = P.R[S.seite].len / P.k, E = P.echt && P.waende.find((w) => w.haupt && w.seite === S.seite && w.oeffnungen.some((o) => o.nr === n)); if (E) { const o = E.oeffnungen.find((x) => x.nr === n), d = o.b + 0.5 * P.k; Object.assign(q, lageAuf(E, o.u + d < E.len - o.b / 2 - 3.6 ? o.u + d : o.u - d)); A.push(normOeffnung(q, 6)); S.wahl = A.length - 1; return; } q.x = q.x + (q.b + 0.5) / W > 0.95 ? q.x - (q.b + 0.5) / W : q.x + (q.b + 0.5) / W; A.push(normOeffnung(q, gmax())); S.wahl = A.length - 1; }); } else if (b.id === 'oAuto') { S.wahl = null; aendere(() => { const B = bau(), q = B.seiten[S.seite]; if (S.nb != null && B.art !== 'haus') delete B.seiten; else B.seiten[S.seite] = { auto: true, n: q.n, tuer: q.tuer ?? false }; }); } else if (b.closest('#oArt')) { const a = b.dataset.v; handarbeit((A) => { const d = OEFFNUNGEN[a], o = A[S.wahl], stehend = d.br === 0; A[S.wahl] = normOeffnung({ ...o, a, br: stehend ? 0 : o.br || d.br, h: stehend || o.h > 1.9 ? d.h : o.h, b: a === 'tor' || o.a === 'tor' || a === 'rund' ? d.b : o.b }, gmax()); }); } else if (b.closest('#oNeu')) neueOeffnung(b.dataset.v);
  });
  $('seite').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; S.seite = b.dataset.v; S.wahl = null; zeigeSeite(); werte($('seitenfeld')); if (S.sicht !== 'fassade') sicht('fassade'); else zeichneFassade(); });
  $('vorlagen').addEventListener('click', (e) => { const b = e.target.closest('.opt'); if (!b) return; S.wahl = null; if (S.sicht !== 'haus') sicht('haus');
    if (S.nb != null && bau().art === 'haus') { const { haus, dach, gauben, dachfenster, schornstein, fassade, seiten, anbauten, balkone, vordach } = ausVorlage(b.dataset.v); aendere(() => { S.p.neben[S.nb] = { ...bau(), haus, dach, gauben, dachfenster, schornstein, fassade, seiten, anbauten, balkone, vordach, fassung: undefined }; }, { sofort: true }); return; } // ein Nachbarhaus ist gewählt: Der Typ gilt nur ihm
    S.nb = null; const q = S.p; aendere(() => { S.p = ausVorlage(b.dataset.v, { text: q.text, hersteller: q.hersteller, charge: q.charge, druck: q.druck, licht: q.licht, modus: q.modus, modell: q.modell }); }, { sofort: true }); });
  /** Am Haus mit echtem Grundriss: ersten Vorschlag nehmen, der im Bauplan wirklich Platz findet. feld: Liste in den Angaben, zahl(P): wie viele davon stehen. */
  const platz = (feld, L, zahl) => { const da = zahl(plan()), q = bau(); for (const v of L) { const neu = { ...q, [feld]: [...q[feld], v] }, P = S.nb == null ? bauplan(normalize({ ...neu, neben: [] })) : nebenbau(S.p, normNeben(neu), S.plan.k, S.nb, ''); if (zahl(P) > da) return v; } return null; }, orte = (seiten, X) => seiten.flatMap((seite) => X.map((x) => ({ seite, x })));
  const einbauen = (feld, L, zahl, was) => { const v = platz(feld, L, zahl); if (!v) { melde(`${was}: Dafür ist an diesem Haus kein Platz.`, true); return; } aendere(() => bau()[feld].push(v)); };
  $('fassungWahl').addEventListener('click', (e) => { const b = e.target.closest('button'), q = bau(); if (!b || !q.fassung || (b.dataset.v === 'echt') === !!q.haus.echt) return; S.wahl = null; aendere(wechsleFassung, { sofort: true }); });
  $('gaubeNeu').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; if (plan().echt) { einbauen('gauben', orte(dachseiten(plan(), 0.42), [0.5, 0.25, 0.75, 0.12, 0.88]).map((o) => ({ art: b.dataset.v, ...o, b: 1.7 })), (P) => P.gauben.length, GAUBEN[b.dataset.v]); return; } aendere(() => { const q = bau(), quer = ['sattel', 'krueppel'].includes(q.dach.form) && q.dach.dreh % 2, s = quer ? 'l' : 'v', da = q.gauben.filter((g) => g.seite === s), x = [0.5, 0.25, 0.75, 0.12, 0.88].find((v) => !da.some((g) => Math.abs(g.x - v) < 0.2)) ?? 0.5; q.gauben.push({ art: b.dataset.v, seite: s, x, b: b.dataset.v === 'zwerch' ? 3.6 : 1.7 }); }); });
  $('dachfensterNeu').addEventListener('click', () => (plan().echt ? einbauen('dachfenster', orte(((D) => (D.length ? [...D.filter((s) => s === 'h'), ...D.filter((s) => s !== 'h')] : ['v']))(dachseiten(plan(), 0.05)), [0.5, 0.25, 0.75, 0.12, 0.88]).map((o) => ({ ...o, y: 0.5, b: 1, h: 1.4 })), (P) => P.dachfenster.length, 'Dachfenster') : aendere(() => { // auf die Rückseite, sonst vorn; nebeneinander
    const D = bau().dach, S0 = ['flach', 'pult'].includes(D.form) ? ['v'] : ['sattel', 'krueppel'].includes(D.form) && D.dreh % 2 ? ['r', 'l'] : ['h', 'v'], F = bau().dachfenster; let neu = null;
    for (const s of S0) for (const x of [0.5, 0.25, 0.75, 0.38, 0.62, 0.12, 0.88]) if (!neu && !F.some((f) => f.seite === s && Math.abs(f.x - x) < 0.12)) neu = { seite: s, x, y: 0.5, b: 1, h: 1.4 }; F.push(neu || { seite: S0[0], x: 0.5, y: 0.5, b: 1, h: 1.4 });
  })));
  $('nebenNeu').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; aendere(() => neuesNebengebaeude(b.dataset.v)); if (S.sicht !== 'haus') sicht('haus'); melde(`${nebenName(S.nb)} steht auf dem Grundstück. Die Schritte 2 bis 5 ändern jetzt dieses Gebäude.`); });
  $('anbauNeu').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; const a = b.dataset.v;
    if (plan().echt) { const M = { anbau: { b: 5, t: 3.5, h: 2.8, dach: 'flach' }, garage: { b: 6, t: 3.2, h: 2.7, dach: 'flach' }, winter: { b: 4, t: 2.8, h: 2.6, dach: 'flach' }, carport: { b: 5.5, t: 3.2, h: 2.4, dach: 'flach' }, erker: { b: 3, t: 1.1, h: 2.7, dach: 'pult', g: 0 }, balkon: { g: 1, b: 3, t: 1.4 } }[a], X = [0.5, 0.25, 0.75, 0.1, 0.9]; if (a === 'balkon') einbauen('balkone', orte(['h', 'v', 'r', 'l'], X).map((o) => ({ ...M, ...o })), (P) => P.balkone.length, 'Balkon'); else einbauen('anbauten', orte(a === 'erker' ? ['v', 'r', 'l', 'h'] : a === 'winter' ? ['h', 'r', 'l', 'v'] : ['r', 'l', 'h', 'v'], X).map((o) => ({ art: a, ...M, ...o })), (P) => P.anbauten.length + P.carports.length, ANBAUTEN[a]); if (S.sicht === 'platte') sicht('haus'); return; }
    aendere(() => {
    if (a === 'balkon') { // erste freie Seite, an der im Obergeschoss oder Giebel eine Wand steht
      const P = plan(), L = bau().balkone, hoch = (q) => { const w = P.waende.find((x) => x.haupt && x.id === q); return w && P.zT + wandhoehe(w.oben, w.len / 2) > P.zF[1] + 2.2 * P.k; }, da = (q) => L.some((x) => x.seite === q);
      L.push({ seite: ['v', 'h', 'r', 'l'].find((q) => !da(q) && hoch(q)) || ['v', 'h', 'r', 'l'].find((q) => !da(q)) || 'v', g: 1, x: 0.5, b: 3, t: 1.4 }); return;
    }
    const Q = bau(), an = Q.anbauten, frei = ['r', 'l', 'h', 'v'].find((s) => !an.some((q) => q.seite === s)) || 'r', M = { anbau: { b: 5, t: 3.5, h: 2.8, dach: 'flach', seite: frei }, garage: { b: 6, t: 3.2, h: 2.7, dach: 'flach', seite: frei, x: frei === 'r' ? 0.1 : 0.9 }, winter: { b: 4, t: 2.8, h: 2.6, dach: 'flach', seite: an.some((q) => q.seite === 'h') ? frei : 'h' }, carport: { b: 5.5, t: 3.2, h: 2.4, dach: 'flach', seite: frei, x: frei === 'r' ? 0.1 : 0.9 }, quer: { b: 5, t: 3, h: 3, dach: 'sattel', seite: an.some((q) => q.seite === 'v') ? 'h' : 'v', x: 0.25 }, erker: { b: 3, t: 1.1, h: 2.7, dach: Q.dach.form === 'flach' ? 'flach' : 'pult', seite: an.some((q) => q.seite === 'v') ? frei : 'v', x: 0.2, g: 0 } }[a]; an.push({ art: a, x: 0.5, ...M }); }); if (S.sicht === 'platte') sicht('haus'); });
  $('btnBaeume').addEventListener('click', () => aendere(() => { S.p.garten.wuerfel = 1 + (S.p.garten.wuerfel % 9998); if (S.p.garten.baeume === 'keine') S.p.garten.baeume = 'wenige'; }));
  $('btnFenster').addEventListener('click', () => { aendere(() => { S.p.licht.wuerfel = 1 + (S.p.licht.wuerfel % 9998); S.p.licht.gardinen = true; }); if (!S.licht) licht(true); });
  for (const id of ['faecher', 'wandfaecher']) $(id).addEventListener('click', (e) => { const b = e.target.closest('.fach'); if (!b) return; S.farbe = S.farbe === b.dataset.farbe ? null : b.dataset.farbe; zeigeFarben(); });
  for (const id of ['palette', 'wandpalette']) $(id).addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) faerbe(b.dataset.id); });
  $('btnMassstab').addEventListener('click', () => { const z = S.plan.zuGross; if (z) aendere(() => { S.p.modell.massstab = z.ab; }); });

  $('bauwahl').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) waehleBau(+b.dataset.bau < 0 ? null : +b.dataset.bau); });
  // Ansicht
  $('ansicht').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.v === 'fassade' && !plan().dach) { melde('Ein Carport hat keine Fassade. Wähle in der Leiste ein anderes Gebäude.'); return; } sicht(b.dataset.v); });
  $('btnMitte').addEventListener('click', () => S.buehne.einpassen()); $('btnZurueck').addEventListener('click', zurueck); $('btnLicht').addEventListener('click', () => licht(!S.licht)); $('btnOffen').addEventListener('click', () => offen(!S.offen));
  new ResizeObserver(() => { if (S.sicht === 'fassade') zeichneFassade(); }).observe($('fassade').parentElement); verdrahteFassade(); verdrahteGrundstueck();

  // Dateien
  $('btnLaden').addEventListener('click', () => datei('3mf')); $('dl3mf').addEventListener('click', () => datei('3mf')); $('dlStl').addEventListener('click', () => datei('stl')); $('dlRep').addEventListener('click', () => datei('txt')); $('dlBild').addEventListener('click', () => datei('png'));
  $('btnSave').addEventListener('click', () => lade(new TextEncoder().encode(JSON.stringify({ generator: 'Hausgenerator', version: VERSION, projekt: S.p }, null, 2)), `${safeName(titel())}_Einstellungen.json`, 'application/json'));
  $('fileLoad').addEventListener('change', async (e) => { const d = e.target.files[0]; if (!d) return; try { const o = JSON.parse(await d.text()); if (!(o.projekt || o).haus) throw new Error('kein Haus enthalten'); S.wahl = null; S.nb = null; aendere(() => { S.p = normalize(o.projekt || o); }); melde('Einstellungen geladen.'); } catch (err) { melde('Diese Datei passt nicht: ' + err.message, true); } e.target.value = ''; });
  $('btnLink').addEventListener('click', async () => { const url = `${location.origin}${location.pathname}#h=${zuLink(S.p)}`; try { await navigator.clipboard.writeText(url); melde('Link kopiert. Er enthält alle Einstellungen.'); } catch (e) { window.prompt('Link mit allen Einstellungen:', url); } });

  // Schritte: auf dem Handy immer nur einer offen; beim Schritt Fassade zeigt die Bühne die Fassade
  for (const d of document.querySelectorAll('.step')) d.addEventListener('toggle', () => {
    if (!S.bereit) return;
    if (d.id === 'st4') { if (d.open) sicht('fassade'); else if (S.sicht === 'fassade') sicht('haus'); }
    if (!d.open || !klein()) return;
    for (const o of document.querySelectorAll('.step[open]')) if (o !== d) o.open = false; setTimeout(() => d.firstElementChild.scrollIntoView({ block: 'start', behavior: 'smooth' }), 40);
  });
  S.adresse = new Adresssuche({ form: $('adressform'), feld: $('adresse'), ziel: $('treffer'), melde, nimm: (h) => {
    const seiten = (n) => ({ v: { auto: true, n: n.v, tuer: 0.5 }, r: { auto: true, n: n.r }, h: { auto: true, n: n.h }, l: { auto: true, n: n.l } }), E = [h, h.fassung].find((f) => f && f.haus.echt), first = E ? firstlage(E.haus) : null; S.wahl = null; S.nb = null;
    aendere(() => { const q = S.p; S.p = mitHaustuer(normalize({ ...q, haus: h.haus, dach: h.dach, anbauten: h.anbauten, neben: h.neben || [], quelle: h.quelle, seiten: seiten(h.achsen), fassung: h.fassung ? { ...h.fassung, seiten: seiten(h.fassung.achsen) } : null, garten: { ...q.garten, hang: h.hang }, schornstein: { ...q.schornstein, ...(first ? { x: first[0], y: first[1] } : {}) }, gauben: [], balkone: [], dachfenster: [] })); }, { sofort: true }); if (S.sicht !== 'haus') sicht('haus'); } });
}

laden(); baueLeiste(); verdrahte();
S.buehne = new Buehne($('three')); S.buehne.tippen((nr) => { if (S.p.neben.length) waehleBau(nr ? nr - 1 : null, true); });
neuerWorker(); zeigeAlles(); rechne(0);
window.__hg = S; S.zeigeNeu = zeigeAlles; // für Tests
S.sicht3 = sicht; S.lichtAn = licht;
setTimeout(() => { S.bereit = true; }, 300);

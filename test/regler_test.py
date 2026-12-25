# Browser-Test: Kein Regler ohne Wirkung. Jeder sichtbare Regler ändert das Modell, oder daneben steht, warum nicht. Geprüft an
# Haustypen mit Nachbarn, Garagen und Anbauten und an Häusern aus der Adresssuche, für jedes Gebäude auf dem Grundstück.
# Dazu Geschosse, Geschosshöhe und Sockel bei Häusern „Wie in echt“.
# Aufruf: python3 test/regler_test.py     (Bibliotheken aus node_modules, sonst NODE_MODULES=… setzen)
import json, subprocess, sys
from seite import *
from netz import dienste
OUT = os.environ.get('OUT', os.path.join(ROOT, 'test', 'aus', 'regler')); os.makedirs(OUT, exist_ok=True)
mist = []
def check(ok, was):
    print(('ok  ' if ok else 'XX  ') + was, flush=True)
    if not ok: mist.append(was)
P = lambda p: p.evaluate('window.__hg.p')
heil = lambda p: not p.evaluate('window.__hg.erg.probleme') and not p.evaluate('window.__hg.fehler')
def auf(p, i): p.evaluate(f"document.querySelectorAll('.step').forEach((d) => {{ d.open = d.id === 'st{i}'; }})"); p.wait_for_timeout(150)
def klick(p, sel): p.click(sel); fertig(p)
def setze(p, sel, wert): p.fill(sel, wert); p.press(sel, 'Enter'); fertig(p)
def lade(p, z): p.evaluate("(p) => localStorage.setItem('hausgenerator.projekt', JSON.stringify({ p }))", z); p.reload(); p.wait_for_function('window.__hg && window.__hg.plan && window.__hg.bereit'); p.wait_for_timeout(100)

# Was am Bauplan zu sehen ist: Wände, Öffnungen, Dächer, Anbauten, Lage. Ein Regler wirkt, wenn sich davon etwas ändert
BILD = """() => { const r = (v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v), n = (o, K) => o && K.map((k) => (Array.isArray(o[k]) ? JSON.stringify(o[k], (q, v) => r(v)) : typeof o[k] === 'object' ? null : r(o[k]))), S = window.__hg, P = S.plan;
  window.__bild = () => { const P = S.plan; return JSON.stringify([[P, ...P.neben].map((B) => [B.nr, B.T && [r(B.T.x), r(B.T.y), r(B.T.w), r(B.T.z || 0)], B.waende.map((w) => [w.umriss.map((c) => c.map(r)), (w.zusatz || []).flat(2).map(r), w.oeffnungen.map((o) => n(o, ['a', 'u', 'b', 'v0', 'v1']))]), n(B.dach, ['form', 'a', 'b', 'o', 'p', 'c0', 'hf', 'dreh', 'ende', 'og', 'hoch']), n(B.kamin, ['x', 'y', 'hoch']), B.gauben.map((g) => n(g, ['seite', 'u', 'b', 'z0', 'hw', 'n'])), B.dachfenster.map((g) => n(g, ['seite', 'u', 'v', 'l0', 'b', 'h'])), B.anbauten.map((a) => n(a, ['seite', 'u0', 'u1', 'tief', 'z', 'form', 'neig'])), B.carports.map((a) => n(a, ['x0', 'y0', 'x1', 'y1', 'z'])), B.balkone.map((a) => n(a, ['u', 'b', 't', 'z'])), B.vordaecher.map((a) => n(a, ['u', 'b', 't', 'z'])), B.echt ? B.echt.teile.map((T) => [r(T.zB), T.flaechen.map((f) => [f.e.map(r), f.P[0].map((c) => c.map(r))]), T.rand.map((e) => r(e.d))]) : 0]), n(P.platte, ['x0', 'y0', 'x1', 'y1']), P.hang && [P.hang.gx, P.hang.gy], r(P.k)]); }; }"""
# Jeden sichtbaren Regler an beide Enden und ein Stück zur Seite ziehen. Er gilt als tot, wenn sich dabei nie etwas ändert und an ihm kein Grund steht
TOT = """(art) => { const S = window.__hg, da = (e) => { for (let x = e; x && x.id !== 'inhalt'; x = x.parentElement) if (x.hidden || getComputedStyle(x).display === 'none') return false; return true; }, start = JSON.stringify(S.p), nb = S.nb, tot = [], teils = []; let n = 0; document.querySelectorAll('.step').forEach((d) => { d.open = true; });
  const K = [...document.querySelectorAll('#inhalt .regler[data-k]')].filter(da).map((e) => e.dataset.k).filter((k) => !/^(neben|garten)/.test(k));
  for (const k of K) { const finde = () => document.querySelector(`#inhalt .regler[data-k="${k}"]`), b0 = window.__bild(), e0 = finde(); if (!e0) continue; const R = e0.querySelector('input[type=range]'), lo = +R.min, hi = +R.max, v0 = +R.value, st = +R.step; let gut = 0, zahl = 0, grund = false;
    for (const v of [lo, hi, v0 + 0.1 * (hi - lo), v0 - 0.1 * (hi - lo)]) { const x = Math.min(hi, Math.max(lo, Math.round(v / st) * st)); if (Math.abs(x - v0) < st * 0.6) continue; zahl++; const e = finde().querySelector('input[type=range]'); e.value = x; e.dispatchEvent(new Event('input', { bubbles: true })); if (window.__bild() !== b0) gut++; const E = finde(), F = E && [...(E.closest('.karte') || E.parentElement).querySelectorAll('.fehlt')].some(da); if (F) grund = true; S.p = JSON.parse(start); S.nb = nb; S.alt.length = 0; S.zeigeNeu(); }
    n++; if (zahl && !gut && !grund) tot.push(k); else if (zahl > gut && !grund) teils.push(k); }
  // Zähler, Auswahlfelder und Haken, die etwas am Haus ändern
  const zurueck = () => { S.p = JSON.parse(start); S.nb = nb; S.alt.length = 0; S.zeigeNeu(); }, fehlt = (e) => e && [...(e.closest('.karte') || e.closest('#amHaus') || e.parentElement).querySelectorAll('.fehlt')].some(da);
  for (const k of [...document.querySelectorAll('#inhalt .zahlzeile')].filter(da).map((e) => e.dataset.z)) for (const d of ['-1', '1']) { const e = document.querySelector(`#inhalt .zahlzeile[data-z="${k}"] [data-d="${d}"]`), b0 = window.__bild(); if (!e || e.disabled) continue; n++; document.querySelector('#toast').hidden = true; e.click(); if (window.__bild() === b0 && !fehlt(e) && document.querySelector('#toast').hidden) tot.push(`${k} ${d}`); zurueck(); }
  for (const k of ['vordach', 'dach.form', 'garten.auto']) { const e = document.querySelector(`#inhalt [data-wahl="${k}"]`); if (!e || !da(e)) continue; for (const v of [...e.querySelectorAll('[data-v]')].filter((b) => b.getAttribute('aria-pressed') !== 'true').map((b) => b.dataset.v)) { const b0 = window.__bild(), w0 = JSON.stringify(S.plan.wagen && S.plan.wagen.art); n++; document.querySelector(`#inhalt [data-wahl="${k}"] [data-v="${v}"]`).click(); if (window.__bild() === b0 && JSON.stringify(S.plan.wagen && S.plan.wagen.art) === w0 && !fehlt(document.querySelector(`#inhalt [data-wahl="${k}"]`))) tot.push(`${k} ${v}`); zurueck(); } }
  return { n, tot, teils }; }"""

httpd, fehler = serve(), []
Z = json.loads(subprocess.run(['node', '--import', './test/register.mjs', 'test/zustaende.mjs'], cwd=ROOT, capture_output=True, text=True, check=True).stdout)
with sync_playwright() as pw:
    br = browser(pw); ctx = br.new_context(viewport={'width': 1400, 'height': 900}); p = oeffnen(ctx, fehler); summe, teils, tot = 0, {}, []
    for z in Z:
        lade(p, z['p']); p.evaluate(BILD)
        for nb in range(-1, len(z['p']['neben'])):
            if len(z['p']['neben']): p.evaluate(f"document.querySelector('#bauChips [data-bau=\"{nb}\"]').click()")
            r = p.evaluate(TOT, None); summe += r['n']; tot += [f"{z['name']} / {nb}: {k}" for k in r['tot']]
            for k in r['teils']: teils.setdefault(k, []).append(f"{z['name']}/{nb}")
    check(not tot, f'{summe} Regler an {len(Z)} Grundstücken: jeder wirkt, oder der Grund steht daneben {tot[:12]}'); print('    stellenweise ohne Wirkung:', {k: len(v) for k, v in teils.items()})
    # Geschosse, Geschosshöhe und Sockel an einem Nachbarhaus „Wie in echt“: Wände und Dach gehen mit
    z = next(z for z in Z if z['p']['haus'].get('echt') and z['p']['neben'] and z['p']['neben'][0]['haus'].get('echt') and z['p']['neben'][0]['art'] == 'haus'); lade(p, z['p']); fertig(p)
    hoch = lambda nb: p.evaluate("(i) => { const B = i < 0 ? window.__hg.plan : window.__hg.plan.nebenBau[i]; return Math.round(Math.max(...B.waende.filter((w) => w.haupt).flatMap((w) => w.umriss.map((c) => c[1]))) / B.k * 100) / 100; }", nb); netz = lambda: p.evaluate("(() => { const t = window.__hg.erg.teile.find((q) => q.id === 'haus-n1'), k = 1000 / window.__hg.erg.massstab; let z = 0; for (let i = 2; i < t.positions.length; i += 3) z = Math.max(z, t.positions[i]); return z / k; })()")
    p.click('#bauChips [data-bau="0"]'); auf(p, 2); H = P(p)['neben'][0]['haus']; h0, n0, a0 = hoch(0), netz(), hoch(-1); alt = json.dumps(P(p)['neben'][0], sort_keys=True); gh = H['gh'] + 0.4
    setze(p, '[data-k="haus.gh"] input[type=text]', f'{gh:.2f}'.replace('.', ',')); check(abs(hoch(0) - h0 - 0.4 * H['g']) < 0.03 and abs(netz() - n0 - 0.4 * H['g']) < 0.06 and hoch(-1) == a0 and heil(p), f'Geschosshöhe am Nachbarhaus {H["gh"]} → {gh:.2f} m: Wände {h0} → {hoch(0)} m, auch im fertigen Netz, dein Haus bleibt'); check('höher oder niedriger als in den amtlichen Daten' in p.inner_text('#hoeheHinweis') and p.is_visible('#hoeheZurueck'), 'Hinweis und Knopf zurück zu den Daten')
    p.evaluate("document.querySelector('#st2').scrollIntoView()"); p.wait_for_timeout(200); p.screenshot(path=f'{OUT}/geschosshoehe.png'); h1 = hoch(0); klick(p, '[data-z="haus.g"] button[data-d="1"]'); check(abs(hoch(0) - h1 - gh) < 0.03 and heil(p), f'ein Geschoss mehr: {h1} → {hoch(0)} m'); h1 = hoch(0); setze(p, '[data-k="haus.sh"] input[type=text]', '1'); check(abs(hoch(0) - h1 - (1 - H['sh'])) < 0.03 and heil(p), f'höherer Sockel: {h1} → {hoch(0)} m')
    stand = json.dumps(P(p), sort_keys=True); p.reload(); fertig(p); check(json.dumps(P(p), sort_keys=True) == stand, 'bleibt nach dem Neuladen'); p.click('#bauChips [data-bau="0"]'); auf(p, 2); klick(p, '#hoeheZurueck'); check(json.dumps(P(p)['neben'][0], sort_keys=True) == alt and not p.is_visible('#hoeheZurueck') and heil(p), 'zurück: genau das Haus aus den Daten')
    # Garage „Wie in echt“
    z = next(z for z in Z if any(n['art'] != 'haus' and n['haus'].get('echt') for n in z['p']['neben'])); i = next(i for i, n in enumerate(z['p']['neben']) if n['art'] != 'haus' and n['haus'].get('echt')); lade(p, z['p']); fertig(p); p.click(f'#bauChips [data-bau="{i}"]'); auf(p, 2); h0 = hoch(i); gh = P(p)['neben'][i]['haus']['gh']; check(p.is_visible('#rGh') and 'Höhe der Wände' in p.inner_text('#rGh'), 'Garage aus den Daten: Höhe der Wände lässt sich einstellen'); setze(p, '[data-k="haus.gh"] input[type=text]', f'{gh + 0.5:.2f}'.replace('.', ',')); check(abs(hoch(i) - h0 - 0.5) < 0.03 and heil(p), f'Garage höher: {h0} → {hoch(i)} m')
    # Gründe stehen am Regler
    lade(p, Z[0]['p']); fertig(p); auf(p, 6); klick(p, '#auto [data-v="bus"]') if p.evaluate("window.__hg.p.garten.auto") == 'kein' else None
    p.evaluate("(z) => { const S = window.__hg; S.p.neben = []; S.p.anbauten = []; S.p.garten.auto = 'bus'; S.p.dach = { form: 'pult', neigung: 8, dreh: 0, ueber: 0.4, deckung: 'glatt' }; S.zeigeNeu(); }", None); check(p.is_visible('[data-grund="auto"]') and 'freie Einfahrt' in p.inner_text('[data-grund="auto"]'), 'Auto ohne Einfahrt: Der Grund steht am Regler')
    check(not fehler, f'keine Fehler in der Konsole {fehler[:3] if fehler else ""}'); br.close()
print('\n' + (f'{len(mist)} Punkte offen: {mist}' if mist else 'alles in Ordnung')); sys.exit(1 if mist else 0)

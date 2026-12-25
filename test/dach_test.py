# Browser-Test für die Dächer: Laserdaten bei der Adresssuche (bestätigt, verbessert, gestört, langsam, Land ohne Dienst), Dachformen
# für Anbauten, Garagen und Schuppen, Walmdach neben niedrigen, mittleren und hohen Nachbarn. Dachteile eines Hauses aus der
# Adresse prüft browser_test.py.
# Aufruf: python3 test/dach_test.py     (Bibliotheken aus node_modules, sonst NODE_MODULES=… setzen)
import json, sys
from seite import *
from netz import dienste
OUT = os.environ.get('OUT', os.path.join(ROOT, 'test', 'aus', 'dach')); os.makedirs(OUT, exist_ok=True)
mist = []
def check(ok, was):
    print(('ok  ' if ok else 'XX  ') + was, flush=True)
    if not ok: mist.append(was)
P = lambda p: p.evaluate('window.__hg.p')
heil = lambda p: not p.evaluate('window.__hg.erg.probleme') and not p.evaluate('window.__hg.fehler')
hinweise = lambda p: p.evaluate('window.__hg.erg.hinweise.map((h) => h.text)')
def auf(p, i): p.evaluate(f"document.querySelectorAll('.step').forEach((d) => {{ d.open = d.id === 'st{i}'; }})"); p.wait_for_timeout(150)
def klick(p, sel): p.click(sel); fertig(p)
def setze(p, sel, wert): p.fill(sel, wert); p.press(sel, 'Enter'); fertig(p)

httpd, fehler, stand = serve(), [], {'ort': 'laser', 'dach': 'amtlich'}
with sync_playwright() as pw:
    br = browser(pw); ctx = br.new_context(viewport={'width': 1400, 'height': 900}); dienste(ctx, stand); p = oeffnen(ctx, fehler)
    # ---------------------------------------------------------------- Laserdaten
    text = lambda: p.inner_text('.plantext')
    def suche(worauf='Dachform per Laser'):
        auf(p, 1); p.fill('#adresse', 'Fichtenweg 1, Musterstadt'); p.click('#btnSuche'); p.wait_for_function("(w) => document.querySelector('.plantext') && document.querySelector('.plantext').innerText.includes(w)", arg=worauf, timeout=30000)
        if worauf != 'werden geladen': p.wait_for_function("!document.querySelector('.plantext').innerText.includes('geladen')", timeout=30000)
    suche(); t = text(); check('Walmdach 34°' in t and 'per Laser geprüft, sie stimmt' in t and 'GeoBasis-DE/M-V' in p.inner_text('#treffer'), 'amtliches Dach mit den Laserdaten bestätigt, Quelle genannt'); klick(p, '#hausNehmen'); z = P(p); check(z['dach']['form'] == 'walm' and 'Dachhöhen' not in z['quelle'] and heil(p), 'Dach unverändert übernommen')
    stand['dach'] = 'krueppel'; suche(); t = text(); check('Krüppelwalm' in t and 'nachgemessen und verbessert' in t, f'anderes Dach in den Laserdaten: {t.splitlines()[1]}'); p.screenshot(path=f'{OUT}/laser_plan.png'); klick(p, '#hausNehmen'); z = P(p); auf(p, 3)
    if 'echt' in z['haus']: check(z['haus']['echt'].get('laser') and 'per Laser nachgemessen' in p.inner_text('#fassungHinweis'), 'Hinweis in Schritt 3: Dach nachgemessen')
    check('Dachhöhen: © GeoBasis-DE/M-V' in z['quelle'] and (p.evaluate("window.__hg.teile.length && window.__hg.teile[0].form") or z['dach']['form']) == 'krueppel' and heil(p), 'Krüppelwalm übernommen, Nachweis in der Quelle'); p.wait_for_timeout(300); p.screenshot(path=f'{OUT}/laser_krueppel.png')
    vorher = json.dumps(P(p), sort_keys=True); p.reload(); fertig(p); check(json.dumps(P(p), sort_keys=True) == vorher, 'Stand mit nachgemessenem Dach bleibt nach dem Neuladen')
    stand['dach'] = 'sattel'; suche(); t = text(); check('Satteldach' in t and 'nachgemessen und verbessert' in t, f'Satteldach in den Laserdaten: {t.splitlines()[1]}'); klick(p, '#hausNehmen'); z = P(p); check((p.evaluate("window.__hg.teile.length && window.__hg.teile[0].form") or z['dach']['form']) == 'sattel' and heil(p), 'Satteldach übernommen')
    n0 = len(fehler); stand['aus'] = {'laser'}; suche('Laserdaten sind gerade nicht zu laden'); check('Walmdach 34°' in text() and 'änderst du sie in Schritt 3' in text(), 'Laserdienst gestört: amtliches Dach, mit Hinweis'); klick(p, '#hausNehmen'); check(heil(p) and P(p)['dach']['form'] == 'walm', 'trotzdem übernommen'); del fehler[n0:]
    stand['aus'] = set(); stand['ort'] = 'hessen'; stand['n'] = {}; suche('änderst du sie in Schritt 3'); check('laser' not in stand['n'] and 'Laser' not in text(), 'Land ohne freie Laserdaten: keine Anfrage, nur der Hinweis auf Schritt 3')
    stand.update(ort='laser', dach='krueppel', spaet={'laser'}, wartet=[]); suche('werden geladen'); p.wait_for_function('window.__hg.adresse.wege !== undefined', timeout=30000); check('Laserdaten zum Prüfen der Dachform werden geladen' in text(), 'Laserdaten lassen auf sich warten'); alt = json.dumps(P(p), sort_keys=True); p.click('#hausNehmen'); p.wait_for_timeout(500); check('die Laserdaten laden' in p.inner_text('#hausNehmen') and json.dumps(P(p), sort_keys=True) == alt, 'Übernehmen wartet auf die Laserdaten')
    r, k = stand['wartet'][0]; r.fulfill(status=200, headers={'Access-Control-Allow-Origin': '*', 'Content-Type': 'image/tiff'}, body=k['body']); p.wait_for_function("window.__hg.p.quelle.includes('Dachhöhen')", timeout=20000); fertig(p); check(heil(p), 'Laserdaten da: nachgemessenes Dach wird übernommen')
    stand['wartet'] = []; suche('werden geladen'); p.click('#hausNehmen'); p.wait_for_function('window.__hg.adresse.wartet === 0', timeout=20000); fertig(p); check(P(p)['dach']['form'] == 'walm' and 'Dachhöhen' not in P(p)['quelle'] and heil(p), 'keine Antwort: nach neun Sekunden das amtliche Dach'); stand['spaet'] = set(); [r.abort() for r, _ in stand['wartet']]; p.wait_for_timeout(300); n1 = len(fehler); del fehler[n0:n1]
    # ---------------------------------------------------------------- Anbauten
    auf(p, 1); p.evaluate("document.querySelector('#vorlagen .opt[data-v=\"efh\"]').click()"); fertig(p); auf(p, 2); klick(p, '[data-z="haus.g"] button[data-d="1"]'); auf(p, 5); klick(p, '#anbauNeu [data-v="garage"]'); A = lambda: p.evaluate('(({ form, neig, z, hub }) => ({ form, neig, oben: z + hub }))(window.__hg.plan.anbauten[0])'); karte = '#anbauten .karte'
    check(p.locator(f'{karte} [data-wahl="anbauten.0.dach"] button').count() == 6 and not p.is_visible(f'{karte} [data-k="anbauten.0.neig"]'), 'Garage am Haus: sechs Dachformen zur Wahl, beim Flachdach keine Neigung')
    for f in ('pult', 'sattel', 'krueppel', 'walm', 'mansard'): klick(p, f'{karte} [data-wahl="anbauten.0.dach"] [data-v="{f}"]'); a = A(); check(a['form'] == f and a['oben'] < p.evaluate('window.__hg.plan.zT') and p.is_visible(f'{karte} [data-k="anbauten.0.neig"]') and not p.is_visible(f'{karte} [data-dachhinweis]') and heil(p), f'Garage am Haus mit {f} {a["neig"]}°'); p.wait_for_timeout(200); p.screenshot(path=f'{OUT}/anbau_{f}.png')
    klick(p, f'{karte} [data-wahl="anbauten.0.dach"] [data-v="walm"]'); setze(p, f'{karte} [data-k="anbauten.0.neig"] input[type=text]', '25'); check(P(p)['anbauten'][0]['neig'] == 25 and A()['neig'] == 25 and heil(p), 'Dachneigung der Garage gestellt')
    klick(p, f'{karte} [data-wahl="anbauten.0.dach"] [data-v="mansard"]'); auf(p, 2); klick(p, '[data-z="haus.g"] button[data-d="-1"]'); auf(p, 5); a = A(); check(a['form'] != 'mansard' and 'Mansarddach passt hier nicht' in p.inner_text(f'{karte} [data-dachhinweis]') and heil(p), f'niedriges Haus: {p.inner_text(f"{karte} [data-dachhinweis]")}'); klick(p, '#anbauten .weg')
    # ---------------------------------------------------------------- Garage und Schuppen auf dem Grundstück
    klick(p, '#nebenNeu [data-v="garage"]'); p.click('#neben .karte [data-bau="0"]'); p.wait_for_timeout(200)
    for art in ('garage', 'schuppen'):
        auf(p, 2); klick(p, f'#bauArt [data-v="{art}"]'); auf(p, 3)
        for f in ('sattel', 'krueppel', 'walm', 'zelt', 'mansard', 'pult', 'flach'):
            klick(p, f'#dachform [data-v="{f}"]')
            if P(p)['neben'][0]['dach']['form'] != f or not heil(p): check(False, f'{art} mit {f}')
        klick(p, '#dachform [data-v="walm"]'); p.wait_for_timeout(200); p.screenshot(path=f'{OUT}/{art}_walm.png'); check(p.evaluate('window.__hg.plan.nebenBau[0].dach.form') == 'walm', f'{art}: alle sieben Dachformen')
    # ---------------------------------------------------------------- Walmdach neben Nachbarn verschiedener Höhe
    p.click('#bauChips [data-bau="-1"]'); auf(p, 3); klick(p, '#dachform [data-v="walm"]'); auf(p, 5); klick(p, '#neben .weg'); klick(p, '#nebenNeu [data-v="haus"]'); klick(p, '[data-wahl="neben.0.an"] [data-v="r"]'); ende = lambda: p.evaluate('window.__hg.plan.dach.ende[1]')
    def nachbar(g, gh, ks, form): p.click('#bauChips [data-bau="0"]'); p.wait_for_timeout(200); auf(p, 3); klick(p, f'#dachform [data-v="{form}"]'); auf(p, 2); [klick(p, f'[data-z="haus.g"] button[data-d="{1 if g > P(p)["neben"][0]["haus"]["g"] else -1}"]') for _ in range(abs(g - P(p)['neben'][0]['haus']['g']))]; setze(p, '[data-k="haus.gh"] input[type=text]', gh); setze(p, '[data-k="haus.ks"] input[type=text]', ks); p.click('#bauChips [data-bau="-1"]'); auf(p, 3); p.wait_for_timeout(200)
    for name, arg, soll in (('niedrig', (1, '2,4', '0', 'flach'), 'walm'), ('mittel', (1, '2,8', '1,6', 'flach'), 'krueppel'), ('hoch', (2, '2,8', '1', 'sattel'), 'giebel')):
        nachbar(*arg); e = ende(); check((e == soll or (soll == 'giebel' and e not in ('walm', 'krueppel'))) and P(p)['dach']['form'] == 'walm' and heil(p), f'Walmdach neben einem Nachbarn, {name}: {e} {hinweise(p) or ""}'); p.wait_for_timeout(300); p.screenshot(path=f'{OUT}/nachbar_{name}.png')
        auf(p, 4); p.click('#seite [data-v="r"]'); p.wait_for_timeout(200); p.screenshot(path=f'{OUT}/nachbar_{name}_wand.png'); p.click('#seite [data-v="v"]'); p.click('#ansicht [data-v="haus"]')
    check(not fehler, f'keine Fehler in der Konsole {fehler[:3] if fehler else ""}'); br.close()
print('\n' + (f'{len(mist)} Punkte offen: {mist}' if mist else 'alles in Ordnung')); sys.exit(1 if mist else 0)

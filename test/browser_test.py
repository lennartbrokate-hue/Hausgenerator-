# Browser-Test am Rechner: Haustypen, alle Auswahlfelder, Fenster ziehen, Anbauten, Adresssuche, Speichern/Laden/Link, Zurücknehmen, Downloads.
# Aufruf: python3 test/browser_test.py     (Bibliotheken aus node_modules, sonst NODE_MODULES=… setzen)
import json, io, zipfile, sys
from seite import *
from netz import dienste
OUT = os.environ.get('OUT', os.path.join(ROOT, 'test', 'aus', 'browser')); os.makedirs(OUT, exist_ok=True)
mist = []
def check(ok, was):
    print(('ok  ' if ok else 'XX  ') + was, flush=True)
    if not ok: mist.append(was)
def zustand(p): return p.evaluate("() => ({ p: window.__hg.p, sicht: window.__hg.sicht, licht: window.__hg.licht, h: window.__hg.erg.hinweise.map(h => h.text), pr: window.__hg.erg.probleme, rw: window.__hg.erg.rw, n: window.__hg.erg.rw.platten.map(q => q.name), fil: window.__hg.erg.filamente.map(f => f.label), wahl: window.__hg.wahl, seite: window.__hg.seite })")
def auf(p, i): p.evaluate(f"document.querySelectorAll('.step').forEach((d) => {{ d.open = d.id === 'st{i}'; }})"); p.wait_for_timeout(120)
def setze(p, sel, wert): p.fill(sel, wert); p.press(sel, 'Enter'); fertig(p)

httpd, fehler, stand = serve(), [], {'ort': 'eins'}
with sync_playwright() as pw:
    br = browser(pw); ctx = br.new_context(viewport={'width': 1400, 'height': 900}, accept_downloads=True); ctx.grant_permissions(['clipboard-read', 'clipboard-write']); dienste(ctx, stand)
    p = oeffnen(ctx, fehler); z = zustand(p); check(not z['pr'] and z['p']['dach']['form'] == 'sattel', 'Start mit dem Einfamilienhaus, Prüfung ohne Fehler')
    kahl = p.evaluate("[...document.querySelectorAll('#vorlagen img')].map((i) => i.complete && i.naturalWidth)"); check(all(kahl[:3]), 'Bilder der Haustypen sind da')
    ids = p.evaluate("[...document.querySelectorAll('#vorlagen .opt')].map((b) => b.dataset.v)")
    for v in ids:
        p.evaluate(f"document.querySelector('#vorlagen .opt[data-v=\"{v}\"]').click()"); fertig(p); z = zustand(p); p.screenshot(path=f'{OUT}/haus_{v}.png')
        if z['pr'] or z['h']: check(False, f'Haustyp {v}: {z["pr"]} {z["h"]}')
    check(len(ids) == 10, f'{len(ids)} Haustypen durchgeklickt')
    p.evaluate("document.querySelector('#vorlagen .opt[data-v=\"efh\"]').click()"); fertig(p)
    # Maße
    auf(p, 2); setze(p, '[data-k="haus.l"] input[type=text]', '12,5'); check(zustand(p)['p']['haus']['l'] == 12.5, 'Länge mit Komma eingetippt')
    p.click('[data-z="haus.g"] button[data-d="1"]'); fertig(p); check(zustand(p)['p']['haus']['g'] == 2, 'zweites Geschoss'); p.click('#btnZurueck'); fertig(p); check(zustand(p)['p']['haus']['g'] == 1, 'zurückgenommen')
    setze(p, '[data-k="haus.l"] input[type=text]', '99'); check(zustand(p)['p']['haus']['l'] == 24, 'unmögliche Länge wird auf 24 m begrenzt'); p.click('#btnZurueck'); fertig(p)
    # Dach
    auf(p, 3)
    for f in p.evaluate("[...document.querySelectorAll('#dachform .opt')].map((b) => b.dataset.v)"):
        p.click(f'#dachform [data-v="{f}"]'); fertig(p); z = zustand(p); check(z['p']['dach']['form'] == f and not z['pr'], f'Dachform {f} {z["p"]["dach"]["neigung"]}° {z["pr"] or ""}')
        if f in ('sattel', 'krueppel', 'pult'):
            for d in p.evaluate("[...document.querySelectorAll('#dachrichtung button')].map((b) => b.dataset.v)"):
                p.click(f'#dachrichtung [data-v="{d}"]'); fertig(p)
                if zustand(p)['pr']: check(False, f'Dachform {f}, Richtung {d}: {zustand(p)["pr"]}')
            p.click('#dachrichtung [data-v="0"]'); fertig(p)
    p.click('#dachform [data-v="sattel"]'); fertig(p)
    for d in ('schiefer', 'reet', 'blech', 'glatt', 'pfannen'):
        p.click(f'#deckung [data-v="{d}"]'); fertig(p); z = zustand(p)
        if z['pr']: check(False, f'Deckung {d}: {z["pr"]}')
    check(True, 'fünf Dachdeckungen')
    while p.locator('#gauben .weg').count(): p.locator('#gauben .weg').first.click(); fertig(p)
    for g in ('schlepp', 'sattel', 'flach', 'zwerch'):
        p.click(f'#gaubeNeu [data-v="{g}"]'); fertig(p); z = zustand(p); check(len(z['p']['gauben']) == 1 and not z['pr'], f'Gaube {g} {z["h"] or ""} {z["pr"] or ""}'); p.click('#gauben .weg'); fertig(p)
    # Fassade
    auf(p, 4); check(zustand(p)['sicht'] == 'fassade', 'Schritt Fassade zeigt die Fassadenansicht')
    for m in ('klinker', 'fachwerk', 'holz', 'putz'):
        p.click(f'#matUnten [data-v="{m}"]'); fertig(p); p.click(f'#matOben [data-v="{m}"]'); fertig(p); z = zustand(p)
        if z['pr']: check(False, f'Fassade {m}: {z["pr"]}')
    for f in ('sprossen', 'zwei', 'eins', 'kreuz'):
        p.click(f'#fensterart [data-v="{f}"]'); fertig(p)
        if zustand(p)['pr']: check(False, f'Fensterform {f}')
    check(True, 'vier Fassaden und vier Fensterformen')
    # Fenster antippen, ziehen, ändern, kopieren, löschen
    def oe(n): return p.evaluate("(n) => { const r = document.querySelector(`#fassade .oe[data-nr='${n}']`).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }", n)
    vor = p.locator('#fassade .oe').count(); x, y = oe(0); p.mouse.move(x, y); p.mouse.down(); p.mouse.move(x + 25, y, steps=4); p.mouse.move(x + 60, y, steps=6); p.mouse.up(); fertig(p); z = zustand(p); S = z['p']['seiten']['v']
    check(S['auto'] is False and len(S['liste']) == vor and z['wahl'] is not None, f'Fenster gezogen, {vor} Öffnungen bleiben'); x2, y2 = oe(z['wahl']); check(abs(x2 - x - 60) < 14, f'Fenster steht, wo es losgelassen wurde ({x2 - x:.0f} px)')
    p.click('#oArt [data-v="terrasse"]'); fertig(p); z = zustand(p); check(z['p']['seiten']['v']['liste'][z['wahl']]['a'] == 'terrasse', 'Fenster wird Terrassentür')
    p.click('#oKopie'); fertig(p); check(len(zustand(p)['p']['seiten']['v']['liste']) == vor + 1, 'Kopie'); p.click('#oWeg'); fertig(p); check(len(zustand(p)['p']['seiten']['v']['liste']) == vor, 'gelöscht')
    for a in ('fenster', 'tuer', 'terrasse', 'tor', 'rund'):
        k = p.locator(f'#oNeu [data-v="{a}"]')
        if k.count(): k.click(); fertig(p)
        if zustand(p)['pr']: check(False, f'neue Öffnung {a}: {zustand(p)["pr"]}')
    p.screenshot(path=f'{OUT}/fassade.png'); p.mouse.click(*[p.evaluate("document.querySelector('#fassade').getBoundingClientRect().x") + 8, 400]); p.click('#oAuto'); fertig(p); check(zustand(p)['p']['seiten']['v']['auto'] is True, 'wieder selbst verteilt')
    for s in ('r', 'h', 'l', 'v'): p.click(f'#seite [data-v="{s}"]'); p.wait_for_timeout(120)
    p.evaluate("document.querySelector('[data-haken=\"fassade.laeden\"]').click()"); fertig(p); check(zustand(p)['p']['fassade']['laeden'] and not zustand(p)['pr'], 'Fensterläden')
    # Anbauten und Balkone
    auf(p, 5); check(zustand(p)['sicht'] == 'haus', 'danach wieder das ganze Haus')
    for a in ('anbau', 'quer', 'garage', 'winter', 'carport', 'balkon'):
        p.click(f'#anbauNeu [data-v="{a}"]'); fertig(p); z = zustand(p); liste = z['p']['balkone' if a == 'balkon' else 'anbauten']; check(len(liste) == 1 and not z['pr'], f'{a} an Seite {liste[0]["seite"]} {z["h"] or ""} {z["pr"] or ""}')
        for s in ('v', 'h', 'l', 'r'):
            p.click(f'.karte [data-wahl$=".seite"] [data-v="{s}"]'); fertig(p)
            if zustand(p)['pr']: check(False, f'{a} Seite {s}: {zustand(p)["pr"]}')
        p.click('.karte .weg'); fertig(p)
    # Garten, Schrift
    auf(p, 6); p.click('#baeume [data-v="viele"]'); fertig(p); p.click('#btnBaeume'); fertig(p); p.fill('[data-text="text.vorn"]', 'Familie Muster'); p.wait_for_timeout(500); fertig(p); p.fill('[data-text="text.nummer"]', '12a'); p.wait_for_timeout(500); fertig(p)
    p.fill('[data-text="text.unten1"]', 'Zur Einweihung'); p.wait_for_timeout(500); fertig(p); z = zustand(p); check(z['p']['text'] == {'vorn': 'Familie Muster', 'nummer': '12a', 'unten1': 'Zur Einweihung', 'unten2': ''} and not z['h'] and not z['pr'], f'Schriften {z["h"] or ""}')
    # Farben und Druck
    auf(p, 7); p.click('.fach[data-k="dach"]'); p.click('#palette button[data-id="schwarz"]'); fertig(p); check('Schwarz' in ' '.join(zustand(p)['fil']), f'Dach umgefärbt: {zustand(p)["fil"]}')
    for g in ('80', '180', '120'): setze(p, '[data-k="groesse"] input[type=text]', g); check(not zustand(p)['pr'], f'Größe {g} mm {zustand(p)["h"] or ""}')
    for s in ('0.12', '0.2', '0.16'): p.click(f'#schicht [data-v="{s}"]'); fertig(p)
    p.click('#btnFenster'); fertig(p); check(zustand(p)['licht'], 'neu dekoriert, Licht geht an'); p.wait_for_timeout(700); p.screenshot(path=f'{OUT}/licht.png')
    # Ansichten
    for v in ('platte', 'fassade', 'haus'): p.click(f'#ansicht [data-v="{v}"]'); p.wait_for_timeout(400); p.screenshot(path=f'{OUT}/ansicht_{v}.png')
    p.click('#btnOffen'); p.wait_for_timeout(900); p.screenshot(path=f'{OUT}/offen.png'); p.click('#btnOffen'); p.wait_for_timeout(600); p.click('#btnLicht')
    # Dateien
    vorher = json.dumps(zustand(p)['p'], sort_keys=True)
    for knopf, endung in (('#btnLaden', '.3mf'), ('#dlStl', '_STL.zip'), ('#dlRep', '_Pruefbericht.txt'), ('#dlBild', '_beleuchtet.png'), ('#btnSave', '_Einstellungen.json')):
        with p.expect_download(timeout=90000) as d: p.evaluate(f"document.querySelector('{knopf}').click()")
        f = f'{OUT}/haus{endung}'; d.value.save_as(f); g = os.path.getsize(f); check(d.value.suggested_filename.endswith(endung) and g > 500, f'{d.value.suggested_filename} ({g // 1024} KB)'); p.wait_for_timeout(300)
        if endung == '.3mf': q = zipfile.ZipFile(f); check(q.testzip() is None and 'Metadata/plate_1.png' in q.namelist(), 'Projektdatei mit Vorschaubild')
    check('ohne Fehler' in open(f'{OUT}/haus_Pruefbericht.txt').read(), 'Prüfbericht ohne Fehler')
    p.click('#btnLink'); p.wait_for_timeout(300); link = p.evaluate('navigator.clipboard.readText()'); q = ctx.new_page(); q.on('pageerror', lambda e: fehler.append(str(e))); q.goto(link); fertig(q)
    check(json.dumps(zustand(q)['p'], sort_keys=True) == vorher, f'Link öffnet dasselbe Haus ({len(link)} Zeichen)'); q.close()
    p.evaluate("document.querySelector('#vorlagen .opt[data-v=\"villa\"]').click()"); fertig(p); p.set_input_files('#fileLoad', f'{OUT}/haus_Einstellungen.json'); p.wait_for_timeout(300); fertig(p); check(json.dumps(zustand(p)['p'], sort_keys=True) == vorher, 'gespeicherte Einstellungen geladen')
    p.reload(); fertig(p); check(json.dumps(zustand(p)['p'], sort_keys=True) == vorher, 'Stand bleibt nach dem Neuladen')
    open(f'{OUT}/falsch.json', 'w').write('{"a": 1}'); p.set_input_files('#fileLoad', f'{OUT}/falsch.json'); p.wait_for_timeout(300); check('passt nicht' in p.inner_text('#toast') and json.dumps(zustand(p)['p'], sort_keys=True) == vorher, 'falsche Datei wird abgelehnt')
    # Rechenprozess antwortet nicht: neu starten und die letzte Änderung zurücknehmen
    p.evaluate("() => { const S = window.__hg; S.frist = 1200; S.worker = { postMessage() {}, addEventListener() {}, removeEventListener() {}, terminate() {} }; }"); auf(p, 2); p.click('[data-z="haus.g"] button[data-d="1"]'); p.wait_for_timeout(2600); p.evaluate("window.__hg.frist = 0"); fertig(p); p.wait_for_timeout(300)
    check(json.dumps(zustand(p)['p'], sort_keys=True) == vorher and 'zurückgenommen' in p.inner_text('#toast'), 'hängender Rechenprozess wird neu gestartet, Änderung zurückgenommen')
    # Adresssuche
    auf(p, 1); p.fill('#adresse', 'Fichtenweg 1, Musterstadt'); p.click('#btnSuche'); p.wait_for_selector('.lageplan', timeout=30000); p.wait_for_timeout(600); p.screenshot(path=f'{OUT}/adresse.png')
    check(p.locator('.lageplan .haupt').count() == 1 and 'Krüppelwalm' in p.inner_text('.plantext') and 'GeoBasis-DE' in p.inner_text('#treffer') and 'OpenStreetMap' in p.inner_text('#treffer'), 'Lageplan mit Haus, Maßen und Quellen')
    p.click('#hausNehmen'); fertig(p); z = zustand(p); H = z['p']['haus']; check(H['l'] == 9.8 and H['b'] == 10.3 and H['g'] == 2 and z['p']['anbauten'][0]['seite'] == 'v' and z['p']['seiten']['l']['n'] == 0 and 'GeoBasis' in z['p']['quelle'] and not z['pr'], f'Haus übernommen: {H}')
    p.evaluate("[...document.querySelectorAll('.lageplan .p')][2].dispatchEvent(new MouseEvent('click', {bubbles: true}))"); p.evaluate("[...document.querySelectorAll('.lageplan .g:not(.haupt)')].slice(-1)[0].dispatchEvent(new MouseEvent('click', {bubbles: true}))"); p.wait_for_timeout(200); check(p.locator('.lageplan .haupt').count() == 1, 'anderes Gebäude angetippt')
    for ort, was, wort in (('viele', 'mehrere Treffer', 'Fichtenweg'), ('nichts', 'unbekannte Adresse', 'nicht zu finden'), ('leer', 'Neubau ohne 3D-Daten', 'kein amtliches 3D-Gebäude')):
        stand['ort'] = ort; p.fill('#adresse', f'Beispielstraße 5 {ort}'); p.click('#btnSuche'); p.wait_for_function("(w) => document.querySelector('#treffer').innerText.includes(w)", arg=wort, timeout=30000); check(True, was)
        if ort == 'viele': p.locator('.trefferliste button').first.click(); p.wait_for_selector('.lageplan', timeout=30000); check(True, 'Treffer angetippt, Lageplan da')
    check(not fehler, f'keine Fehler in der Konsole {fehler[:3] if fehler else ""}'); vorher_f = len(fehler)
    stand['ort'] = 'eins'; stand['aus'] = {'adresse'}; p.fill('#adresse', 'Fichtenweg 2, Musterstadt'); p.click('#btnSuche'); p.wait_for_function("document.querySelector('#treffer').innerText.includes('nicht erreichbar')", timeout=30000); check(True, 'Adressdienst gestört: verständliche Meldung')
    stand['aus'] = {'strassen'}; p.click('#btnSuche'); p.wait_for_selector('.lageplan', timeout=30000); p.wait_for_timeout(500); check(p.locator('.lageplan .haupt').count() == 1, 'ohne Straßennamen geht es auch')
    br.close()
print('\n' + (f'{len(mist)} Punkte offen: {mist}' if mist else 'alles in Ordnung')); sys.exit(1 if mist else 0)

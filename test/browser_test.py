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
    # Dachfenster: Knopf, Seite, Karte löschen, in der Fassade ziehen
    for f in ('sattel', 'walm', 'mansard', 'flach', 'pult', 'sattel'):
        p.click(f'#dachform [data-v="{f}"]'); fertig(p)
        p.click('#dachfensterNeu'); fertig(p); z = zustand(p); check(len(z['p']['dachfenster']) == 1 and not z['pr'] and p.evaluate("window.__hg.erg.teile.filter((t) => t.id.startsWith('fenster')).length") == 1, f'Dachfenster im Dach {f} {z["h"] or ""}')
        if f != 'sattel' or p.locator('#dachfenster .weg').count() and False: p.click('#dachfenster .weg'); fertig(p)
        elif len(z['p']['dachfenster']) and z['p']['dachfenster'][0]['seite'] == 'h' and f == 'sattel': pass
        while p.locator('#dachfenster .weg').count() and f != 'ende': p.locator('#dachfenster .weg').first.click(); fertig(p)
    p.click('#dachform [data-v="sattel"]'); fertig(p); p.click('#dachfensterNeu'); fertig(p); p.click('#dachfensterNeu'); fertig(p); z = zustand(p); check([f['seite'] for f in z['p']['dachfenster']] == ['h', 'h'], 'zwei Dachfenster hinten nebeneinander')
    p.click('#ansicht [data-v="fassade"]'); p.evaluate("window.__hg.seite = 'h'"); p.click('#ansicht [data-v="haus"]'); p.click('#ansicht [data-v="fassade"]'); p.wait_for_timeout(200)
    r = p.evaluate("(() => { const r = document.querySelector('#fassade .df').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()"); vorher_x = zustand(p)['p']['dachfenster'][0]
    p.mouse.move(*r); p.mouse.down(); p.mouse.move(r[0] - 30, r[1] + 5, steps=4); p.mouse.move(r[0] - 70, r[1] + 12, steps=5); p.mouse.up(); fertig(p); z = zustand(p); n = z['p']['dachfenster'][0]; check(n['x'] < vorher_x['x'] - 0.03 and n['y'] < vorher_x['y'] and not z['pr'], f'Dachfenster gezogen: {vorher_x["x"]} → {n["x"]}, {vorher_x["y"]} → {n["y"]}')
    p.screenshot(path=f'{OUT}/dachfenster.png'); p.click('#ansicht [data-v="haus"]')
    while p.locator('#dachfenster .weg').count(): p.locator('#dachfenster .weg').first.click(); fertig(p)
    p.evaluate("window.__hg.seite = 'v'")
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
    p.click('#seite [data-v="r"]'); p.wait_for_timeout(150); p.click('#mitNachbar'); fertig(p); z = zustand(p); check(z['p']['haus']['brand'] == 'r' and not z['pr'] and not p.evaluate("window.__hg.plan.waende.find((w) => w.id === 'r').oeffnungen.length") and p.locator('#seitenfeld .zahlzeile').count() == 0, 'Nachbarhaus an der rechten Wand: keine Fenster'); p.click('#mitNachbar'); fertig(p); check(zustand(p)['p']['haus']['brand'] == '' and p.locator('#seitenfeld .zahlzeile').count() == 1, 'wieder frei'); p.click('#seite [data-v="v"]'); p.wait_for_timeout(150)
    # Anbauten und Balkone
    auf(p, 5); check(zustand(p)['sicht'] == 'haus', 'danach wieder das ganze Haus')
    for a in ('anbau', 'quer', 'garage', 'winter', 'carport', 'erker', 'balkon'):
        p.click(f'#anbauNeu [data-v="{a}"]'); fertig(p); z = zustand(p); liste = z['p']['balkone' if a == 'balkon' else 'anbauten']; check(len(liste) == 1 and not z['pr'], f'{a} an Seite {liste[0]["seite"]} {z["h"] or ""} {z["pr"] or ""}')
        for s in ('v', 'h', 'l', 'r'):
            p.click(f'#st5 .karte [data-wahl$=".seite"] [data-v="{s}"]'); fertig(p)
            if zustand(p)['pr']: check(False, f'{a} Seite {s}: {zustand(p)["pr"]}')
        p.click('#st5 .karte .weg'); fertig(p)
    for v in ('giebel', 'pult', 'flach', 'kein'): p.click(f'#vordach [data-v="{v}"]'); fertig(p); z = zustand(p); check(not z['pr'] and p.evaluate("window.__hg.erg.teile.filter((t) => t.id.startsWith('vordach')).length") == (0 if v == 'kein' else 1), f'Vordach {v} {z["h"] or ""}')
    # Nebengebäude: anlegen, auf dem Grundstück ziehen, drehen, Haus Wand an Wand, löschen
    for a in ('garage', 'schuppen', 'carport', 'haus'):
        p.click(f'#nebenNeu [data-v="{a}"]'); fertig(p); z = zustand(p); check(z['p']['neben'][-1]['art'] == a and not z['pr'] and p.evaluate('window.__hg.plan.neben.length') == len(z['p']['neben']), f'{a} auf dem Grundstück')
    p.screenshot(path=f'{OUT}/neben.png')
    p.evaluate("document.querySelector('#grundstueck').scrollIntoView({ block: 'center' })"); p.wait_for_timeout(200)
    r = p.evaluate("(() => { const r = document.querySelector('#grundstueck .nb[data-i=\"0\"]').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()"); alt = zustand(p)['p']['neben'][0]
    p.mouse.move(*r); p.mouse.down(); p.mouse.move(r[0], r[1] - 12, steps=3); p.mouse.move(r[0] + 6, r[1] - 34, steps=4); p.mouse.up(); fertig(p); z = zustand(p); check(z['p']['neben'][0]['y'] > alt['y'] + 0.8 and not z['pr'], f'Garage gezogen: y {alt["y"]} → {z["p"]["neben"][0]["y"]} m')
    setze(p, '[data-k="neben.0.w"] input[type=text]', '15'); check(zustand(p)['p']['neben'][0]['w'] == 15 and not zustand(p)['pr'], 'Garage um 15° gedreht')
    p.click('[data-wahl="neben.3.an"] [data-v="l"]'); fertig(p); z = zustand(p); check(p.evaluate("[...window.__hg.plan.brand].join('')") == 'l' and not z['pr'] and not p.evaluate("window.__hg.plan.waende.find((w) => w.id === 'l').oeffnungen.length"), 'Nachbarhaus links Wand an Wand, dort keine Fenster'); check(abs(p.evaluate('window.__hg.plan.neben.find((n) => n.nr === 3).T.y')) < 0.01, 'Nachbarhaus steht bündig'); p.click('[data-wahl="neben.3.an"] [data-v=""]'); fertig(p); check(p.evaluate('window.__hg.plan.brand.size') == 0 and not zustand(p)['pr'], 'Nachbarhaus wieder frei'); p.click('[data-wahl="neben.3.an"] [data-v="l"]'); fertig(p)
    p.screenshot(path=f'{OUT}/doppelhaus.png')
    while p.locator('#neben .weg').count(): p.locator('#neben .weg').first.click(); fertig(p)
    check(not zustand(p)['p']['neben'] and not zustand(p)['h'], 'Nebengebäude wieder weg')
    # Garten, Schrift
    auf(p, 6); p.click('#baeume [data-v="viele"]'); fertig(p); p.click('#btnBaeume'); fertig(p); p.fill('[data-text="text.vorn"]', 'Familie Muster'); p.wait_for_timeout(500); fertig(p); p.fill('[data-text="text.nummer"]', '12a'); p.wait_for_timeout(500); fertig(p)
    p.fill('[data-text="text.unten1"]', 'Zur Einweihung'); p.wait_for_timeout(500); fertig(p); z = zustand(p); check(z['p']['text'] == {'vorn': 'Familie Muster', 'nummer': '12a', 'unten1': 'Zur Einweihung', 'unten2': ''} and not z['h'] and not z['pr'], f'Schriften {z["h"] or ""}')
    for g in ('zaun', 'mauer', 'keine', 'hecke'): p.click(f'#grenze [data-v="{g}"]'); fertig(p); z = zustand(p); n = p.evaluate("window.__hg.erg.teile.filter((t) => t.id.startsWith('grenze')).length"); check(not z['pr'] and (n > 3) == (g in ('zaun', 'mauer')), f'Grenze {g}: {n} Streifen {z["h"] or ""}')
    p.click('#auto [data-v="kombi"]'); fertig(p); check('Für das Auto fehlt' in ' '.join(zustand(p)['h']), 'Auto ohne Einfahrt: Hinweis'); auf(p, 5); p.click('#nebenNeu [data-v="garage"]'); fertig(p)
    for a in ('klein', 'kombi', 'bus'): auf(p, 6); p.click(f'#auto [data-v="{a}"]'); fertig(p); z = zustand(p); check(not z['pr'] and p.evaluate("window.__hg.erg.teile.some((t) => t.id === 'auto')"), f'Auto {a} in der Einfahrt')
    for w in ('schnee', 'fenster', 'kette'): p.click(f'[data-haken="winter.{w}"]'); fertig(p); z = zustand(p); check(z['p']['winter'][w] and not z['pr'], f'Winter: {w} {z["rw"]["wechsel"]} Farbwechsel, {z["fil"]}')
    p.click('#btnLicht'); p.wait_for_timeout(700); p.screenshot(path=f'{OUT}/winter.png'); p.click('#btnLicht')
    with p.expect_download(timeout=90000) as d: p.evaluate("document.querySelector('#btnLaden').click()")
    f = f'{OUT}/winter.3mf'; d.value.save_as(f); check(zipfile.ZipFile(f).testzip() is None and os.path.getsize(f) > 100000, 'Projektdatei mit Schnee'); p.wait_for_timeout(300)
    for w in ('schnee', 'fenster', 'kette'): p.click(f'[data-haken="winter.{w}"]'); fertig(p)
    p.click('#auto [data-v="kein"]'); fertig(p); auf(p, 5); p.click('#neben .weg'); fertig(p)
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
    # Adresssuche: Haus mit echtem Grundriss, echten Dachflächen und Gelände
    auf(p, 1); p.fill('#adresse', 'Fichtenweg 1, Musterstadt'); p.click('#btnSuche'); p.wait_for_selector('.lageplan', timeout=30000); p.wait_for_function("document.querySelector('.plantext').innerText.includes('eben')", timeout=30000); p.wait_for_timeout(600); p.screenshot(path=f'{OUT}/adresse.png')
    check(p.locator('.lageplan .haupt').count() == 1 and 'Walmdach 34°' in p.inner_text('.plantext') and 'änderst du sie in Schritt 3' in p.inner_text('.plantext') and 'GeoBasis-DE' in p.inner_text('#treffer') and 'OpenStreetMap' in p.inner_text('#treffer'), 'Lageplan mit Haus, Maßen und Quellen, Gelände fast eben')
    p.click('#hausNehmen'); fertig(p); z = zustand(p); H = z['p']['haus']; check('echt' not in H and H['l'] == 9.8 and H['b'] == 10.3 and z['p']['dach']['form'] == 'walm' and len(z['p']['anbauten']) == 1 and z['p']['garten']['hang'] == {'x': 0, 'y': 0} and 'GeoBasis' in z['p']['quelle'] and not z['pr'] and not z['h'], f'Haus übernommen, die einfache Fassung trifft es: {H["l"]} × {H["b"]} m')
    auf(p, 3); p.click('#fassungWahl [data-v="echt"]'); fertig(p); z = zustand(p); H = z['p']['haus']; check(abs(H['l'] - 9.6) < 0.1 and abs(H['b'] - 12.4) < 0.1 and len(H['echt']['F']) == 4 and not z['p']['anbauten'] and not z['pr'] and not z['h'], f'umgestellt auf die echten Dachflächen: {H["l"]} × {H["b"]} m')
    check(p.evaluate("window.__hg.plan.waende.find((w) => w.id === 'l').oeffnungen.length") == 0 and p.evaluate("window.__hg.plan.waende.filter((w) => w.seite === 'r').some((w) => w.oeffnungen.length)"), 'an der Wand zum Nachbarhaus keine Fenster')
    check(p.is_visible('#fassungWahl') and p.is_visible('#dachwahl') and not p.is_visible('#dachform') and not p.is_visible('#rNeigung'), 'Schritt Dach: Wahl zwischen echt und vereinfacht, dazu das Dach von oben')
    # Dachform je Dachteil: antippen, Form wählen, Regler, zurück zum Original
    teile = lambda: p.evaluate("window.__hg.teile.map((k) => ({ key: k.key, name: k.name, form: k.form, neigung: k.neigung, traufe: k.traufe, dreh: k.dreh, neu: k.neu }))"); original = json.dumps(zustand(p)['p']['haus'], sort_keys=True); T = teile(); check([t['form'] for t in T] == ['walm', 'flach'] and p.locator('#dachbild [data-teil]').count() == 2 and p.locator('#teilChips button').all_text_contents() == ['Hauptdach', 'Anbau vorn'] and p.locator('#teilform .opt').count() == 8 and p.locator('#teilform [aria-pressed="true"] small').inner_text() == 'Walmdach' and not p.is_visible('#teilwerte .regler'), f'zwei Dachteile erkannt: {[(t["name"], t["form"]) for t in T]}')
    ort = p.evaluate("(() => { const r = document.querySelector('#dachbild [data-teil=\"1_0\"]').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()"); p.mouse.click(*ort); p.wait_for_timeout(200); check(p.evaluate('window.__hg.teil') == '1_0' and p.get_attribute('#teilChips [data-teil="1_0"]', 'aria-pressed') == 'true' and p.locator('#teilform [aria-pressed="true"] small').inner_text() == 'Flachdach', 'Anbau im Dachbild angetippt')
    for f in ('sattel', 'pult', 'walm', 'krueppel', 'mansard', 'zelt', 'flach'):
        p.click(f'#teilform [data-v="{f}"]'); fertig(p); z = zustand(p); T = teile(); check(T[1]['form'] == f and T[0]['form'] == 'walm' and T[1]['neu'] and not T[0]['neu'] and z['p']['haus']['formen']['1_0']['form'] == f and 'basis' in z['p']['haus'] and not z['pr'] and all('Hausnummer' in h for h in z['h']), f'Anbau mit {f}, das Hauptdach bleibt {z["pr"] or ""} {z["h"] or ""}')
    p.click('#teilform [data-v="walm"]'); fertig(p); setze(p, '[data-k="teil.neigung"] input[type=text]', '28'); setze(p, '[data-k="teil.traufe"] input[type=text]', '3'); T = teile(); check(T[1]['neigung'] == 28 and T[1]['traufe'] == 3 and not zustand(p)['pr'], 'Dachneigung und Traufe des Anbaus gestellt'); p.wait_for_timeout(300); p.screenshot(path=f'{OUT}/dachteil.png')
    p.click('#teilChips [data-teil="0_0"]'); p.click('#teilform [data-v="sattel"]'); fertig(p); vorn = teile()[0]['dreh']; p.click(f'#teilwerte [data-wahl="teil.dreh"] [data-v="{1 - vorn}"]'); fertig(p); T = teile(); check(T[0]['form'] == 'sattel' and T[0]['dreh'] == 1 - vorn and T[1]['form'] == 'walm' and T[1]['neigung'] == 28 and not zustand(p)['pr'], 'Hauptdach wird Satteldach, First gedreht, der Anbau behält sein Dach'); p.screenshot(path=f'{OUT}/dachteil_sattel.png')
    vorher = json.dumps(zustand(p)['p'], sort_keys=True); p.click('#btnLink'); p.wait_for_timeout(300); link = p.evaluate('navigator.clipboard.readText()'); q = ctx.new_page(); q.on('pageerror', lambda e: fehler.append(str(e))); q.goto(link); fertig(q); check(json.dumps(zustand(q)['p'], sort_keys=True) == vorher, f'Link mit geänderten Dachteilen ({len(link)} Zeichen)'); q.close()
    p.click('#btnZurueck'); fertig(p); check(teile()[0]['dreh'] == vorn, 'First zurückgenommen'); p.click('#teilform [data-v=""]'); fertig(p); T = teile(); check(T[0]['form'] == 'walm' and not T[0]['neu'] and T[1]['form'] == 'walm' and T[1]['neu'], 'Hauptdach wieder Original, der Anbau bleibt geändert'); p.click('#teilChips [data-teil="1_0"]'); p.click('#teilform [data-v=""]'); fertig(p); check(json.dumps(zustand(p)['p']['haus'], sort_keys=True) == original and not p.is_visible('#teilwerte .regler'), 'alles wieder Original: genau das Dach aus der Suche')
    p.click('#fassungWahl [data-v="einfach"]'); fertig(p); z = zustand(p); H = z['p']['haus']; check(H['l'] == 9.8 and H['b'] == 10.3 and 'echt' not in H and H['g'] == 2 and z['p']['anbauten'][0]['seite'] == 'v' and z['p']['seiten']['l']['n'] == 0 and H['brand'] == 'l' and z['p']['dach']['form'] == 'walm' and p.is_visible('#dachform') and not z['pr'], f'vereinfacht: {H}')
    p.click('#dachform [data-v="sattel"]'); fertig(p); p.click('#fassungWahl [data-v="echt"]'); fertig(p); z = zustand(p); check(len(z['p']['haus']['echt']['F']) == 4 and z['p']['fassung']['dach']['form'] == 'sattel' and not z['pr'], 'zurück zu den echten Dachflächen, die andere Fassung behält ihre Änderung')
    for sel, was, zahl in (("#gaubeNeu [data-v='schlepp']", 'Gaube', 'gauben'), ('#dachfensterNeu', 'Dachfenster', 'dachfenster')): p.click(sel); fertig(p); z = zustand(p); check(p.evaluate(f'window.__hg.plan.{zahl}.length') == 1 and not z['pr'] and not z['h'], f'{was} auf den echten Dachflächen')
    auf(p, 5)
    for a, zahl in (('garage', 'anbauten'), ('carport', 'carports'), ('erker', 'anbauten'), ('balkon', 'balkone')):
        da = p.evaluate(f'window.__hg.plan.{zahl}.length'); p.click(f'#anbauNeu [data-v="{a}"]'); fertig(p); z = zustand(p); check(p.evaluate(f'window.__hg.plan.{zahl}.length') == da + 1 and not z['pr'], f'{a} am echten Haus {z["h"] or ""}')
    p.screenshot(path=f'{OUT}/echt.png')
    while p.locator('#anbauten .weg, #balkone .weg').count(): p.locator('#anbauten .weg, #balkone .weg').first.click(); fertig(p)
    # Fenster von einer Wand auf eine andere ziehen, die weiter hinten steht
    auf(p, 4); p.click('#seite [data-v="v"]'); p.wait_for_timeout(200); W = p.evaluate("window.__hg.bild.waende.map((q) => [q.w.id, q.w.oeffnungen.map((o) => [o.nr, o.a, o.g])])"); check(len(W) == 2, f'zwei Wände auf der Vorderseite {[w[0] for w in W]}')
    n = next(o[0] for w in W if w[0] == 'v2' for o in w[1] if o[1] == 'fenster'); x, y = oe(n); m = next(o[0] for w in W if w[0] == 'v' for o in w[1] if o[2] == 1); x1, y1 = oe(m); p.mouse.move(x, y); p.mouse.down(); p.mouse.move(x, y - 60, steps=4); p.mouse.move(x, y1 + 3, steps=6); p.mouse.up(); fertig(p); z = zustand(p)
    frei = p.evaluate("(n) => window.__hg.plan.waende.filter((w) => w.oeffnungen.some((o) => o.nr === n) && w.seite === 'v').map((w) => w.id)", n); vorn = z['p']['seiten']['v']; check(not vorn['auto'] and not z['pr'] and frei in (['v'], ['v2']), f'Fenster gezogen, sitzt jetzt an Wand {frei}')
    k = p.locator('#fassade .oe').count(); x, y = oe(m); p.mouse.move(x, y); p.mouse.down(); p.mouse.move(x, y - 40, steps=4); p.mouse.move(x, y - 190, steps=6); p.mouse.up(); fertig(p); check(p.locator('#fassade .oe').count() == k and 'kein Platz' in p.inner_text('#toast'), 'Fenster ins Dach gezogen: springt zurück, mit Meldung')
    for a in ('fenster', 'rund'): p.click(f'#oNeu [data-v="{a}"]'); fertig(p); check(not zustand(p)['pr'], f'neue Öffnung {a} am echten Haus')
    p.screenshot(path=f'{OUT}/fassade_echt.png'); p.evaluate("document.querySelector('#oAuto').click()"); fertig(p)
    vorher = json.dumps(zustand(p)['p'], sort_keys=True); p.click('#btnLink'); p.wait_for_timeout(400); link = p.evaluate('navigator.clipboard.readText()'); q = ctx.new_page(); q.on('pageerror', lambda e: fehler.append(str(e))); q.goto(link); fertig(q); check(json.dumps(zustand(q)['p'], sort_keys=True) == vorher, f'Link mit echtem Haus und beiden Fassungen ({len(link)} Zeichen)'); q.close()
    # Hang: von Hand, dann aus den Geländedaten
    auf(p, 6); setze(p, '[data-k="garten.hang.y"] input[type=text]', '-14'); z = zustand(p); check(p.evaluate('!!window.__hg.plan.hang') and p.evaluate("window.__hg.plan.waende.some((w) => w.oeffnungen.some((o) => o.g === -1))") and 'fällt nach hinten ab' in p.inner_text('#hangHinweis') and not z['pr'], f'Hang nach hinten: Untergeschoss mit Fenstern {z["h"] or ""}')
    setze(p, '[data-k="garten.hang.x"] input[type=text]', '9'); check(not zustand(p)['pr'], 'Hang schräg'); p.click('#ansicht [data-v="haus"]'); p.wait_for_timeout(300); p.screenshot(path=f'{OUT}/hang.png')
    for g in ('zaun', 'mauer', 'hecke'): p.click(f'#grenze [data-v="{g}"]'); fertig(p); check(not zustand(p)['pr'], f'{g} am Hang')
    auf(p, 4); p.click('#seite [data-v="h"]'); p.wait_for_timeout(300); p.screenshot(path=f'{OUT}/fassade_hang.png'); k = p.evaluate("window.__hg.plan.waende.flatMap((w) => (w.seite === 'h' ? w.oeffnungen : [])).find((o) => o.g === -1)?.nr ?? null")
    if k is not None: x, y = oe(k); p.mouse.move(x, y); p.mouse.down(); p.mouse.move(x + 12, y, steps=4); p.mouse.move(x + 26, y, steps=4); p.mouse.up(); fertig(p); z = zustand(p); check(z['p']['seiten']['h']['liste'][k]['g'] == -1 and not z['pr'], 'Fenster im Untergeschoss verschoben'); p.evaluate("document.querySelector('#oAuto').click()"); fertig(p)
    stand['hang'] = (0.07, -0.09); auf(p, 1); p.click('#btnSuche'); p.wait_for_function("document.querySelector('.plantext') && document.querySelector('.plantext').innerText.includes('Hang: fällt')", timeout=30000); t = p.inner_text('.plantext'); p.click('#hausNehmen'); fertig(p); z = zustand(p); h = z['p']['garten']['hang']; check(abs((h['x'] ** 2 + h['y'] ** 2) ** 0.5 - 11.4) < 0.7 and not z['pr'] and 'DGM5' in z['p']['quelle'], f'Hang aus den Geländedaten: {h}'); p.wait_for_timeout(300); p.screenshot(path=f'{OUT}/adresse_hang.png')
    vorher_f = len(fehler); stand['hang'] = None; stand['aus'] = {'gelaende'}; p.click('#btnSuche'); p.wait_for_function("document.querySelector('.plantext') && document.querySelector('.plantext').innerText.includes('nicht zu laden')", timeout=30000); check(True, 'Geländedienst gestört: verständliche Meldung'); del fehler[vorher_f:]; stand['aus'] = set(); p.click('#btnSuche'); p.wait_for_function("document.querySelector('.plantext') && document.querySelector('.plantext').innerText.includes('eben')", timeout=30000)
    p.evaluate("[...document.querySelectorAll('.lageplan .p')][2].dispatchEvent(new MouseEvent('click', {bubbles: true}))"); tippe = lambda g: (p.evaluate("(g) => document.querySelector(`.lageplan .g[data-g='${g}']`).dispatchEvent(new MouseEvent('click', { bubbles: true }))", g), p.wait_for_timeout(120))
    # weitere Gebäude antippen: Garage und Doppelhaushälfte dazu, wieder weg, Haupthaus wechseln
    for g in (2, 3): tippe(g)
    check(p.locator('.lageplan .dazu').count() == 2 and 'Garage' in p.inner_text('.plantext') and 'Diese 3 Gebäude' in p.inner_text('#hausNehmen'), 'Garage und Nachbarhaus dazugenommen'); p.screenshot(path=f'{OUT}/adresse_mehrere.png')
    p.click('#hausNehmen'); fertig(p); z = zustand(p); check([n['art'] for n in z['p']['neben']] == ['garage', 'haus'] and z['p']['neben'][1]['an'] != '' and not z['pr'] and p.evaluate('window.__hg.plan.neben.length') == 2, f'drei Gebäude übernommen, Nachbarhaus Wand an Wand ({z["p"]["neben"][1]["an"]})'); p.wait_for_timeout(300); p.screenshot(path=f'{OUT}/adresse_modell.png')
    auf(p, 1)
    tippe(2); check(p.locator('.lageplan .dazu').count() == 1, 'Garage wieder weggenommen'); haupt = p.evaluate("document.querySelector('.lageplan .haupt').dataset.g"); p.click('#hausWahl button[aria-pressed="false"]'); p.wait_for_timeout(150); check(p.evaluate("document.querySelector('.lageplan .haupt').dataset.g") != haupt, 'anderes Haus als Haupthaus gewählt'); tippe(int(p.evaluate("document.querySelector('.lageplan .haupt').dataset.g"))); check(p.evaluate("document.querySelector('.lageplan .haupt').dataset.g") == haupt and p.locator('.lageplan .dazu').count() == 0, 'Haupthaus abgewählt, das andere rückt nach')
    for ort, was, wort in (('viele', 'mehrere Treffer', 'Fichtenweg'), ('nichts', 'unbekannte Adresse', 'nicht zu finden'), ('leer', 'Neubau ohne 3D-Daten', 'kein amtliches 3D-Gebäude')):
        stand['ort'] = ort; p.fill('#adresse', f'Beispielstraße 5 {ort}'); p.click('#btnSuche'); p.wait_for_function("(w) => document.querySelector('#treffer').innerText.includes(w)", arg=wort, timeout=30000); check(True, was)
        if ort == 'viele': p.locator('.trefferliste button').first.click(); p.wait_for_selector('.lageplan', timeout=30000); check(True, 'Treffer angetippt, Lageplan da')
    check(not fehler, f'keine Fehler in der Konsole {fehler[:3] if fehler else ""}'); vorher_f = len(fehler)
    stand['ort'] = 'eins'; stand['aus'] = {'adresse'}; p.fill('#adresse', 'Fichtenweg 2, Musterstadt'); p.click('#btnSuche'); p.wait_for_function("document.querySelector('#treffer').innerText.includes('nicht erreichbar')", timeout=30000); check(True, 'Adressdienst gestört: verständliche Meldung')
    stand['aus'] = {'strassen'}; p.click('#btnSuche'); p.wait_for_selector('.lageplan', timeout=30000); p.wait_for_timeout(500); check(p.locator('.lageplan .haupt').count() == 1, 'ohne Straßennamen geht es auch')
    br.close()
print('\n' + (f'{len(mist)} Punkte offen: {mist}' if mist else 'alles in Ordnung')); sys.exit(1 if mist else 0)

# Browser-Test für den Modellbau: umschalten und zurück, Maßstäbe, Farben je Gebäude, Grundplatte, Teileliste, Dateien, Link, Adresssuche, Handy.
# Aufruf: python3 test/modellbau_test.py
import json, sys, zipfile
from seite import *
from netz import dienste
from phone_lage import LAGE
OUT = os.environ.get('OUT', os.path.join(ROOT, 'test', 'aus', 'modellbau')); os.makedirs(OUT, exist_ok=True)
mist = []
def check(ok, was):
    print(('ok  ' if ok else 'XX  ') + was, flush=True)
    if not ok: mist.append(was)
Z = "() => { const S = window.__hg, e = S.erg; return { p: S.p, mo: !!e.modell, pr: e.probleme, h: e.hinweise.map((q) => q.text), fil: e.filamente.map((f) => f.label), n: e.platten.map((q) => q.name), datei: e.datei, mass: e.mass, ein: e.einsaetze.map((q) => [q.name, q.art, q.zahl, q.orte]), L: S.plan.L, B: S.plan.B, zu: S.plan.zuGross || null, teile: e.teile.length }; }"
NETZ = "() => { let a = 0; for (const t of window.__hg.erg.teile) { for (const v of t.positions) a = (a * 31 + Math.round(v * 1000)) | 0; a = (a * 31 + t.indices.length) | 0; } return a; }" # Fingerabdruck aller Netze
def zustand(p): return p.evaluate(Z)
def auf(p, i): p.evaluate(f"document.querySelectorAll('.step').forEach((d) => {{ d.open = d.id === 'st{i}'; }})"); p.wait_for_timeout(120)
def setze(p, sel, wert): p.fill(sel, wert); p.press(sel, 'Enter'); fertig(p)
def typ(p, v): p.evaluate(f"document.querySelector('#vorlagen .opt[data-v=\"{v}\"]').click()"); fertig(p)
def da(p, sel): return p.is_visible(sel)
def farbe(p, feld, id, wo='faecher'): p.click(f'#{wo} [data-farbe="{feld}"]'); p.click(f'#{"palette" if wo == "faecher" else "wandpalette"} button[data-id="{id}"]'); fertig(p)
ohne = lambda q, *k: json.dumps({a: b for a, b in q.items() if a not in k}, sort_keys=True)

httpd, fehler, stand = serve(), [], {'ort': 'eins'}
with sync_playwright() as pw:
    br = browser(pw); ctx = br.new_context(viewport={'width': 1400, 'height': 900}, accept_downloads=True); ctx.grant_permissions(['clipboard-read', 'clipboard-write']); dienste(ctx, stand); p = oeffnen(ctx, fehler)
    # Vom Lichthaus zum Modell und zurück
    z = zustand(p); licht0, netz0 = z['p'], p.evaluate(NETZ); check(not z['mo'] and z['p']['modus'] == 'licht' and 'modell' not in z['p'] and not da(p, '#massstaebe') and p.get_attribute('#modus [data-v="licht"]', 'aria-pressed') == 'true', 'Start als Lichthaus, kein Maßstab zu sehen')
    p.click('#modus [data-v="modell"]'); fertig(p); z = zustand(p); check(z['mo'] and z['p']['modell']['massstab'] == 87 and da(p, '#massstaebe') and not z['pr'] and not z['h'] and 'Grundplatte' not in z['n'] and z['datei'].endswith('_1-87') and 'Jadeweiß' not in z['fil'], f'Modellbau 1:87: {z["n"]}, {z["fil"]}')
    check(abs(z['L'] - 11000 / 87) < 0.01 and abs(z['B'] - 9000 / 87) < 0.01 and '126 × 103 mm' in p.inner_text('#modellMass'), f'genau im Maßstab: {z["L"]:.2f} × {z["B"]:.2f} mm'); check(p.inner_text('[data-sum="1"]') == 'Modellbau 1:87', 'steht in der Überschrift von Schritt 1')
    p.click('#modus [data-v="licht"]'); fertig(p); z = zustand(p); check(ohne(z['p'], 'modell') == ohne(licht0) and p.evaluate(NETZ) == netz0 and not da(p, '#massstaebe'), 'zurück zum Lichthaus: genau dasselbe wie vorher'); p.click('#modus [data-v="modell"]'); fertig(p)
    # Maßstäbe
    for m in (120, 160, 220, 100, 45, 87): p.click(f'#massstaebe [data-v="{m}"]'); fertig(p); z = zustand(p); check(z['p']['modell']['massstab'] == m and abs(z['L'] - 11000 / m) < 0.01 and (not z['pr'] or z['zu']), f'1:{m}: {z["L"]:.1f} × {z["B"]:.1f} mm {z["h"] or ""}')
    p.click('#massstaebe [data-v="45"]'); fertig(p); z = zustand(p); ab = z['zu']['ab']; check(ab > 45 and da(p, '#btnMassstab') and 'So große Teile druckt der P1S nicht' in p.inner_text('[data-grund="zugross"]') and not any('Prüfung' in x for x in p.locator('#warns li').all_inner_texts()), f'1:45 ist zu groß: {p.inner_text("[data-grund=zugross]")}')
    p.click('#dl3mf'); p.wait_for_timeout(400); check('passt dein Haus nicht auf das Druckbett' in p.inner_text('#toast'), 'zu groß: keine Projektdatei, mit Grund')
    with p.expect_download(timeout=90000) as d: p.click('#dlStl')
    check(d.value.suggested_filename == 'Mein_Haus_1-45_STL.zip', 'die STL-Teile gibt es trotzdem'); fertig(p)
    p.click('#btnMassstab'); fertig(p); z = zustand(p); check(z['p']['modell']['massstab'] == ab and not z['zu'] and not z['pr'] and not da(p, '#btnMassstab'), f'Knopf stellt 1:{ab} ein, alles passt')
    setze(p, '#rMassstab input[type=text]', '87,5'); z = zustand(p); check(z['p']['modell']['massstab'] == 87.5 and p.input_value('#rMassstab input[type=text]') == '87,5' and abs(z['L'] - 11000 / 87.5) < 0.01 and z['datei'].endswith('_1-87_5'), 'eigener Maßstab mit Komma'); setze(p, '#rMassstab input[type=text]', '9'); check(zustand(p)['p']['modell']['massstab'] == 20, 'kleinster Nenner 20'); p.click('#massstaebe [data-v="87"]'); fertig(p)
    # Was es nur in einem der beiden Modi gibt
    auf(p, 6); check(not da(p, '[data-haken="winter.kette"]') and not da(p, '[data-text="text.nummer"]') and not da(p, '#baeume') and da(p, '[data-haken="modell.platte"]') and da(p, '[data-k="garten.hang.y"]') and p.inner_text('#st6Titel') == 'Grundplatte, Hang, Schnee', 'Schritt 6 ohne Garten, Weihnachten und Schrift')
    p.click('[data-haken="modell.platte"]'); fertig(p); z = zustand(p); check('Grundplatte' in z['n'] and da(p, '#baeume') and da(p, '[data-text="text.vorn"]') and not da(p, '[data-text="text.nummer"]') and not z['pr'], f'mit Grundplatte: {z["n"]}'); p.wait_for_timeout(500); p.screenshot(path=f'{OUT}/platte.png')
    auf(p, 7); check(da(p, '#charge') and not da(p, '[data-k="groesse"]') and not da(p, '[data-haken="licht.teelicht"]'), 'Schritt 7: Charge auf der Platte, keine Größe und kein Teelicht'); auf(p, 6); p.click('[data-haken="modell.platte"]'); fertig(p); auf(p, 7); check(not da(p, '#charge') and 'auf die Verpackung' in p.inner_text('#st7'), 'ohne Platte gehört der Hersteller auf die Verpackung')
    auf(p, 6); p.click('[data-haken="winter.schnee"]'); fertig(p); z = zustand(p); check(not z['pr'] and 'Dach' in z['n'], f'Schnee auf dem Dach {z["fil"]}'); p.click('[data-haken="winter.schnee"]'); fertig(p)
    # Farben: Wände je Gebäude in Schritt 4, alles andere in Schritt 7
    auf(p, 5); p.click('#nebenNeu [data-v="garage"]'); fertig(p); auf(p, 4); check(not da(p, '#wandfaecher'), 'die Garage sieht erst aus wie das Haus'); p.click('#fassadeWieHaus'); fertig(p); farbe(p, 'fassade.farbe', 'marineblau', 'wandfaecher'); z = zustand(p); check(z['p']['neben'][0]['fassade']['farbe'] == 'marineblau' and 'farbe' not in z['p']['fassade'] and 'Marineblau' in z['fil'], 'nur die Garage ist blau')
    p.click('#bauChips [data-bau="-1"]'); farbe(p, 'fassade.farbe', 'rot', 'wandfaecher'); z = zustand(p); check(z['p']['fassade']['farbe'] == 'rot' and z['p']['neben'][0]['fassade']['farbe'] == 'marineblau', 'das Haus ist rot, die Garage bleibt blau'); farbe(p, 'fassade.farbeOben', 'weiss', 'wandfaecher'); z = zustand(p); check(z['p']['fassade']['farbeOben'] == 'weiss' and not z['pr'], 'der Giebel ist weiß')
    farbe(p, 'fassade.farbe', '', 'wandfaecher'); farbe(p, 'fassade.farbeOben', '', 'wandfaecher'); check('farbe' not in zustand(p)['p']['fassade'], 'wieder die passende Farbe'); auf(p, 7)
    for k, v in (('sockel', 'wand'), ('rahmen', 'dunkelgruen'), ('tuer', 'rot'), ('tor', 'grau'), ('glas', 'klar')): farbe(p, f'modell.farben.{k}', v); z = zustand(p); check(z['p']['modell']['farben'][k] == v and not z['pr'], f'{k}: {v} → {z["fil"]}')
    n = zustand(p)['teile']; farbe(p, 'modell.farben.glas', 'offen'); z = zustand(p); check(z['teile'] < n and 'Transparent' not in z['fil'] and 'klare Folie' in p.inner_text('#farbHinweis') and any('klare Folie' in x for x in p.locator('#bau li').all_inner_texts()), 'offene Rahmen für Folie: weniger Teile, Hinweis beim Zusammenbau'); p.click('#btnZurueck'); fertig(p); check(zustand(p)['p']['modell']['farben']['glas'] == 'klar', 'zurückgenommen'); p.wait_for_timeout(300); p.screenshot(path=f'{OUT}/farben.png')
    # Alle Haustypen bleiben im Modellbau, dazu Läden und Fachwerk
    p.evaluate("document.querySelector('#neben .weg').click()"); fertig(p); auf(p, 1)
    for v in p.evaluate("[...document.querySelectorAll('#vorlagen .opt')].map((b) => b.dataset.v)"): typ(p, v); z = zustand(p); p.wait_for_timeout(250); p.screenshot(path=f'{OUT}/{v}.png'); check(z['mo'] and z['p']['modell']['farben']['rahmen'] == 'dunkelgruen' and not z['pr'] and not z['h'] and len(z['ein']) > 2, f'{v}: {", ".join(f"{q[2]}× {q[0]}" for q in z["ein"])} {z["pr"] or ""}{z["h"] or ""}')
    typ(p, 'holz'); check(any(q[1] == 'Fensterladen' for q in zustand(p)['ein']), 'Holzhaus mit Läden zum Ankleben'); typ(p, 'fachwerk'); z = zustand(p); check(sum(q[2] for q in z['ein'] if q[1] == 'Fachwerk') == 4 and 'Fachwerk' in ' '.join(z['n']), 'Fachwerk: vier Balkengitter'); auf(p, 7); check(p.locator('#faecher [data-farbe="modell.farben.balken"]').count() == 1 and p.locator('#faecher [data-farbe="modell.farben.laden"]').count() == 0, 'Farbfeld nur für Teile, die es gibt')
    # Fassade: Fenster ziehen
    auf(p, 4); p.click('#seite [data-v="v"]'); p.wait_for_timeout(300); p.screenshot(path=f'{OUT}/fassade.png'); r = p.evaluate("(() => { const r = document.querySelector('#fassade .oe[data-nr=\"0\"]').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()"); x = p.evaluate('window.__hg.plan.waende[0].oeffnungen.find((o) => o.nr === 0).u'); p.mouse.move(*r); p.mouse.down(); p.mouse.move(r[0] + 20, r[1], steps=4); p.mouse.move(r[0] + 34, r[1], steps=4); p.mouse.up(); fertig(p); z = zustand(p); check(p.evaluate("window.__hg.plan.waende[0].oeffnungen.find((o) => o.nr === 0).u") > x + 1 and not z['pr'], 'Fenster in der Fassade verschoben'); p.evaluate("document.querySelector('#oAuto').click()"); fertig(p); p.click('#ansicht [data-v="haus"]')
    # Dateien
    typ(p, 'friesen'); z = zustand(p); vorher = json.dumps(z['p'], sort_keys=True)
    for knopf, endung in (('#btnLaden', '.3mf'), ('#dlStl', '_STL.zip'), ('#dlRep', '_Pruefbericht.txt'), ('#dlBild', '.png'), ('#btnSave', '_Einstellungen.json')):
        with p.expect_download(timeout=90000) as d: p.evaluate(f"document.querySelector('{knopf}').click()")
        f = f'{OUT}/modell{endung}'; d.value.save_as(f); g = os.path.getsize(f); check(d.value.suggested_filename == ('Mein_Haus' if knopf == '#btnSave' else 'Mein_Haus_1-87') + endung and g > 500, f'{d.value.suggested_filename} ({g // 1024} KB)'); fertig(p)
    q = zipfile.ZipFile(f'{OUT}/modell.3mf'); x = q.read('3D/3dmodel.model').decode(); check(q.testzip() is None and 'Modell im Maßstab 1:87 (H0)' in x and 'Lichthaus' not in x and sum(n.startswith('Metadata/plate_') and n.endswith('.json') for n in q.namelist()) >= 0, 'Projektdatei nennt den Maßstab'); conf = q.read('Metadata/model_settings.config').decode(); check(all(f'plater_name" value="{n}"' in conf for n in z['n']) and 'layer_height" value="0.16"' in conf and 'name" value="Fenster A"' in conf and 'Fenster A, Rahmen' in conf, f'Druckplatten {z["n"]} mit Namen und Schichthöhe in der Projektdatei')
    S = zipfile.ZipFile(f'{OUT}/modell_STL.zip').namelist(); fen = [q for q in z['ein'] if q[2] > 1]; check(len(S) == len(set(S)) and all(any(s.startswith(q[0].replace(' ', '_').replace('ü', 'ue').replace('ä', 'ae')) and f'_{q[2]}x_' in s for s in S) for q in fen) and any('Rahmen' in s for s in S) and any('Scheibe' in s for s in S), f'gleiche Fenster nur einmal, mit Stückzahl: {[s for s in S if "x_" in s][:3]}')
    B = open(f'{OUT}/modell_Pruefbericht.txt').read(); check('Modellbau im Maßstab 1:87 (H0)' in B and 'Zum Einsetzen:' in B and 'Für Sammler ab 14 Jahren' in B and 'ohne Fehler' in B and 'Teelicht' not in B and 'Kragen' not in B, 'Prüfbericht mit Teileliste, ohne Lichthaus-Texte'); check(p.locator('#einsatzliste dt').count() == len(z['ein']) and p.inner_text('#dlBild') == 'Bild (.png)', 'Teileliste unter dem Ergebnis')
    p.click('#btnLink'); p.wait_for_timeout(300); link = p.evaluate('navigator.clipboard.readText()'); q = ctx.new_page(); q.on('pageerror', lambda e: fehler.append(str(e))); q.goto(link); fertig(q); check(json.dumps(zustand(q)['p'], sort_keys=True) == vorher and zustand(q)['mo'], f'Link öffnet dasselbe Modell ({len(link)} Zeichen)'); q.close()
    p.click('#modus [data-v="licht"]') if da(p, '#modus') else p.evaluate("document.querySelector('#modus [data-v=\"licht\"]').click()"); fertig(p); p.set_input_files('#fileLoad', f'{OUT}/modell_Einstellungen.json'); p.wait_for_timeout(300); fertig(p); check(json.dumps(zustand(p)['p'], sort_keys=True) == vorher, 'gespeicherte Einstellungen geladen'); p.reload(); fertig(p); check(json.dumps(zustand(p)['p'], sort_keys=True) == vorher and zustand(p)['mo'], 'Stand bleibt nach dem Neuladen')
    # Licht an: Fenster leuchten, das Bild heißt danach auch so
    p.click('#btnLicht'); p.wait_for_timeout(900); p.screenshot(path=f'{OUT}/nacht.png')
    with p.expect_download(timeout=90000) as d: p.evaluate("document.querySelector('#dlBild').click()")
    check(d.value.suggested_filename == 'Mein_Haus_1-87_beleuchtet.png', 'Bild bei Licht'); fertig(p); p.click('#btnLicht')
    # Haus aus der Adresssuche, mit Garage, am Hang, und die Geschosshöhe wirkt auch hier
    stand['hang'] = (0.07, -0.09); auf(p, 1); p.fill('#adresse', 'Fichtenweg 1, Musterstadt'); p.click('#btnSuche'); p.wait_for_function("document.querySelector('.plantext') && document.querySelector('.plantext').innerText.includes('Hang: fällt')", timeout=30000); p.evaluate("document.querySelector('.lageplan .g[data-g=\"2\"]').dispatchEvent(new MouseEvent('click', { bubbles: true }))"); p.wait_for_timeout(200); p.click('#hausNehmen'); fertig(p); z = zustand(p); check(z['mo'] and len(z['p']['neben']) == 1 and not z['pr'] and p.evaluate('!!window.__hg.plan.hang'), f'Haus und Garage am Hang, weiter im Modellbau {z["h"] or ""}')
    p.evaluate("document.querySelector('#fassungWahl [data-v=\"echt\"]').click()"); fertig(p); z = zustand(p); h0 = z['mass'][2]; check('echt' in z['p']['haus'] and not z['pr'], f'Wie in echt im Modellbau {z["h"] or ""}'); p.wait_for_timeout(400); p.screenshot(path=f'{OUT}/adresse.png'); auf(p, 2); gh = z['p']['haus']['gh']; setze(p, '#rGh input[type=text]', str(gh + 0.4).replace('.', ',')); z = zustand(p); check(z['mass'][2] > h0 + 3 and not z['pr'], f'Geschosshöhe geändert: {h0:.0f} → {z["mass"][2]:.0f} mm hoch')
    ctx.close()
    # Handy: nichts zu klein, nichts abgeschnitten, kein seitliches Scrollen
    for (w, h) in [(320, 568), (390, 844), (844, 390)]:
        ctx = br.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2, is_mobile=True, has_touch=True); p = oeffnen(ctx, fehler); klein, schrift, ab, breit = set(), set(), set(), 0; p.tap('#modus [data-v="modell"]'); fertig(p); p.evaluate("document.querySelector('#massstaebe [data-v=\"45\"]').click()"); fertig(p); p.wait_for_timeout(200); r = p.evaluate(LAGE); ab.update(r['ab']); klein.update(r['klein']); breit = max(breit, r['sw'] - r['iw']); p.screenshot(path=f'{OUT}/handy_{w}.png'); p.evaluate("document.querySelector('#massstaebe [data-v=\"87\"]').click(); document.querySelector('#nebenNeu [data-v=\"garage\"]').click(); document.querySelector('#fassadeWieHaus').click()"); fertig(p)
        for k in range(1, 8):
            p.evaluate(f"document.querySelector('#st{k}').open = true"); p.wait_for_timeout(220)
            if k in (4, 7): p.evaluate(f"document.querySelector('#{'wandfaecher' if k == 4 else 'faecher'} .fach').click()"); p.wait_for_timeout(80)
            r = p.evaluate(LAGE); klein.update(r['klein']); schrift.update(r['schrift']); ab.update(r['ab']); breit = max(breit, r['sw'] - r['iw'])
        check(breit <= 1 and not klein and not schrift and not ab, f'{w}×{h}: {breit} {sorted(klein)[:4]} {sorted(schrift)[:3]} {sorted(ab)[:4]}'); ctx.close()
    check(not fehler, f'keine Fehler in der Konsole {fehler[:3] if fehler else ""}'); br.close()
print('\n' + (f'{len(mist)} Punkte offen: {mist}' if mist else 'alles in Ordnung')); sys.exit(1 if mist else 0)

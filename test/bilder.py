# Bilder für die README neu erzeugen. Aufruf: python3 test/bilder.py     (schreibt bilder/*.jpg)
import io, json, subprocess
from seite import *
from netz import dienste
from PIL import Image
AUS = os.path.join(ROOT, 'bilder'); httpd, fehler = serve(), []
def zusammen(B, n, name, lueck=8, q=86):
    w, h = B[0].size; s = Image.new('RGB', (n * w + (n - 1) * lueck, ((len(B) + n - 1) // n) * (h + lueck) - lueck), 'white')
    for i, b in enumerate(B): s.paste(b, ((i % n) * (w + lueck), (i // n) * (h + lueck)))
    s.save(f'{AUS}/{name}', quality=q); print(name, s.size, os.path.getsize(f'{AUS}/{name}') // 1024, 'KB')
with sync_playwright() as pw:
    br = browser(pw); ctx = br.new_context(viewport={'width': 1120, 'height': 940}); ctx.route('https://cdn.jsdelivr.net/**', cdn); p = ctx.new_page(); p.goto(f'http://127.0.0.1:{PORT}/test/bilder.html'); p.wait_for_function('window.bereit', timeout=60000)
    bild = lambda b=560, h=470: Image.open(io.BytesIO(p.screenshot())).convert('RGB').resize((b, h), Image.LANCZOS)
    T = []
    for v in p.evaluate('VORLAGEN.map((v) => v.id)'): p.evaluate('(id) => stelle(id, {})', v); p.evaluate("() => schau(true, [-0.6, -1, 0.4], false, 0.98)"); T.append(bild())
    zusammen(T, 5, 'haustypen.jpg')
    p.evaluate("() => stelle('efh', { text: { vorn: 'Zuhause', nummer: '7', unten1: '', unten2: '' } })"); A = []
    for licht, offen in ((False, False), (True, False), (True, True)): p.evaluate("([l, o]) => schau(l, [-0.6, -1, 0.42], o, 1)", [licht, offen]); A.append(bild(640, 537))
    zusammen(A, 3, 'tag_und_licht.jpg')
    # Version 1.1: Garage, Auto, Zaun, Vordach und Dachfenster – Doppelhaus – Winter
    N = [('efh', {'vordach': 'giebel', 'gauben': [], 'dachfenster': [{'seite': 'v', 'x': 0.27, 'y': 0.5}, {'seite': 'v', 'x': 0.73, 'y': 0.5}], 'anbauten': [{'art': 'erker', 'seite': 'l', 'x': 0.5, 'b': 3, 't': 1.1, 'h': 2.7, 'dach': 'pult'}], 'neben': [{'art': 'garage', 'x': 10.2, 'y': 1.2, 'dach': {'form': 'walm', 'neigung': 25}}], 'garten': {'grenze': 'zaun', 'auto': 'kombi'}, 'farben': {'dach': 'schwarz', 'auto': 'rot'}}, False),
         ('efh', {'haus': {'l': 8.5, 'b': 10, 'g': 2, 'gh': 2.7, 'sh': 0.3, 'ks': 0.3}, 'dach': {'form': 'walm', 'neigung': 40, 'ueber': 0.4, 'deckung': 'pfannen'}, 'gauben': [{'art': 'schlepp', 'seite': 'v', 'x': 0.6, 'b': 1.7}], 'fassade': {'unten': 'klinker', 'oben': 'putz', 'fenster': 'zwei'}, 'schornstein': {'an': True, 'x': 0.85, 'y': 0.5}, 'neben': [{'art': 'haus', 'an': 'r', 'l': 8.5, 'b': 10, 'g': 2, 'gh': 2.7, 'sh': 0.3, 'ks': 0.3, 'dach': {'form': 'walm', 'neigung': 40, 'ueber': 0.4}}], 'garten': {'grenze': 'mauer'}, 'farben': {'dach': 'terrakotta'}}, False),
         ('efh', {'vordach': 'giebel', 'winter': {'schnee': True, 'fenster': True, 'kette': True}, 'neben': [{'art': 'garage', 'x': 10.2, 'y': 1.2}], 'garten': {'grenze': 'zaun', 'auto': 'klein', 'baeume': 'viele'}, 'farben': {'auto': 'rot'}, 'text': {'vorn': 'Zuhause', 'nummer': '7'}}, True)]
    X = []
    for id, mehr, licht in N: print(p.evaluate('([i, m]) => stelle(i, m)', [id, mehr])); p.evaluate('(l) => schau(l, [0.62, -1, 0.42], false, 1)', licht); X.append(bild(640, 537))
    zusammen(X, 3, 'neu_in_1_1.jpg')
    # Version 1.2: Dächer aus der Adresssuche, oben vereinfacht, unten Fläche für Fläche; Häuser am Hang
    H = json.loads(subprocess.run(['node', '--import', './test/register.mjs', 'test/kachelhaus.mjs', '17', '98', '154', '30'], cwd=ROOT, capture_output=True, text=True, check=True).stdout); D = []
    for art in ('einfach', 'echt'):
        for nr in ('17', '98', '154', '30'): print(nr, art, p.evaluate('(q) => stelle(q, {})', H[nr][art])['probleme']); p.evaluate("() => schau(false, [-0.6, -1, 0.5], false, 0.96)"); D.append(bild())
    zusammen(D, 4, 'dach_wie_in_echt.jpg'); G = []; hang = lambda q, x, y, **k: {**q, 'garten': {**q['garten'], 'hang': {'x': x, 'y': y}, 'grenze': 'zaun'}, **k}
    efh = p.evaluate("() => { const q = structuredClone(ausHaustyp('efh')); return q; }")
    for q, dir, licht in ((hang(efh, 0, -27), [0.62, 1, 0.3], False), (hang(H['154']['echt'], 4, 15), [-0.62, -1, 0.36], False), (hang(efh, 0, -27), [0.62, 1, 0.3], True)): print(p.evaluate('(q) => stelle(q, {})', q)['probleme']); p.evaluate('([l, d]) => schau(l, d, false, 1)', [licht, dir]); G.append(bild(640, 537))
    zusammen(G, 3, 'hang.jpg')
    # Version 1.4: Walmdach neben einem niedrigen, mittleren und hohen Nachbarn; Dachformen für Anbauten und Garagen
    W = []; haus = {'l': 11, 'b': 9, 'g': 1, 'gh': 2.8, 'sh': 0.3, 'ks': 0.8}; ohne = {'gauben': [], 'garten': {'baeume': 'wenige', 'grenze': 'keine'}, 'text': {'vorn': '', 'nummer': '', 'unten1': '', 'unten2': ''}}
    for nb, form in (({'l': 5.5, 'b': 6.5, 'g': 1, 'gh': 2.4, 'sh': 0, 'ks': 0}, {'form': 'flach'}), ({'l': 5.5, 'b': 7.5, 'g': 1, 'gh': 2.8, 'sh': 0.3, 'ks': 1.6}, {'form': 'flach'}), ({'l': 7, 'b': 9, 'g': 2, 'gh': 2.8, 'sh': 0.3, 'ks': 0.8}, {'form': 'sattel', 'neigung': 40, 'dreh': 0})): print(p.evaluate('([i, m]) => stelle(i, m)', ['efh', {**ohne, 'haus': haus, 'dach': {'form': 'walm', 'neigung': 38, 'ueber': 0.5, 'deckung': 'pfannen'}, 'neben': [{'art': 'haus', 'an': 'r', 'x': 0, 'y': 0, 'haus': nb, 'dach': form}], 'farben': {'dach': 'terrakotta'}}])['probleme']); p.evaluate('() => schau(false, [0.75, -1, 0.5], false, 0.98)'); W.append(bild(640, 537))
    zusammen(W, 3, 'walm_neben_garage.jpg'); W = []
    for an, form in (('krueppel', 'walm'), ('walm', 'zelt'), ('mansard', 'mansard')): print(p.evaluate('([i, m]) => stelle(i, m)', ['efh', {**ohne, 'haus': {**haus, 'g': 2}, 'dach': {'form': 'sattel', 'neigung': 42, 'dreh': 0, 'ueber': 0.5, 'deckung': 'pfannen'}, 'anbauten': [{'art': 'anbau', 'seite': 'r', 'x': 0.4, 'b': 5.2, 't': 3.6, 'h': 2.5, 'dach': an}], 'neben': [{'art': 'garage', 'x': 13.6, 'y': -1, 'haus': {'l': 3.4, 'b': 5.8, 'gh': 2.4}, 'dach': {'form': form, 'neigung': 68 if form == 'mansard' else 30}}], 'farben': {'dach': 'schwarz'}}])['probleme']); p.evaluate('() => schau(false, [0.9, -1, 0.45], false, 1)'); W.append(bild(640, 537))
    zusammen(W, 3, 'dachformen_anbau.jpg')
    # Version 1.5: Geschosshöhe bei einem Haus aus der Adresssuche; Modellbau bei Tag, aus der Nähe, als Druckplatten und bei Licht
    H = json.loads(subprocess.run(['node', '--import', './test/register.mjs', 'test/kachelhaus.mjs', '98'], cwd=ROOT, capture_output=True, text=True, check=True).stdout)['98']; X = []; p.evaluate('(q) => stelle(q, {})', H['mehr']); p.evaluate("() => { schau(false, [-0.6, -1, 0.42], false, 1); window.blick = [B.kam.position.clone(), B.steuer.target.clone()]; }")
    for art in ('echt', 'hoch', 'mehr'): print('98', art, H[art]['haus']['g'], H[art]['haus']['gh'], p.evaluate('(q) => stelle(q, {})', H[art])['probleme']); p.evaluate("() => { schau(false, [-0.6, -1, 0.42], false, 1); B.kam.position.copy(blick[0]); B.steuer.target.copy(blick[1]); B.steuer.update(); B.halt = false; B.zeichne(); B.halt = true; }"); X.append(bild(640, 537))
    zusammen(X, 3, 'geschosshoehe.jpg'); mo = lambda **k: {'modus': 'modell', **k}; X = []
    for id, mehr, dir, licht, zoom, ziel in (('fachwerk', mo(), [-0.6, -1, 0.34], False, 1, None), ('friesen', mo(), [0.62, -1, 0.34], False, 1, None), ('holz', mo(), [-0.6, -1, 0.34], False, 1, None), ('altbau', mo(farben={'dach': 'schwarz', 'balkon': 'schwarz'}), [0.62, -1, 0.3], False, 1, None)): print(id, p.evaluate('([i, m]) => stelle(i, m)', [id, mehr])['probleme']); p.evaluate('([l, d, z, t]) => schau(l, d, false, z, t)', [licht, dir, zoom, ziel]); X.append(bild())
    zusammen(X, 4, 'modellbau.jpg'); X = []; p.evaluate("() => stelle('fachwerk', { modus: 'modell' })"); p.evaluate("() => { B.halt = false; B.schalte(false, false); B.zeige(window.erg, 'platte'); B.halt = true; }"); p.wait_for_timeout(200); X.append(bild(640, 537))
    p.evaluate("() => stelle('friesen', { modus: 'modell' })"); p.evaluate("() => schau(false, [0.35, -1, 0.16], false, 0.36, [26, -48, 18])"); X.append(bild(640, 537)); p.evaluate("() => stelle('fachwerk', { modus: 'modell' })"); p.evaluate("() => schau(true, [-0.6, -1, 0.34], false, 1)"); X.append(bild(640, 537)); zusammen(X, 3, 'modellbau_teile.jpg'); ctx.close()
    ctx = br.new_context(viewport={'width': 1400, 'height': 880}); dienste(ctx, {'ort': 'eins', 'hang': (0.07, -0.09)}); p = oeffnen(ctx, fehler)
    p.evaluate("document.querySelector('#vorlagen .opt[data-v=\"friesen\"]').click()"); fertig(p); p.evaluate("document.querySelector('#st1').open = false; document.querySelector('#st3').open = true"); p.wait_for_timeout(400); p.screenshot(path=f'{AUS}/oberflaeche.jpg', type='jpeg', quality=84)
    p.evaluate("document.querySelector('#st3').open = false; document.querySelector('#st1').open = true"); p.fill('#adresse', 'Fichtenweg 1, Musterstadt'); p.click('#btnSuche'); p.wait_for_function("document.querySelector('.plantext') && document.querySelector('.plantext').innerText.includes('Hang: fällt')", timeout=30000); p.wait_for_timeout(700); [p.evaluate("(g) => document.querySelector(`.lageplan .g[data-g='${g}']`).dispatchEvent(new MouseEvent('click', { bubbles: true }))", g) for g in (2, 3)]; p.wait_for_timeout(200); p.click('#hausNehmen'); fertig(p); p.evaluate("document.querySelector('.leiste-inhalt').scrollTop = 0"); p.wait_for_timeout(3200); p.screenshot(path=f'{AUS}/adresse.jpg', type='jpeg', quality=84)
    # Version 1.3: Nachbarhaus in der Leiste gewählt, sein Schornstein ist weg
    p.click('#bauChips [data-bau="1"]'); p.evaluate("document.querySelector('#st1').open = false; document.querySelector('#st3').open = true"); p.click('[data-haken="schornstein.an"]'); fertig(p); p.evaluate("document.querySelector('#st3').scrollIntoView({ block: 'start' })"); p.wait_for_timeout(1500); p.screenshot(path=f'{AUS}/auswahl.jpg', type='jpeg', quality=84)
    # Version 1.4: Dachteil eines Hauses aus der Adresssuche angetippt und mit anderer Dachform. Das Höhenraster ist aus den Gebäuden gerechnet
    ctx.close(); ctx = br.new_context(viewport={'width': 1400, 'height': 940}); dienste(ctx, {'ort': 'laser', 'dach': 'amtlich'}); p = oeffnen(ctx, fehler); p.fill('#adresse', 'Fichtenweg 1, Musterstadt'); p.click('#btnSuche'); p.wait_for_function("document.querySelector('.plantext') && document.querySelector('.plantext').innerText.includes('Laser geprüft') && document.querySelector('.plantext').innerText.includes('eben')", timeout=30000); p.click('#hausNehmen'); fertig(p)
    p.evaluate("document.querySelector('#st1').open = false; document.querySelector('#st3').open = true"); p.click('#fassungWahl [data-v="echt"]'); fertig(p); p.click('#teilChips [data-teil="1_0"]'); p.click('#teilform [data-v="walm"]'); fertig(p); p.evaluate("document.querySelector('.leiste-inhalt').scrollTop = 0"); p.wait_for_timeout(3200); p.screenshot(path=f'{AUS}/dachwahl.jpg', type='jpeg', quality=84)
    # Version 1.5: die Seite im Modellbau
    ctx.close(); ctx = br.new_context(viewport={'width': 1400, 'height': 880}); dienste(ctx, {}); p = oeffnen(ctx, fehler); p.click('#modus [data-v="modell"]'); fertig(p); p.evaluate("document.querySelector('#vorlagen .opt[data-v=\"fachwerk\"]').click()"); fertig(p); p.evaluate("document.querySelector('.leiste-inhalt').scrollTop = 0"); p.wait_for_timeout(1800); p.screenshot(path=f'{AUS}/modellbau_seite.jpg', type='jpeg', quality=84)
    br.close()
print(fehler[:3])

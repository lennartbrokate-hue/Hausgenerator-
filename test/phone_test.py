# Handy-Test: Aufteilung auf sechs Bildschirmgrößen und Bedienung mit echten Touch-Ereignissen.
# Aufruf: python3 test/phone_test.py
import sys, math
from seite import *
from netz import dienste
OUT = os.environ.get('OUT', os.path.join(ROOT, 'test', 'aus', 'handy')); os.makedirs(OUT, exist_ok=True)
mist = []
def check(ok, was):
    print(('ok  ' if ok else 'XX  ') + was, flush=True)
    if not ok: mist.append(was)
LAGE = """() => {
  const da = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && !e.closest('[hidden]') && (!e.closest('details:not([open])') || e.matches('summary')); };
  const klein = [], schrift = [], ab = [];
  for (const e of document.querySelectorAll('button, summary, label.haken, nav label, nav a, .input, .wert')) { if (!da(e) || e.disabled) continue; const r = e.getBoundingClientRect(); if (r.height < 39.5) klein.push((e.id || e.className || e.textContent.trim().slice(0, 18)) + ' ' + Math.round(r.height)); }
  for (const e of document.querySelectorAll('input[type=text]')) if (da(e) && parseFloat(getComputedStyle(e).fontSize) < 16) schrift.push(e.id || e.getAttribute('aria-label'));
  for (const e of document.querySelectorAll('.opt span, .btn, .seg button, .fach')) if (da(e) && e.scrollWidth > e.clientWidth + 1) ab.push(e.textContent.trim().slice(0, 24));
  const f = document.querySelector('.leiste-fuss').getBoundingClientRect(), b = document.querySelector('.buehne').getBoundingClientRect();
  return { sw: document.scrollingElement.scrollWidth, iw: innerWidth, ih: innerHeight, klein, schrift, ab, fuss: f.bottom, bh: b.height, bw: b.width };
}"""
def ziehen(cdp, von, nach, n=12):
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x, 'y': y, 'id': i} for i, (x, y) in enumerate(von)]})
    for k in range(1, n + 1):
        t = k / n; cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': a[0] + (b[0] - a[0]) * t, 'y': a[1] + (b[1] - a[1]) * t, 'id': i} for i, (a, b) in enumerate(zip(von, nach))]})
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
def ruhig(p): # warten, bis das weiche Scrollen fertig ist
    p.wait_for_timeout(300); alt, gleich = None, 0
    for _ in range(60):
        y = p.evaluate('window.scrollY'); gleich = gleich + 1 if y == alt else 0; alt = y
        if gleich >= 4: return
        p.wait_for_timeout(150)
def zeig(p, sel): # Element ganz unter die Bühne und die Leiste mit den Gebäuden rollen, die oben stehen bleiben
    p.evaluate("(s) => { const e = document.querySelector(s).getBoundingClientRect(), b = Math.max(...['.buehne', '#bauwahl'].map((x) => document.querySelector(x).getBoundingClientRect().bottom)); window.scrollBy({ top: e.top - b - 8, behavior: 'instant' }); }", sel); ruhig(p)
kam = lambda p: p.evaluate("() => { const B = window.__hg.buehne, c = B.kam.position, t = B.steuer.target; return [c.x, c.y, c.z, c.distanceTo(t)]; }")
httpd, fehler = serve(), []
with sync_playwright() as pw:
    br = browser(pw)
    for (w, h) in [(320, 568), (360, 740), (390, 844), (430, 932), (844, 390), (768, 1024)]:
        ctx = br.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2, is_mobile=True, has_touch=True); p = oeffnen(ctx, fehler); klein, schrift, ab, breit = set(), set(), set(), 0
        p.evaluate("() => { ['anbau', 'erker', 'balkon'].forEach((v) => document.querySelector(`#anbauNeu [data-v=\"${v}\"]`).click()); ['garage', 'haus'].forEach((v) => document.querySelector(`#nebenNeu [data-v=\"${v}\"]`).click()); document.querySelector('#dachfensterNeu').click(); document.querySelector('#auto [data-v=\"klein\"]').click(); document.querySelector('#grenze [data-v=\"zaun\"]').click(); }"); fertig(p)
        for k in range(1, 8):
            p.evaluate(f"document.querySelector('#st{k}').open = true"); p.wait_for_timeout(220)
            if k == 7: p.evaluate("document.querySelector('.fach').click()"); p.wait_for_timeout(80)
            r = p.evaluate(LAGE); klein.update(r['klein']); schrift.update(r['schrift']); ab.update(r['ab']); breit = max(breit, r['sw'] - r['iw'])
        p.evaluate("window.scrollTo(0, 0)"); r = p.evaluate(LAGE); t = f'{w}×{h}'
        check(breit <= 1, f'{t}: kein seitliches Scrollen'); check(not klein, f'{t}: Tippflächen ab 40 px {sorted(klein)[:5] if klein else ""}')
        check(not schrift, f'{t}: Eingabefelder mit 16 px {sorted(schrift)[:4] if schrift else ""}'); check(not ab, f'{t}: nichts abgeschnitten {sorted(ab)[:6] if ab else ""}')
        check(r['fuss'] <= r['ih'] + 1, f'{t}: Knöpfe unten im Bild'); check(r['bh'] >= 200, f'{t}: Bühne {round(r["bw"])} × {round(r["bh"])} px')
        p.screenshot(path=f'{OUT}/{w}x{h}.png'); ctx.close()
    for (w, h) in [(320, 568), (430, 932)]: # Haus aus der Adresssuche mit Garage am Hang: Lageplan, Schalter und Texte in allen Schritten
        ctx = br.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2, is_mobile=True, has_touch=True); dienste(ctx, {'ort': 'eins', 'hang': (0.07, -0.09)}); p = oeffnen(ctx, fehler); klein, schrift, ab, breit = set(), set(), set(), 0
        p.fill('#adresse', 'Fichtenweg 1, Musterstadt'); p.tap('#btnSuche'); p.wait_for_function("document.querySelector('.plantext') && document.querySelector('.plantext').innerText.includes('Hang: fällt')", timeout=30000); p.evaluate("document.querySelector('.lageplan .g[data-g=\"2\"]').dispatchEvent(new MouseEvent('click', { bubbles: true }))"); p.wait_for_timeout(200)
        r = p.evaluate(LAGE); klein.update(r['klein']); ab.update(r['ab']); breit = max(breit, r['sw'] - r['iw']); zeig(p, '.plantext'); p.screenshot(path=f'{OUT}/plan_{w}.png'); p.evaluate("document.querySelector('#hausNehmen').click()"); fertig(p); p.evaluate("document.querySelector('#fassungWahl [data-v=\"echt\"]').click()"); fertig(p); p.evaluate("document.querySelector('#teilform [data-v=\"krueppel\"]').click()"); fertig(p); p.evaluate("document.querySelector('#anbauNeu [data-v=\"anbau\"]').click()"); fertig(p); p.evaluate("document.querySelector('[data-wahl=\"anbauten.0.dach\"] [data-v=\"walm\"]').click()"); fertig(p)
        for k in range(1, 8): p.evaluate(f"document.querySelector('#st{k}').open = true"); p.wait_for_timeout(220); r = p.evaluate(LAGE); klein.update(r['klein']); schrift.update(r['schrift']); ab.update(r['ab']); breit = max(breit, r['sw'] - r['iw'])
        for s, n, k in (('#dachwahl', 'dachwahl', 3), ('#anbauten .karte', 'anbau', 5)): p.evaluate(f"document.querySelector('#st{k}').open = true"); p.wait_for_timeout(200); ruhig(p); zeig(p, s); p.screenshot(path=f'{OUT}/{n}_{w}.png')
        check(breit <= 1 and not klein and not schrift and not ab, f'{w}×{h}: Haus aus der Adresse, nichts zu klein oder abgeschnitten {breit} {sorted(klein)[:4]} {sorted(schrift)[:3]} {sorted(ab)[:4]}'); check(p.evaluate('!!window.__hg.p.haus.echt && !!window.__hg.plan.hang'), f'{w}×{h}: Dach und Hang erkannt'); ctx.close()
    ctx = br.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True, accept_downloads=True); dienste(ctx, {'ort': 'eins'}); p = oeffnen(ctx, fehler); cdp = ctx.new_cdp_session(p)
    p.tap('#vorlagen .opt[data-v="friesen"]'); fertig(p); check(p.evaluate("window.__hg.p.dach.form") == 'krueppel', 'Haustyp angetippt'); p.tap('#btnZurueck'); fertig(p); check(p.evaluate("window.__hg.p.dach.form") == 'sattel', 'zurückgenommen')
    b = p.locator('#three canvas').bounding_box(); cx, cy = b['x'] + b['width'] / 2, b['y'] + b['height'] / 2; a = kam(p)
    ziehen(cdp, [(cx - 60, cy)], [(cx + 60, cy + 10)]); p.wait_for_timeout(500); c = kam(p); check(math.dist(a[:3], c[:3]) > 5, 'Haus mit einem Finger gedreht')
    ziehen(cdp, [(cx - 30, cy), (cx + 30, cy)], [(cx - 110, cy), (cx + 110, cy)]); p.wait_for_timeout(500); d = kam(p); check(d[3] < c[3] * 0.95, 'mit zwei Fingern gezoomt')
    p.tap('#btnMitte'); p.wait_for_timeout(200); p.tap('#btnLicht'); p.wait_for_timeout(900); check(p.evaluate("document.querySelector('.buehne').classList.contains('nacht')"), 'Licht angetippt'); p.screenshot(path=f'{OUT}/licht.png'); p.tap('#btnLicht')
    p.tap('#st4 > summary'); ruhig(p); check(p.evaluate("document.querySelectorAll('.step[open]').length") == 1, 'nur ein Schritt offen')
    o = p.evaluate("[document.querySelector('#st4 > summary').getBoundingClientRect().top, document.querySelector('.buehne').getBoundingClientRect().bottom]"); check(-2 <= o[0] - o[1] <= 40, f'geöffneter Schritt steht unter der Bühne ({round(o[0] - o[1])} px)')
    mitte = lambda n: p.evaluate("(n) => { const r = document.querySelector(`#fassade .oe[data-nr='${n}']`).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }", n)
    x, y = mitte(0); ziehen(cdp, [(x, y)], [(x + 34, y)]); fertig(p); z = p.evaluate("[window.__hg.p.seiten.v.auto, window.__hg.wahl]"); check(z[0] is False and z[1] is not None, 'Fenster mit dem Finger verschoben'); x2, _ = mitte(z[1]); check(abs(x2 - x - 34) < 14, f'Fenster liegt unter dem Finger ({x2 - x:.0f} px)'); p.wait_for_timeout(300); p.screenshot(path=f'{OUT}/fassade.png')
    p.tap('#st5 > summary'); ruhig(p); p.tap('#nebenNeu [data-v="garage"]'); fertig(p); zeig(p, '#grundstueck')
    nb = p.evaluate("(() => { const r = document.querySelector('#grundstueck .nb').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()"); alt = p.evaluate('window.__hg.p.neben[0].y'); ys = p.evaluate('window.scrollY'); ziehen(cdp, [nb], [(nb[0], nb[1] - 40)]); fertig(p); check(p.evaluate('window.__hg.p.neben[0].y') > alt + 1 and abs(p.evaluate('window.scrollY') - ys) < 3, 'Garage mit dem Finger verschoben, die Seite bleibt stehen'); p.screenshot(path=f'{OUT}/grundstueck.png'); zeig(p, '#neben'); p.tap('#neben .weg'); fertig(p)
    p.tap('#st7 > summary'); ruhig(p); p.tap('.fach[data-k="dach"]'); p.wait_for_timeout(150); p.tap('#palette button[data-id="schwarz"]'); fertig(p); check(p.evaluate("window.__hg.p.farben.dach") == 'schwarz', 'Dachfarbe angetippt'); p.screenshot(path=f'{OUT}/farben.png')
    p.tap('#st1 > summary'); ruhig(p); p.fill('#adresse', 'Fichtenweg 1, Musterstadt'); p.tap('#btnSuche'); p.wait_for_selector('.lageplan', timeout=30000); p.wait_for_timeout(700); zeig(p, '.lageplan'); p.screenshot(path=f'{OUT}/adresse.png')
    f = p.evaluate("[...document.querySelectorAll('.lageplan .p')].map((e) => { const r = e.getBoundingClientRect(); return Math.round(Math.min(r.width, r.height)); })"); check(min(f) >= 40, f'Pfeile im Lageplan groß genug zum Tippen {f}')
    g = p.evaluate("(() => { const r = document.querySelector('.lageplan .g[data-g=\"2\"]').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()"); p.touchscreen.tap(*g); p.wait_for_timeout(200); check(p.locator('.lageplan .dazu').count() == 1 and 'Garage' in p.inner_text('.plantext'), 'Garage im Lageplan dazugetippt'); f = p.evaluate("[...document.querySelectorAll('.lageplan .p')].map((e) => { const r = e.getBoundingClientRect(); return Math.round(Math.min(r.width, r.height)); })"); check(min(f) >= 40, f'Pfeile bleiben groß genug {f}'); p.screenshot(path=f'{OUT}/adresse_garage.png'); p.tap('#hausNehmen'); fertig(p); a = p.evaluate('[window.__hg.p.haus.l, window.__hg.p.haus.b, window.__hg.plan.neben.length]'); check(abs(a[0] - 9.8) < 0.3 and a[2] == 1, f'Haus und Garage aus der Adresse übernommen {a}')
    # Auswahl des Gebäudes: Leiste unter der Bühne, Antippen im Bild
    p.tap('#st2 > summary'); ruhig(p); o = p.evaluate("[document.querySelector('#st2 > summary').getBoundingClientRect().top, document.querySelector('#bauwahl').getBoundingClientRect().bottom, document.querySelector('#bauwahl').getBoundingClientRect().top - document.querySelector('.buehne').getBoundingClientRect().bottom]"); check(-2 <= o[0] - o[1] <= 12 and abs(o[2]) < 2, f'Leiste direkt unter der Bühne, der offene Schritt darunter ({round(o[0] - o[1])} px)')
    p.tap('#bauChips [data-bau="0"]'); ruhig(p); check(p.evaluate('window.__hg.nb') == 0 and p.inner_text('#st2 .wem') == 'Garage' and p.is_visible('#bauArt'), 'Garage in der Leiste angetippt'); p.screenshot(path=f'{OUT}/auswahl.png')
    p.wait_for_timeout(1000); c = p.evaluate("() => { const S = window.__hg, v = S.buehne.steuer.target.clone().set(0, 0, S.plan.zT + 8).project(S.buehne.kam), r = document.querySelector('#three canvas').getBoundingClientRect(); return [r.x + ((v.x + 1) / 2) * r.width, r.y + ((1 - v.y) / 2) * r.height]; }"); p.touchscreen.tap(*c); p.wait_for_timeout(300); check(p.evaluate('window.__hg.nb') is None and 'dein Haus' in p.inner_text('#toast'), 'dein Haus im Bild angetippt')
    p.tap('#st3 > summary'); ruhig(p); check(p.evaluate("!window.__hg.p.haus.echt && !document.querySelector('#fassung').hidden"), 'Haus aus dem Baukasten, Schalter zu sehen'); zeig(p, '#fassung'); p.tap('#fassungWahl [data-v="echt"]'); fertig(p); check(p.evaluate('!!window.__hg.p.haus.echt'), 'Wie in echt angetippt'); p.screenshot(path=f'{OUT}/dach_echt.png')
    # Dachteil im Bild antippen, Form wählen, zurück zum Original
    zeig(p, '#dachwahl'); o = p.evaluate("(() => { const r = document.querySelector('#dachbild [data-teil=\"1_0\"]').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2, Math.min(r.width, r.height)]; })()"); p.touchscreen.tap(o[0], o[1]); p.wait_for_timeout(250); check(p.evaluate('window.__hg.teil') == '1_0' and p.inner_text('#teilChips [aria-pressed="true"]') == 'Anbau vorn', f'Anbau im Dachbild angetippt ({o[2]:.0f} px)')
    zeig(p, '#teilform'); p.tap('#teilform [data-v="walm"]'); fertig(p); check(p.evaluate("window.__hg.teile.map((k) => k.form).join()") == 'walm,walm' and not p.evaluate('window.__hg.erg.probleme'), 'Walmdach für den Anbau angetippt'); zeig(p, '#teilwerte'); p.screenshot(path=f'{OUT}/dachteil.png'); zeig(p, '#teilform'); p.tap('#teilform [data-v=""]'); fertig(p); check(p.evaluate('!window.__hg.p.haus.formen'), 'Original wieder angetippt')
    zeig(p, '#fassung'); p.tap('#fassungWahl [data-v="einfach"]'); fertig(p); check(p.evaluate('!window.__hg.p.haus.echt'), 'Vereinfacht angetippt'); p.tap('#fassungWahl [data-v="echt"]'); fertig(p)
    p.tap('#st6 > summary'); ruhig(p); q = p.evaluate("(() => { const r = document.querySelector('[data-k=\"garten.hang.y\"] input[type=range]').getBoundingClientRect(); return [r.x, r.y + r.height / 2, r.width]; })()"); p.touchscreen.tap(q[0] + q[2] * 0.3, q[1]); fertig(p); h = p.evaluate('window.__hg.p.garten.hang.y'); check(-20 <= h <= -8 and p.evaluate('!!window.__hg.plan.hang'), f'Hang angetippt ({h} %)'); p.wait_for_timeout(600); p.screenshot(path=f'{OUT}/hang.png')
    for v in ('platte', 'fassade', 'haus'): p.tap(f'#ansicht [data-v="{v}"]'); p.wait_for_timeout(350); p.screenshot(path=f'{OUT}/ansicht_{v}.png')
    with p.expect_download(timeout=90000) as d: p.tap('#btnLaden')
    check(d.value.suggested_filename.endswith('.3mf'), 'Projektdatei geladen: ' + d.value.suggested_filename)
    br.close()
check(not fehler, f'keine Fehler in der Konsole {fehler[:3] if fehler else ""}')
print('\n' + (f'{len(mist)} Punkte offen: {mist}' if mist else 'alles in Ordnung')); sys.exit(1 if mist else 0)

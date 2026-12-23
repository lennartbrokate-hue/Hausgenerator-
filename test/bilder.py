# Bilder für die README neu erzeugen. Aufruf: python3 test/bilder.py     (schreibt bilder/*.jpg)
import io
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
    for v in p.evaluate('VORLAGEN.map((v) => v.id)'): p.evaluate('(id) => stelle(id, {})', v); p.evaluate("() => schau(true, [-0.6, -1, 0.4], false, 0.84)"); T.append(bild())
    zusammen(T, 5, 'haustypen.jpg')
    p.evaluate("() => stelle('efh', { text: { vorn: 'Zuhause', nummer: '7', unten1: '', unten2: '' } })"); A = []
    for licht, offen in ((False, False), (True, False), (True, True)): p.evaluate("([l, o]) => schau(l, [-0.6, -1, 0.42], o, 0.95)", [licht, offen]); A.append(bild(640, 537))
    zusammen(A, 3, 'tag_und_licht.jpg'); ctx.close()
    ctx = br.new_context(viewport={'width': 1400, 'height': 880}); dienste(ctx, {'ort': 'eins'}); p = oeffnen(ctx, fehler)
    p.evaluate("document.querySelector('#vorlagen .opt[data-v=\"friesen\"]').click()"); fertig(p); p.evaluate("document.querySelector('#st1').open = false; document.querySelector('#st3').open = true"); p.wait_for_timeout(400); p.screenshot(path=f'{AUS}/oberflaeche.jpg', type='jpeg', quality=84)
    p.evaluate("document.querySelector('#st3').open = false; document.querySelector('#st1').open = true"); p.fill('#adresse', 'Fichtenweg 1, Musterstadt'); p.click('#btnSuche'); p.wait_for_selector('.lageplan', timeout=30000); p.wait_for_timeout(700); p.click('#hausNehmen'); fertig(p); p.wait_for_timeout(3200); p.screenshot(path=f'{AUS}/adresse.jpg', type='jpeg', quality=84)
    br.close()
print(fehler[:3])

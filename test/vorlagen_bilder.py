# Kleine beleuchtete Bilder der Haustypen für Schritt 1. Aufruf: python3 test/vorlagen_bilder.py   (schreibt bilder/vorlagen/*.jpg)
import io
from seite import *
from PIL import Image
AUS = os.path.join(ROOT, 'bilder', 'vorlagen'); os.makedirs(AUS, exist_ok=True); httpd = serve()
with sync_playwright() as pw:
    br = browser(pw); ctx = br.new_context(viewport={'width': 944, 'height': 800}, device_scale_factor=1); ctx.route('https://cdn.jsdelivr.net/**', cdn); p = ctx.new_page()
    p.goto(f'http://127.0.0.1:{PORT}/test/bilder.html'); p.wait_for_function('window.bereit', timeout=60000)
    for v in p.evaluate('VORLAGEN.map((v) => v.id)'):
        p.evaluate('(id) => stelle(id, {})', v); p.evaluate("() => schau(true, [-0.6, -1, 0.36], false, 0.74)")
        im = Image.open(io.BytesIO(p.screenshot())).convert('RGB').resize((472, 400), Image.LANCZOS); im.save(f'{AUS}/{v}.jpg', quality=82); print(v, os.path.getsize(f'{AUS}/{v}.jpg'))
    br.close()

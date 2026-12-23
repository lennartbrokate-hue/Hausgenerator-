# Gemeinsamer Teil der Browser-Tests: kleiner Webserver, Bibliotheken aus node_modules statt jsDelivr.
import os, threading, http.server, socketserver, functools, mimetypes
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
NM = os.environ.get('NODE_MODULES', os.path.join(ROOT, 'node_modules'))
PORT = int(os.environ.get('PORT', '8771'))
URL = f'http://127.0.0.1:{PORT}/index.html'
ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']

class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def handle(self):
        try: super().handle()
        except (BrokenPipeError, ConnectionResetError): pass

def serve(root=ROOT):
    socketserver.TCPServer.allow_reuse_address = True
    httpd = socketserver.ThreadingTCPServer(('127.0.0.1', PORT), functools.partial(H, directory=root))
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd

def cdn(route):
    rest = route.request.url.split('cdn.jsdelivr.net/npm/', 1)[1].split('?')[0]
    if rest.startswith('@'):
        scope, name_ver, path = rest.split('/', 2); pkg = scope + '/' + name_ver.split('@')[0]
    else:
        name_ver, path = rest.split('/', 1); pkg = name_ver.split('@')[0]
    f = os.path.join(NM, pkg, path)
    if not os.path.exists(f):
        print('fehlt:', route.request.url); route.abort(); return
    ct = 'text/javascript' if f.endswith(('.js', '.mjs')) else 'application/wasm' if f.endswith('.wasm') else mimetypes.guess_type(f)[0] or 'application/octet-stream'
    route.fulfill(status=200, body=open(f, 'rb').read(), headers={'Content-Type': ct, 'Access-Control-Allow-Origin': '*'})

def browser(pw):
    return pw.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=ARGS)

def oeffnen(ctx, fehler, url=URL, leer=True):
    ctx.route('https://cdn.jsdelivr.net/**', cdn)
    page = ctx.new_page()
    page.on('console', lambda m: m.type == 'error' and fehler.append(m.text))
    page.on('pageerror', lambda e: fehler.append(str(e)))
    page.goto(url)
    if leer:
        page.evaluate('localStorage.clear()'); page.reload()
    fertig(page)
    return page

def fertig(page, timeout=90000):
    page.wait_for_timeout(260)
    page.wait_for_function("() => window.__hg && window.__hg.erg && !window.__hg.rechnet && document.querySelector('#busy').hidden", timeout=timeout)
    page.wait_for_timeout(120)

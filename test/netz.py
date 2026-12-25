# Nachgebildete Dienste für die Adresssuche: Nominatim, Overpass und basemap.de. Die Kachel mit den 3D-Gebäuden ist echt
# (Rostock, © GeoBasis-DE / BKG 2026, CC BY 4.0), ebenso die Kachel mit den Geländehöhen; die Straßen stammen aus OpenStreetMap
# (ODbL), die Adressen sind erfunden. Das Höhenraster für die Laserdaten ist aus den Gebäuden gerechnet (dom_bauen.mjs).
import gzip, io, json, math, os, re, struct
from urllib.parse import parse_qs, urlparse
DATEN = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'daten'); D2R = 3.141592653589793 / 180
KORS = {'Access-Control-Allow-Origin': '*'}
rad = lambda r: [r[0] * D2R, r[1] * D2R, r[2] * D2R, r[3] * D2R, r[4], r[5]]
TILESET = {'asset': {'version': '1.0'}, 'geometricError': 1000, 'root': {'transform': [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 3941416, 726944.625, 4944959.5, 1], 'boundingVolume': {'region': rad([5.8, 47.2, 15.1, 55.1, 0, 9000])}, 'geometricError': 1000, 'refine': 'ADD',
           'children': [{'boundingVolume': {'region': rad([12.08, 54.06, 12.11, 54.09, 0, 30])}, 'geometricError': 30, 'content': {'uri': 'lod2_4326_null_data/t_test.json'}}]}}
SUB = {'asset': {'version': '1.0'}, 'geometricError': 30, 'root': {'boundingVolume': {'region': rad([12.08, 54.06, 12.11, 54.09, 0, 30])}, 'geometricError': 30, 'refine': 'ADD', 'children': [{'boundingVolume': {'region': rad([12.0883, 54.0732, 12.0977, 54.08, 0, 17.87])}, 'geometricError': 30, 'content': {'uri': 'content/10_695_895.glb'}}]}}
adr = lambda strasse, nr, la, lo: {'lat': str(la), 'lon': str(lo), 'display_name': f'{strasse} {nr}, Musterstadt', 'address': {'road': strasse, **({'house_number': nr} if nr else {}), 'postcode': '00000', 'city': 'Musterstadt'}}
def mit_land(a, land): a['address'].update({'state': land, 'ISO3166-2-lvl4': {'Mecklenburg-Vorpommern': 'DE-MV', 'Hessen': 'DE-HE'}[land]}); return a
ORTE = {'eins': [adr('Fichtenweg', '1', 54.075440, 12.091800)], 'laser': [mit_land(adr('Fichtenweg', '1', 54.075440, 12.091800), 'Mecklenburg-Vorpommern')], 'hessen': [mit_land(adr('Fichtenweg', '1', 54.075440, 12.091800), 'Hessen')], 'viele': [adr('Fichtenweg', '', 54.07544, 12.0918), adr('Satower Straße', '', 54.0753, 12.0925)], 'nichts': [], 'leer': [adr('Neubauweg', '3', 54.0600, 12.1500)]}

def hangkachel(x, y, ost, nord, la=54.075440, lo=12.091800):
    """Geländekachel als schiefe Ebene: ost und nord = Steigung in m je m, kodiert wie das DGM5 (0,1 m)."""
    from PIL import Image
    n = 2 ** 15 * 512; s = math.sin(la * D2R); px, py = (lo + 180) / 360 * n, (0.5 - math.log((1 + s) / (1 - s)) / (4 * math.pi)) * n; m = 40075016.686 * math.cos(la * D2R) / n; B = bytearray()
    for j in range(512):
        for i in range(512):
            h = 60 + ost * (x * 512 + i + 0.5 - px) * m - nord * (y * 512 + j + 0.5 - py) * m; v = round((h + 10000) * 10); B += bytes((v >> 16, (v >> 8) & 255, v & 255))
    f = io.BytesIO(); Image.frombytes('RGB', (512, 512), bytes(B)).save(f, 'PNG'); return f.getvalue()

def hoehentiff(form, box):
    """Ausschnitt des Höhenrasters als GeoTIFF, wie ihn der WCS des Landes liefert: Gleitkomma, 1 m, EPSG:25833."""
    e = json.load(open(os.path.join(DATEN, 'dom1.json'))); n = e['n']; R = struct.unpack(f'<{n * n}H', gzip.open(os.path.join(DATEN, f'dom1_{form}.bin.gz')).read()); x0, y0, x1, y1 = box; w, h = x1 - x0, y1 - y0
    D = b''.join(struct.pack('<f', R[(e['y1'] - y1 + j) * n + x0 - e['x0'] + i] / 100 if 0 <= e['y1'] - y1 + j < n and 0 <= x0 - e['x0'] + i < n else -9999) for j in range(h) for i in range(w))
    tags = [(256, 4, 1, w), (257, 4, 1, h), (258, 3, 1, 32), (259, 3, 1, 1), (262, 3, 1, 1), (273, 4, 1, None), (277, 3, 1, 1), (278, 4, 1, h), (279, 4, 1, len(D)), (339, 3, 1, 3), (33550, 12, 3, struct.pack('<3d', 1, 1, 0)), (33922, 12, 6, struct.pack('<6d', 0, 0, 0, x0, y1, 0)), (34735, 3, 8, struct.pack('<8H', 1, 1, 0, 1, 3072, 0, 1, 25833)), (42113, 2, 6, b'-9999\0')]
    o = 8 + 2 + 12 * len(tags) + 4; extra = b''; ifd = struct.pack('<H', len(tags))
    for t, ty, c, v in tags:
        if isinstance(v, bytes): ifd += struct.pack('<HHII', t, ty, c, o + len(extra)); extra += v + b'\0' * (len(v) % 2)
        else: ifd += struct.pack('<HHI', t, ty, c) + (struct.pack('<HH', v, 0) if ty == 3 else struct.pack('<I', v if v is not None else 0))
    ifd += struct.pack('<I', 0); lage = o + len(extra); ifd = ifd.replace(struct.pack('<HHII', 273, 4, 1, 0), struct.pack('<HHII', 273, 4, 1, lage)); return b'II*\0' + struct.pack('<I', 8) + ifd + extra + D

def dienste(ctx, stand):
    """stand: dict mit ort (Schlüssel in ORTE), aus (Dienste, die ausfallen: adresse, strassen, eigene, gebaeude, gelaende, laser), spaet (Dienste, die nicht antworten, bis sie jemand in stand['wartet'] freigibt), hang (Steigung nach Osten und Norden statt des echten Geländes), dach (Form des Hauptdachs in den Laserdaten: amtlich, krueppel, sattel); zählt die Anfragen in stand['n']."""
    stand.setdefault('n', {}); stand.setdefault('aus', set())
    def weg(r, art, **k):
        stand['n'][art] = stand['n'].get(art, 0) + 1
        if art in stand['aus']: r.abort(); return
        if art in stand.get('spaet', ()): stand.setdefault('wartet', []).append((r, k)); return
        r.fulfill(status=200, headers={**KORS, 'Content-Type': k.get('typ', 'application/json')}, body=k['body'])
    wege = json.load(open(os.path.join(DATEN, 'strassen.json')))
    def nominatim(r): # Adresse suchen oder, mit polygon_geojson, den Verlauf einer Straße holen
        q = parse_qs(urlparse(r.request.url).query)
        if 'polygon_geojson' not in q: weg(r, 'adresse', body=json.dumps(ORTE[stand['ort']])); return
        name = q['q'][0].split(',')[0]; weg(r, 'eigene', body=json.dumps([{'osm_type': 'way', 'category': 'highway', 'type': e['tags']['highway'], 'geojson': {'type': 'LineString', 'coordinates': [[g['lon'], g['lat']] for g in e['geometry']]}} for e in wege['elements'] if e['tags'].get('name') == name]))
    ctx.route('https://nominatim.openstreetmap.org/**', nominatim)
    ctx.route('**/api/interpreter', lambda r: weg(r, 'strassen', body=json.dumps(wege)))
    def kachel(r):
        u = r.request.url
        if u.endswith('lod2_4326_null.json'): weg(r, 'gebaeude', body=json.dumps(TILESET))
        elif u.endswith('t_test.json'): weg(r, 'gebaeude', body=json.dumps(SUB))
        elif u.endswith('10_695_895.glb'): weg(r, 'gebaeude', body=gzip.open(os.path.join(DATEN, '10_695_895.glb.gz')).read(), typ='model/gltf-binary')
        else: r.fulfill(status=404, headers=KORS, body='')
    ctx.route('https://sgx.geodatenzentrum.de/**', kachel)
    def gelaende(r):
        x, y = map(int, re.search(r'/15/(\d+)/(\d+)\.png', r.request.url).groups())
        if stand.get('hang'): weg(r, 'gelaende', body=hangkachel(x, y, *stand['hang']), typ='image/png'); return
        f = os.path.join(DATEN, f'dgm5_15_{x}_{y}.webp')
        if os.path.exists(f): weg(r, 'gelaende', body=open(f, 'rb').read(), typ='image/webp')
        else: weg(r, 'gelaende', body=hangkachel(x, y, 0, 0), typ='image/png')
    ctx.route('https://sg.geodatenzentrum.de/gdz_basemapde_3d_gelaende/**', gelaende)
    def laser(r):
        q = parse_qs(urlparse(r.request.url).query); box = [int(v) for v in q['BBOX'][0].split(',')]; assert q['COVERAGE'] == ['mv_dom1'] and q['CRS'] == ['EPSG:25833'] and int(q['WIDTH'][0]) == box[2] - box[0]
        weg(r, 'laser', body=hoehentiff(stand.get('dach', 'amtlich'), box), typ='image/tiff')
    ctx.route('https://www.geodaten-mv.de/dienste/dom_wcs**', laser)

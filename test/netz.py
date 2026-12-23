# Nachgebildete Dienste für die Adresssuche: Nominatim, Overpass und basemap.de. Die Kachel mit den 3D-Gebäuden ist echt
# (Rostock, © GeoBasis-DE / BKG 2026, CC BY 4.0), die Straßen stammen aus OpenStreetMap (ODbL), die Adressen sind erfunden.
import gzip, json, os
DATEN = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'daten'); D2R = 3.141592653589793 / 180
KORS = {'Access-Control-Allow-Origin': '*'}
rad = lambda r: [r[0] * D2R, r[1] * D2R, r[2] * D2R, r[3] * D2R, r[4], r[5]]
TILESET = {'asset': {'version': '1.0'}, 'geometricError': 1000, 'root': {'transform': [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 3941416, 726944.625, 4944959.5, 1], 'boundingVolume': {'region': rad([5.8, 47.2, 15.1, 55.1, 0, 9000])}, 'geometricError': 1000, 'refine': 'ADD',
           'children': [{'boundingVolume': {'region': rad([12.08, 54.06, 12.11, 54.09, 0, 30])}, 'geometricError': 30, 'content': {'uri': 'lod2_4326_null_data/t_test.json'}}]}}
SUB = {'asset': {'version': '1.0'}, 'geometricError': 30, 'root': {'boundingVolume': {'region': rad([12.08, 54.06, 12.11, 54.09, 0, 30])}, 'geometricError': 30, 'refine': 'ADD', 'children': [{'boundingVolume': {'region': rad([12.0883, 54.0732, 12.0977, 54.08, 0, 17.87])}, 'geometricError': 30, 'content': {'uri': 'content/10_695_895.glb'}}]}}
adr = lambda strasse, nr, la, lo: {'lat': str(la), 'lon': str(lo), 'display_name': f'{strasse} {nr}, Musterstadt', 'address': {'road': strasse, **({'house_number': nr} if nr else {}), 'postcode': '00000', 'city': 'Musterstadt'}}
ORTE = {'eins': [adr('Fichtenweg', '1', 54.075440, 12.091800)], 'viele': [adr('Fichtenweg', '', 54.07544, 12.0918), adr('Satower Straße', '', 54.0753, 12.0925)], 'nichts': [], 'leer': [adr('Neubauweg', '3', 54.0600, 12.1500)]}

def dienste(ctx, stand):
    """stand: dict mit ort (Schlüssel in ORTE), aus (Dienste, die ausfallen); zählt die Anfragen in stand['n']."""
    stand.setdefault('n', {}); stand.setdefault('aus', set())
    def weg(r, art, **k):
        stand['n'][art] = stand['n'].get(art, 0) + 1
        if art in stand['aus']: r.abort(); return
        r.fulfill(status=200, headers={**KORS, 'Content-Type': k.get('typ', 'application/json')}, body=k['body'])
    ctx.route('https://nominatim.openstreetmap.org/**', lambda r: weg(r, 'adresse', body=json.dumps(ORTE[stand['ort']])))
    ctx.route('**/api/interpreter', lambda r: weg(r, 'strassen', body=open(os.path.join(DATEN, 'strassen.json')).read()))
    def kachel(r):
        u = r.request.url
        if u.endswith('lod2_4326_null.json'): weg(r, 'gebaeude', body=json.dumps(TILESET))
        elif u.endswith('t_test.json'): weg(r, 'gebaeude', body=json.dumps(SUB))
        elif u.endswith('10_695_895.glb'): weg(r, 'gebaeude', body=gzip.open(os.path.join(DATEN, '10_695_895.glb.gz')).read(), typ='model/gltf-binary')
        else: r.fulfill(status=404, headers=KORS, body='')
    ctx.route('https://sgx.geodatenzentrum.de/**', kachel)

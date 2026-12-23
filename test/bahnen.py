# Druckbahnen einer Schicht aus dem G-Code zeichnen: Füllt der Slicer Wände und dünne Scheiben lückenlos?
# Aufruf: python3 test/bahnen.py haus.gcode bild.png z x0 y0 x1 y1 [Maßstab px/mm]     (Lage in mm auf der Druckplatte)
import sys, re, math, numpy as np, cv2
g, aus = sys.argv[1:3]; zz, x0, y0, x1, y1 = map(float, sys.argv[3:8]); S = float(sys.argv[8]) if len(sys.argv) > 8 else 24
W, H = int((x1 - x0) * S), int((y1 - y0) * S); I = np.full((H, W, 3), 70, np.uint8); num = re.compile(r'([XYZEF])(-?\d*\.?\d+)'); A = math.pi * 1.75 ** 2 / 4
z = x = y = e = 0; zv = 0; hoch = 0.2; ziel = None; art = ''
FARBE = {'External perimeter': (150, 205, 255), 'Overhang perimeter': (90, 90, 255), 'Perimeter': (235, 235, 235), 'Gap fill': (120, 255, 160), 'Solid infill': (200, 180, 130), 'Bridge infill': (90, 90, 255), 'Top solid infill': (200, 180, 130)}
for line in open(g):
    if line.startswith(';TYPE:'): art = line[6:].strip(); continue
    if line.startswith(';HEIGHT:'): hoch = float(line[8:]); continue
    if not line.startswith(('G1', 'G0', 'G92')): continue
    d = {k: float(v) for k, v in num.findall(line)}
    if line.startswith('G92'): e = d.get('E', e); continue
    if 'Z' in d and d['Z'] != z: zv, z = z, d['Z']
    nx, ny, ne = d.get('X', x), d.get('Y', y), d.get('E', e)
    if ne > e and (nx != x or ny != y) and z >= zz and (ziel is None or z == ziel):
        ziel = z; L = math.hypot(nx - x, ny - y); b = (ne - e) * A / L / hoch + hoch * (1 - math.pi / 4)
        if 0.05 < b < 2:
            p = lambda a, q: (int((a - x0) * S * 16), int((H - (q - y0) * S) * 16)); c = FARBE.get(art, (200, 200, 200)); cv2.line(I, p(x, y), p(nx, ny), tuple(int(v * 0.6) for v in c), max(1, round(b * S)), cv2.LINE_AA, 4); cv2.line(I, p(x, y), p(nx, ny), c, max(1, round((b - 0.07) * S)), cv2.LINE_AA, 4)
    x, y, e = nx, ny, ne
    if ziel is not None and z > ziel + 0.5: break
cv2.imwrite(aus, I); print('Schicht z', ziel)

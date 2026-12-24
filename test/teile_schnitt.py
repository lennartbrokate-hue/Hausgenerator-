# Jedes Teil eines Hauses einzeln mit PrusaSlicer schneiden: Zeit, Gewicht und Warnungen (Überhänge, lose Bahnen, wenig Haftung).
# Aufruf: python3 test/teile_schnitt.py <Haustyp oder /voller/Pfad/einstellungen.json> '<weitere Angaben als JSON>' [nur Teile, deren Kennung so beginnt …]
import json, os, re, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
HIER = os.path.dirname(os.path.abspath(__file__)); AUS = os.path.join(HIER, 'aus', 'teile'); os.makedirs(AUS, exist_ok=True)
for f in os.listdir(AUS): os.remove(f'{AUS}/{f}')
print(subprocess.run(['node', '--import', './test/register.mjs', 'test/teile.mjs', AUS, *sys.argv[1:3]], cwd=os.path.dirname(HIER), check=True, capture_output=True, text=True).stdout); T = json.load(open(f'{AUS}/teile.json')); nur = sys.argv[3:]
def schnitt(n):
    log = subprocess.run(['prusa-slicer', '--load', f'{HIER}/p1s_{T[n]["art"]}.ini', '--center', '128,128', '--export-gcode', '-o', f'{AUS}/{n}.gcode', f'{AUS}/{n}.stl'], capture_output=True, text=True); alles = log.stdout + log.stderr
    if not os.path.exists(f'{AUS}/{n}.gcode'): return n, '?', 0, alles[-300:]
    G = open(f'{AUS}/{n}.gcode').read(); g = float(re.search(r'filament used \[g\] = ([\d.]+)', G).group(1)); t = re.search(r'estimated printing time \(normal mode\) = (.*)', G).group(1)
    warn = [w for w in ('Low bed adhesion', 'Floating object part', 'Floating bridge anchors', 'Long bridging extrusions', 'Loose extrusions', 'Collapsing overhang', 'Thin fragile part', 'empty layers') if w in alles]; return n, t, g, ', '.join(warn)
with ThreadPoolExecutor(2) as P:
    for n, t, g, w in P.map(schnitt, [n for n in T if not nur or any(n.startswith(x) for x in nur)]): print(f'{n:18s} {T[n]["name"]:20s} {t:>12s} {g:6.2f} g  {w}', flush=True)

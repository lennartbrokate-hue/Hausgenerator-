# Testschnitte mit PrusaSlicer: Stimmen Zeit und Gewicht des Programms, kommt eine Warnung?
# Aufruf: python3 test/eichung.py [Haustyp oder /voller/Pfad/einstellungen.json …]     (30 Schnitte dauern mit zwei Kernen gut 5 Minuten)
# small_perimeter_speed ist in den Profilen so hoch wie außen: Bambu Studio bremst kleine Konturen ab Werk nicht (Schwelle 0), PrusaSlicer sonst auf 15 mm/s.
import json, os, re, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
HIER = os.path.dirname(os.path.abspath(__file__)); AUS = os.path.join(HIER, 'aus', 'schnitt'); os.makedirs(AUS, exist_ok=True)
subprocess.run(['node', '--import', './test/register.mjs', 'test/eichung.mjs', AUS, *sys.argv[1:]], cwd=os.path.dirname(HIER), check=True); R = json.load(open(f'{AUS}/richtwerte.json'))
def sek(t): return sum(int(a) * {'d': 86400, 'h': 3600, 'm': 60, 's': 1}[b] for a, b in re.findall(r'(\d+)([dhms])', t))
def schnitt(n):
    ini = f'{HIER}/p1s_{"haus" if n.endswith("_haus") else "dach"}.ini'; log = subprocess.run(['prusa-slicer', '--load', ini, '--center', '128,128', '--export-gcode', '-o', f'{AUS}/{n}.gcode', f'{AUS}/{n}.stl'], capture_output=True, text=True); alles = log.stdout + log.stderr
    G = open(f'{AUS}/{n}.gcode').read(); os.remove(f'{AUS}/{n}.gcode'); g = float(re.search(r'filament used \[g\] = ([\d.]+)', G).group(1)); s = sek(re.search(r'estimated printing time \(normal mode\) = (.*)', G).group(1))
    warn = [w for w in ('Low bed adhesion', 'Floating object part', 'Floating bridge anchors', 'Long bridging extrusions', 'Loose extrusions', 'Collapsing overhang', 'Thin fragile part') if w in alles]; return n, g, s, warn
E = {}
with ThreadPoolExecutor(2) as T:
    for n, g, s, warn in T.map(schnitt, R): E[n] = {'g': g, 's': s}; print(f'{n:18s} Schnitt {s / 3600:5.1f} h {g:6.1f} g   Programm {R[n]["s"] / 3600:5.1f} h {R[n]["g"]:4d} g   Zeit {100 * R[n]["s"] / s - 100:+4.0f} %  Gewicht {100 * R[n]["g"] / g - 100:+4.0f} %  {", ".join(warn)}', flush=True)
json.dump(E, open(f'{AUS}/schnitt.json', 'w')) # Messwerte zum Anpassen von EICH in js/export.js

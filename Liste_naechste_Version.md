# Liste für die nächste Version

Wünsche und offene Punkte. Neue Wünsche aus dem Chat hier und im Wissensspeicher (Dokument 23) eintragen.

## Zuerst (Stand 24.12.2026, Version 1.2)

1. **Adresssuche im Netz ansehen:** Dächer und Hang sind mit gespeicherten echten Daten geprüft (Rostock), das Geländemodell wurde aber noch nie live auf der Seite geladen. Eigene Adresse suchen: Stimmen Grundriss, Dachflächen und Hang? Danach ein paar Häuser in Hanglage und in anderen Bundesländern.
2. **Passprobe für die Dachfenster:** Lennart hat am 23.12.2026 die Druckdatei für ein kleines Probestück bekommen (`werkzeug/passprobe_klick.mjs`). Es zeigt drei Stufen, erkennbar an ein bis drei Punkten. Welche sitzt fest und lässt sich trotzdem eindrücken? Ergebnis in `js/haus/fenstermasse.js` eintragen: `nase` 0,25 / 0,35 / 0,45 mm für die Dachfenster, `rippe` 0,2 / 0,3 / 0,4 mm für die Gaubenfenster. Bis dahin gilt die mittlere Stufe.
3. **Probedruck und Helligkeit:** Einfamilienhaus mit 120 mm drucken und mit LED-Teelicht im Dunkeln ansehen. Die Lithophanien waren so zu dunkel (Wissensspeicher 10). Reicht das Licht nicht, in `js/params.js` unter `DRUCK` die Wand dünner machen (`wand`, zuletzt geprüft mit 2,4 mm) oder ein helleres Licht nehmen. Für eine Lichterkette oder USB-LED gibt es in Schritt 7 den Kabelausgang. Die Helligkeit in der Vorschau ist ein Richtwert, keine Messung. Das gilt auch für das verschneite Dach.
4. **Passung:** 0,3 mm Luft am Kragen, 0,2 mm am Dach, Nut und Feder am Dachrand, Zapfen von Balkon und Vordach, Zaun und Mauer in der Nut (0,1 mm Luft je Seite), 0,5 mm Fuge zwischen zwei Häusern Wand an Wand. Neu in 1.2: Dächer aus mehreren Teilen und die eingeklebten Wege am Hang (0,15 mm Luft rundum). Beim Friesenhaus auch die 32 mm lange Brücke unter dem Krüppelwalm ansehen.
5. **Haften die Dächer?** Steildächer stehen nur auf den beiden Traufen. PrusaSlicer meldet dafür „Low bed adhesion“. Ein Druckrand ist beim großen Dach bewusst aus, weil er die Nut für die Hauswand zusetzen würde. Löst sich beim Probedruck etwas, zuerst die Platte reinigen, dann langsamer drucken.
6. **Bambu Studio:** Projektdatei öffnen und slicen. Stehen Schichthöhe 0,16 mm, 5 Wände, 100 % Füllung und Rand beim Haus? Wechselt das Schneedach in der richtigen Schicht die Farbe? Zeit und Gewicht mit den Richtwerten vergleichen, danach `EICH` in `js/export.js` anpassen.
7. **Lennarts Haus als Prüfstein:** Fotos von allen Seiten und ungefähre Maße (nicht in dieses öffentliche Repository). Damit prüfen, ob man das eigene Haus wiedererkennt und was im Baukasten fehlt.
8. **Echtes Handy:** Seite auf iPhone (Safari) und Android (Chrome) öffnen. Gebäude in der Ansicht von oben mit dem Finger schieben.

## Erledigt in Version 1.2 (Wünsche vom 23.12.2026, abends)

- **Falsche Dachformen aus der Suche:** Die Daten waren besser als das, was Version 1.1 daraus gemacht hat. Jedes Haus wurde in ein Rechteck mit einer von sieben Dachformen gepresst. Bei 110 von 187 Wohnhäusern in Rostock lag das Dach dadurch auf mehr als 5 % der Fläche rund einen halben Meter oder mehr daneben. Jetzt kommen Grundriss und jede Dachfläche so ins Modell, wie sie in den Daten stehen, und keines liegt mehr so weit daneben. Die alte Fassung bleibt über den Schalter „Vereinfacht“ erreichbar.
- **Hanglage:** Gefälle aus dem amtlichen Geländemodell DGM5, dazu zwei Regler zum Einstellen von Hand. Talwärts kommen Kellerfenster oder ein ganzes Untergeschoss zum Vorschein, Zaun, Hecke, Auto und Wege folgen dem Hang.
- **Laserdaten geprüft:** Die amtlichen Dachflächen beruhen schon auf Laserscans. Rohe Höhenraster der Länder (1 m) sind gröber als diese Flächen und nur in einigen Ländern frei abrufbar, für normale Häuser bringen sie nichts. Den feineren „Digitalen Zwilling Deutschland“ (40 Punkte je m²) gibt es noch nicht zum Herunterladen.
- **Druckzeiten neu geeicht:** Das Testprofil hatte kleine Konturen viel zu stark gebremst. Die Richtwerte waren deshalb zu hoch, am Hang auch beim Gewicht.

## Erledigt in Version 1.1 (Wünsche vom 23.12.2026)

- **Mehrere Gebäude antippen:** Jeder Tipp nimmt ein Gebäude dazu oder wieder weg, ohne Grenze bei Abstand und Größe, auch ganze Nachbarhäuser. Freistehende Garagen bekommen eigene Wände und ein eigenes Dach und stehen an ihrem echten Platz, auch schräg zum Haus. Licht nur, wenn ein Teelicht hineinpasst.
- **Dachfenster:** einzeln in Jadeweiß gedruckt und eingeklickt. Oben ein fester Haken, unten eine Federzunge. Der erste Plan (Zungen, die sich quer zu den Schichten biegen) hätte PLA um rund 5 % gedehnt. Jetzt biegt sich die Zunge in der Druckebene, rechnerisch 1 bis 1,6 %. Die Gaubenfenster haben Klemmrippen statt Klebstoff.
- **Vordach und Erker**, **Zaun, Mauer, Auto**, **Schnee und Weihnachten**.

## Bekannte Grenzen

- Im Baukasten ist ein Haus ein Rechteck mit Anbauten und Querbauten. Andere Grundrisse gibt es nur über die Adresssuche, runde Türme dort als Vieleck.
- Was die amtlichen Daten nicht kennen, fehlt auch im Modell: meist Gauben, kleine Vordächer, frische Umbauten. Einzelne Dächer sind dort falsch oder nur als Flachdach geschätzt.
- Der Hang ist eine schiefe Ebene bis 35 %. Böschungen, Stützmauern, Terrassen im Gelände und Kellereinfahrten fehlen. Das 5-m-Raster glättet kurze, steile Stücke.
- Ein Walm an nur einem Ende geht im Baukasten nur, wenn am anderen Ende ein Nachbarhaus steht.
- Krüppelwalm im Baukasten erst ab 40° Neigung.
- Flach- und Pultdachhäuser haben im Baukasten keine Gauben, Dachfenster gehen dort.
- Dachfenster ab 9 × 11 mm im Druck. Kleinere werden auf dieses Maß vergrößert.
- Bis zu fünf weitere Gebäude. Sie haben Fenster, Türen und Anbauten, aber keine Gauben, Balkone oder Dachfenster.
- Adresssuche nur in Deutschland.

## Ideen

- **Solaranlage** auf dem Dach
- **Windfang** mit Tür, Schaukel, Briefkasten
- **Eigenes Bild im Fenster:** Familie oder Haustier als Schattenbild
- **Fassade nach Foto:** Fenster auf einem Foto der Hausseite antippen, das Programm übernimmt Lage und Größe
- **Amtliche Dächer gegenprüfen:** Wo ein Land sein Oberflächenmodell (1 m) frei abrufbar anbietet, ließe sich ein falsches Dach in den Daten erkennen und melden (Wissensspeicher 19, Abschnitt 7)
- **Feineres Gelände:** Geländemodelle der Länder mit 1-m-Raster, dann auch Böschungen und Stützmauern
- **Andere Länder** für die Adresssuche (die Stadtkarte kann Schweiz, Niederlande, Frankreich und mehr)
- **Aufnahme in den Generator 3D-Shop** und in die Kundenversion (Wissensspeicher 13, 14)

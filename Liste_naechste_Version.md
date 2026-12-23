# Liste für die nächste Version

Wünsche und offene Punkte. Neue Wünsche aus dem Chat hier und im Wissensspeicher (Dokument 23) eintragen.

## Zuerst (Stand 23.12.2026, Version 1.1)

1. **Passprobe für die Dachfenster:** Lennart hat am 23.12.2026 die Druckdatei für ein kleines Probestück bekommen (`werkzeug/passprobe_klick.mjs`). Es zeigt drei Stufen, erkennbar an ein bis drei Punkten. Welche sitzt fest und lässt sich trotzdem eindrücken? Ergebnis in `js/haus/fenstermasse.js` eintragen: `nase` 0,25 / 0,35 / 0,45 mm für die Dachfenster, `rippe` 0,2 / 0,3 / 0,4 mm für die Gaubenfenster. Bis dahin gilt die mittlere Stufe.
2. **Probedruck und Helligkeit:** Einfamilienhaus mit 120 mm drucken (rund 10 h, 230 g) und mit LED-Teelicht im Dunkeln ansehen. Die Lithophanien waren so zu dunkel (Wissensspeicher 10). Reicht das Licht nicht, in `js/params.js` unter `DRUCK` die Wand dünner machen (`wand`, zuletzt geprüft mit 2,4 mm) oder ein helleres Licht nehmen. Für eine Lichterkette oder USB-LED gibt es in Schritt 7 den Kabelausgang. Die Helligkeit in der Vorschau ist ein Richtwert, keine Messung. Das gilt auch für das verschneite Dach.
3. **Passung:** 0,3 mm Luft am Kragen, 0,2 mm am Dach, Nut und Feder am Dachrand, Zapfen von Balkon und Vordach, Zaun und Mauer in der Nut (0,1 mm Luft je Seite), 0,5 mm Fuge zwischen zwei Häusern Wand an Wand. Beim Friesenhaus auch die 32 mm lange Brücke unter dem Krüppelwalm ansehen.
4. **Haften die Dächer?** Steildächer stehen nur auf den beiden Traufen. PrusaSlicer meldet dafür „Low bed adhesion“. Ein Druckrand ist beim großen Dach bewusst aus, weil er die Nut für die Hauswand zusetzen würde. Löst sich beim Probedruck etwas, zuerst die Platte reinigen, dann langsamer drucken.
5. **Bambu Studio:** Projektdatei öffnen und slicen. Stehen Schichthöhe 0,16 mm, 5 Wände, 100 % Füllung und Rand beim Haus? Wechselt das Schneedach in der richtigen Schicht die Farbe? Zeit und Gewicht mit den Richtwerten vergleichen, danach `EICH` in `js/export.js` anpassen.
6. **Lennarts Haus als Prüfstein:** Fotos von allen Seiten und ungefähre Maße (nicht in dieses öffentliche Repository). Damit prüfen, ob man das eigene Haus wiedererkennt und was im Baukasten fehlt.
7. **Adresssuche im Netz:** Version 1.0 hat Lennart am 23.12.2026 ausprobiert. Das Antippen mehrerer Gebäude ist nur mit gespeicherten Antworten getestet, also online noch einmal ansehen, am besten mit einer Garage und einem Doppelhaus. Weitere Bundesländer stichprobenartig.
8. **Echtes Handy:** Seite auf iPhone (Safari) und Android (Chrome) öffnen. Gebäude in der Ansicht von oben mit dem Finger schieben.

## Erledigt in Version 1.1 (Wünsche vom 23.12.2026)

- **Mehrere Gebäude antippen:** Jeder Tipp nimmt ein Gebäude dazu oder wieder weg, ohne Grenze bei Abstand und Größe, auch ganze Nachbarhäuser. Freistehende Garagen bekommen eigene Wände und ein eigenes Dach und stehen an ihrem echten Platz, auch schräg zum Haus. Licht nur, wenn ein Teelicht hineinpasst.
- **Dachfenster:** einzeln in Jadeweiß gedruckt und eingeklickt. Oben ein fester Haken, unten eine Federzunge. Der erste Plan (Zungen, die sich quer zu den Schichten biegen) hätte PLA um rund 5 % gedehnt. Jetzt biegt sich die Zunge in der Druckebene, rechnerisch 1 bis 1,6 %. Die Gaubenfenster haben Klemmrippen statt Klebstoff.
- **Vordach und Erker**, **Zaun, Mauer, Auto**, **Schnee und Weihnachten**.

## Bekannte Grenzen

- Ein Haus ist ein Rechteck mit Anbauten und Querbauten. Runde Türme, schräge Grundrisse und halbe Geschosse gehen nicht.
- Ein Walm an nur einem Ende geht nur, wenn am anderen Ende ein Nachbarhaus steht.
- Krüppelwalm erst ab 40° Neigung. Flachere Dächer aus der Adresssuche werden etwas steiler, Traufe und First teilen sich den Fehler.
- Flach- und Pultdachhäuser haben keine Gauben, Dachfenster gehen dort.
- Dachfenster ab 9 × 11 mm im Druck. Kleinere werden auf dieses Maß vergrößert.
- Bis zu fünf weitere Gebäude. Sie haben Fenster, Türen und Anbauten, aber keine Gauben, Balkone oder Dachfenster.
- Adresssuche nur in Deutschland. In 5 von 80 geprüften Wohnhäusern lag der First mehr als 0,6 m daneben.

## Ideen

- **Solaranlage** auf dem Dach
- **Windfang** mit Tür, Schaukel, Briefkasten
- **Eigenes Bild im Fenster:** Familie oder Haustier als Schattenbild
- **Fassade nach Foto:** Fenster auf einem Foto der Hausseite antippen, das Programm übernimmt Lage und Größe
- **Andere Länder** für die Adresssuche (die Stadtkarte kann Schweiz, Niederlande, Frankreich und mehr)
- **Aufnahme in den Generator 3D-Shop** und in die Kundenversion (Wissensspeicher 13, 14)

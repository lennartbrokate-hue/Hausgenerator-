# Liste für die nächste Version

Wünsche und offene Punkte. Neue Wünsche aus dem Chat hier und im Wissensspeicher (Dokument 23) eintragen.

## Zuerst (Stand 23.12.2026)

1. **Probedruck und Helligkeit:** Einfamilienhaus mit 120 mm drucken (rund 10 h, 230 g) und mit LED-Teelicht im Dunkeln ansehen. Die Lithophanien waren so zu dunkel (Wissensspeicher 10). Reicht das Licht nicht, in `js/params.js` unter `DRUCK` die Wand dünner machen (`wand`, zuletzt geprüft mit 2,4 mm) oder ein helleres Licht nehmen. Für eine Lichterkette oder USB-LED gibt es in Schritt 7 den Kabelausgang. Die Helligkeit in der Vorschau ist ein Richtwert, keine Messung.
2. **Passung:** 0,3 mm Luft am Kragen, 0,2 mm am Dach, Nut und Feder am Dachrand, Gaubenfenster in den Taschen (0,15 mm), Balkonzapfen. Beim Friesenhaus auch die 32 mm lange Brücke unter dem Krüppelwalm ansehen.
3. **Haften die Dächer?** Steildächer stehen nur auf den beiden Traufen. PrusaSlicer meldet dafür „Low bed adhesion“. Ein Druckrand ist bewusst aus, weil er die Nut für die Hauswand zusetzen würde. Löst sich beim Probedruck etwas, zuerst die Platte reinigen, dann langsamer drucken.
4. **Bambu Studio:** Projektdatei öffnen und slicen. Stehen Schichthöhe 0,16 mm, 5 Wände, 100 % Füllung und Rand beim Haus? Zeit und Gewicht mit den Richtwerten vergleichen, danach `EICH` in `js/export.js` anpassen.
5. **Lennarts Haus als Prüfstein:** Fotos von allen Seiten und ungefähre Maße (nicht in dieses öffentliche Repository). Damit prüfen, ob man das eigene Haus wiedererkennt und was im Baukasten fehlt.
6. **Adresssuche im Netz:** Bisher nur mit einer gespeicherten echten Kachel aus Rostock und nachgebildeten Antworten geprüft. Ein paar Adressen in verschiedenen Bundesländern ausprobieren.
7. **Echtes Handy:** Seite auf iPhone (Safari) und Android (Chrome) öffnen.

## Bekannte Grenzen

- Ein Haus ist ein Rechteck mit Anbauten und Querbauten. Runde Türme, schräge Grundrisse und halbe Geschosse gehen nicht.
- Walm nur auf beiden Seiten: Doppelhaushälften mit einseitigem Walm bekommen aus der Adresssuche ein Krüppelwalm- oder Walmdach mit zwei gleichen Enden.
- Krüppelwalm erst ab 40° Neigung. Flachere Dächer aus der Adresssuche werden etwas steiler, Traufe und First teilen sich den Fehler.
- Flach- und Pultdachhäuser haben keine Gauben.
- Adresssuche nur in Deutschland. In 5 von 80 geprüften Wohnhäusern lag der First mehr als 0,6 m daneben.

## Ideen

- **Dachfenster**, die mitleuchten, und **Solaranlage** auf dem Dach
- **Erker**, Vordach über der Haustür, Windfang mit Tür
- **Gartenzaun**, Mauer, Schaukel, Auto in der Einfahrt, Briefkasten
- **Weihnachten:** Lichterkette, Tannenbaum hinter dem Fenster, Schnee auf dem Dach
- **Eigenes Bild im Fenster:** Familie oder Haustier als Schattenbild
- **Straßenzug:** mehrere Häuser auf gemeinsamer Platte
- **Fassade nach Foto:** Fenster auf einem Foto der Hausseite antippen, das Programm übernimmt Lage und Größe
- **Andere Länder** für die Adresssuche (die Stadtkarte kann Schweiz, Niederlande, Frankreich und mehr)
- **Aufnahme in den Generator 3D-Shop** und in die Kundenversion (Wissensspeicher 13, 14)

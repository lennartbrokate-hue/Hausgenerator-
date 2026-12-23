# Liste für die nächste Version

Wünsche und offene Punkte. Neue Wünsche aus dem Chat hier und im Wissensspeicher (Dokument 23) eintragen.

## Wünsche für die nächste Version (Lennart, 23.12.2026)

1. **Mehrere Gebäude aus der Adresssuche übernehmen, vor allem freistehende Garagen**
   - *Heute:* Ein zweites Gebäude lässt sich nur dazunehmen, wenn es höchstens 1,2 m neben dem Haus steht und kleiner als 75 m² ist (`klick` in `js/adresse/suche.js`). Sonst wechselt der Tipp das Haus.
   - *Wie oft das stört:* In der Testkachel aus Rostock stehen 39 kleine Nebengebäude höchstens 15 m neben einem Haus. 30 davon stehen frei, meist 2,5 bis 10 m entfernt.
   - *Bedienung:* Jeder Tipp nimmt ein Gebäude dazu oder wieder weg, ohne Grenze bei Abstand und Größe. Das Haus aus der Adresse ist vorausgewählt. Stimmt es nicht, tippt man es weg und das richtige an.
   - *Modell:* Ein freistehendes Gebäude bekommt eigene Wände und ein eigenes Dach und steht an seinem echten Platz auf der Grundplatte, auch schräg zum Haus (9 von 39 sind mehr als 10° gedreht). Einfahrt, Hecke und Bäume weichen aus. Zwei Garagen nebeneinander werden ein Gebäude.
   - *Größe:* Überschlagen passt das maßstäblich fast immer, in 30 von 31 Fällen bleibt das Haus dabei mindestens 9 cm lang. Sonst nur den Abstand kürzen.
   - *Baukasten:* In Schritt 5 dieselbe Garage auch ohne Adresse anbieten, „freistehend“ mit Abstand und Drehung.
   - *Offen:* Licht in der Garage. Für ein Teelicht ist sie meist zu schmal, also erst einmal dunkel.
2. **Dachfenster, einzeln gedruckt und ins Dach geklickt**
   - *Warum einzeln:* Die Scheibe muss jadeweiß und 0,8 mm dünn sein, das Dach hat eine andere Farbe. Flach liegend gedruckt wird sie außerdem glatter.
   - *Öffnung im Dach:* geht ohne Stützen. Ein übliches Fenster mit 78 × 118 cm ist bei 1:92 rund 8,5 × 13 mm groß, oben bleibt also eine kurze Brücke wie bei den Gauben. In Flach- und Pultdächern, die liegend gedruckt werden, ist es ein einfaches Loch.
   - *Klick:* Die Dachhaut ist nur 2,2 mm dick. Eine Rastnase direkt dahinter hätte eine zu kurze Feder (überschlägig 5 % Dehnung, für PLA zu viel). Die Öffnung deshalb innen links und rechts auf 5 bis 6 mm vertiefen, dann reichen Zungen mit 0,2 mm Nase (unter 1 %). Ausweg: Klemmrippen wie bei den Bases der Figuren. Zuerst eine Passprobe mit zwei, drei Nasenhöhen.
   - *Licht:* Ab 40° Dachneigung liegt der Lichtraum direkt dahinter. Flachere Dächer sind innen dicker und brauchen einen Schacht wie bei den Gauben.
   - *Bedienung:* Schritt 3 neben den Gauben, mit Seite, Lage und Größe, dazu in der Fassadenansicht antippen und ziehen.
   - *Gleich mit:* dieselbe Rastung für die Gaubenfenster, dann braucht es dort keinen Sekundenkleber mehr.

## Zuerst (Stand 23.12.2026)

1. **Probedruck und Helligkeit:** Einfamilienhaus mit 120 mm drucken (rund 10 h, 230 g) und mit LED-Teelicht im Dunkeln ansehen. Die Lithophanien waren so zu dunkel (Wissensspeicher 10). Reicht das Licht nicht, in `js/params.js` unter `DRUCK` die Wand dünner machen (`wand`, zuletzt geprüft mit 2,4 mm) oder ein helleres Licht nehmen. Für eine Lichterkette oder USB-LED gibt es in Schritt 7 den Kabelausgang. Die Helligkeit in der Vorschau ist ein Richtwert, keine Messung.
2. **Passung:** 0,3 mm Luft am Kragen, 0,2 mm am Dach, Nut und Feder am Dachrand, Gaubenfenster in den Taschen (0,15 mm), Balkonzapfen. Beim Friesenhaus auch die 32 mm lange Brücke unter dem Krüppelwalm ansehen.
3. **Haften die Dächer?** Steildächer stehen nur auf den beiden Traufen. PrusaSlicer meldet dafür „Low bed adhesion“. Ein Druckrand ist bewusst aus, weil er die Nut für die Hauswand zusetzen würde. Löst sich beim Probedruck etwas, zuerst die Platte reinigen, dann langsamer drucken.
4. **Bambu Studio:** Projektdatei öffnen und slicen. Stehen Schichthöhe 0,16 mm, 5 Wände, 100 % Füllung und Rand beim Haus? Zeit und Gewicht mit den Richtwerten vergleichen, danach `EICH` in `js/export.js` anpassen.
5. **Lennarts Haus als Prüfstein:** Fotos von allen Seiten und ungefähre Maße (nicht in dieses öffentliche Repository). Damit prüfen, ob man das eigene Haus wiedererkennt und was im Baukasten fehlt.
6. **Adresssuche im Netz:** Die Seite ist seit 23.12.2026 online, Lennart hat die Suche ausprobiert. Sie findet die Häuser, freistehende Garagen fehlen (Wunsch 1 oben). Weitere Bundesländer stichprobenartig ansehen.
7. **Echtes Handy:** Seite auf iPhone (Safari) und Android (Chrome) öffnen.

## Bekannte Grenzen

- Ein Haus ist ein Rechteck mit Anbauten und Querbauten. Runde Türme, schräge Grundrisse und halbe Geschosse gehen nicht.
- Walm nur auf beiden Seiten: Doppelhaushälften mit einseitigem Walm bekommen aus der Adresssuche ein Krüppelwalm- oder Walmdach mit zwei gleichen Enden.
- Krüppelwalm erst ab 40° Neigung. Flachere Dächer aus der Adresssuche werden etwas steiler, Traufe und First teilen sich den Fehler.
- Flach- und Pultdachhäuser haben keine Gauben.
- Adresssuche nur in Deutschland. In 5 von 80 geprüften Wohnhäusern lag der First mehr als 0,6 m daneben.

## Ideen

- **Solaranlage** auf dem Dach
- **Erker**, Vordach über der Haustür, Windfang mit Tür
- **Gartenzaun**, Mauer, Schaukel, Auto in der Einfahrt, Briefkasten
- **Weihnachten:** Lichterkette, Tannenbaum hinter dem Fenster, Schnee auf dem Dach
- **Eigenes Bild im Fenster:** Familie oder Haustier als Schattenbild
- **Straßenzug:** mehrere Häuser auf gemeinsamer Platte
- **Fassade nach Foto:** Fenster auf einem Foto der Hausseite antippen, das Programm übernimmt Lage und Größe
- **Andere Länder** für die Adresssuche (die Stadtkarte kann Schweiz, Niederlande, Frankreich und mehr)
- **Aufnahme in den Generator 3D-Shop** und in die Kundenversion (Wissensspeicher 13, 14)

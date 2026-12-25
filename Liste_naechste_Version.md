# Liste für die nächste Version

Wünsche und offene Punkte. Neue Wünsche aus dem Chat hier und im Wissensspeicher (Dokument 23) eintragen.

## Zuerst (Stand 25.12.2026, Version 1.5)

1. **Eigenes Haus noch einmal suchen:** Steht im Lageplan „per Laser geprüft“ oder „nachgemessen und verbessert“, und stimmt die Dachform? Sitzt die Haustür auf der Straßenseite? Ist etwas falsch, hilft der Link von der Seite (oben rechts) beim Nachstellen. Er gehört nicht in dieses öffentliche Repository. Danach ein paar Häuser in Hanglage und in anderen Bundesländern ansehen.
2. **Höhendienste live ansehen:** Der Dienst von Mecklenburg-Vorpommern hat am 25.12.2026 auf genau die Anfrage der Seite mit einer Binärdatei geantwortet. Durch die Seite ist sein Raster noch nicht gelaufen, das geht nur in einem echten Browser. Brandenburg mit Berlin (Höhen aus Luftbildern) und Nordrhein-Westfalen sind gar nicht geprüft. Fällt ein Dienst aus, bleibt es beim amtlichen Dach.
3. **Passprobe für die Dachfenster:** Lennart hat am 23.12.2026 die Druckdatei für ein kleines Probestück bekommen (`werkzeug/passprobe_klick.mjs`). Es zeigt drei Stufen, erkennbar an ein bis drei Punkten. Welche sitzt fest und lässt sich trotzdem eindrücken? Ergebnis in `js/haus/fenstermasse.js` eintragen: `nase` 0,25 / 0,35 / 0,45 mm für die Dachfenster, `rippe` 0,2 / 0,3 / 0,4 mm für die Gaubenfenster. Bis dahin gilt die mittlere Stufe.
4. **Probedruck und Helligkeit:** Einfamilienhaus mit 120 mm drucken und mit LED-Teelicht im Dunkeln ansehen. Die Lithophanien waren so zu dunkel (Wissensspeicher 10). Reicht das Licht nicht, in `js/params.js` unter `DRUCK` die Wand dünner machen (`wand`, zuletzt geprüft mit 2,4 mm) oder ein helleres Licht nehmen. Für eine Lichterkette oder USB-LED gibt es in Schritt 7 den Kabelausgang. Die Helligkeit in der Vorschau ist ein Richtwert, keine Messung. Das gilt auch für das verschneite Dach.
5. **Passung:** 0,3 mm Luft am Kragen, 0,2 mm am Dach, Nut und Feder am Dachrand, Zapfen von Balkon und Vordach, Zaun und Mauer in der Nut (0,1 mm Luft je Seite), 0,5 mm Fuge zwischen zwei Häusern Wand an Wand. Neu in 1.2: Dächer aus mehreren Teilen und die eingeklebten Wege am Hang (0,15 mm Luft rundum). Beim Friesenhaus auch die 32 mm lange Brücke unter dem Krüppelwalm ansehen.
6. **Haften die Dächer?** Steildächer stehen nur auf den beiden Traufen. PrusaSlicer meldet dafür „Low bed adhesion“. Ein Druckrand ist beim großen Dach bewusst aus, weil er die Nut für die Hauswand zusetzen würde. Löst sich beim Probedruck etwas, zuerst die Platte reinigen, dann langsamer drucken.
7. **Bambu Studio:** Projektdatei öffnen und slicen. Stehen Schichthöhe 0,16 mm, 5 Wände, 100 % Füllung und Rand beim Haus? Wechselt das Schneedach in der richtigen Schicht die Farbe? Zeit und Gewicht mit den Richtwerten vergleichen, danach `EICH` in `js/export.js` anpassen.
8. **Lennarts Haus als Prüfstein:** Fotos von allen Seiten und ungefähre Maße (nicht in dieses öffentliche Repository). Damit prüfen, ob man das eigene Haus wiedererkennt und was im Baukasten fehlt.
9. **Echtes Handy:** Seite auf iPhone (Safari) und Android (Chrome) öffnen. Gebäude in der Ansicht von oben mit dem Finger schieben.
10. **Probedruck im Modellbau:** ein Haus in H0 mit Platte „Fenster und Türen“ drucken. Rutschen die Fenster mit einem leichten Druck in die Wand, und sitzt die Haustür? Wenn nicht, in `js/params.js` unter `MODELL` die Luft ändern (`luft` 0,12 mm je Seite, `luftOben` 0,25 mm). Danach dasselbe in N. Dort sind die Sprossen nur eine Bahn breit.

## Erledigt in Version 1.5 (Wünsche vom 25.12.2026)

- **Geschosshöhe ohne Wirkung:** Bei Häusern aus der Adresssuche kamen alle Höhen aus den amtlichen Daten, die Regler für Geschosse, Geschosshöhe und Sockel änderten dort nur die Lage der Fenster. Jetzt heben sie Wände und Dach mit an, auch bei Nachbarhäusern, und „Höhen wieder wie in den Daten“ macht es rückgängig. Ein Test bewegt jeden sichtbaren Regler und prüft, ob sich etwas ändert oder ein Grund daneben steht.
- **Gründe am Regler:** Passt ein Vordach, eine Gaube, eine Terrasse oder ein Auto nicht, steht das direkt am Regler und nicht nur unten im Ergebnis.
- **Modellbau:** eigener Modus mit genauem Maßstab (H0, TT, N, Z, 1:100, Spur 0 oder frei), Farben für jedes Bauteil, Fenstern, Türen, Läden und Fachwerk zum Einsetzen, Grundplatte auf Wunsch, eigener Anleitung zum Zusammenbau. Passt ein Haus nicht auf den Drucker, nennt das Programm den Maßstab, der geht.
- **Ältere Fehler, dabei gefunden und behoben:** Ein tiefer Anbau auf der niedrigen Seite eines Pultdachs wurde schräg abgeschnitten. Die Unterseite hoher Traufen war flacher als 40°. Neben einem Nachbarhaus Wand an Wand steckte die Dachkante gut 1 mm in dessen Wand. An fast geraden Hauswänden ragte die Wand ein Stück ins Dach. Ein Vordach konnte in einem Carport stecken.

## Erledigt in Version 1.4 (Wünsche vom 24.12.2026, abends)

- **Dachformen aus der Suche besser erkennen:** Die amtlichen Dächer entstehen automatisch. Beim Vergleich mit 118 in OpenStreetMap von Hand eingetragenen Dächern in Rostock stimmte die Form nur bei rund drei von vier überein. Wo das Land gemessene Höhen freigibt, rechnet das Programm jetzt selbst nach und ersetzt ein falsches Dach. In 600 nachgebildeten Fällen fand es 321 von 340 falschen Dächern und ließ 258 von 259 richtigen in Ruhe. Mit echten Laserpunkten ist es an 356 Häusern in den Niederlanden geprüft, das gefundene Dach lag im Mittel 0,19 m neben den Punkten.
- **Dachform antippen statt suchen:** Bei „Wie in echt“ ist das Dach von oben zu sehen. Jeder Teil bekommt auf Wunsch eine andere Form, auf dem echten Grundriss. „Original“ holt das alte Dach zurück.
- **Walm Richtung Garage:** Ein Walm- oder Krüppelwalmdach schaut jetzt, wie hoch das Gebäude nebenan ist. Über einer niedrigen Garage fällt es ab, neben einem mittelhohen beginnt der Walm erst über dessen Dach, neben einem hohen bleibt der Giebel gerade. Zwei gleiche Haushälften behalten einen gemeinsamen First.
- **Dachformen für Garagen und Anbauten:** sechs für Anbauten samt Neigung, alle sieben für Garagen und Schuppen.
- **Weißer Rand am Giebel:** Unter 40° Dachneigung stand die Giebelwand als heller Streifen über den Ziegeln, und die Traufe war dort ausgeschnitten. Jetzt reicht das Dach bis an die Außenseite der Wand, erst unter 22° bleibt der Rand.
- **Doppelhäuser aus einem Guss:** Kommen beide Hälften aus der Suche, sind beide „Wie in echt“. Gemischt passten Traufe und First nicht zueinander.
- **Laserdaten bringen doch etwas:** In Version 1.2 stand hier, dass Höhenraster mit 1 m für normale Häuser nichts bringen. Das stimmte für die Form der einzelnen Fläche, nicht für die Frage, welche Dachform das Haus hat.

## Erledigt in Version 1.3 (Wünsche vom 24.12.2026)

- **Welches Gebäude bearbeite ich gerade?** In den Schritten 2 bis 5 ließ sich bisher nur das Haupthaus ändern, der Schornstein eines Nachbarhauses blieb deshalb immer stehen. Jetzt hat jedes Gebäude eigene Einstellungen. Ausgewählt wird in der Leiste „Bearbeiten“, im Bild oder im Plan von oben. „Wie in echt“ und „Vereinfacht“ gibt es auch je Nachbargebäude.
- **Dach läuft gegen eine Wand:** Liegt ein Dachteil höher als der daneben, steht dazwischen jetzt ein Stück weiße Hauswand. Vorher war es ein Klotz in Dachfarbe.
- **Klobiger Dachüberstand:** Höher liegende Dachkanten hatten einen dicken Keil unter sich. Sie stehen jetzt nur noch 2 mm über und sind 1,4 mm dick.
- **Dachteile fehlten:** An Häusern mit vielen kleinen Flächen ließ das Programm einzelne Dachflächen weg oder zog Spitzen daraus. Die erfundenen Testhäuser wichen dadurch auf bis zu 53 % der Fläche ab, jetzt höchstens auf 5 %.
- **Fehler in den amtlichen Daten:** Manche Dachflächen überlappen sich oder lassen einen Spalt von ein paar Zentimetern. Beides wird jetzt geschlossen, vorher steckten dort zwei Dächer ineinander.
- **Passprobe im Rechner auch für diese Dächer:** Sie hat mehrere Stellen gefunden, an denen Dach, Wand oder Grundplatte ineinander steckten (stumpfe Hausecken, Innenwände, die bis zum Boden reichen, Carportpfosten am Hang). Behoben.
- **Druckdateien stimmen mit der Ansicht überein:** Beim Vereinfachen der Netze hat die Rechenbibliothek bei etwa zwei von hundert Häusern eine Fläche verzogen, meist in der Schneedecke. Zu sehen war das nur in den heruntergeladenen Dateien, nicht in der Ansicht. Jetzt wird nachgemessen und notfalls nicht vereinfacht.
- **Dächer besser druckbar:** Unter hohen Traufen lagen Bahnen von bis zu 15 mm frei in der Luft, unter Dächern, die über eine Wand hinauslaufen, sogar 50 mm lange. In acht nachgemessenen Dächern sind es jetzt höchstens 9 mm.
- **Fehlende Wände:** An Ecken, an denen drei Wände zusammenkommen, konnte eine davon fehlen. Behoben, ein Test achtet jetzt darauf.
- **Druckzeiten der Wände:** Häuser mit vielen Ecken dauern länger als gedacht, die Richtwerte lagen dort bis zu 27 % zu niedrig. Jetzt zählt jede Hausecke mit, bei 32 Testhäusern liegt die Zeit höchstens 8 % daneben.
- **Reinigungslinie:** Alle Teile liegen jetzt hinter der Linie, die der P1S vor jedem Druck zieht. Eine 23 cm große Grundplatte konnte vorn rechts ihr Ende berühren.
- **Haustür zur Straße:** Vorn ist die Seite zur Straße aus der Adresse. Bisher blieb es bei der Südseite, wenn der Straßendienst zu langsam war, und Nachbarhäuser mit einem Vorbau bekamen die Tür auf eine falsche Seite. Jetzt werden zwei Dienste gefragt und als dritter Weg die Adresssuche selbst. Passt vorn keine Tür an die Wand, kommt sie an die nächste passende.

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

- Modellbau: Wände sind in jedem Maßstab 2,4 mm dick. In Z fehlen Gauben nah am Dachrand, Fenster unter 66 cm Höhe fallen dort weg. Beides steht in den Hinweisen.
- Im Baukasten ist ein Haus ein Rechteck mit Anbauten und Querbauten. Andere Grundrisse gibt es nur über die Adresssuche, runde Türme dort als Vieleck.
- Was die amtlichen Daten nicht kennen, fehlt auch im Modell: meist Gauben, kleine Vordächer, frische Umbauten. Einzelne Dächer sind dort falsch oder nur als Flachdach geschätzt.
- Weiße Hauswand mitten im Dach gibt es nur, wo sie mit einer Außenwand verbunden ist. Ein Giebel, der ringsum aus dem Dach ragt, bleibt in Dachfarbe.
- Der Hang ist eine schiefe Ebene bis 35 %. Böschungen, Stützmauern, Terrassen im Gelände und Kellereinfahrten fehlen. Das 5-m-Raster glättet kurze, steile Stücke.
- Ein Walm an nur einem Ende geht im Baukasten nur, wenn am anderen Ende ein Nachbarhaus steht.
- Krüppelwalm im Baukasten erst ab 30° Neigung.
- Höhen mit einem Punkt je Quadratmeter zeigen kleine Dinge nicht: Von den Krüppelwalmen findet das Programm etwa die Hälfte, meist fehlen flache und sehr kleine. Schmale Mansarddächer sind darin gar nicht zu sehen. Steht ein Baum über dem halben Dach, bleibt es beim amtlichen.
- In Bayern, Baden-Württemberg und Hessen geben die Dienste ihre Höhen nicht an Browser heraus. Niedersachsen liefert sie als große Dateien, das ist noch nicht gebaut. Die übrigen Länder sind nicht untersucht.
- Flach- und Pultdachhäuser haben im Baukasten keine Gauben, Dachfenster gehen dort.
- Dachfenster ab 9 × 11 mm im Druck. Kleinere werden auf dieses Maß vergrößert.
- Bis zu fünf weitere Gebäude. Farben gelten für alle zusammen, denn jede Farbe mehr kostet eine Rolle im AMS. Garagen und Schuppen haben keine Gauben und Dachfenster.
- Adresssuche nur in Deutschland.

## Ideen

- **Wintermodus und Halloween-Modus** (Lennart, 25.12.2026, erst einmal nur Idee, Wissensspeicher I-030). Schnee, Weihnachtsfenster und Lichterkette gibt es schon einzeln in Schritt 6
- **Modellbau, nächste Schritte:** Dachrinnen und Fallrohre, Schornstein als eigenes Teil in eigener Farbe, große Häuser automatisch teilen, Sockelplatte mit Loch für eine LED, ganz einfache Baukörper in 1:500 für Architekten

- **Solaranlage** auf dem Dach
- **Windfang** mit Tür, Schaukel, Briefkasten
- **Eigenes Bild im Fenster:** Familie oder Haustier als Schattenbild
- **Fassade nach Foto:** Fenster auf einem Foto der Hausseite antippen, das Programm übernimmt Lage und Größe
- **Nachmessen in mehr Ländern:** Niedersachsen (Höhen als Dateien, aus denen sich Ausschnitte laden lassen), danach die übrigen Länder untersuchen (Wissensspeicher 19)
- **Gauben aus den Messwerten:** Größere Gauben sind auch bei einem Punkt je Quadratmeter zu ahnen. Das Programm könnte sie vorschlagen
- **Feineres Gelände:** Geländemodelle der Länder mit 1-m-Raster, dann auch Böschungen und Stützmauern
- **Zwei kleine Berührungen aus der Passprobe:** Fensterbank am Nachbargebäude am Hang (`passprobe_test.mjs 1 5069 echt`) und Dachkante an einer schiefen Wand (`… 1 5180 echt`), je wenige Kubikmillimeter
- **Andere Länder** für die Adresssuche (die Stadtkarte kann Schweiz, Niederlande, Frankreich und mehr)
- **Aufnahme in den Generator 3D-Shop** und in die Kundenversion (Wissensspeicher 13, 14)

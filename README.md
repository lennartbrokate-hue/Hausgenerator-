# Hausgenerator

Ein Programm im Browser, das **dein Haus als Lichthaus** für den Bambu Lab P1S baut: Haustyp oder Adresse wählen, Maße, Dach, Fenster und Garten anpassen, Bambu-Studio-Projekt herunterladen, drucken, LED-Teelicht hineinstellen. Die Wände sind weiß und dünn wie bei einer Lithophanie. Bei Licht glimmen sie, und die Fenster leuchten hell heraus.

<p><img src="bilder/haustypen.jpg" width="100%" alt="Die zehn Haustypen bei Licht: Einfamilienhaus, Friesenhaus, Fachwerkhaus, Stadtvilla, Stadthaus, Holzhaus, Bungalow, Flachdachhaus, Doppelhaushälfte und Pultdachhaus"></p>

<p><img src="bilder/auswahl.jpg" width="100%" alt="Die Seite mit drei Gebäuden aus der Adresssuche: In der Leiste „Bearbeiten“ ist Haus 2 gewählt und im Bild blau umrandet, rechts steht der Schritt Dach mit dem Haken für den Schornstein, der bei Haus 2 fehlt"></p>

*Neu in Version 1.3: In der Leiste „Bearbeiten“ steht jedes Gebäude mit Namen. Was du in den Schritten 2 bis 5 änderst, gilt nur für das gewählte, hier zum Beispiel der Schornstein von Haus 2.*

<p><img src="bilder/dach_wie_in_echt.jpg" width="100%" alt="Vier Häuser aus der Adresssuche: oben vereinfacht als Rechteck mit einfachem Dach, unten mit echtem Grundriss, Querbauten, Erker und allen Dachflächen"></p>

*Seit Version 1.2 übernimmt die Adresssuche Grundriss und Dach Fläche für Fläche: unten vier Häuser „Wie in echt“, oben dieselben „Vereinfacht“ mit einer der sieben Dachformen.*

<p><img src="bilder/hang.jpg" width="100%" alt="Drei Modelle am Hang: Einfamilienhaus von der Talseite mit Fenstern im Untergeschoss, Haus aus der Adresssuche auf schrägem Grundstück, dasselbe Einfamilienhaus bei Licht"></p>

*Ebenfalls seit 1.2: Häuser am Hang. Die Adresssuche erkennt das Gefälle, talwärts kommt das Untergeschoss zum Vorschein.*

<p><img src="bilder/neu_in_1_1.jpg" width="100%" alt="Drei Modelle: Haus mit Garage, Auto, Zaun, Vordach und Dachfenstern, Doppelhaus mit Mauer, verschneites Haus mit Lichterkette bei Nacht"></p>

*Seit Version 1.1: Garage, Schuppen, Carport und Nachbarhaus auf derselben Platte, Dachfenster zum Einklicken, Erker, Vordach, Zaun, Mauer, Auto, Schnee und Weihnachten.*

**Online:** https://lennartbrokate-hue.github.io/Hausgenerator-/ (immer der Stand von `main`). Wird das Repository umbenannt, ändert sich die Adresse mit und die alte läuft ins Leere. Die Seite selbst läuft unter jedem Namen.

Gehört zum Projekt „3D-Druckservice Rostock“ (Wissensspeicher Dokument 23). Geometriekern, Schrift, Prüfungen, STL und Bambu-Projektdatei stammen aus dem [Figurengenerator](https://github.com/lennartbrokate-hue/congenial-disco), der Abruf der 3D-Gebäude aus dem [Generator 3D-Shop](https://github.com/fbw159/Generator_3D-Shop).

## Bedienung

<p><img src="bilder/oberflaeche.jpg" width="100%" alt="Die Seite mit einem Friesenhaus: links die 3D-Ansicht, rechts die Schritte Haus, Maße und Dach"></p>

**Mehrere Gebäude:** Sobald eine Garage oder ein Nachbarhaus dazukommt, erscheint direkt am Modell die Leiste **„Bearbeiten“** mit allen Namen. Das gewählte Gebäude leuchtet kurz auf und bekommt einen blauen Ring, sein Name steht an den Schritten 2 bis 5. Du kannst ein Gebäude auch einfach im Bild oder im Plan von oben antippen.

1. **Haus** – Adresse suchen oder mit einem von zehn Haustypen anfangen. Ist ein Nachbarhaus gewählt, gilt der Haustyp nur für dieses.
2. **Maße** – Länge und Tiefe 4 bis 24 m (Häuser aus der Adresssuche bis 45 m), 1 bis 4 Vollgeschosse, Geschosshöhe, Kniestock, Sockel.
3. **Dach** – Satteldach, Krüppelwalm, Walmdach, Zeltdach, Mansarddach, Pultdach oder Flachdach mit Neigung, Überstand und Deckung (Dachpfannen, Schiefer, Reet, Blech, glatt), dazu Gauben, Friesengiebel, Dachfenster und Schornstein. Nach einer Adresssuche steht hier der Schalter **„Wie in echt“ / „Vereinfacht“**: entweder Grundriss und Dachflächen aus den amtlichen Daten oder ein Rechteck mit einer der sieben Dachformen, die man frei ändern kann. Jede Fassung behält ihre eigenen Änderungen.
4. **Fassade** – Putz, Klinker, Fachwerk oder Holz, unten und oben getrennt, vier Fensterformen, Fensterläden. Fenster und Türen verteilt das Programm selbst. Wer es genau haben will, tippt in der Fassade auf ein Fenster und zieht es an seinen Platz. Das geht auch mit Dachfenstern. Für Doppel- und Reihenhäuser gibt es je Seite den Haken „Nachbarhaus Wand an Wand“: Dort gibt es keine Fenster, und das Dach endet gerade.
5. **Anbauten, Garagen** – am Haus: Anbau, Querbau mit eigenem Giebel, Garage, Wintergarten, Carport, Erker (auch im Obergeschoss), Balkon, Vordach. Frei auf dem Grundstück: bis zu fünf Garagen, Schuppen, Carports und Häuser, auch Wand an Wand als Doppelhaus oder Reihenhaus. Im Plan von oben lassen sie sich verschieben. Nachbarhäuser haben dieselben Einstellungen wie das eigene Haus, Garagen und Schuppen Maße, Dach, Schornstein, Fassade und Fenster.
6. **Garten, Hang, Winter, Schrift** – zwei Regler für das Gefälle nach hinten und nach rechts (bis 35 %), Garten, Weg, Einfahrt, Terrasse, Hecke, Zaun oder Mauer, Auto, Bäume, Schrift vorn am Sockel, leuchtende Hausnummer neben der Tür, Widmung auf der Unterseite. Für den Winter: Schnee auf Dach und Garten, Weihnachtsfenster mit Baum, Stern und Schwibbogen, Lichterkette unter dem Dachrand.
7. **Farben und Druck** – Farben für Dach, Platte, Garten und Zubehör, Größe 80 bis 180 mm (längste Hausseite, Standard 120 mm), Vorhänge und kleine Figuren hinter den Scheiben, die man nur bei Licht sieht. Auf Wunsch ein Kabelausgang unten in der Rückwand, falls statt des Teelichts eine Lichterkette oder USB-LED hineinsoll.

**Licht an** zeigt das Haus bei Nacht, das Haus-Symbol nimmt das Dach ab. Downloads: **Bambu-Studio-Projekt (.3mf)**, **STL-Teile**, **Prüfbericht** und ein **Bild bei Licht**. „Link“ kopiert eine Adresse, in der alle Einstellungen stecken. „Speichern“ und „Laden“ machen dasselbe als Datei.

<p><img src="bilder/tag_und_licht.jpg" width="100%" alt="Dasselbe Haus bei Tag, bei Licht und mit abgenommenem Dach"></p>

### Dein Haus über die Adresse

<p><img src="bilder/adresse.jpg" width="100%" alt="Lageplan mit gewähltem Haus und daraus gebautem Modell, Adresse erfunden"></p>

Das Programm sucht die Adresse, lädt die amtlichen 3D-Gebäude und das Geländemodell der Umgebung (nur Deutschland) und zeigt einen Lageplan. **Alle Gebäude antippen, die mit aufs Modell sollen**, zum Beispiel auch die Garage daneben oder die andere Doppelhaushälfte. Noch einmal tippen nimmt ein Gebäude wieder weg. Dann übernehmen und im Baukasten anpassen.

- **Grundriss und Dach** kommen aus dem amtlichen 3D-Gebäudemodell LoD2. Es beruht auf dem Liegenschaftskataster und auf Laserscans aus dem Flugzeug. Das Programm übernimmt jede Dachfläche mit ihrer Neigung, auch bei Querbauten, versetzten Firsten und schrägen Grundrissen.
- **Die Haustür** kommt auf die Seite zur Straße aus der Adresse, bei Nachbarhäusern zur nächsten Straße. Der gelbe Pfeil im Lageplan zeigt die Seite, ein Tipp auf einen anderen Pfeil ändert sie. Die Straßen kommen aus OpenStreetMap. Sind sie gerade nicht zu laden, steht das im Lageplan, und der Pfeil lässt sich von Hand setzen.
- **Der Hang** kommt aus dem amtlichen Geländemodell DGM5 (Höhen im 5-m-Raster). Das Programm legt eine schiefe Ebene durch das Gelände rund ums Haus. Unter 0,5 m Höhenunterschied am Haus gilt das Grundstück als eben. Antwortet der Dienst nicht, steht das im Lageplan, und der Hang lässt sich in Schritt 6 von Hand einstellen.
- **Nebengebäude** stehen an ihrem echten Platz, auch schräg zum Haus. Reicht die Druckplatte nicht, rücken die Gebäude zusammen, erst danach wird das Haus kleiner. Das Programm sagt es dazu. Steht ein Nachbarhaus Wand an Wand, bekommt diese Seite keine Fenster, und das Dach endet dort gerade.

**Nicht in den Daten:** Fenster, Türen, die meisten Gauben, Schornstein, Dachüberstand, Fassade und Farben. Die ergänzt das Programm nach Erfahrungswerten. Neubauten fehlen oft noch, und manchmal ist auch ein amtliches Dach falsch. Deshalb immer mit dem echten Haus vergleichen. Passt das Dach nicht, hilft „Vereinfacht“ in Schritt 3.

Die Adresse geht beim Suchen an OpenStreetMap (Nominatim und Overpass) und als Lage an basemap.de. Gespeichert wird nur im eigenen Browser.

## So wird gedruckt

<p><img src="bilder/druckbahnen.png" width="75%" alt="Druckbahnen einer Schicht: oben ein Fenster mit Scheibe aus zwei Bahnen, unten eine massive Hausecke"></p>

*Eine Schicht aus dem Testschnitt mit PrusaSlicer, kein Foto. Oben ein Fenster: Die Scheibe besteht aus zwei Bahnen. Unten eine Hausecke.*

- **Haus in Jadeweiß, ohne Füllmuster:** Wand 2,4 mm, Rahmen und Sprossen dünner, Scheiben 0,8 mm. Je dünner, desto heller leuchtet es. Das Haus steht aufrecht auf dem Druckbett. Alle Kanten im Relief sind unten auf 45° abgeschrägt.
- **Dach als eigenes Teil zum Abnehmen:** Es wird auf der Traufe stehend gedruckt und ist innen hohl, damit Licht in Giebel und Gauben kommt.
- **Grundplatte mit Garten:** unten Platte und Wege, oben Rasen, Hecke, Bäume und Schrift. Ein Farbwechsel, kein Reinigungsturm.
- **Dachfenster zum Einklicken:** Sie werden flach liegend in Jadeweiß gedruckt und von außen ins Dach gedrückt. Oben greift ein fester Haken hinter die Dachhaut, unten eine Federzunge. Die Zunge biegt sich in der Druckebene, rechnerisch um 1 bis 1,6 %. Die Gaubenfenster haben Klemmrippen und halten ohne Kleber. Wie stramm beides sitzt, zeigt erst die Passprobe (`werkzeug/passprobe_klick.mjs`), einzustellen in `js/haus/fenstermasse.js`.
- **Dächer wie in echt** bestehen je nach Haus aus einem bis fünf Teilen, meist aus einem. Geneigte Teile sind hohl und stehen beim Druck auf der Traufe, flache liegen als 3 mm dicke Platte. Jedes Teil greift in die Feder seiner eigenen Wände. Läuft ein niedriges Dach gegen einen höheren Teil des Hauses, steht darüber im Dach ein Stück weiße Hauswand. Es hängt zwischen den Außenwänden und ist unten auf 45° abgeschrägt, damit es ohne Stützen gelingt.
- **Am Hang** wird der Rasen zum Keil, in einem Stück mit der Grundplatte. Die Hauswände reichen talwärts tiefer und bekommen dort Kellerfenster oder ein ganzes Untergeschoss. Wege und Terrasse werden flach gedruckt und in Mulden im Rasen geklebt, sonst bräuchte jede Schicht einen Farbwechsel. Läge die Dachkante auf der Bergseite im Boden, macht das Programm den Hang flacher und sagt es dazu.
- **Nebengebäude** haben eigene Wände, ein eigenes Dach und einen eigenen Kragen. Ein Teelichtplatz kommt nur hinein, wenn ein übliches LED-Teelicht passt (innen 41,5 mm breit, 36 mm hoch). Einzelgaragen bleiben deshalb dunkel.
- **Zaun und Mauer** sind flache Streifen, die in einer 2 mm tiefen Nut am Rand der Platte stecken. **Vordächer** haben zwei Zapfen für die Wand. Das **Auto** ist eine einfache eigene Form ohne Vorbild.
- **Schnee:** Dächer beginnen unten in der Dachfarbe und wechseln einmal zu Weiß. Alle Teile einer Platte wechseln in derselben Schicht, es bleibt ohne Reinigungsturm. Weißes Dach lässt bei Licht etwas durchschimmern.
- **Keine Stützen:** Schrägen im Inneren haben mindestens 40°. Frei überbrückt werden höchstens 9 mm, etwa die Decke hinter einer Gaube. Ausnahme ist der Krüppelwalm: Über der Giebelwand liegt eine verdeckte Brücke von bis zu 36 mm, dort ist deshalb mehr Luft.
- **Dachüberstand am Giebel erst ab 40° Neigung.** Flacher hinge er beim Druck in der Luft. Dann stehen die Giebelwände bündig.
- **Projektdatei:** P1S mit 0,4-mm-Düse, Textured PEI, Prozess 0,20 mm Standard. Haus mit 0,16 mm Schichten (wählbar 0,12 oder 0,20), nur Wände, Arachne, Naht hinten, 5 mm Rand. Kleine Dächer und Vordächer 3 mm Rand, das große Dach ohne.

| Haustyp | Größe | Haus | Dach | Grundplatte | Zusammen |
|---|---|---|---|---|---|
| Einfamilienhaus | 120 mm | 3 h 03 min | 3 h 41 min | 2 h 29 min | 9 h 13 min, 230 g |
| Einfamilienhaus am Hang, 27 % | 120 mm | 4 h 22 min | 3 h 41 min | 4 h 10 min | 12 h 22 min, 355 g |
| Friesenhaus | 120 mm | 3 h 40 min | 3 h 06 min | 1 h 56 min | 8 h 42 min, 172 g |
| Fachwerkhaus | 120 mm | 5 h 14 min | 3 h 32 min | 2 h 08 min | 10 h 54 min, 210 g |
| Flachdachhaus | 120 mm | 3 h 41 min | 49 min | 2 h 47 min | 7 h 17 min, 225 g |
| Stadthaus, drei Geschosse | 120 mm | 9 h 00 min | 5 h 00 min | 2 h 47 min | 16 h 47 min, 381 g |

Richtwerte aus über 100 Testschnitten mit PrusaSlicer (Abweichung dort höchstens 11 % für ein ganzes Haus, 16 % für ein einzelnes Teil), noch nicht an echten Drucken geprüft. In Version 1.2 waren die Zeiten für die Wände von Häusern mit vielen Ecken bis zu 27 % zu kurz, jetzt zählt jede Hausecke mit. Klinker kostet beim Einfamilienhaus rund zwei Stunden mehr als Putz, weil die Düse an jeder Fuge abbiegt.

## Zusammenbau

1. Den Druckrand unten an den Gebäuden abziehen, sonst sitzen sie nicht in der Grundplatte.
2. Dachfenster ins Dach klicken, erst oben, dann unten. Gaubenfenster von vorn in ihre Taschen drücken. Vordach, Balkon und Carport stecken, Zaun oder Mauer in die Nuten kleben.
3. Am Hang die grauen Wege in ihre Mulden kleben. Haus und Nebengebäude über die Kragen auf die Grundplatte stülpen.
4. **LED-Teelicht** (bis Ø 40 mm) in die Mulde stellen und das Dach aufsetzen. Es greift mit einer Nut in die Feder auf der Hauswand. Besteht es aus mehreren Teilen, kommen die niedrigen zuerst.

**Nur LED, keine echte Kerze:** PLA wird ab etwa 55 °C weich und kann brennen. Wie hoch das Teelicht sein darf, steht im Ergebnis.

Startwerte, noch nicht im Druck erprobt: 0,3 mm Luft am Kragen, 0,2 mm am Dach, 2,4 mm Wand, 0,8 mm Scheibe. Alles steht in `js/params.js` unter `DRUCK`. Die ersten Lithophanien waren mit LED-Teelicht zu dunkel (Wissensspeicher 10), deshalb beim Probedruck besonders auf die Helligkeit achten. Reicht das Teelicht nicht, passt mit dem Kabelausgang auch ein helleres LED-Licht hinein.

## Recht (Orientierung, keine Rechtsberatung)

- **Keine bekannten Bauwerke nachbauen und verkaufen**, solange der Architekt noch keine 70 Jahre tot ist (Wissensspeicher 04). Das eigene, gewöhnliche Wohnhaus ist in der Regel unproblematisch. Bei auffälliger Architektenplanung vorher prüfen.
- **Quellen bei Häusern aus der Adresssuche nennen:** „© GeoBasis-DE / BKG (Jahr) (Daten verändert), CC BY 4.0“. Der Prüfbericht enthält die Zeile fertig.
- **Dekoration für Erwachsene**, kein Spielzeug und kein Puppenhaus. Verkauf ohne Teelicht und Batterien (Wissensspeicher 03).
- Mit Name, Hausnummer oder nach der eigenen Adresse gebaut ist es ein personalisiertes Stück (Widerrufsrecht, Wissensspeicher 03).
- **Fotos und Maße echter Kundenhäuser gehören nicht in dieses öffentliche Repository.**
- Bibliotheken, Schriften und Daten: siehe [LIZENZEN.txt](LIZENZEN.txt).

## Dateien

- `index.html`, `style.css` – Seite
- `js/app.js` – Oberfläche, `js/fassadenbild.js` – Fassade zum Antippen und Ziehen, `js/lageplanbild.js` – Grundstück von oben, `js/preview.js` – 3D-Ansicht bei Tag und bei Licht
- `js/worker.js` – Rechenprozess im Hintergrund, `js/modell.js` – Teile und Druckplatten, `js/export.js` – Richtwerte, Prüfbericht, 3MF, STL
- `js/params.js` – Druckwerte, Farben, Haustypen, Grenzen
- `js/haus/plan.js` – aus Metern wird der Bauplan in Millimetern (Wände, Dach, Fenster, Gauben, Anbauten), `grundstueck.js` – stellt alle Gebäude und das Auto auf die Platte, `lage.js` – Abstände gedrehter Vierecke, `hang.js` – Gelände, Kellerfenster, Untergeschoss, alles reine Zahlen
- `js/haus/echtplan.js` – Bauplan für Häuser mit echtem Grundriss: Dachteile, Wände, Überstände, Kontakt zu Nachbarn. `echtdach.js` – die Körper dieser Dächer, `dachflaechen.js` und `vieleck.js` – Rechnen mit Dachflächen und Vielecken
- `js/haus/fassade.js`, `dach.js`, `dachfenster.js`, `zubehoer.js` (Vordach, Zaun, Mauer, Auto), `garten.js`, `platte.js`, `bau.js` – die Körper dazu, `leuchten.js` – wie hell welche Stelle leuchtet
- `js/adresse/` – Adresssuche und Lageplan (`suche.js`), 3D-Gebäude und Straßen laden (`gebaeude.js`), Dachflächen aufräumen (`dachnetz.js`), daraus das echte Haus und die vereinfachte Fassung ableiten (`hausform.js`), Gefälle aus dem Geländemodell (`gelaende.js`)
- `js/lib/` – aus Figurengenerator und Generator 3D-Shop übernommen, `js/vendor.js` – Bibliotheken über jsDelivr (feste Versionen)
- `werkzeug/passprobe_klick.mjs` – Passprobe für Dachfenster und Gaubenfenster
- `test/` – Tests und Bilder für diese Seite
- `Liste_naechste_Version.md` – Wünsche und offene Punkte

Achsen: vorn ist −y, rechts +x, z = 0 die Rasenkante. Jede Wand hat ein eigenes Achsenkreuz: u von links nach rechts, von außen gesehen, v nach oben. Das Dach rechnet mit dem First längs x und wird danach gedreht.

Kein Bauschritt nötig. Lokal zum Ausprobieren einen kleinen Webserver im Ordner starten (z. B. `python -m http.server 8765`) und `http://localhost:8765` öffnen. Per Doppelklick startet der Rechenprozess nicht.

## Tests

```
# Bibliotheken lokal (einmalig):
npm install manifold-3d@3.5.5 fflate@0.8.2 opentype.js@1.3.4 @fontsource/fira-sans@5.3.1 @fontsource/archivo-black@5.3.1 three@0.170.0
node --import ./test/register.mjs test/zufall_test.mjs 300      # Zufallshäuser bauen und prüfen
node --import ./test/register.mjs test/adresse_test.mjs         # Häuser aus echten 3D-Gebäuden: Form, Nachbarn, Haustür, beide Fassungen
node --import ./test/register.mjs test/echt_test.mjs 300        # echte Grundrisse und Dachflächen, mit Hang und Nachbarn
node --import ./test/register.mjs test/quer_test.mjs 200        # erfundene Häuser mit Querbauten: Dach gegen Wand, Netz, Druckbarkeit
node --import ./test/register.mjs test/passprobe_test.mjs 100   # alle Teile zusammensetzen: durchdringt sich etwas? (mit „1 echt“ dahinter: Häuser aus der Suche)
node --import ./test/register.mjs test/klick_test.mjs           # sitzen und halten die Dachfenster in jeder Dachform?
node --import ./test/register.mjs test/ueberhang.mjs efh villa  # freie Unterseiten je Haustyp
python3 test/browser_test.py                                    # alle Knöpfe, Dateien, Adresssuche (Playwright, Chrome)
python3 test/auswahl_test.py                                    # einzelne Gebäude bearbeiten, Haustür zur Straße, Ausfälle der Straßendienste
python3 test/phone_test.py                                      # sechs Bildschirmgrößen, echte Touch-Ereignisse
node --import ./test/register.mjs test/export.mjs Ordner efh    # Projektdatei, STL und Prüfbericht ohne Browser
python3 test/eichung.py                                         # Testschnitte mit PrusaSlicer für die Richtwerte
python3 test/teile_schnitt.py efh '{"vordach":"giebel"}'        # jedes Teil einzeln schneiden, Warnungen ansehen
python3 test/bilder.py && python3 test/vorlagen_bilder.py       # Bilder für diese Seite und Schritt 1
```

**Stand 24.12.2026, Version 1.3:**

- **Echte Grundrisse bauen:** 330 Modelle mit beliebigen Nachbarn, Vorderseiten, Hängen und Extras ohne Fehler, dazu alle 227 Wohnhäuser bis 40 m aus fünf Kacheln und 400 erfundene Häuser mit Querbauten. Neu geprüft wird, ob jede Außenwand steht und ob von oben ein Loch im Dach zu sehen ist.
- **Passprobe im Rechner:** über 1.100 Häuser zusammengesetzt, 957 davon aus der Adresssuche oder mit Querbauten. Kein Teil durchdringt ein anderes.
- **Dächer aus der Adresssuche:** 187 Wohnhäuser in Rostock mit den amtlichen Daten verglichen. Mehr als 0,4 m daneben liegt das Dach bei neun von zehn auf weniger als 2 % der Fläche, höchstens auf 6,7 %. Mit den einfachen Dachformen aus Version 1.1 lagen 110 davon auf mehr als 5 % daneben.
- **Haustür:** 150 Haustüren an Häusern samt Nachbarn, 143 davon vorn. Bei den anderen passt vorn keine Tür an die Wand. Die Vorderseite zeigt in 14 von 14 Fällen zur nächsten Straße.
- **Zufallstest im Baukasten:** 300 von 300 Häusern ohne Fehler, ein Drittel davon am Hang. 70 Häuser sind genau gleich geblieben wie in Version 1.2.
- **Dachfenster:** 387 Stück in allen Dachformen und auf echten Dachflächen. Jedes sitzt, rastet ein und lässt Licht durch, alles rechnerisch.
- **Oberfläche:** Browser-Test 128, Auswahl-Test 57, Handy-Test 64 Prüfungen, alles in Ordnung.
- **Druckdateien:** acht Projektdateien, sechs davon mit echten Dächern oder Querbauten, mit dem Prüfer aus dem Generator 3D-Shop geprüft, dazu über 100 Testschnitte mit PrusaSlicer.

**Noch nicht geprüft:** ein echter Druck samt Helligkeit, Öffnen in Bambu Studio, Sitz der Dachfenster und echte Handys. Die Adresssuche läuft im Test mit gespeicherten echten Kacheln. Das Geländemodell wurde auf der Seite noch nicht live geladen.

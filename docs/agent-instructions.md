# AGENT_INSTRUCTIONS.md
# Gridfinity Repository – Organisation und Einrichtung

## 1. Ziel des Auftrags

Du sollst das vorhandene Gridfinity-Dateiarchiv analysieren, sinnvoll strukturieren und daraus ein übersichtliches, langfristig wartbares GitHub-Repository erstellen.

Das Repository soll als zentrale Sammlung für sämtliche Gridfinity-Modelle dienen.

Dazu gehören insbesondere:

- Gridfinity Bins
- Gridfinity Baseplates
- Inserts und Divider
- Zubehör und Sonderteile
- Eigene CAD-Konstruktionen
- Heruntergeladene Modelle aus externen Quellen
- Druckfertige Dateien und CAD-Quelldateien

Das Ergebnis soll eine saubere Ordnerstruktur, einheitliche Dateinamen, nachvollziehbare Quellenangaben und eine ausführliche README.md enthalten.

**Wichtig:** Arbeite mit den bereits vorhandenen Dateien. Lösche keine Modelle und verändere keine Geometrien.

---

## 2. Grundregeln

Beachte während der gesamten Arbeit folgende Regeln:

1. Analysiere zunächst alle vorhandenen Dateien und Ordner.
2. Erstelle vor größeren Änderungen eine Bestandsaufnahme.
3. Verschiebe Dateien nur, wenn ihre Zuordnung ausreichend sicher ist.
4. Lösche niemals Originaldateien.
5. Überschreibe keine vorhandenen Dateien.
6. Erhalte sämtliche CAD-Quelldateien.
7. Erfinde keine Informationen über Modelle, Maße oder Herkunft.
8. Dokumentiere unbekannte Eigenschaften als `Unknown`.
9. Erhalte vorhandene Lizenzinformationen und Urheberangaben.
10. Vermeide unnötige Duplikate.
11. Nutze Git sinnvoll und erstelle nachvollziehbare Commits.
12. Führe keine destruktiven Git-Befehle aus.

Bei Unsicherheiten sollst du die Datei zunächst in einem Bereich für nicht zugeordnete Dateien belassen.

---

## 3. Zielstruktur des Repositorys

Erstelle folgende Grundstruktur:

```text
gridfinity/
│
├── README.md
├── AGENT_INSTRUCTIONS.md
├── LICENSE
├── .gitignore
│
├── bins/
│   ├── standard/
│   ├── custom/
│   └── specialized/
│
├── baseplates/
│   ├── standard/
│   ├── custom/
│   └── modular/
│
├── inserts/
│   ├── dividers/
│   ├── organizers/
│   └── custom/
│
├── accessories/
│   ├── magnets/
│   ├── clips/
│   ├── labels/
│   └── other/
│
├── projects/
│   └── README.md
│
├── sources/
│   ├── README.md
│   └── external-models.md
│
├── docs/
│   ├── print-settings.md
│   └── gridfinity-standards.md
│
├── assets/
│   └── images/
│
└── unclassified/
    └── README.md
```

Ergänze weitere Unterordner, wenn sie aufgrund der tatsächlichen Dateien sinnvoll sind.

Vermeide eine übermäßig tiefe Ordnerstruktur.

---

## 4. Bestandsaufnahme

Bevor du Dateien verschiebst, analysiere das gesamte vorhandene Archiv.

Ermittle nach Möglichkeit:

- Dateiname
- Dateiformat
- Dateigröße
- Modelltyp
- Grid-Breite
- Grid-Tiefe
- Höhe
- Beschreibung
- Vorhandene CAD-Quelldateien
- Herkunft
- Lizenzinformationen
- Mögliche Duplikate

Berücksichtige insbesondere folgende Dateiformate:

| Format | Verwendung |
|---|---|
| STL | 3D-Druckmodell |
| 3MF | Druckprojekt |
| STEP / STP | CAD-Austauschformat |
| F3D | Fusion 360 |
| FCStd | FreeCAD |
| SCAD | OpenSCAD |
| OBJ | 3D-Modell |
| AMF | 3D-Druckmodell |
| PNG / JPG / WEBP | Vorschaubilder |
| PDF | Dokumentation |

Erstelle eine Datei:

`docs/inventory.md`

Sie soll die Bestandsaufnahme enthalten.

Untersuche bei Bedarf auch ZIP-Archive. Extrahiere sie nur in einen temporären Arbeitsbereich und erhalte die Originalarchive.

---

## 5. Dateien kategorisieren

Ordne die Modelle anhand ihrer tatsächlichen Eigenschaften zu.

### Bins

- Standard-Bins
- Individuelle Bins
- Werkzeug-Bins
- Elektronik-Bins
- Schrauben- und Kleinteile-Bins
- Sonstige spezialisierte Bins

### Baseplates

- Standard-Baseplates
- Individuelle Baseplates
- Modulare Baseplates

### Inserts

- Divider
- Fächer
- Organizer
- Spezielle Einsätze

### Accessories

- Magnetkomponenten
- Clips
- Labels
- Sonstiges Zubehör

Wenn eine Datei nicht eindeutig zugeordnet werden kann, verschiebe sie nicht voreilig. Nutze `unclassified/`.

---

## 6. Einheitliche Dateinamen

Verwende ein konsistentes englisches Benennungsschema.

Bevorzugtes Schema:

`gf_<type>_<width>x<depth>_<height>_<description>_v<version>.<extension>`

Beispiele:

```text
gf_bin_1x1_6u_standard_v1.stl
gf_bin_2x3_6u_screws_v1.stl
gf_bin_2x2_9u_electronics_v1.step
gf_baseplate_4x4_standard_v1.stl
gf_insert_2x2_divider_v1.stl
```

Regeln:

- Kleinbuchstaben verwenden.
- Leerzeichen durch Bindestriche oder Unterstriche ersetzen.
- Keine Sonderzeichen verwenden.
- Beschreibungen kurz und aussagekräftig halten.
- Vorhandene Versionsinformationen übernehmen.
- Keine unbekannten Maße erfinden.
- Keine Modellgeometrie verändern.

Wenn Informationen fehlen, verwende einen neutralen Dateinamen, der keine falschen Eigenschaften suggeriert.

Wichtig: Bei mehreren Dateiformaten desselben Modells sollen die gemeinsamen Dateinamen möglichst identisch sein.

---

## 7. Duplikaterkennung

Untersuche mögliche Duplikate anhand von:

- Dateinamen
- Dateigröße
- SHA256-Prüfsummen
- Modellgeometrie, sofern technisch möglich

Unterscheide zwischen:

- Exakten Duplikaten
- Gleicher Geometrie in unterschiedlichen Dateiformaten
- Unterschiedlichen Versionen
- Ähnlichen, aber eigenständigen Modellen

Lösche keine Duplikate automatisch.

Dokumentiere erkannte Duplikate in `docs/duplicates.md`.

---

## 8. Quellen und Lizenzen

Für jedes Modell soll die Herkunft nachvollziehbar sein.

Erfasse, sofern vorhanden:

- Originalautor
- Plattform
- Original-URL
- Lizenz
- Downloadquelle
- Eigene Änderungen

Typische Plattformen können sein:

- Printables
- MakerWorld
- Thingiverse
- Thangs
- GitHub
- Eigene Konstruktionen

Erstelle eine zentrale Datei:

`sources/external-models.md`

Verwende dafür eine Tabelle:

| Modell | Autor | Plattform | Original-URL | Lizenz |
|---|---|---|---|---|

Erfinde keine Quellen oder Lizenzinformationen.

Übernimm vorhandene Lizenzdateien und Hinweise unverändert.

Wenn die Lizenz eines Modells unbekannt ist, kennzeichne dies ausdrücklich.

Lege keine pauschale Lizenz für das gesamte Repository fest, die möglicherweise fremde Modelle unzulässig einschließt.

---

## 9. Git und Repository vorbereiten

Falls noch kein Git-Repository existiert:

- Initialisiere Git.
- Erstelle eine sinnvolle `.gitignore`.
- Bereite das Repository für GitHub vor.

Falls bereits ein Git-Repository existiert:

- Erhalte die vorhandene Git-Historie.
- Überschreibe keine Repository-Konfiguration.
- Prüfe bestehende Branches und Änderungen.
- Berücksichtige uncommitted changes.

Die `.gitignore` soll insbesondere temporäre Dateien ausschließen:

```gitignore
.DS_Store
Thumbs.db
*.tmp
*.bak
*.log

__pycache__/
*.pyc

.cache/
temp/
```

Schließe keine relevanten CAD-Dateien oder Druckdateien pauschal aus.

### Große Dateien

Prüfe die Dateigrößen.

Wenn Dateien für normales Git zu groß sind, prüfe Git LFS als mögliche Lösung.

Verwende Git LFS nur, wenn es tatsächlich erforderlich und verfügbar ist.

Verändere keine bestehenden GitHub-Remote-Konfigurationen ohne ausdrückliche Freigabe.

Erstelle keine öffentlichen Repositories und pushe nichts ohne ausdrückliche Freigabe.

---

## 10. README.md erstellen

Die README ist die zentrale Einstiegsseite des Projekts.

Sie soll professionell, übersichtlich und vollständig sein.

Sprache: Englisch.

Sie soll folgende Bereiche enthalten:

### Header

- Projektname: Gridfinity Collection
- Kurze Projektbeschreibung
- Zweck des Repositories

### Inhaltsverzeichnis

Links zu den wichtigsten Bereichen.

### Repository Structure

Erkläre die Ordnerstruktur.

### Model Categories

Beschreibe:

- Bins
- Baseplates
- Inserts
- Accessories
- Projects

### Model Overview

Erstelle übersichtliche Tabellen für die vorhandenen Modelle.

Beispiel:

| Model | Grid Size | Height | Format | Category |
|---|---|---|---|---|
| Standard Bin | 1x1 | 6U | STL | Standard |
| Screw Bin | 2x3 | 6U | STL, STEP | Specialized |

Verwende ausschließlich tatsächlich ermittelte Informationen.

### Model Sources

Verweise auf `sources/external-models.md`.

### CAD Files

Erkläre, welche Quelldateien verfügbar sind.

### Printing

Erstelle einen kurzen Bereich mit Hinweisen zum 3D-Druck.

Erfinde keine Druckprofile oder Materialempfehlungen.

### Contributions

Beschreibe, wie neue Modelle hinzugefügt werden sollen.

### License

Erkläre, dass die Lizenzen der einzelnen Modelle zu beachten sind.

---

## 11. Modellübersicht automatisieren

Wenn sinnvoll, erstelle zusätzlich ein kleines Skript:

`scripts/generate_catalog.py`

Das Skript soll:

- Die Modellordner durchsuchen.
- Unterstützte Dateiformate erkennen.
- Modellinformationen aus Dateinamen extrahieren.
- Eine Markdown-Übersicht generieren.
- Vorhandene README-Inhalte außerhalb des automatisch generierten Bereichs erhalten.

Die automatisch generierten Inhalte sollen in der README klar markiert werden:

`<!-- AUTO-GENERATED-CATALOG:START -->`

`<!-- AUTO-GENERATED-CATALOG:END -->`

Ergänze keine nicht überprüfbaren Metadaten.

Die automatische Kataloggenerierung ist optional, aber empfehlenswert, wenn genügend Modelle vorhanden sind.

---

## 12. Qualitätskontrolle

Prüfe nach Abschluss:

- Sind alle ursprünglichen Dateien weiterhin vorhanden?
- Sind alle Modelle sinnvoll kategorisiert?
- Sind die Dateinamen konsistent?
- Gibt es unbeabsichtigte Duplikate?
- Sind Quellen und Lizenzen dokumentiert?
- Sind die relativen Links in der README korrekt?
- Ist die README vollständig?
- Funktioniert das Katalogskript?
- Ist `.gitignore` sinnvoll?
- Sind große Dateien berücksichtigt?
- Sind alle Git-Änderungen nachvollziehbar?

---

## 13. Abschlussbericht

Erstelle am Ende einen Bericht mit folgenden Informationen:

1. Anzahl der ursprünglich gefundenen Dateien.
2. Anzahl der organisierten Modelle.
3. Anzahl der Dateien pro Kategorie.
4. Anzahl erkannter Duplikate.
5. Anzahl nicht zugeordneter Dateien.
6. Erkannte Dateiformate.
7. Erstellte Dokumentationsdateien.
8. Änderungen an der Git-Konfiguration.
9. Probleme und offene Fragen.
10. Empfohlene nächste Schritte.

Speichere den Bericht unter:

`docs/organization-report.md`

---

## 14. Arbeitsweise

Arbeite selbstständig und strukturiert.

Führe die Aufgaben in dieser Reihenfolge aus:

1. Repository und vorhandene Dateien analysieren.
2. Bestandsaufnahme erstellen.
3. Zielstruktur vorbereiten.
4. Modelle kategorisieren.
5. Dateien vorsichtig verschieben und umbenennen.
6. Quellen und Lizenzen dokumentieren.
7. README erstellen.
8. Git-Konfiguration vorbereiten.
9. Optionales Katalogskript erstellen.
10. Qualitätskontrolle durchführen.
11. Abschlussbericht erstellen.

Bei irreversiblen Aktionen, unklaren Lizenzen oder möglichen Datenverlusten musst du anhalten und Rücksprache halten.

**Das wichtigste Ziel ist ein vollständiges, übersichtliches und langfristig wartbares Gridfinity-Repository, in dem kein vorhandenes Modell verloren geht und jedes Modell nachvollziehbar auffindbar ist.**

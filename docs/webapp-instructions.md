# WEBAPP_INSTRUCTIONS.md
# Gridfinity Database – Web Application Development

## 1. Projektziel

Entwickle eine moderne, responsive und mobil nutzbare Gridfinity-Datenbank auf Basis des bestehenden GitHub-Repositories.

Die Anwendung soll als zentrale Übersicht sämtlicher Gridfinity-Modelle dienen.

Sie soll über GitHub Pages kostenlos öffentlich erreichbar sein.

Beispiel für die spätere URL:

`https://USERNAME.github.io/gridfinity/`

Die Anwendung soll auf folgenden Geräten funktionieren:

- Desktop-PC
- Laptop
- Smartphone
- Tablet

Die Benutzeroberfläche soll sich wie eine moderne App bedienen lassen.

Wichtig: Entwickle zunächst eine vollständig funktionierende Version ohne kostenpflichtige externe Dienste und ohne Backend.

Die Daten sollen aus strukturierten JSON-Dateien im GitHub-Repository geladen werden.

---

## 2. Bestehendes Repository analysieren

Bevor du mit der Entwicklung beginnst:

1. Lies die `AGENT_INSTRUCTIONS.md`.
2. Analysiere die vorhandene Repository-Struktur.
3. Untersuche die vorhandenen Modelle.
4. Prüfe, ob bereits ein JSON-Modellkatalog existiert.
5. Prüfe vorhandene Bilder und Vorschaudateien.
6. Überprüfe die README.
7. Verwende vorhandene Metadaten und Informationen.

Vermeide doppelte Datenpflege.

Wenn bereits ein Modellkatalog existiert, soll dieser als Datenquelle dienen oder sinnvoll erweitert werden.

Erfinde keine Modellinformationen.

---

## 3. Technologie

Bevorzugte Technologien:

- React
- TypeScript
- Vite
- HTML5
- CSS
- JSON als Datenquelle

Verwende möglichst wenige Abhängigkeiten.

Die Anwendung muss vollständig statisch funktionieren.

Kein kostenpflichtiges Backend.
Keine Datenbank mit laufenden Kosten.
Keine API-Schlüssel.
Keine externen Dienste, die für die Grundfunktion erforderlich sind.

Die Anwendung muss für GitHub Pages geeignet sein.

Achte besonders auf den korrekten relativen Base-Pfad bei Vite.

Die Anwendung darf nicht voraussetzen, dass sie unter `/` gehostet wird.

---

## 4. Design und Benutzeroberfläche

Entwickle eine hochwertige, moderne Benutzeroberfläche.

Designrichtung:

- Modern
- Minimalistisch
- Technisch
- Übersichtlich
- Aufgeräumt
- Gute Lesbarkeit
- Mobile First

Verwende ein konsistentes Designsystem.

Berücksichtige:

- Helles Design
- Dunkles Design
- Gut lesbare Typografie
- Dezente Farben
- Einheitliche Abstände
- Abgerundete Karten
- Hochwertige Modellvorschauen
- Intuitive Navigation

Vermeide unnötige Animationen und überladene Oberflächen.

Die mobile Bedienung hat höchste Priorität.

---

## 5. Dashboard

Erstelle eine Startseite mit einer Übersicht der Sammlung.

Zeige folgende Kennzahlen:

- Gesamtzahl der Modelle
- Anzahl Bins
- Anzahl Baseplates
- Anzahl Inserts
- Anzahl Accessories
- Anzahl verschiedener Dateiformate

Ergänze:

- Zuletzt hinzugefügte Modelle
- Häufig verwendete Kategorien
- Schnellzugriffe auf Modellkategorien
- Globale Suchfunktion

Die Kennzahlen müssen automatisch aus dem JSON-Katalog berechnet werden.

Keine fest codierten Zahlen verwenden.

---

## 6. Modellbibliothek

Erstelle eine zentrale Modellübersicht.

Die Modelle sollen als übersichtliche Karten dargestellt werden.

Jede Modellkarte soll nach Möglichkeit enthalten:

- Vorschaubild
- Modellname
- Modell-ID
- Kategorie
- Grid-Breite
- Grid-Tiefe
- Höhe
- Verfügbare Dateiformate
- Tags

Beispiel:

```text
GF-BIN-0001

Screw Organizer

2 x 3 Grid
6U Height

Formats:
STL | STEP

Category:
Screws
Workshop
Organizer
```

Beim Anklicken einer Modellkarte soll sich eine Detailansicht öffnen.

---

## 7. Suche und Filter

Implementiere eine globale Suche.

Die Suche soll mindestens folgende Eigenschaften durchsuchen:

- Modellname
- Modell-ID
- Beschreibung
- Kategorie
- Tags
- Dateiformate

Implementiere Filter für:

### Modelltyp

- Bins
- Baseplates
- Inserts
- Accessories

### Grid-Größe

- Breite
- Tiefe
- Höhe

### Dateiformat

- STL
- STEP
- 3MF
- SCAD
- OBJ
- Weitere vorhandene Formate

### Herkunft

- Eigene Konstruktion
- Externes Modell
- Unbekannt

### Weitere Filter

- Favoriten
- Modelle mit Vorschaubild
- Modelle mit CAD-Quelldateien

Filter müssen miteinander kombinierbar sein.

Die Suchergebnisse sollen ohne Seitenneuladen aktualisiert werden.

Ergänze eine Möglichkeit, alle Filter zurückzusetzen.

---

## 8. Modelldetailseite

Jedes Modell benötigt eine eigene Detailansicht.

Diese soll enthalten:

### Allgemeine Informationen

- Name
- ID
- Beschreibung
- Modelltyp
- Kategorie
- Tags

### Abmessungen

- Grid-Breite
- Grid-Tiefe
- Höhe
- Weitere bekannte Abmessungen

### Dateien

Liste alle verfügbaren Dateien auf.

Jede Datei soll einen Downloadlink besitzen.

Beispiel:

- Download STL
- Download STEP
- Download 3MF

Verwende relative Pfade aus dem JSON-Datensatz.

Prüfe, dass die Dateien tatsächlich existieren.

### Vorschaubilder

Zeige vorhandene Modellbilder an.

Falls kein Bild existiert, verwende einen neutralen Platzhalter.

### Quellen und Lizenz

Zeige:

- Autor
- Originalquelle
- Original-URL
- Lizenz
- Eigene Änderungen

Unbekannte Informationen müssen entsprechend gekennzeichnet werden.

### Weitere Funktionen

- Modell als Favorit markieren
- Modell-ID kopieren
- Modell teilen
- Zurück zur Übersicht

---

## 9. Favoriten

Implementiere eine Favoritenfunktion.

Da die Anwendung zunächst ohne Backend funktioniert, sollen Favoriten lokal im Browser gespeichert werden.

Verwende LocalStorage.

Eigenschaften:

- Favoriten hinzufügen
- Favoriten entfernen
- Favoritenübersicht
- Favoritenstatus direkt auf Modellkarten anzeigen

Favoriten müssen auch nach einem Neuladen der Website erhalten bleiben.

Kennzeichne diese Funktion als gerätebezogen.

Favoriten werden in dieser Version nicht zwischen verschiedenen Geräten synchronisiert.

---

## 10. JSON-Datenstruktur

Verwende eine zentrale und erweiterbare JSON-Datenstruktur.

Beispiel:

```json
{
  "id": "GF-BIN-0001",
  "name": "Screw Organizer",
  "type": "bin",
  "category": "screws",
  "description": "Organizer for screws and small parts.",
  "grid": {
    "width": 2,
    "depth": 3,
    "height": 6
  },
  "formats": [
    "stl",
    "step"
  ],
  "tags": [
    "screws",
    "workshop",
    "organizer"
  ],
  "source": {
    "type": "custom",
    "author": "Unknown",
    "url": null,
    "license": "unknown"
  },
  "files": {
    "stl": "bins/custom/screw-organizer.stl",
    "step": "bins/custom/screw-organizer.step"
  },
  "preview": "assets/images/GF-BIN-0001.png",
  "created": "2026-01-01"
}
```

Passe das Schema an die tatsächlichen Repository-Daten an.

Regeln:

- Jede Modell-ID muss eindeutig sein.
- IDs dürfen nicht bei jedem Build neu generiert werden.
- Fehlende Eigenschaften müssen optional behandelt werden.
- Ungültige Datensätze dürfen die gesamte Anwendung nicht zum Absturz bringen.
- Die Daten müssen erweiterbar bleiben.

Erstelle eine Dokumentation des JSON-Schemas.

---

## 11. Mobile Optimierung und PWA

Die Anwendung soll als Progressive Web App vorbereitet werden.

Implementiere:

- Web App Manifest
- App-Name
- App-Icons
- Theme Color
- Standalone Display Mode
- Service Worker
- Offline-Caching für die Anwendung
- Responsive Navigation

Die Anwendung soll auf einem Smartphone zum Homescreen hinzugefügt werden können.

Offline-Funktionalität:

- Bereits geladene Anwendungsoberfläche soll offline verfügbar sein.
- Bereits geladene JSON-Daten sollen möglichst offline verfügbar bleiben.
- Bereits geladene Vorschaubilder sollen gecacht werden.
- Downloadlinks für nicht lokal gespeicherte Dateien müssen offline entsprechend gekennzeichnet werden.

Achte darauf, dass der Cache bei neuen Versionen aktualisiert wird.

Vermeide, dass veraltete Modellinformationen dauerhaft angezeigt werden.

---

## 12. GitHub Pages Deployment

Richte das Projekt für GitHub Pages ein.

Erstelle einen GitHub-Actions-Workflow:

`.github/workflows/deploy.yml`

Der Workflow soll:

1. Bei Änderungen am Hauptbranch starten.
2. Node.js einrichten.
3. Abhängigkeiten installieren.
4. Das Projekt bauen.
5. Den Build auf GitHub Pages veröffentlichen.

Verwende die offiziellen GitHub-Pages-Deployment-Actions.

Achte auf:

- Richtige Berechtigungen
- Korrekte Build-Verzeichnisse
- Richtige Base-URL
- Funktionierende relative Dateipfade
- Korrekte Bildpfade
- Funktionierende Downloadlinks

Das Deployment muss ohne manuelle lokale Build-Schritte funktionieren.

Dokumentiere die notwendigen GitHub-Repository-Einstellungen.

Aktiviere GitHub Pages nicht ohne die erforderlichen Berechtigungen.

---

## 13. Navigation

Implementiere folgende Hauptnavigation:

- Dashboard
- Alle Modelle
- Bins
- Baseplates
- Inserts
- Accessories
- Favorites
- About / Informationen

Auf Smartphones soll die Navigation kompakt und intuitiv sein.

Eine untere Navigationsleiste oder ein mobiles Menü ist möglich.

---

## 14. Performance

Achte auf gute Ladezeiten.

Insbesondere:

- Bilder nicht unnötig groß laden.
- Lazy Loading für Vorschaubilder.
- JSON-Daten effizient laden.
- Keine unnötigen Bibliotheken.
- Große 3D-Dateien nicht automatisch laden.
- STL-Dateien nur auf ausdrückliche Anfrage herunterladen.

Die Modellbibliothek soll auch bei mehreren hundert Modellen benutzbar bleiben.

---

## 15. Sicherheit und Datenschutz

Die Anwendung ist zunächst öffentlich lesbar.

Es dürfen keine privaten Zugangsdaten oder API-Schlüssel im Repository liegen.

Keine unnötigen Tracking-Dienste integrieren.

LocalStorage ausschließlich für lokale Benutzereinstellungen und Favoriten verwenden.

Da es keinen Backend-Schreibzugriff gibt, können Besucher keine Dateien oder Modelldaten verändern.

---

## 16. Tests und Qualitätskontrolle

Prüfe mindestens:

- Anwendung startet lokal.
- Build funktioniert.
- Dashboard zeigt korrekte Kennzahlen.
- Modelle werden aus JSON geladen.
- Suche funktioniert.
- Filter funktionieren kombiniert.
- Detailansichten funktionieren.
- Downloadlinks funktionieren.
- Favoriten bleiben nach Neuladen erhalten.
- Mobile Darstellung funktioniert.
- Dark Mode funktioniert.
- PWA-Manifest ist korrekt.
- Offline-Caching funktioniert.
- GitHub-Pages-Pfade sind korrekt.
- Keine nicht vorhandenen Modelle werden angezeigt.
- Keine fehlerhaften Bildpfade.

Teste die Anwendung auch unter einem Repository-Unterpfad und nicht nur unter localhost.

---

## 17. Dokumentation

Erstelle oder aktualisiere folgende Dateien:

```text
docs/
├── webapp-architecture.md
├── json-schema.md
├── deployment.md
└── user-guide.md
```

Aktualisiere außerdem die Haupt-README.

Die README soll einen Link zur Web-App enthalten, sobald die Deployment-URL bekannt ist.

Dokumentiere insbesondere, wie neue Modelle hinzugefügt werden.

---

## 18. Entwicklungsreihenfolge

Arbeite in folgender Reihenfolge:

1. Repository analysieren.
2. Bestehende Datenstruktur verstehen.
3. JSON-Datenquelle vorbereiten.
4. React- und Vite-Projekt einrichten.
5. Designsystem erstellen.
6. Dashboard implementieren.
7. Modellbibliothek implementieren.
8. Suche und Filter implementieren.
9. Modelldetailseiten implementieren.
10. Favoriten implementieren.
11. Mobile Optimierung durchführen.
12. PWA implementieren.
13. GitHub-Actions-Deployment erstellen.
14. Tests durchführen.
15. Dokumentation erstellen.
16. README aktualisieren.

Arbeite selbstständig und halte die bestehende Repository-Struktur so weit wie möglich aufrecht.

---

## 19. Wichtige Einschränkungen

In dieser ersten Version gilt:

- Keine Registrierung.
- Kein Login.
- Kein Backend.
- Keine Cloud-Datenbank.
- Keine Upload-Funktion.
- Keine Synchronisierung von Favoriten.
- Keine kostenpflichtigen Dienste.

Die Anwendung ist zunächst eine öffentliche, read-only Modellbibliothek.

Plane die Architektur aber so, dass später folgende Funktionen ergänzt werden können:

- Modelle direkt über das Smartphone hinzufügen.
- Modellinformationen bearbeiten.
- Favoriten synchronisieren.
- Eigene Sammlungen erstellen.
- Persönliche Werkstattverwaltung.
- QR-Code-Scanner.
- Zuordnung von Modellen zu Schubladen und Baseplates.

Diese Funktionen dürfen die erste Version nicht unnötig kompliziert machen.

---

## 20. Abschlussbericht

Erstelle am Ende einen Bericht unter:

`docs/webapp-report.md`

Dokumentiere:

- Implementierte Funktionen
- Verwendete Technologien
- Repository-Struktur
- Anzahl eingebundener Modelle
- Build- und Testergebnisse
- GitHub-Actions-Konfiguration
- GitHub-Pages-Konfiguration
- Bekannte Einschränkungen
- Notwendige manuelle Schritte
- URL der Anwendung, sofern bereits veröffentlicht

Wichtig: Behaupte nicht, dass die Website veröffentlicht wurde, wenn die GitHub-Pages-Einrichtung noch nicht abgeschlossen ist.

---

## Endziel

Das Endergebnis soll eine moderne, schnelle und übersichtliche Gridfinity-Webdatenbank sein.

Sie soll sich auf dem Smartphone wie eine native App bedienen lassen und von überall erreichbar sein.

Die gesamte Grundfunktion soll ohne kostenpflichtige Infrastruktur auskommen.

Die Datenquelle bleibt das GitHub-Repository, sodass alle Modelle, Metadaten und Änderungen nachvollziehbar und langfristig verwaltbar bleiben.

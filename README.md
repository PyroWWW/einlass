# Einlass

Web-App fürs iPhone, die rechtzeitig an Ticket-Vorverkäufe von Hannover 96 erinnert. Privates Projekt ohne Verbindung zum Verein.

## So funktioniert es

- **Oberfläche** (`public/`): reine Web-App ohne Baukasten. Einstellungen gehören zum Gerät, es gibt keine Anmeldung.
- **Server** (`src/`): ein Cloudflare Worker mit einem Durable Object samt eigener Datenbank. Es stellt sich selbst den Wecker, prüft die Quellen und verschickt Mitteilungen auf die Sekunde.
- **Gemeinsame Regeln** (`public/gemeinsam/`): Zeitrechnung und Mitteilungsregeln laufen in App und Server mit demselben Code. Die Vorschau zeigt deshalb genau das, was verschickt wird.

| Datei | Aufgabe |
| --- | --- |
| `src/lesen.js` | Termine aus Meldungen des Vereins lesen. Uneindeutiges wird „unklar“, nie geraten |
| `src/schaetzen.js`, `src/historie.js` | Schätzung aus den letzten sechs Verkäufen, mit Begründung |
| `src/kern.js` | Prüfen, merken, planen, senden, Schnittstelle für die App |
| `src/nachrichten.js` | Was ein Gerät wann in welchen Worten bekommt |
| `src/push.js` | Web Push nach RFC 8291 und RFC 8292 |

## Quellen

- Verkaufstermine: hannover96.de, etwa stündlich, nachts seltener, mit ehrlicher Kennung. Sperren werden nicht umgangen.
- Spielplan und Wappen-Adressen: [OpenLigaDB](https://www.openligadb.de), zweimal am Tag.
- Kein automatischer Ticketkauf. Der Ticketshop wird nur verlinkt.

## Geheimnisse

Im Repository liegen keine. Den Schlüssel für Mitteilungen erzeugt der Server beim ersten Start und behält ihn in seiner Datenbank. Wappen lädt der Server zur Laufzeit, sie sind Marken der Vereine und nicht Teil dieses Projekts.

## Einrichten

Repository in Cloudflare unter „Workers & Pages“ verbinden, Name `einlass`, Rest unverändert lassen. Jeder Push auf `main` wird automatisch veröffentlicht.

## Entwickeln

```
npm install
npm test
npm run dev
```

# FavGrid - Datenschutzerklärung / Privacy Policy

*Letzte Aktualisierung / Last updated: 2026-12-12*

---

## Deutsch

### Überblick

FavGrid arbeitet **lokal** auf deinem Gerät. Ohne eingerichteten Sync verlassen deine Favoriten das Gerät nie. Es gibt keine Analysen, kein Tracking und kein Konto.

### Welche Daten werden gespeichert?

Alle Daten werden ausschließlich lokal im Browser gespeichert (Storage API und IndexedDB der Erweiterung):

- **Lesezeichen-Daten**: URLs, Titel, benutzerdefinierte Aliase und Beschreibungen
- **Bilder**: Icons und Hintergrundbilder
- **Papierkorb und Sicherungsstände**: gelöschte Einträge und automatische Kopien der Sammlung
- **Einstellungen**: Design, Layout, Farben, Schriftarten und sonstige Anpassungen
- **Gruppen-Organisation**: Namen, Icons, Farben und Sortierung deiner Gruppen

### Externe Netzwerkanfragen

Netzwerkanfragen gibt es nur, wenn du FavGrid den optionalen Zugriff auf Webseiten erlaubt hast:

- **Icon- und Titelabruf**: Direkt von den Seiten deiner Favoriten
- **Icon-Dienste** (abschaltbar): Google Favicons (`google.com/s2/favicons`) und DuckDuckGo Icons (`icons.duckduckgo.com`) - nur für öffentliche Adressen, nie für Adressen im eigenen Netz

Es werden **keine Daten an Server des Entwicklers** gesendet.

### Sync (optional, nur nach Zustimmung)

Den Sync richtest du selbst ein und gibst dabei die Adresse eines Sync-Servers an, etwa deines eigenen. Vor dem ersten Übertragen zeigt FavGrid, was übertragen wird, und fragt um Zustimmung.

- **Übertragen**: Favoriten (Adresse, Name, Notizen, Gruppe, Reihenfolge), Gruppen, Icons und Hintergrundbilder, Einstellungen (ohne Schriftgröße und zuletzt gewählte Gruppe), Papierkorb und Aufrufzahlen.
- **Ende-zu-Ende-verschlüsselt**: Alles wird im Gerät mit AES-256-GCM verschlüsselt, bevor es hinausgeht. Der Schlüssel entsteht aus deiner Passphrase (Argon2id) und verlässt das Gerät nie. Der Server sieht nur verschlüsselte Blöcke, deren Größe und Zeit sowie die Namen, die du deinen Geräten gibst.
- **Nie übertragen**: Passphrase und Schlüssel, Browserverlauf, offene Tabs, Name, E-Mail. Ein Konto gibt es nicht; jedes Gerät hat nur einen eigenen Zugangsschlüssel beim Server.
- **Zugriff**: Der Browser fragt beim Einrichten nach Zugriff auf genau diese eine Adresse.
- **Widerruf und Löschung**: Unter Einstellungen, Sync trennst du ein Gerät oder löschst alle Daten auf dem Server. Die Favoriten auf deinen Geräten bleiben.

### Datenspeicherung & Löschung

- Daten verbleiben **auf deinem Gerät**, mit Sync zusätzlich verschlüsselt auf dem gewählten Server
- Daten werden gelöscht bei: Deinstallation der Erweiterung, Löschen der Browserdaten oder manueller Zurücksetzung in den Einstellungen
- Export (JSON/HTML/CSV/OPML/Markdown/URL-Liste) erstellt lokale Dateien auf deinem Gerät

### Berechtigungen

| Berechtigung | Zweck |
|---|---|
| `storage` | Lokale Speicherung von Lesezeichen und Einstellungen |
| `activeTab` | Aktuelle Seite als Lesezeichen hinzufügen |
| `unlimitedStorage` | Bilder und Sicherungsstände ohne Speicherlimit |
| `contextMenus` | Rechtsklick-Menü "Zu FavGrid hinzufügen" |
| `notifications` | Bestätigungen beim Hinzufügen von Lesezeichen |
| `alarms` | Tägliches Aufräumen alter Sicherungsstände, regelmäßiger Sync |
| `search` | Websuche über die Suchmaschine des Browsers |
| `favicon` | Favicons aus dem Speicher des Browsers |
| Webseitenzugriff (optional) | Nur nach Zustimmung: Icons und Titel direkt von Webseiten laden; Zugriff auf die Adresse des Sync-Servers |

### Drittanbieter-Dienste

FavGrid verwendet **keine** Analyse-, Werbe- oder Tracking-Dienste. Externe Anfragen dienen nur dem Abruf von Favicon-Bildern und, wenn eingerichtet, dem Sync mit dem von dir gewählten Server (siehe oben).

### Deine Rechte

- **Volle Kontrolle**: Export aller Daten jederzeit als JSON, HTML, CSV, OPML, Markdown oder URL-Liste
- **Löschung**: Alle Daten über die Einstellungen zurücksetzen oder Erweiterung deinstallieren
- **Transparenz**: Der vollständige Quellcode ist auf [GitHub](https://github.com/HalloWelt42/chrome-favoriten-manager) einsehbar

### Kontakt

Bei Fragen zum Datenschutz: [GitHub Issues](https://github.com/HalloWelt42/chrome-favoriten-manager/issues)

---

## English

### Overview

FavGrid works **locally** on your device. Without sync set up, your favorites never leave the device. There are no analytics, no tracking and no account.

### What data is stored?

All data is stored exclusively locally in the browser (the extension's Storage API and IndexedDB):

- **Bookmark data**: URLs, titles, custom aliases, and descriptions
- **Images**: Icons and background images
- **Trash and snapshots**: deleted entries and automatic copies of the collection
- **Settings**: Theme, layout, colors, fonts, and other customizations
- **Group organization**: Names, icons, colors, and sort order of your groups

### External network requests

Network requests only happen after you allowed the optional access to web pages:

- **Icon and title fetching**: Directly from the pages of your favorites
- **Icon services** (can be switched off): Google Favicons (`google.com/s2/favicons`) and DuckDuckGo Icons (`icons.duckduckgo.com`) - only for public addresses, never for addresses in your own network

**No data is sent to the developer's servers.**

### Sync (optional, only after consent)

You set up sync yourself and enter the address of a sync server, for example your own. Before anything is transferred, FavGrid shows what will be transferred and asks for consent.

- **Transferred**: favorites (address, name, notes, group, order), groups, icons and background images, settings (except font size and last selected group), trash and visit counts.
- **End-to-end encrypted**: everything is encrypted on the device with AES-256-GCM before it leaves. The key is derived from your passphrase (Argon2id) and never leaves the device. The server only sees encrypted blocks, their size and time, and the names you give your devices.
- **Never transferred**: passphrase and key, browser history, open tabs, name, email. There is no account; each device only has its own access key at the server.
- **Access**: during setup the browser asks for access to exactly this one address.
- **Revocation and deletion**: under Settings, Sync you disconnect a device or delete all data on the server. The favorites on your devices stay.

### Data retention & deletion

- Data remains **on your device**, with sync additionally encrypted on the chosen server
- Data is deleted when: uninstalling the extension, clearing browser data, or manual reset in settings
- Export (JSON/HTML/CSV/OPML/Markdown/URL list) creates local files on your device

### Permissions

| Permission | Purpose |
|---|---|
| `storage` | Local storage of bookmarks and settings |
| `activeTab` | Add current page as bookmark |
| `unlimitedStorage` | Images and snapshots without storage limit |
| `contextMenus` | Right-click "Add to FavGrid" menu |
| `notifications` | Confirmation when adding bookmarks |
| `alarms` | Daily cleanup of old snapshots, regular sync |
| `search` | Web search through the browser's search engine |
| `favicon` | Favicons from the browser's cache |
| Access to web pages (optional) | Only after consent: load icons and titles directly from web pages; access to the sync server address |

### Third-party services

FavGrid uses **no** analytics, advertising, or tracking services. External requests only fetch favicon images and, if set up, sync with the server you chose (see above).

### Your rights

- **Full control**: Export all data anytime as JSON, HTML, CSV, OPML, Markdown, or URL list
- **Deletion**: Reset all data via settings or uninstall the extension
- **Transparency**: Full source code available on [GitHub](https://github.com/HalloWelt42/chrome-favoriten-manager)

### Contact

For privacy questions: [GitHub Issues](https://github.com/HalloWelt42/chrome-favoriten-manager/issues)

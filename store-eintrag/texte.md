# Store-Eintrag FavGrid

Texte für die Entwickler-Konsole. Die Kurzbeschreibung steht zugleich als extDescription in src/i18n/messages.ts
(höchstens 132 Zeichen). Bilder: `node tools/store-bilder.mjs` (nach `npx vite build --mode e2e`), Paket: `npm run pack`.

## Deutsch

### Name

FavGrid: Speed Dial & Favoriten

### Kurzbeschreibung

Deine Favoriten als Kacheln auf der neuen Tab-Seite, in Gruppen, mit Suche. Lokal gespeichert, Sync verschlüsselt. Kein Konto.

### Beschreibung

FavGrid macht die neue Tab-Seite zu deiner Startseite: Jeder Favorit ist eine Kachel mit dem Symbol der Seite, geordnet in Gruppen, die du selbst anlegst, benennst und einfärbst.

Was FavGrid kann:

- Gruppen mit Emoji und Farbe, Kacheln per Ziehen sortieren oder auf eine andere Gruppe ziehen
- Automatische Gruppen: Häufig, Zuletzt, Heimnetz und Eingang für alles neu Hinzugefügte
- Eine Suche über Name, Adresse, Notizen und Gruppe, die zugleich Adresszeile und Websuche ist
- Symbole finden sich von selbst, auch für Dienste im eigenen Netz mit Port oder Unterpfad. Im Bearbeiten-Fenster stehen alle gefundenen Symbole zur Wahl, eigene Bilder lassen sich hochladen
- Nichts geht verloren: Gelöschtes landet im Papierkorb, dazu entstehen regelmäßig Sicherungsstände, die du jederzeit zurückholst
- Bibliothek für große Sammlungen: zwei Spalten zum Verschieben, Mehrfachauswahl, Doppelte finden und aufräumen
- Darstellung nach deinem Geschmack: dunkel, hell oder nach System, Akzentfarbe, Hintergrund als Verlauf, Farbe oder eigenes Bild, Größe von Raster, Kacheln und Schrift
- Sichern und Einspielen: Vollsicherung mit allen Bildern, Lesezeichen-Dateien (Ordner werden zu Gruppen), Adresslisten; Ausgabe als HTML, CSV, Markdown und OPML
- Seiten hinzufügen per Rechtsklick, über das Symbol in der Leiste oder per Tastenkürzel

Sync zwischen Geräten (freiwillig):

Wer mehrere Rechner oder auch das Telefon nutzt, verbindet sie über einen eigenen Sync-Server. Alles wird im Gerät mit AES-256-GCM verschlüsselt, bevor es hinausgeht; der Schlüssel entsteht aus deiner Passphrase und verlässt das Gerät nie. Der Server sieht nur unlesbare Blöcke. Ein Konto gibt es nicht.

Datenschutz:

Ohne eingerichteten Sync bleiben alle Daten im Browser. Kein Konto, kein Tracking, keine Werbung. Den Zugriff auf Webseiten (für Symbole und Titel) fragt FavGrid erst an, wenn du ihn brauchst.

Sprachen: Deutsch und Englisch.

### Kategorie

Produktivität (Werkzeuge)

### Sprache

Deutsch (zusätzlich Englisch über die Sprachdateien der Erweiterung)

## English

### Name

FavGrid: Speed Dial & Favorites

### Short description

Your favorites as tiles on the new tab page, in groups, with search. Stored locally, sync encrypted. No account.

### Description

FavGrid turns the new tab page into your start page: every favorite is a tile with the site's icon, arranged in groups that you create, name and color yourself.

What FavGrid does:

- Groups with emoji and color, reorder tiles by dragging or drop them onto another group
- Automatic groups: Frequent, Recent, Home network and an Inbox for everything newly added
- One search across name, address, notes and group that doubles as address bar and web search
- Icons are found automatically, even for services on your own network with port or subpath. The edit dialog offers every icon found, and you can upload your own images
- Nothing gets lost: deleted items go to the trash, and regular snapshots let you restore earlier states at any time
- Library for large collections: two columns for moving, multi-select, find and clean up duplicates
- Make it yours: dark, light or system mode, accent color, background as gradient, color or your own image, size of grid, tiles and text
- Back up and import: full backup including all images, bookmark files (folders become groups), address lists; export as HTML, CSV, Markdown and OPML
- Add pages via right-click, the toolbar icon or a keyboard shortcut

Sync between devices (optional):

If you use several computers or your phone, connect them through your own sync server. Everything is encrypted on the device with AES-256-GCM before it leaves; the key is derived from your passphrase and never leaves the device. The server only sees unreadable blocks. There is no account.

Privacy:

Without sync, all data stays in the browser. No account, no tracking, no ads. FavGrid asks for website access (for icons and titles) only when you need it.

Languages: German and English.

## Datenschutz-Angaben (Reiter "Datenschutz" der Konsole)

### Alleiniger Zweck

DE: FavGrid ersetzt die neue Tab-Seite durch eine Übersicht der eigenen Favoriten als Kacheln in Gruppen, mit Suche, Verwaltung und freiwilligem verschlüsseltem Abgleich zwischen eigenen Geräten.

EN: FavGrid replaces the new tab page with an overview of your own favorites as tiles in groups, with search, management and optional encrypted sync between your own devices.

### Begründung der Berechtigungen

| Berechtigung | Begründung (EN, für die Konsole) |
|---|---|
| storage | Stores the user's favorites, groups and settings locally. |
| unlimitedStorage | Stores icons, background images, trash and snapshots of large collections locally without hitting the default quota. |
| activeTab | Adds the current page as a favorite when the user clicks the toolbar icon or presses the keyboard shortcut. |
| contextMenus | Provides the right-click entry "Add to FavGrid" for pages and links. |
| notifications | Confirms that a page was added via the context menu, since no FavGrid page is visible at that moment. |
| alarms | Runs periodic maintenance (pruning old snapshots) and the optional sync in the background. |
| search | The search field on the new tab page passes free text to the user's default search engine. |
| favicon | Reads site icons from the browser's own favicon cache, so tiles show icons without a network request. |
| Host permissions (optional) | Requested only when the user agrees: fetch a favorite's page to find its icon and title, and reach the sync server the user entered. |

### Remote-Code

Nein. Alle Skripte liegen im Paket; WebAssembly (Argon2id für die Passphrase) ebenfalls.

EN: No, I am not using remote code.

### Datennutzung

Erhobene Daten (nur mit eingerichtetem Sync, Ende-zu-Ende-verschlüsselt an den vom Nutzer gewählten Server): Webprotokoll im Sinne der Konsole, nämlich die gespeicherten Favoriten-Adressen. Keine personenbezogenen Daten, keine Gesundheits-, Finanz-, Standort- oder Kommunikationsdaten, keine Nutzeraktivität.

Bestätigungen (alle drei ankreuzen):

- Daten werden nicht an Dritte verkauft oder weitergegeben, außer für die genannten Zwecke.
- Daten werden nicht für Zwecke genutzt, die nichts mit dem alleinigen Zweck zu tun haben.
- Daten werden nicht zur Bonitätsprüfung oder für Kredite genutzt.

### Datenschutzerklärung

https://github.com/HalloWelt42/chrome-favoriten-manager/blob/main/PRIVACY.md

### Startseite und Hilfe

https://github.com/HalloWelt42/chrome-favoriten-manager

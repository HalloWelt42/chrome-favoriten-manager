# FavGrid-Sync-Server

Der eigene Server für den Sync von FavGrid. Er speichert nur verschlüsselte Blöcke und Bilder:
Verschlüsselt wird im Browser, der Schlüssel entsteht aus deiner Passphrase und verlässt das Gerät
nie. Der Server kennt weder Adressen noch Namen deiner Favoriten.

## Starten

```bash
docker compose up -d --build
```

Der Server lauscht dann am eigenen Rechner auf Port 8443 (`FAVGRID_PORT_AUSSEN` und
`FAVGRID_BINDUNG` in einer `.env` ändern das). Die Daten liegen in `./daten`.

Davor gehört ein Proxy mit HTTPS und gültigem Zertifikat (etwa ein vorhandener Reverse-Proxy auf
dem NAS). FavGrid verbindet sich nur über `https://`; ohne Verschlüsselung nur mit `localhost`.

In FavGrid: Einstellungen, Sync, Sync einrichten, die HTTPS-Adresse eintragen.

## Grenzen

Alle Grenzen sind über Umgebungsvariablen einstellbar und unter `/v1/info` sichtbar.

| Variable | Vorgabe | Bedeutung |
|---|---|---|
| `FAVGRID_TRESOR_MAX_MB` | 1024 | Platz je Tresor (Blöcke und Bilder) |
| `FAVGRID_BLOCK_MAX_MB` | 16 | größter einzelner Änderungsblock |
| `FAVGRID_BILD_MAX_MB` | 16 | größtes einzelnes Bild; größere bleiben auf dem Gerät und werden in der Sync-Ansicht genannt |
| `FAVGRID_ANFRAGEN_JE_MINUTE` | 600 | Tresor anlegen und Koppeln je Adresse und Minute (gekoppelte Geräte werden nicht gebremst) |
| `FAVGRID_KOPPLUNG_MINUTEN` | 15 | Gültigkeit eines Kopplungscodes |
| `FAVGRID_FEHLVERSUCHE_JE_STUNDE` | 20 | falsche Codes oder Schlüssel je Adresse, danach Sperre |
| `FAVGRID_NAME` | FavGrid Sync | Name des Servers |
| `FAVGRID_WEB` | leer | Ordner einer Webseite, die der Server unter `/` ausliefert |

## Schnittstelle (Protokoll v1)

Die Beschreibung liegt unter `/v1/docs` (OpenAPI unter `/v1/openapi.json`).

| Aufruf | Zweck |
|---|---|
| `GET /v1/info` | Name, Protokoll und Grenzen |
| `POST /v1/tresore` | neuen Tresor mit verschlüsseltem Kopf anlegen; liefert Zugang des ersten Geräts |
| `POST /v1/geraete` | weiteres Gerät mit einem Kopplungscode hinzufügen |
| `POST /v1/tresore/{id}/kopplungen` | Kopplungscode erzeugen (gilt einmal, kurz) |
| `GET/PUT /v1/tresore/{id}/kopf` | verschlüsselten Kopf lesen oder ersetzen (Passphrase ändern) |
| `GET /v1/tresore/{id}/aenderungen?seit=marke` | Blöcke nach einer Marke |
| `POST /v1/tresore/{id}/aenderungen` | Block ablegen, liefert seine Marke |
| `POST /v1/tresore/{id}/bilder/fehlen` | welche Bilder fehlen |
| `PUT/GET /v1/tresore/{id}/bilder/{kennung}` | Bild ablegen oder holen |
| `GET /v1/tresore/{id}/geraete`, `PATCH`/`DELETE .../geraete/{gerät}` | Geräte ansehen, umbenennen, entfernen |
| `GET /v1/tresore/{id}/stand` | belegter Platz |
| `DELETE /v1/tresore/{id}` | alles löschen |

Alle Aufrufe unter `/v1/tresore/{id}` brauchen `Authorization: Bearer <Gerätezugang>`.

## Entwickeln

```bash
uv sync
uv run pytest
uv run mypy
uv run python -m favgrid_sync
```

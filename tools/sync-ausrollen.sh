#!/usr/bin/env bash
# Rollt den Sync-Server (server/) und die Webseite (dist-web) auf das Gerät aus, das die private
# Wahrheit für "favgrid" nennt (handbuch ziel). Nur ein sauberer, gepushter Stand geht hinaus. Die
# Daten auf dem Gerät (daten/) bleiben unberührt; vorher wird die Datenbank gesichert.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
command -v handbuch >/dev/null || { echo "Abbruch: das Werkzeug handbuch fehlt" >&2; exit 1; }

if [ -n "$(git status --porcelain)" ]; then
  echo "Abbruch: es gibt ungesicherte Änderungen" >&2; exit 1
fi
git fetch -q origin
if [ -n "$(git log origin/main..HEAD --oneline)" ]; then
  echo "Abbruch: der Stand ist nicht gepusht" >&2; exit 1
fi
(cd server && uv run -q pytest -q >/dev/null) || { echo "Abbruch: Tests des Servers schlagen fehl" >&2; exit 1; }
npm run -s build:web >/dev/null || { echo "Abbruch: die Webseite lässt sich nicht bauen" >&2; exit 1; }

rechner="$(handbuch ziel favgrid rechner)"
wurzel="$(handbuch ziel favgrid wurzel)"
port="$(handbuch ziel favgrid port:oberflaeche)"
echo "Ziel: $rechner:$wurzel (Port $port am Gerät)"

# Sicherung vor jedem Ausrollen, über die Backup-Schnittstelle von SQLite (nimmt die WAL-Datei mit; ein Kopieren der
# Hauptdatei allein verlöre die jüngsten Änderungen). Den Zeitstempel hier bestimmen: im ssh-Befehl stünde $(date) in
# einfachen Anführungszeichen und bliebe wörtlich stehen.
sicherung="$wurzel/sicherungen/favgrid-sync-$(date +%Y%m%d-%H%M%S).sqlite3"
ssh "$rechner" "mkdir -p '$wurzel/daten' && chown 1000:1000 '$wurzel/daten' 2>/dev/null || true; \
  if [ -f '$wurzel/daten/favgrid-sync.sqlite3' ]; then \
    mkdir -p '$wurzel/sicherungen' && python3 -c \"import sqlite3, sys; q = sqlite3.connect(sys.argv[1]); z = sqlite3.connect(sys.argv[2]); q.backup(z); z.close()\" \
      '$wurzel/daten/favgrid-sync.sqlite3' '$sicherung' || { echo 'Abbruch: Sicherung fehlgeschlagen' >&2; exit 1; }; \
  fi"
rsync -a --delete --exclude .venv --exclude daten --exclude sicherungen --exclude web --exclude .env --exclude '__pycache__' --exclude '.*_cache' \
  server/ "$rechner:$wurzel/"
rsync -a --delete dist-web/ "$rechner:$wurzel/web/"
ssh "$rechner" "cd '$wurzel' && printf 'FAVGRID_BINDUNG=127.0.0.1\nFAVGRID_PORT_AUSSEN=%s\nFAVGRID_NAME=FavGrid Sync\n' '$port' > .env \
  && docker compose up -d --build --remove-orphans && docker image prune -f >/dev/null"

for i in $(seq 1 30); do
  if ssh "$rechner" "curl -fsS http://127.0.0.1:$port/v1/info" 2>/dev/null; then echo; echo "Läuft."; exit 0; fi
  sleep 2
done
echo "Abbruch: der Server antwortet nicht" >&2
exit 1

"""Ablage in SQLite: Tresore, Geräte, Kopplungen, Änderungsblöcke, Bilder.

Einziger Ort, der die Datenbank anfasst. Schlüssel der Geräte und Kopplungscodes liegen nur
als SHA-256 vor. Inhalte sind für den Server undurchsichtige Bytes.
"""

from __future__ import annotations

import hashlib
import secrets
import sqlite3
import threading
import time
from collections.abc import Iterator
from contextlib import contextmanager
from dataclasses import dataclass
from pathlib import Path

SCHEMA = """
CREATE TABLE IF NOT EXISTS tresore (
  id TEXT PRIMARY KEY,
  kopf TEXT NOT NULL,
  angelegt INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS geraete (
  id TEXT PRIMARY KEY,
  tresor TEXT NOT NULL REFERENCES tresore(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  angelegt INTEGER NOT NULL,
  zuletzt INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS kopplungen (
  code_hash TEXT PRIMARY KEY,
  tresor TEXT NOT NULL REFERENCES tresore(id) ON DELETE CASCADE,
  gueltig_bis INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS bloecke (
  marke INTEGER PRIMARY KEY AUTOINCREMENT,
  tresor TEXT NOT NULL REFERENCES tresore(id) ON DELETE CASCADE,
  geraet TEXT NOT NULL,
  zeit INTEGER NOT NULL,
  inhalt BLOB NOT NULL
);
CREATE INDEX IF NOT EXISTS bloecke_tresor ON bloecke(tresor, marke);
CREATE TABLE IF NOT EXISTS bilder (
  tresor TEXT NOT NULL REFERENCES tresore(id) ON DELETE CASCADE,
  kennung TEXT NOT NULL,
  inhalt BLOB NOT NULL,
  PRIMARY KEY (tresor, kennung)
);
"""

# Ohne leicht verwechselbare Zeichen (0/O, 1/I/L), damit sich Codes gut abtippen lassen.
CODE_ZEICHEN = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"
CODE_LAENGE = 8


def jetzt() -> int:
    return int(time.time() * 1000)


def pruefsumme(geheim: str) -> str:
    return hashlib.sha256(geheim.encode()).hexdigest()


def neue_kennung() -> str:
    return secrets.token_hex(16)


def normalisiere_code(code: str) -> str:
    return "".join(c for c in code.upper() if c.isalnum())


@dataclass(frozen=True)
class GeraetZeile:
    id: str
    tresor: str
    name: str
    angelegt: int
    zuletzt: int


@dataclass(frozen=True)
class BlockZeile:
    marke: int
    geraet: str
    zeit: int
    inhalt: bytes


class Store:
    def __init__(self, ordner: Path) -> None:
        ordner.mkdir(parents=True, exist_ok=True)
        self._db = sqlite3.connect(ordner / "favgrid-sync.sqlite3", check_same_thread=False, isolation_level=None)
        self._db.execute("PRAGMA journal_mode=WAL")
        self._db.execute("PRAGMA foreign_keys=ON")
        self._db.executescript(SCHEMA)
        self._sperre = threading.Lock()

    @contextmanager
    def _tx(self) -> Iterator[sqlite3.Connection]:
        with self._sperre:
            self._db.execute("BEGIN IMMEDIATE")
            try:
                yield self._db
                self._db.execute("COMMIT")
            except BaseException:
                self._db.execute("ROLLBACK")
                raise

    def schliessen(self) -> None:
        self._db.close()

    # -- Tresore und Geräte ---------------------------------------------------------------

    def tresor_anlegen(self, kopf: str, geraet_name: str) -> tuple[str, str, str]:
        tresor, geraet, token = neue_kennung(), neue_kennung(), secrets.token_urlsafe(32)
        with self._tx() as db:
            db.execute("INSERT INTO tresore (id, kopf, angelegt) VALUES (?, ?, ?)", (tresor, kopf, jetzt()))
            self._geraet_einfuegen(db, geraet, tresor, geraet_name, token)
        return tresor, geraet, token

    def _geraet_einfuegen(self, db: sqlite3.Connection, geraet: str, tresor: str, name: str, token: str) -> None:
        zeit = jetzt()
        db.execute(
            "INSERT INTO geraete (id, tresor, name, token_hash, angelegt, zuletzt) VALUES (?, ?, ?, ?, ?, ?)",
            (geraet, tresor, name, pruefsumme(token), zeit, zeit),
        )

    def geraet_zum_token(self, token: str) -> GeraetZeile | None:
        with self._sperre:
            row = self._db.execute(
                "SELECT id, tresor, name, angelegt, zuletzt FROM geraete WHERE token_hash = ?", (pruefsumme(token),)
            ).fetchone()
        return GeraetZeile(*row) if row else None

    def geraet_gesehen(self, geraet: str) -> None:
        with self._tx() as db:
            db.execute("UPDATE geraete SET zuletzt = ? WHERE id = ?", (jetzt(), geraet))

    def kopf(self, tresor: str) -> str:
        with self._sperre:
            row = self._db.execute("SELECT kopf FROM tresore WHERE id = ?", (tresor,)).fetchone()
        return str(row[0]) if row else ""

    def kopf_setzen(self, tresor: str, kopf: str) -> None:
        with self._tx() as db:
            db.execute("UPDATE tresore SET kopf = ? WHERE id = ?", (kopf, tresor))

    def kopplung_anlegen(self, tresor: str, minuten: int) -> tuple[str, int]:
        code = "".join(secrets.choice(CODE_ZEICHEN) for _ in range(CODE_LAENGE))
        gueltig_bis = jetzt() + minuten * 60_000
        with self._tx() as db:
            db.execute("DELETE FROM kopplungen WHERE gueltig_bis < ?", (jetzt(),))
            db.execute("INSERT INTO kopplungen (code_hash, tresor, gueltig_bis) VALUES (?, ?, ?)", (pruefsumme(code), tresor, gueltig_bis))
        return code, gueltig_bis

    def koppeln(self, code: str, geraet_name: str) -> tuple[str, str, str] | None:
        """Löst einen Kopplungscode genau einmal ein; liefert Tresor, neues Gerät und Schlüssel."""
        with self._tx() as db:
            row = db.execute(
                "SELECT tresor FROM kopplungen WHERE code_hash = ? AND gueltig_bis >= ?",
                (pruefsumme(normalisiere_code(code)), jetzt()),
            ).fetchone()
            if not row:
                return None
            tresor = str(row[0])
            db.execute("DELETE FROM kopplungen WHERE code_hash = ?", (pruefsumme(normalisiere_code(code)),))
            geraet, token = neue_kennung(), secrets.token_urlsafe(32)
            self._geraet_einfuegen(db, geraet, tresor, geraet_name, token)
        return tresor, geraet, token

    def geraete(self, tresor: str) -> list[GeraetZeile]:
        with self._sperre:
            rows = self._db.execute(
                "SELECT id, tresor, name, angelegt, zuletzt FROM geraete WHERE tresor = ? ORDER BY zuletzt DESC", (tresor,)
            ).fetchall()
        return [GeraetZeile(*r) for r in rows]

    def geraet_umbenennen(self, tresor: str, geraet: str, name: str) -> bool:
        with self._tx() as db:
            return db.execute("UPDATE geraete SET name = ? WHERE id = ? AND tresor = ?", (name, geraet, tresor)).rowcount > 0

    def geraet_entfernen(self, tresor: str, geraet: str) -> bool:
        with self._tx() as db:
            return db.execute("DELETE FROM geraete WHERE id = ? AND tresor = ?", (geraet, tresor)).rowcount > 0

    def tresor_loeschen(self, tresor: str) -> None:
        with self._tx() as db:
            db.execute("DELETE FROM tresore WHERE id = ?", (tresor,))

    # -- Inhalte --------------------------------------------------------------------------

    def belegt(self, tresor: str) -> int:
        with self._sperre:
            bloecke = self._db.execute("SELECT COALESCE(SUM(LENGTH(inhalt)), 0) FROM bloecke WHERE tresor = ?", (tresor,)).fetchone()[0]
            bilder = self._db.execute("SELECT COALESCE(SUM(LENGTH(inhalt)), 0) FROM bilder WHERE tresor = ?", (tresor,)).fetchone()[0]
        return int(bloecke) + int(bilder)

    def zaehle(self, tresor: str) -> tuple[int, int, int]:
        with self._sperre:
            b = self._db.execute("SELECT COUNT(*) FROM bloecke WHERE tresor = ?", (tresor,)).fetchone()[0]
            i = self._db.execute("SELECT COUNT(*) FROM bilder WHERE tresor = ?", (tresor,)).fetchone()[0]
            g = self._db.execute("SELECT COUNT(*) FROM geraete WHERE tresor = ?", (tresor,)).fetchone()[0]
        return int(b), int(i), int(g)

    def block_ablegen(self, tresor: str, geraet: str, inhalt: bytes) -> int:
        with self._tx() as db:
            cur = db.execute("INSERT INTO bloecke (tresor, geraet, zeit, inhalt) VALUES (?, ?, ?, ?)", (tresor, geraet, jetzt(), inhalt))
            return int(cur.lastrowid or 0)

    def bloecke(self, tresor: str, seit: int, max_bytes: int) -> tuple[list[BlockZeile], bool]:
        """Blöcke nach `seit`, höchstens etwa max_bytes (mindestens einer); zweiter Wert: es gibt mehr."""
        with self._sperre:
            rows = self._db.execute(
                "SELECT marke, geraet, zeit, inhalt FROM bloecke WHERE tresor = ? AND marke > ? ORDER BY marke", (tresor, seit)
            )
            result: list[BlockZeile] = []
            summe = 0
            for row in rows:
                block = BlockZeile(int(row[0]), str(row[1]), int(row[2]), bytes(row[3]))
                if result and summe + len(block.inhalt) > max_bytes:
                    return result, True
                result.append(block)
                summe += len(block.inhalt)
        return result, False

    def letzte_marke(self, tresor: str) -> int:
        with self._sperre:
            row = self._db.execute("SELECT COALESCE(MAX(marke), 0) FROM bloecke WHERE tresor = ?", (tresor,)).fetchone()
        return int(row[0])

    def bilder_fehlen(self, tresor: str, kennungen: list[str]) -> list[str]:
        with self._sperre:
            vorhanden = {
                str(r[0])
                for r in self._db.execute(
                    f"SELECT kennung FROM bilder WHERE tresor = ? AND kennung IN ({','.join('?' * len(kennungen))})",
                    (tresor, *kennungen),
                )
            } if kennungen else set()
        return [k for k in kennungen if k not in vorhanden]

    def bild_ablegen(self, tresor: str, kennung: str, inhalt: bytes) -> None:
        with self._tx() as db:
            db.execute("INSERT OR REPLACE INTO bilder (tresor, kennung, inhalt) VALUES (?, ?, ?)", (tresor, kennung, inhalt))

    def bild(self, tresor: str, kennung: str) -> bytes | None:
        with self._sperre:
            row = self._db.execute("SELECT inhalt FROM bilder WHERE tresor = ? AND kennung = ?", (tresor, kennung)).fetchone()
        return bytes(row[0]) if row else None

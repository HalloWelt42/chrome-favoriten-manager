"""Einstellungen des Servers, nur aus Umgebungsvariablen. Grenzen sind sichtbar (GET /v1/info)."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

MB = 1024 * 1024


def _int(name: str, default: int) -> int:
    raw = os.environ.get(name, "").strip()
    return int(raw) if raw.isdigit() else default


@dataclass(frozen=True)
class Config:
    """Alle Stellschrauben an einem Ort."""

    daten: Path
    web: Path | None
    name: str
    tresor_max_bytes: int
    block_max_bytes: int
    bild_max_bytes: int
    anfragen_je_minute: int
    kopplung_minuten: int
    fehlversuche_je_stunde: int

    @staticmethod
    def aus_umgebung() -> Config:
        return Config(
            daten=Path(os.environ.get("FAVGRID_DATEN", "./daten")),
            web=Path(web) if (web := os.environ.get("FAVGRID_WEB", "").strip()) else None,
            name=os.environ.get("FAVGRID_NAME", "FavGrid Sync"),
            tresor_max_bytes=_int("FAVGRID_TRESOR_MAX_MB", 1024) * MB,
            block_max_bytes=_int("FAVGRID_BLOCK_MAX_MB", 16) * MB,
            bild_max_bytes=_int("FAVGRID_BILD_MAX_MB", 16) * MB,
            anfragen_je_minute=_int("FAVGRID_ANFRAGEN_JE_MINUTE", 600),
            kopplung_minuten=_int("FAVGRID_KOPPLUNG_MINUTEN", 15),
            fehlversuche_je_stunde=_int("FAVGRID_FEHLVERSUCHE_JE_STUNDE", 20),
        )

"""Einfache Grenzen je Schlüssel im Speicher: Anfragen je Minute und Fehlversuche je Stunde."""

from __future__ import annotations

import threading
import time
from collections import deque


class Fenster:
    """Zählt Ereignisse je Schlüssel in einem gleitenden Zeitfenster."""

    def __init__(self, sekunden: float, hoechstens: int) -> None:
        self._sekunden = sekunden
        self._hoechstens = hoechstens
        self._ereignisse: dict[str, deque[float]] = {}
        self._sperre = threading.Lock()

    def _aufraeumen(self, schluessel: str, jetzt: float) -> deque[float]:
        liste = self._ereignisse.setdefault(schluessel, deque())
        while liste and jetzt - liste[0] > self._sekunden:
            liste.popleft()
        return liste

    def erlaubt(self, schluessel: str) -> bool:
        """Prüft und zählt in einem Schritt."""
        jetzt = time.monotonic()
        with self._sperre:
            liste = self._aufraeumen(schluessel, jetzt)
            if len(liste) >= self._hoechstens:
                return False
            liste.append(jetzt)
            return True

    def gesperrt(self, schluessel: str) -> bool:
        """Prüft nur, ohne zu zählen."""
        with self._sperre:
            return len(self._aufraeumen(schluessel, time.monotonic())) >= self._hoechstens

    def zaehle(self, schluessel: str) -> None:
        with self._sperre:
            self._aufraeumen(schluessel, time.monotonic()).append(time.monotonic())

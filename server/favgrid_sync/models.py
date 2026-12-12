"""Datenmodelle der Schnittstelle (Protokoll v1).

Der Server sieht nur verschlüsselte Inhalte: den Kopf des Tresors (eingewickelter Schlüssel,
Ableitungsparameter), Änderungsblöcke und Bilder. Kennungen der Bilder sind keyed Prüfsummen,
die nur die Geräte berechnen können.
"""

from __future__ import annotations

from pydantic import BaseModel, Field

PROTOKOLL = 1
KENNUNG_MUSTER = r"^[0-9a-z]{16,64}$"


class Grenzen(BaseModel):
    tresor_bytes: int
    block_bytes: int
    bild_bytes: int
    anfragen_je_minute: int
    kopplung_minuten: int


class Info(BaseModel):
    name: str
    protokoll: int = PROTOKOLL
    grenzen: Grenzen


class GeraetEingabe(BaseModel):
    name: str = Field(min_length=1, max_length=80)


class TresorAnlegen(BaseModel):
    kopf: str = Field(min_length=1, max_length=16_384, description="Verschlüsselter Kopf des Tresors, base64")
    geraet: GeraetEingabe


class Zugang(BaseModel):
    """Antwort beim Anlegen und Koppeln: Tresor, eigenes Gerät und dessen Schlüssel (nur dieses eine Mal)."""

    tresor: str
    geraet: str
    token: str
    kopf: str


class Kopf(BaseModel):
    kopf: str = Field(min_length=1, max_length=16_384)


class Kopplung(BaseModel):
    code: str
    gueltig_bis: int


class Koppeln(BaseModel):
    code: str = Field(min_length=4, max_length=32)
    geraet: GeraetEingabe


class Geraet(BaseModel):
    id: str
    name: str
    angelegt: int
    zuletzt: int
    dieses: bool


class GeraeteListe(BaseModel):
    geraete: list[Geraet]


class Block(BaseModel):
    marke: int
    geraet: str
    zeit: int
    inhalt: str = Field(description="Verschlüsselter Änderungsblock, base64")


class Aenderungen(BaseModel):
    bloecke: list[Block]
    marke: int
    mehr: bool


class Abgelegt(BaseModel):
    marke: int


class BilderAnfrage(BaseModel):
    kennungen: list[str] = Field(max_length=10_000)


class BilderFehlen(BaseModel):
    fehlen: list[str]


class Stand(BaseModel):
    bytes: int
    grenze: int
    bloecke: int
    bilder: int
    geraete: int

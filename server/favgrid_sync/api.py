"""Schnittstelle des FavGrid-Sync-Servers (Protokoll v1).

Jeder Aufruf unter /v1/tresore/{tresor} braucht den Schlüssel eines Geräts dieses Tresors
(Authorization: Bearer). Neue Geräte kommen nur über einen Kopplungscode hinzu, den ein
gekoppeltes Gerät anfordert. Inhalte sind für den Server undurchsichtig.
"""

# Ohne "from __future__ import annotations": FastAPI muss Annotated[..., Depends(...)] der lokal
# erzeugten Abhängigkeiten zur Laufzeit sehen, sonst hält es sie für Abfrageparameter.

import base64
import re
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Annotated

from fastapi import Depends, FastAPI, Header, HTTPException, Request, Response, status
from fastapi.responses import FileResponse

from .config import Config
from .limits import Fenster
from .models import (
    KENNUNG_MUSTER,
    Abgelegt,
    Aenderungen,
    BilderAnfrage,
    BilderFehlen,
    Block,
    Geraet,
    GeraetEingabe,
    GeraeteListe,
    Grenzen,
    Info,
    Kopf,
    Koppeln,
    Kopplung,
    Stand,
    TresorAnlegen,
    Zugang,
)
from .store import GeraetZeile, Store

ANTWORT_MAX_BYTES = 8 * 1024 * 1024
EINHEITEN = ("B", "KB", "MB", "GB", "TB")


def groesse(anzahl: int) -> str:
    """Höchstens drei Ziffern vor dem Komma (0,98 / 31,10 / 447,0), ab 1000 die nächste Einheit."""
    wert, stufe = float(anzahl), 0
    while wert >= 1000 and stufe < len(EINHEITEN) - 1:
        wert, stufe = wert / 1024, stufe + 1
    stellen = 0 if stufe == 0 else (2 if wert < 100 else 1)
    return f"{wert:.{stellen}f}".replace(".", ",") + f" {EINHEITEN[stufe]}"
KENNUNG = re.compile(KENNUNG_MUSTER)


def erstelle_app(config: Config | None = None) -> FastAPI:
    cfg = config or Config.aus_umgebung()
    store = Store(cfg.daten)
    anfragen = Fenster(60, cfg.anfragen_je_minute)
    fehlversuche = Fenster(3600, cfg.fehlversuche_je_stunde)

    @asynccontextmanager
    async def lebenszeit(_: FastAPI) -> AsyncIterator[None]:
        yield
        store.schliessen()

    app = FastAPI(title=cfg.name, version="1", lifespan=lebenszeit, docs_url="/v1/docs", openapi_url="/v1/openapi.json")

    def client(request: Request) -> str:
        return request.client.host if request.client else "?"

    def zu_viele(fenster: Fenster, request: Request, text: str) -> HTTPException:
        """429 mit Retry-After: nennt, wie lange die Sperre noch gilt."""
        warten = max(1, fenster.wartezeit(client(request)))
        return HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, text, headers={"Retry-After": str(warten)})

    def begrenzt(request: Request) -> None:
        """Nur für die offenen Aufrufe ohne Schlüssel (Tresor anlegen, koppeln). Gekoppelte Geräte
        bremst der Server nicht: ein erster Abgleich lädt tausende Bilder hoch."""
        if not anfragen.erlaubt(client(request)):
            raise zu_viele(anfragen, request, "Zu viele Anfragen, bitte kurz warten.")

    def geraet(
        tresor: str,
        request: Request,
        authorization: Annotated[str | None, Header()] = None,
    ) -> GeraetZeile:
        if fehlversuche.gesperrt(client(request)):
            raise zu_viele(fehlversuche, request, "Zu viele Fehlversuche, später erneut versuchen.")
        token = (authorization or "").removeprefix("Bearer ").strip()
        zeile = store.geraet_zum_token(token) if token else None
        if zeile is None or zeile.tresor != tresor:
            fehlversuche.zaehle(client(request))
            raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Gerät ist nicht mit diesem Tresor gekoppelt.")
        store.geraet_gesehen(zeile.id)
        return zeile

    Angemeldet = Annotated[GeraetZeile, Depends(geraet)]

    def platz_pruefen(tresor: str, neu: int) -> None:
        if store.belegt(tresor) + neu > cfg.tresor_max_bytes:
            raise HTTPException(
                status.HTTP_507_INSUFFICIENT_STORAGE,
                f"Der Tresor ist voll ({groesse(cfg.tresor_max_bytes)}).",
            )

    @app.get("/v1/info", response_model=Info)
    def info(response: Response) -> Info:
        # Öffentlich lesbar, damit die Einrichtung die Erreichbarkeit prüfen kann, bevor sie Zugriff erbittet.
        response.headers["Access-Control-Allow-Origin"] = "*"
        return Info(
            name=cfg.name,
            grenzen=Grenzen(
                tresor_bytes=cfg.tresor_max_bytes,
                block_bytes=cfg.block_max_bytes,
                bild_bytes=cfg.bild_max_bytes,
                anfragen_je_minute=cfg.anfragen_je_minute,
                kopplung_minuten=cfg.kopplung_minuten,
            ),
        )

    @app.post("/v1/tresore", response_model=Zugang, status_code=status.HTTP_201_CREATED, dependencies=[Depends(begrenzt)])
    def tresor_anlegen(eingabe: TresorAnlegen) -> Zugang:
        tresor, geraet_id, token = store.tresor_anlegen(eingabe.kopf, eingabe.geraet.name)
        return Zugang(tresor=tresor, geraet=geraet_id, token=token, kopf=eingabe.kopf)

    @app.post("/v1/geraete", response_model=Zugang, status_code=status.HTTP_201_CREATED)
    def koppeln(eingabe: Koppeln, request: Request) -> Zugang:
        begrenzt(request)
        if fehlversuche.gesperrt(client(request)):
            raise zu_viele(fehlversuche, request, "Zu viele Fehlversuche, später erneut versuchen.")
        ergebnis = store.koppeln(eingabe.code, eingabe.geraet.name)
        if ergebnis is None:
            fehlversuche.zaehle(client(request))
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Code unbekannt oder abgelaufen.")
        tresor, geraet_id, token = ergebnis
        return Zugang(tresor=tresor, geraet=geraet_id, token=token, kopf=store.kopf(tresor))

    @app.get("/v1/tresore/{tresor}/kopf", response_model=Kopf)
    def kopf_lesen(tresor: str, _: Angemeldet) -> Kopf:
        return Kopf(kopf=store.kopf(tresor))

    @app.put("/v1/tresore/{tresor}/kopf", status_code=status.HTTP_204_NO_CONTENT)
    def kopf_setzen(tresor: str, eingabe: Kopf, _: Angemeldet) -> Response:
        store.kopf_setzen(tresor, eingabe.kopf)
        return Response(status_code=status.HTTP_204_NO_CONTENT)

    @app.post("/v1/tresore/{tresor}/kopplungen", response_model=Kopplung, status_code=status.HTTP_201_CREATED)
    def kopplung_anlegen(tresor: str, _: Angemeldet) -> Kopplung:
        code, gueltig_bis = store.kopplung_anlegen(tresor, cfg.kopplung_minuten)
        return Kopplung(code=code, gueltig_bis=gueltig_bis)

    @app.get("/v1/tresore/{tresor}/geraete", response_model=GeraeteListe)
    def geraete(tresor: str, ich: Angemeldet) -> GeraeteListe:
        return GeraeteListe(
            geraete=[Geraet(id=g.id, name=g.name, angelegt=g.angelegt, zuletzt=g.zuletzt, dieses=g.id == ich.id) for g in store.geraete(tresor)]
        )

    @app.patch("/v1/tresore/{tresor}/geraete/{geraet_id}", status_code=status.HTTP_204_NO_CONTENT)
    def geraet_umbenennen(tresor: str, geraet_id: str, eingabe: GeraetEingabe, _: Angemeldet) -> Response:
        if not store.geraet_umbenennen(tresor, geraet_id, eingabe.name):
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Gerät unbekannt.")
        return Response(status_code=status.HTTP_204_NO_CONTENT)

    @app.delete("/v1/tresore/{tresor}/geraete/{geraet_id}", status_code=status.HTTP_204_NO_CONTENT)
    def geraet_entfernen(tresor: str, geraet_id: str, _: Angemeldet) -> Response:
        if not store.geraet_entfernen(tresor, geraet_id):
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Gerät unbekannt.")
        return Response(status_code=status.HTTP_204_NO_CONTENT)

    @app.get("/v1/tresore/{tresor}/aenderungen", response_model=Aenderungen)
    def aenderungen(tresor: str, _: Angemeldet, seit: int = 0) -> Aenderungen:
        bloecke, mehr = store.bloecke(tresor, max(0, seit), ANTWORT_MAX_BYTES)
        return Aenderungen(
            bloecke=[Block(marke=b.marke, geraet=b.geraet, zeit=b.zeit, inhalt=base64.b64encode(b.inhalt).decode()) for b in bloecke],
            marke=bloecke[-1].marke if bloecke else max(seit, 0),
            mehr=mehr,
        )

    @app.post("/v1/tresore/{tresor}/aenderungen", response_model=Abgelegt, status_code=status.HTTP_201_CREATED)
    async def ablegen(tresor: str, request: Request, ich: Angemeldet) -> Abgelegt:
        inhalt = await request.body()
        if not inhalt:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Leerer Block.")
        if len(inhalt) > cfg.block_max_bytes:
            raise HTTPException(status.HTTP_413_CONTENT_TOO_LARGE, "Block zu groß.")
        platz_pruefen(tresor, len(inhalt))
        return Abgelegt(marke=store.block_ablegen(tresor, ich.id, inhalt))

    @app.post("/v1/tresore/{tresor}/bilder/fehlen", response_model=BilderFehlen)
    def bilder_fehlen(tresor: str, eingabe: BilderAnfrage, _: Angemeldet) -> BilderFehlen:
        kennungen = [k for k in eingabe.kennungen if KENNUNG.match(k)]
        return BilderFehlen(fehlen=store.bilder_fehlen(tresor, kennungen))

    @app.put("/v1/tresore/{tresor}/bilder/{kennung}", status_code=status.HTTP_204_NO_CONTENT)
    async def bild_ablegen(tresor: str, kennung: str, request: Request, _: Angemeldet) -> Response:
        if not KENNUNG.match(kennung):
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Ungültige Kennung.")
        inhalt = await request.body()
        if not inhalt or len(inhalt) > cfg.bild_max_bytes:
            raise HTTPException(status.HTTP_413_CONTENT_TOO_LARGE, "Bild leer oder zu groß.")
        platz_pruefen(tresor, len(inhalt))
        store.bild_ablegen(tresor, kennung, inhalt)
        return Response(status_code=status.HTTP_204_NO_CONTENT)

    @app.get("/v1/tresore/{tresor}/bilder/{kennung}")
    def bild(tresor: str, kennung: str, _: Angemeldet) -> Response:
        inhalt = store.bild(tresor, kennung) if KENNUNG.match(kennung) else None
        if inhalt is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Bild unbekannt.")
        return Response(content=inhalt, media_type="application/octet-stream")

    @app.get("/v1/tresore/{tresor}/stand", response_model=Stand)
    def stand(tresor: str, _: Angemeldet) -> Stand:
        bloecke, bilder, anzahl_geraete = store.zaehle(tresor)
        return Stand(bytes=store.belegt(tresor), grenze=cfg.tresor_max_bytes, bloecke=bloecke, bilder=bilder, geraete=anzahl_geraete)

    @app.delete("/v1/tresore/{tresor}", status_code=status.HTTP_204_NO_CONTENT)
    def tresor_loeschen(tresor: str, _: Angemeldet) -> Response:
        store.tresor_loeschen(tresor)
        return Response(status_code=status.HTTP_204_NO_CONTENT)

    web = cfg.web
    if web is not None and (web / "index.html").is_file():
        _webseite_einhaengen(app, web)

    return app


# Die Webseite hält nach dem Beitritt den Schlüssel des Tresors. Darum lädt sie nur eigene Skripte,
# spricht nur mit diesem Server und lässt sich nicht in fremde Seiten einbetten. Argon2id läuft als
# WebAssembly ('wasm-unsafe-eval'); Svelte setzt Stile auch als Attribut ('unsafe-inline' nur für Stile).
SEITEN_KOEPFE = {
    "Content-Security-Policy": "; ".join(
        [
            "default-src 'self'",
            "script-src 'self' 'wasm-unsafe-eval'",
            "style-src 'self' 'unsafe-inline'",
            "img-src 'self' data: blob:",
            "font-src 'self'",
            "connect-src 'self'",
            "manifest-src 'self'",
            "object-src 'none'",
            "base-uri 'none'",
            "form-action 'none'",
            "frame-ancestors 'none'",
        ]
    ),
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
}


def _webseite_einhaengen(app: FastAPI, web: Path) -> None:
    """Liefert die Webseite (FavGrid im Browser) neben der Schnittstelle aus, gleiche Herkunft."""
    wurzel = web.resolve()

    def antwort(datei: Path, cache: str) -> FileResponse:
        return FileResponse(datei, headers={**SEITEN_KOEPFE, "Cache-Control": cache})

    @app.api_route("/{pfad:path}", methods=["GET", "HEAD"], include_in_schema=False)
    def seite(pfad: str) -> FileResponse:
        if pfad == "v1" or pfad.startswith("v1/"):
            raise HTTPException(status.HTTP_404_NOT_FOUND)
        datei = (wurzel / pfad).resolve()
        if pfad and datei.is_file() and wurzel in datei.parents:
            # Gebaute Dateien tragen ihre Prüfsumme im Namen und ändern sich nie.
            gebaut = datei.parent == wurzel / "assets" and "-" in datei.stem
            return antwort(datei, "public, max-age=31536000, immutable" if gebaut else "no-cache")
        # Alles andere ist die Seite selbst; immer frisch, damit eine neue Fassung sofort gilt.
        return antwort(wurzel / "index.html", "no-cache")


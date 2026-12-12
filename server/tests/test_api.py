"""Prüft das Protokoll v1 Ende zu Ende über die Schnittstelle."""

from __future__ import annotations

from collections.abc import Iterator
from dataclasses import replace
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from favgrid_sync.api import erstelle_app
from favgrid_sync.config import Config

KENNUNG = "a" * 64


@pytest.fixture
def cfg(tmp_path: Path) -> Config:
    return replace(Config.aus_umgebung(), daten=tmp_path, web=None, tresor_max_bytes=10_000, bild_max_bytes=1_000)


@pytest.fixture
def client(cfg: Config) -> Iterator[TestClient]:
    with TestClient(erstelle_app(cfg)) as c:
        yield c


def anlegen(client: TestClient, name: str = "Mac") -> dict[str, str]:
    r = client.post("/v1/tresore", json={"kopf": "KOPF", "geraet": {"name": name}})
    assert r.status_code == 201
    return dict(r.json())


def auth(zugang: dict[str, str]) -> dict[str, str]:
    return {"Authorization": f"Bearer {zugang['token']}"}


def test_info_nennt_grenzen(client: TestClient) -> None:
    info = client.get("/v1/info").json()
    assert info["protokoll"] == 1
    assert info["grenzen"]["tresor_bytes"] == 10_000


def test_ohne_schluessel_kein_zugriff(client: TestClient) -> None:
    z = anlegen(client)
    assert client.get(f"/v1/tresore/{z['tresor']}/aenderungen").status_code == 401
    fremd = anlegen(client, "Fremd")
    assert client.get(f"/v1/tresore/{z['tresor']}/aenderungen", headers=auth(fremd)).status_code == 401


def test_bloecke_mit_marke(client: TestClient) -> None:
    z = anlegen(client)
    t = z["tresor"]
    m1 = client.post(f"/v1/tresore/{t}/aenderungen", content=b"eins", headers=auth(z)).json()["marke"]
    m2 = client.post(f"/v1/tresore/{t}/aenderungen", content=b"zwei", headers=auth(z)).json()["marke"]
    assert m2 > m1
    alle = client.get(f"/v1/tresore/{t}/aenderungen", headers=auth(z)).json()
    assert [b["marke"] for b in alle["bloecke"]] == [m1, m2]
    assert alle["marke"] == m2 and alle["mehr"] is False
    neu = client.get(f"/v1/tresore/{t}/aenderungen", params={"seit": m1}, headers=auth(z)).json()
    assert [b["marke"] for b in neu["bloecke"]] == [m2]
    leer = client.get(f"/v1/tresore/{t}/aenderungen", params={"seit": m2}, headers=auth(z)).json()
    assert leer["bloecke"] == [] and leer["marke"] == m2


def test_koppeln_genau_einmal(client: TestClient) -> None:
    z = anlegen(client)
    code = client.post(f"/v1/tresore/{z['tresor']}/kopplungen", headers=auth(z)).json()["code"]
    zwei = client.post("/v1/geraete", json={"code": code.lower(), "geraet": {"name": "iPhone"}})
    assert zwei.status_code == 201
    z2 = zwei.json()
    assert z2["tresor"] == z["tresor"] and z2["kopf"] == "KOPF"
    assert client.post("/v1/geraete", json={"code": code, "geraet": {"name": "Noch eins"}}).status_code == 404
    liste = client.get(f"/v1/tresore/{z['tresor']}/geraete", headers=auth(z2)).json()["geraete"]
    assert {g["name"] for g in liste} == {"Mac", "iPhone"}
    assert [g["name"] for g in liste if g["dieses"]] == ["iPhone"]


def test_entferntes_geraet_verliert_zugang(client: TestClient) -> None:
    z = anlegen(client)
    code = client.post(f"/v1/tresore/{z['tresor']}/kopplungen", headers=auth(z)).json()["code"]
    z2 = client.post("/v1/geraete", json={"code": code, "geraet": {"name": "Alt"}}).json()
    assert client.delete(f"/v1/tresore/{z['tresor']}/geraete/{z2['geraet']}", headers=auth(z)).status_code == 204
    assert client.get(f"/v1/tresore/{z['tresor']}/kopf", headers=auth(z2)).status_code == 401


def test_bilder_fehlen_ablegen_holen(client: TestClient) -> None:
    z = anlegen(client)
    t = z["tresor"]
    assert client.post(f"/v1/tresore/{t}/bilder/fehlen", json={"kennungen": [KENNUNG]}, headers=auth(z)).json()["fehlen"] == [KENNUNG]
    assert client.put(f"/v1/tresore/{t}/bilder/{KENNUNG}", content=b"bild", headers=auth(z)).status_code == 204
    assert client.post(f"/v1/tresore/{t}/bilder/fehlen", json={"kennungen": [KENNUNG]}, headers=auth(z)).json()["fehlen"] == []
    assert client.get(f"/v1/tresore/{t}/bilder/{KENNUNG}", headers=auth(z)).content == b"bild"
    assert client.put(f"/v1/tresore/{t}/bilder/NICHT-GUELTIG", content=b"x", headers=auth(z)).status_code == 400


def test_grenzen_greifen(client: TestClient) -> None:
    z = anlegen(client)
    t = z["tresor"]
    assert client.put(f"/v1/tresore/{t}/bilder/{KENNUNG}", content=b"x" * 2_000, headers=auth(z)).status_code == 413
    for _ in range(9):
        assert client.post(f"/v1/tresore/{t}/aenderungen", content=b"x" * 1_000, headers=auth(z)).status_code == 201
    voll = client.post(f"/v1/tresore/{t}/aenderungen", content=b"x" * 1_500, headers=auth(z))
    assert voll.status_code == 507
    assert "9,77 KB" in voll.json()["detail"]
    stand = client.get(f"/v1/tresore/{t}/stand", headers=auth(z)).json()
    assert stand["bytes"] == 9_000 and stand["grenze"] == 10_000


def test_kopf_aendern_und_tresor_loeschen(client: TestClient) -> None:
    z = anlegen(client)
    t = z["tresor"]
    assert client.put(f"/v1/tresore/{t}/kopf", json={"kopf": "NEU"}, headers=auth(z)).status_code == 204
    assert client.get(f"/v1/tresore/{t}/kopf", headers=auth(z)).json()["kopf"] == "NEU"
    client.post(f"/v1/tresore/{t}/aenderungen", content=b"x", headers=auth(z))
    assert client.delete(f"/v1/tresore/{t}", headers=auth(z)).status_code == 204
    assert client.get(f"/v1/tresore/{t}/kopf", headers=auth(z)).status_code == 401


def test_fehlversuche_sperren(cfg: Config) -> None:
    with TestClient(erstelle_app(replace(cfg, fehlversuche_je_stunde=3))) as c:
        for _ in range(3):
            assert c.post("/v1/geraete", json={"code": "FALSCH12", "geraet": {"name": "x"}}).status_code == 404
        assert c.post("/v1/geraete", json={"code": "FALSCH12", "geraet": {"name": "x"}}).status_code == 429


def test_webseite_mit_schutzkoepfen(cfg: Config, tmp_path: Path) -> None:
    web = tmp_path / "web"
    (web / "assets").mkdir(parents=True)
    (web / "index.html").write_text("<!doctype html><title>FavGrid</title>")
    (web / "assets" / "index-abc123.js").write_text("1")
    with TestClient(erstelle_app(replace(cfg, web=web))) as c:
        seite = c.get("/")
        assert seite.status_code == 200 and "FavGrid" in seite.text
        assert "frame-ancestors 'none'" in seite.headers["content-security-policy"]
        assert seite.headers["cache-control"] == "no-cache"
        assert c.get("/irgendwo/tief").text == seite.text
        skript = c.get("/assets/index-abc123.js")
        assert "immutable" in skript.headers["cache-control"]
        assert c.get("/v1/gibt-es-nicht").status_code == 404
        assert c.get("/v1/info").status_code == 200
        assert c.get("/../../etc/passwd").text == seite.text
        kopf = c.head("/assets/index-abc123.js")
        assert kopf.status_code == 200 and kopf.content == b""


def test_groesse_mit_drei_ziffern() -> None:
    from favgrid_sync.api import groesse

    assert groesse(512) == "512 B"
    assert groesse(1000) == "0,98 KB"
    assert groesse(447 * 1024 * 1024) == "447,0 MB"
    assert groesse(1024 * 1024 * 1024) == "1,00 GB"


def test_zu_viele_anfragen_nennen_wartezeit(cfg: Config) -> None:
    with TestClient(erstelle_app(replace(cfg, anfragen_je_minute=3))) as c:
        antworten = [c.post("/v1/tresore", json={"kopf": "k", "geraet": {"name": "A"}}) for _ in range(4)]
        assert [a.status_code for a in antworten] == [201, 201, 201, 429]
        assert 1 <= int(antworten[-1].headers["retry-after"]) <= 60


def test_gekoppelte_geraete_werden_nicht_gebremst(cfg: Config) -> None:
    """Erster Abgleich: tausende Bilder hintereinander, weit über der Grenze für offene Aufrufe."""
    with TestClient(erstelle_app(replace(cfg, anfragen_je_minute=3))) as c:
        z = c.post("/v1/tresore", json={"kopf": "k", "geraet": {"name": "A"}}).json()
        for i in range(50):
            kennung = f"{i:064x}"
            assert c.put(f"/v1/tresore/{z['tresor']}/bilder/{kennung}", content=b"x", headers=auth(z)).status_code == 204

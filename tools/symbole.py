#!/usr/bin/env python3
"""Leitet aus den Fassungen in symbole/ alle Symbolbilder von FavGrid ab (Erweiterung und Webseite).

Einzige Quelle ist der Ordner symbole/, ein Entwurf in vier Fassungen:
  symbol.svg              plastisch, Grund randlos über die ganze Fläche (Startbildschirm, PWA)
  symbol-maskierbar.svg   wie symbol.svg, Motiv schon in der sicheren Zone (purpose maskable)
  symbol-mac.svg          plastisch mit runden Ecken und Rand (Erweiterungsseite, Store, Anmeldung)
  symbol-klein.svg        flach ohne Verläufe für 32 bis 64 Pixel (Symbolleiste, Tab, Logo in der Seitenleiste)
  symbol-klein-16.svg     pixelgenau für 16 Pixel, randlos

Erzeugt
  public/assets/icons/    icon-16.png, icon-32.png (flach), icon-48.png, icon-128.png (symbol-mac)
  src/web/icons/          favicon.ico (16, 32, 48), favicon-16.png, favicon-32.png (flach),
                          icon-192.png, icon-512.png, apple-touch-icon.png (deckend),
                          icon-maskable-192.png, icon-maskable-512.png

Die Bilder liegen im Repo und werden nie zur Laufzeit erzeugt. Nach einer Änderung in symbole/ neu erzeugen:
  python3 tools/symbole.py
Braucht cairosvg und Pillow, nur auf dem Rechner, der die Bilder erzeugt.
"""

from __future__ import annotations

import io
from pathlib import Path

import cairosvg
from PIL import Image

WURZEL = Path(__file__).resolve().parent.parent
QUELLE = WURZEL / "symbole"
ERWEITERUNG = WURZEL / "public" / "assets" / "icons"
WEB = WURZEL / "src" / "web" / "icons"
# Grund der Webseite (background_color im Manifest): iOS füllt durchsichtige Stellen sonst schwarz
GRUNDFARBE = "#0e0f14"


def rastern(name: str, groesse: int) -> Image.Image:
    png = cairosvg.svg2png(bytestring=(QUELLE / name).read_bytes(), output_width=groesse, output_height=groesse)
    return Image.open(io.BytesIO(png)).convert("RGBA")


def deckend(bild: Image.Image) -> Image.Image:
    return Image.alpha_composite(Image.new("RGBA", bild.size, GRUNDFARBE), bild).convert("RGB")


def klein(groesse: int) -> Image.Image:
    return rastern("symbol-klein-16.svg" if groesse <= 16 else "symbol-klein.svg", groesse)


def main() -> None:
    ERWEITERUNG.mkdir(parents=True, exist_ok=True)
    WEB.mkdir(parents=True, exist_ok=True)
    for groesse in (16, 32):
        klein(groesse).save(ERWEITERUNG / f"icon-{groesse}.png", optimize=True)
        klein(groesse).save(WEB / f"favicon-{groesse}.png", optimize=True)
    for groesse in (48, 128):
        rastern("symbol-mac.svg", groesse).save(ERWEITERUNG / f"icon-{groesse}.png", optimize=True)
    ico = [klein(g) for g in (48, 32, 16)]
    ico[0].save(WEB / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)], append_images=ico[1:])
    for groesse in (192, 512):
        deckend(rastern("symbol.svg", groesse)).save(WEB / f"icon-{groesse}.png", optimize=True)
        rastern("symbol-maskierbar.svg", groesse).save(WEB / f"icon-maskable-{groesse}.png", optimize=True)
    deckend(rastern("symbol.svg", 180)).save(WEB / "apple-touch-icon.png", optimize=True)
    print(f"Symbole aus {QUELLE.name}/ erzeugt in {ERWEITERUNG.relative_to(WURZEL)} und {WEB.relative_to(WURZEL)}")


if __name__ == "__main__":
    main()

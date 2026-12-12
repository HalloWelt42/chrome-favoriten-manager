"""
Erzeugt die Symbole der Webseite aus dem Zeichen der Erweiterung (public/assets/icons/icon.svg):
violette Fläche, vier weiße Kacheln. Die Erweiterung braucht nur 16 bis 128 Pixel; Telefon und
installierte Webseite verlangen größere Bilder und eines ohne durchsichtige Ecken.

- apple-touch-icon.png (180): randlos, das iPhone rundet selbst ab
- icon-192.png, icon-512.png: mit runden Ecken wie die Erweiterung
- icon-maskable-512.png: randlos, Kacheln im sicheren Innenbereich
- favicon.ico (16, 32, 48)

Aufruf: python3 tools/web-symbole.py  (schreibt nach src/web/icons)
"""
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "src" / "web" / "icons"
FLAECHE = (127, 90, 240, 255)  # wie icon-128.png
WEISS = (255, 255, 255, 255)
UEBERSCHUSS = 4  # feiner zeichnen und verkleinern, damit die Kanten glatt werden


def symbol(groesse: int, rund: bool) -> Image.Image:
    """Zeichnet das Symbol im Raster von 128 Einheiten (Maße wie icon.svg)."""
    s = groesse * UEBERSCHUSS
    e = s / 128
    bild = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(bild)
    if rund:
        d.rounded_rectangle((0, 0, s - 1, s - 1), radius=28 * e, fill=FLAECHE)
    else:
        d.rectangle((0, 0, s - 1, s - 1), fill=FLAECHE)
    for x in (24, 72):
        for y in (24, 72):
            d.rounded_rectangle((x * e, y * e, (x + 32) * e, (y + 32) * e), radius=6 * e, outline=WEISS, width=round(5 * e))
    return bild.resize((groesse, groesse), Image.LANCZOS)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    symbol(180, rund=False).convert("RGB").save(OUT / "apple-touch-icon.png", optimize=True)
    symbol(192, rund=True).save(OUT / "icon-192.png", optimize=True)
    symbol(512, rund=True).save(OUT / "icon-512.png", optimize=True)
    symbol(512, rund=False).save(OUT / "icon-maskable-512.png", optimize=True)
    symbol(48, rund=True).save(OUT / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)])
    for datei in sorted(OUT.iterdir()):
        print(datei.relative_to(ROOT), datei.stat().st_size)


if __name__ == "__main__":
    main()

"""Start: python -m favgrid_sync (Adresse und Port über FAVGRID_HOST, FAVGRID_PORT)."""

from __future__ import annotations

import os

import uvicorn

from .api import erstelle_app


def main() -> None:
    uvicorn.run(
        erstelle_app(),
        host=os.environ.get("FAVGRID_HOST", "0.0.0.0"),
        port=int(os.environ.get("FAVGRID_PORT", "8443")),
        proxy_headers=True,
        forwarded_allow_ips="*",
    )


if __name__ == "__main__":
    main()

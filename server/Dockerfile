# FavGrid-Sync-Server: ein Container, Daten unter /daten. Optional liefert er unter / die Webseite aus (FAVGRID_WEB).
FROM python:3.13-slim
COPY --from=ghcr.io/astral-sh/uv:0.9 /uv /usr/local/bin/uv
WORKDIR /app
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_PROJECT_ENVIRONMENT=/app/.venv
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev --no-install-project
COPY favgrid_sync ./favgrid_sync
ENV PATH=/app/.venv/bin:$PATH FAVGRID_DATEN=/daten FAVGRID_PORT=8443
VOLUME /daten
EXPOSE 8443
USER 1000:1000
CMD ["python", "-m", "favgrid_sync"]

"""Run Alembic upgrades alongside create_all + schema_patches (dual-run)."""

from __future__ import annotations

import logging
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

logger = logging.getLogger(__name__)


def _api_root() -> Path:
    # …/app/persistence/postgres/alembic_runner.py → api package root (alembic.ini)
    return Path(__file__).resolve().parents[3]


def _upgrade_sync() -> None:
    from alembic import command
    from alembic.config import Config

    root = _api_root()
    ini = root / "alembic.ini"
    if not ini.is_file():
        raise FileNotFoundError(f"alembic.ini missing at {ini}")

    cfg = Config(str(ini))
    cfg.set_main_option("script_location", str(root / "alembic"))
    # Fresh event loop in this thread — FastAPI lifespan already owns the main loop.
    command.upgrade(cfg, "head")


def run_alembic_upgrade() -> None:
    """Apply pending revisions. Safe when patches already added the same columns."""
    try:
        from alembic import command  # noqa: F401
    except ImportError:
        logger.warning("Alembic not installed — skipping upgrade")
        return

    root = _api_root()
    if not (root / "alembic.ini").is_file():
        logger.warning("alembic.ini missing at %s — skipping upgrade", root / "alembic.ini")
        return

    try:
        with ThreadPoolExecutor(max_workers=1) as pool:
            pool.submit(_upgrade_sync).result()
        logger.info("Alembic upgrade to head complete")
    except Exception:  # noqa: BLE001
        logger.exception("Alembic upgrade failed — schema_patches remain the safety net")

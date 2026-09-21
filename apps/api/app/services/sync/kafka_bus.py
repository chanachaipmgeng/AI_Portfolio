"""Optional Kafka publish after CMS → Neo4j sync (off by default; ADR-003 dual-run)."""

from __future__ import annotations

import json
import logging
from typing import Any
from uuid import UUID

from app.core.settings import get_settings

logger = logging.getLogger(__name__)

_TOPIC = "ai-portfolio.project.upserted"


async def publish_project_upserted(project_id: UUID, *, slug: str | None = None) -> None:
    settings = get_settings()
    if not settings.kafka_enabled:
        return

    payload: dict[str, Any] = {
        "event": "project.upserted",
        "projectId": str(project_id),
        "slug": slug,
    }

    try:
        from aiokafka import AIOKafkaProducer
    except ImportError:
        logger.info(
            "Kafka enabled but aiokafka not installed; skipping publish",
            extra={"project_id": str(project_id)},
        )
        return

    servers = settings.kafka_bootstrap_servers.strip()
    if not servers:
        logger.warning("KAFKA_ENABLED but KAFKA_BOOTSTRAP_SERVERS empty; skipping publish")
        return

    producer = AIOKafkaProducer(bootstrap_servers=servers.split(","))
    try:
        await producer.start()
        await producer.send_and_wait(_TOPIC, json.dumps(payload).encode("utf-8"))
        logger.info(
            "Kafka project.upserted published",
            extra={"project_id": str(project_id), "topic": _TOPIC},
        )
    except Exception:
        logger.warning(
            "Kafka publish failed (non-fatal)",
            extra={"project_id": str(project_id)},
            exc_info=True,
        )
    finally:
        try:
            await producer.stop()
        except Exception:  # noqa: BLE001
            pass

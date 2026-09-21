"""Optional Kafka publish + audit consumer after CMS → Neo4j sync (off by default; ADR-003)."""

from __future__ import annotations

import asyncio
import json
import logging
from typing import Any
from uuid import UUID

from app.core.settings import get_settings

logger = logging.getLogger(__name__)

TOPIC_UPSERTED = "ai-portfolio.project.upserted"
TOPIC_DELETED = "ai-portfolio.project.deleted"
_AUDIT_KEY = "kafka:audit:project"
_AUDIT_MAX = 200

_producer: Any = None
_producer_lock = asyncio.Lock()
_consumer_task: asyncio.Task[None] | None = None
_consumer_stop = asyncio.Event()


def _servers() -> list[str]:
    return [s.strip() for s in get_settings().kafka_bootstrap_servers.split(",") if s.strip()]


async def start_kafka() -> None:
    """Warm the long-lived producer and start the audit consumer when enabled."""
    settings = get_settings()
    if not settings.kafka_enabled:
        return
    await _ensure_producer()
    await start_audit_consumer()


async def stop_kafka() -> None:
    global _producer, _consumer_task
    _consumer_stop.set()
    task = _consumer_task
    _consumer_task = None
    if task is not None:
        try:
            await asyncio.wait_for(task, timeout=5.0)
        except (asyncio.TimeoutError, Exception):  # noqa: BLE001
            task.cancel()
    async with _producer_lock:
        prod = _producer
        _producer = None
        if prod is not None:
            try:
                await prod.stop()
            except Exception:  # noqa: BLE001
                logger.debug("Kafka producer stop failed", exc_info=True)


async def _ensure_producer() -> Any | None:
    global _producer
    settings = get_settings()
    if not settings.kafka_enabled:
        return None
    servers = _servers()
    if not servers:
        logger.warning("KAFKA_ENABLED but KAFKA_BOOTSTRAP_SERVERS empty")
        return None

    async with _producer_lock:
        if _producer is not None:
            return _producer
        try:
            from aiokafka import AIOKafkaProducer
        except ImportError:
            logger.info("Kafka enabled but aiokafka not installed")
            return None
        producer = AIOKafkaProducer(bootstrap_servers=servers)
        try:
            await producer.start()
        except Exception:
            logger.warning("Kafka producer start failed", exc_info=True)
            return None
        _producer = producer
        logger.info("Kafka producer started", extra={"servers": ",".join(servers)})
        return _producer


async def _publish(topic: str, payload: dict[str, Any]) -> None:
    producer = await _ensure_producer()
    if producer is None:
        return
    try:
        await producer.send_and_wait(topic, json.dumps(payload).encode("utf-8"))
        logger.info("Kafka published", extra={"topic": topic, **{k: payload.get(k) for k in ("projectId", "event")}})
    except Exception:
        logger.warning("Kafka publish failed (non-fatal)", extra={"topic": topic}, exc_info=True)


async def publish_project_upserted(project_id: UUID, *, slug: str | None = None) -> None:
    if not get_settings().kafka_enabled:
        return
    await _publish(
        TOPIC_UPSERTED,
        {"event": "project.upserted", "projectId": str(project_id), "slug": slug},
    )


async def publish_project_deleted(project_id: UUID) -> None:
    if not get_settings().kafka_enabled:
        return
    await _publish(
        TOPIC_DELETED,
        {"event": "project.deleted", "projectId": str(project_id)},
    )


async def _append_audit(raw: bytes) -> None:
    try:
        from app.core.redis_client import get_redis

        redis = get_redis()
        await redis.lpush(_AUDIT_KEY, raw.decode("utf-8", errors="replace"))
        await redis.ltrim(_AUDIT_KEY, 0, _AUDIT_MAX - 1)
    except Exception:
        logger.debug("Kafka audit Redis write failed", exc_info=True)


async def start_audit_consumer() -> None:
    """Long-lived consumer: mirror upsert/delete events into Redis for ops replay."""
    global _consumer_task
    settings = get_settings()
    if not settings.kafka_enabled or _consumer_task is not None:
        return
    servers = _servers()
    if not servers:
        return
    try:
        from aiokafka import AIOKafkaConsumer
    except ImportError:
        return

    _consumer_stop.clear()

    async def _run() -> None:
        consumer = AIOKafkaConsumer(
            TOPIC_UPSERTED,
            TOPIC_DELETED,
            bootstrap_servers=servers,
            group_id="ai-portfolio-api-audit",
            enable_auto_commit=True,
            auto_offset_reset="latest",
        )
        try:
            await consumer.start()
            logger.info("Kafka audit consumer started")
            while not _consumer_stop.is_set():
                try:
                    batch = await asyncio.wait_for(consumer.getmany(timeout_ms=1000), timeout=2.0)
                except asyncio.TimeoutError:
                    continue
                except Exception:
                    if _consumer_stop.is_set():
                        break
                    logger.warning("Kafka consumer poll failed", exc_info=True)
                    await asyncio.sleep(2.0)
                    continue
                for _tp, messages in batch.items():
                    for msg in messages:
                        if msg.value:
                            await _append_audit(msg.value)
        except Exception:
            logger.warning("Kafka audit consumer stopped with error", exc_info=True)
        finally:
            try:
                await consumer.stop()
            except Exception:  # noqa: BLE001
                pass

    _consumer_task = asyncio.create_task(_run(), name="kafka-audit-consumer")


async def recent_audit_events(*, limit: int = 20) -> list[dict[str, Any]]:
    """Read recent mirrored events (for Admin/ops; empty when Kafka off)."""
    try:
        from app.core.redis_client import get_redis

        raw_list = await get_redis().lrange(_AUDIT_KEY, 0, max(0, limit - 1))
    except Exception:
        return []
    out: list[dict[str, Any]] = []
    for raw in raw_list or []:
        try:
            text = raw.decode("utf-8") if isinstance(raw, (bytes, bytearray)) else str(raw)
            out.append(json.loads(text))
        except Exception:  # noqa: BLE001
            continue
    return out

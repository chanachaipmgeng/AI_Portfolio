"""Prometheus metrics for chat, STT, TTS, and Neo4j sync."""

from __future__ import annotations

from prometheus_client import Counter, Histogram, generate_latest, CONTENT_TYPE_LATEST

CHAT_ASKS = Counter(
    "ai_portfolio_chat_asks_total",
    "GraphRAG Ask requests",
    ["cached", "locale"],
)
CHAT_PHASE_SECONDS = Histogram(
    "ai_portfolio_chat_phase_seconds",
    "Chat pipeline phase latency",
    ["phase"],
    buckets=(0.05, 0.1, 0.25, 0.5, 1.0, 2.5, 5.0, 10.0, 30.0),
)
STT_REQUESTS = Counter(
    "ai_portfolio_stt_total",
    "Speech-to-text requests",
    ["provider", "status"],
)
TTS_REQUESTS = Counter(
    "ai_portfolio_tts_total",
    "Text-to-speech requests",
    ["provider", "status"],
)
RATE_LIMIT_HITS = Counter(
    "ai_portfolio_rate_limit_hits_total",
    "Rate-limit rejections",
    ["bucket"],
)
NEO4J_SYNC = Counter(
    "ai_portfolio_neo4j_sync_total",
    "Neo4j project sync outcomes",
    ["status"],
)


def metrics_payload() -> tuple[bytes, str]:
    return generate_latest(), CONTENT_TYPE_LATEST


def observe_chat_phase(phase: str, seconds: float) -> None:
    CHAT_PHASE_SECONDS.labels(phase=phase).observe(max(0.0, seconds))


def inc_chat_ask(*, cached: bool, locale: str) -> None:
    CHAT_ASKS.labels(cached=str(cached).lower(), locale=locale or "en").inc()


def inc_stt(*, provider: str, status: str) -> None:
    STT_REQUESTS.labels(provider=provider, status=status).inc()


def inc_tts(*, provider: str, status: str) -> None:
    TTS_REQUESTS.labels(provider=provider, status=status).inc()


def inc_rate_limit(bucket: str) -> None:
    RATE_LIMIT_HITS.labels(bucket=bucket).inc()


def inc_neo4j_sync(status: str) -> None:
    NEO4J_SYNC.labels(status=status).inc()

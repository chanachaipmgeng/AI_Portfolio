# Prometheus + Redis chat threads

**Status:** Shipped (Epic 1 foundations)  
**Updated:** 2026-09-22

## Shipped

- `prometheus_client` counters/histograms in `apps/api/app/core/metrics.py`
- `GET /metrics` (API root) and `GET /api/v1/metrics`
- Compose profile `observability` → Prometheus scrapes `api:8000/metrics`
- Nginx `location = /metrics` proxy
- Redis threads: `POST/GET/PUT /api/v1/chat/threads` + append; 24h TTL
- Web `ChatSessionService` hydrates/persists anonymous thread via `localStorage` key `ai_portfolio_thread_id`

## Open / follow-ups

- Grafana dashboards
- Auth-bound threads (optional)

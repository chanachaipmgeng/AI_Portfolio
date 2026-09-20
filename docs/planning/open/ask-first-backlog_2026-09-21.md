# Ask-first backlog

**Status:** Open  
**Created:** 2026-09-21  
**Source:** leftovers after Sprint 0–6 close-out ([improvement-plan_2026-09-20.md](../done/improvement-plan_2026-09-20.md))

งานด้านล่าง **ยังไม่ทำ** และต้องถามผู้ใช้ก่อนลงมือ — ไม่ใช่ sprint ที่เปิดอยู่

| Item | Why deferred | Notes |
|---|---|---|
| Prometheus `/metrics` | Sprint 5 ask-first | Observability beyond SSE timings / logs |
| Redis server-side chat threads | Sprint 5 ask-first | Persistence beyond client `ChatSessionService` |
| Hands → chat Speak orb | Phase D scope lock | Hands stay vision-local preview orb |
| Hands → `/graph` ECharts | Phase D scope lock | No gesture control of the knowledge graph |
| MediaPipe GestureRecognizer canned labels | Phase D scope lock | HandLandmarker + heuristics only |
| MediaPipe Hands worker / multi-hand | Phase D scope lock | Main-thread, `numHands: 1` |
| Streaming TTS / ElevenLabs | Sprint 6 decision | Gemini full-clip + sentence chunking |
| pgvector / Kafka / Genkit-as-RAG / Alembic / bilingual CMS | ADR intentional skips | See architecture ADRs |

เมื่อผู้ใช้สั่งทำรายการใด ให้สร้างแผนย่อยใหม่ใน `open/` (เช่น `prometheus-metrics_YYYY-MM-DD.md`) แล้วอัปเดตแถวนี้เป็นลิงก์ไปแผนนั้น — อย่าขยายไฟล์นี้ให้เป็นสเปกยาว

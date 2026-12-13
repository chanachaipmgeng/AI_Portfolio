"""Case studies for the shared ai-core-service ecosystem (ai-core, myTask, multi-agent).

SentinelVision already exists as the CMS-authored `sentinelvision-attendance` case study, so it
is not seeded here (the seed would overwrite CMS edits).

Kept apart from ``projects.py`` so the ecosystem wave stays reviewable; merged into
``PROJECT_SPECS`` at import time. Narratives come from each repo's public README / AGENTS.md /
system docs. Client names, hostnames, IPs, keys, and internal tool names stay out.
"""

from __future__ import annotations

from typing import Any

from app.domain.enums import ArtifactKind

ECOSYSTEM_PROJECT_SPECS: list[dict[str, Any]] = [
    {
        "slug": "ai-core-service-platform",
        "title": "ai-core-service — Shared AI Platform",
        "summary": "One shared AI backend for four product repos: LLM, speech, embeddings, face, YOLO "
            "vision, and a model registry behind a management BFF that scopes, meters, and audits "
            "every call with per-project keys.",
        "problem_context": "Situation: The portfolio, a face-identity platform, a CCTV analytics SaaS, and an "
            "internal scorecard each called Gemini, Whisper, InsightFace, and YOLO on their own. Keys, "
            "quotas, model versions, and GPU use were spread across repos, and no one could see cost "
            "or failures per product.",
        "role_scope": "Task: System architect and sole developer — defined the process boundaries and the "
            "OpenAPI contract, built the six FastAPI/Vite processes, the security baseline, the ops "
            "store, onboarding scripts, and the opt-in cutover in each consumer product.",
        "quantified_results": [
            {"label": "Processes", "value": "6", "unit": "gateway · face · vision · registry · console · BFF"},
            {"label": "Consumer products", "value": "4", "unit": "opt-in via AI_CORE_* flags"},
            {"label": "OpenAPI paths", "value": "64", "unit": "contract v0.15.0 with per-app contract tests"},
            {"label": "Architecture decisions", "value": "21", "unit": "ADRs"},
        ],
        "methodology": "Action: Split the core into processes by hardware need: a CPU gateway for Gemini "
            "LLM streaming, STT, TTS, and text embeddings; a face process (detect, embed, quality, "
            "liveness, compare); a vision process that alone owns YOLO; and a registry for models, "
            "train jobs, activate/deploy, and rollback. A management BFF is the only door: it maps an "
            "X-API-Key or Bearer token to a project, enforces scopes, rate limits, token quotas, and a "
            "per-project circuit breaker, then reverse-proxies /v1/core/*. The BFF also runs async jobs "
            "with retry and dead letter (memory or Redis queue), OCR, a per-project RAG index (JSON or "
            "pgvector), guardrail evals that can block a model promote, usage, and audit. Keys are stored "
            "as sha256 hashes in a PostgreSQL ops store. APP_ENV=production refuses to start on default "
            "keys, wildcard CORS, or upstreams reachable without the BFF. Products join an external "
            "Docker network (ai-core-net); PowerShell scripts issue scoped keys and write each repo's "
            "untracked .env.ai-core, and an E2E script checks every product end to end. GPU overlays "
            "(CUDA face, vision, train) and a Helm chart stay optional; CI runs mock engines only.",
        "lessons_learned": "Result: Each product keeps its own prompts, data, and local fallback, and moves "
            "one capability at a time by setting a URL and a key. Putting metering in one BFF instead "
            "of every product made quotas and audit possible without touching product code twice. "
            "This site's chat, voice, and embeddings run through it when AI_CORE_API_KEY is set.",
        "business_impact": "One governed AI backend for every product: shared models and GPUs, per-project "
            "keys, quotas, and audit, and a cutover that each product turns on with two settings.",
        "skill_slugs": [
            "ai-core",
            "fastapi",
            "gemini",
            "insightface",
            "yolov8",
            "pgvector",
            "postgresql",
            "redis",
            "openapi",
            "docker",
            "kubernetes",
            "prometheus-grafana",
            "solution-architecture",
        ],
        "cover_image_url": "/assets/architecture-ai-core.svg",
        "featured": True,
        "featured_rank": 1,
        "category": "AI Platform",
        "client": "Shared platform (multi-product)",
        "period": "2026 – Present",
        "gallery": [
            {
                "url": "/assets/architecture-ai-core.svg",
                "altText": "Four product backends call the management BFF, which proxies to the gateway, face, vision, and registry processes.",
                "caption": "Process topology",
            },
            {
                "url": "/assets/architecture-ecosystem.svg",
                "altText": "AI Portfolio, SentinelVision, IVAP, and myTask share ai-core-service over one Docker network, each with its own scopes.",
                "caption": "Product ecosystem and scopes",
            },
        ],
        "artifacts": [
            {
                "title": "ai-core-service process topology",
                "kind": ArtifactKind.DIAGRAM.value,
                "url": "/assets/architecture-ai-core.svg",
                "alt_text": (
                    "Diagram of AI Portfolio, SentinelVision, IVAP, and myTask calling the management BFF "
                    "on port 8093, which proxies to gateway 8088, face 8089, vision 8090, and registry 8091, "
                    "backed by PostgreSQL, Redis, and object storage."
                ),
                "caption": "Public architecture only — keys, hostnames, and model weights stay private.",
            },
            {
                "title": "Product ecosystem on ai-core-service",
                "kind": ArtifactKind.DIAGRAM.value,
                "url": "/assets/architecture-ecosystem.svg",
                "alt_text": (
                    "Ecosystem map: AI Portfolio uses gateway and rag scopes; SentinelVision uses gateway, "
                    "face, vision, and OCR; IVAP uses gateway, face, vision, registry, stream, and guardrails; "
                    "myTask uses gateway and OCR."
                ),
                "caption": "Which product uses which ai-core capability.",
            },
        ],
    },
    {
        "slug": "manday-scorecard",
        "title": "Man-day Scorecard — Delivery Analytics",
        "summary": "Scores closed tickets in man-days with separate Implement and R&D indexes — Angular 22 "
            "and Syncfusion on a NestJS API and PostgreSQL, synced from the project tracker, Git "
            "merge requests, and the HR leave calendar.",
        "problem_context": "Situation: Leads judged developer output from ticket counts that ignored size, "
            "rework, review, and leave. Implementation and R&D work were mixed in one number, and "
            "scores changed silently when rules changed.",
        "role_scope": "Task: Designer and full-stack developer — owned the scoring domain, tracker and Git "
            "sync, the eight-hub Angular UI with five roles, Teams alerts, the AI coach, and the "
            "Docker stack.",
        "quantified_results": [
            {"label": "UI hubs", "value": "8", "unit": "with 5 roles"},
            {"label": "Ticket sync", "value": "15 min", "unit": "cron + Git webhooks"},
            {"label": "Syncfusion wrappers", "value": "24", "unit": "shared app-sf-* components"},
            {"label": "Alert retry ladder", "value": "1/5/15/60/360", "unit": "minutes"},
        ],
        "methodology": "Action: Scoring rules live in a pure TypeScript shared/domain package that both the "
            "Angular app and the NestJS API import, so the board and the report never disagree. A cron "
            "job syncs tickets every 15 minutes, and branch, merge-request, review, and CI events come "
            "from Git. Every score stores its formula and rubric version; rubric edits, approvals, and "
            "score locks go to a hash-chained audit log. Write-back to the tracker stays off by "
            "default. Sign-in uses Microsoft Entra ID OIDC. Alerts and daily briefings go to Microsoft "
            "Teams through an outbox that retries on a fixed ladder. The AI coach and copilot call "
            "ai-core-service when its key is set and fall back to rule-based Thai summaries without "
            "one. The web uses Angular 22 signals and OnPush with 24 Syncfusion wrappers and a "
            "dark/light theme.",
        "lessons_learned": "Result: Leads, QA, and HR read one versioned number per person, split by "
            "Implement and R&D. Keeping the formula in a framework-free package made the rules "
            "testable with locked reference scores. Internal tracker names, hosts, and people data "
            "stay private.",
        "business_impact": "Fair, versioned delivery scores per person and team, split by Implement and R&D, "
            "fed straight from the tracker and Git instead of manual timesheets.",
        "skill_slugs": [
            "angular",
            "typescript",
            "angular-signals",
            "syncfusion",
            "tailwind",
            "nestjs",
            "postgresql",
            "azure-ad",
            "gitlab-ci",
            "docker",
            "playwright",
            "ai-core",
            "gemini",
            "solution-architecture",
        ],
        "cover_image_url": "/assets/architecture-mytask.svg",
        "featured": False,
        "featured_rank": None,
        "category": "Delivery Analytics",
        "client": "Internal engineering team",
        "period": "2026",
        "gallery": [
            {
                "url": "/assets/architecture-mytask.svg",
                "altText": "Tracker, Git, and HR calendar feed a NestJS API and a shared scoring domain used by the Angular web app.",
                "caption": "Scoring and sync topology",
            },
        ],
        "artifacts": [
            {
                "title": "Man-day Scorecard topology",
                "kind": ArtifactKind.DIAGRAM.value,
                "url": "/assets/architecture-mytask.svg",
                "alt_text": (
                    "Diagram of OpenProject, GitLab, and an HR calendar syncing into a NestJS API; a shared "
                    "TypeScript scoring domain; an Angular 22 web app; PostgreSQL; and a Teams outbox."
                ),
                "caption": "Public architecture only — internal hosts, tokens, and people data stay private.",
            },
        ],
    },
    {
        "slug": "enterprise-multi-agent-workspace",
        "title": "Enterprise Multi-Agent Workspace",
        "summary": "Multi-agent software delivery on Hermes Agent: people dispatch work from Telegram or "
            "an operator console, Git webhooks feed a FastAPI gateway, and role agents run in Docker "
            "sandboxes with human approval for every risky action.",
        "problem_context": "Situation: Routine fixes, pipeline failures, and incident triage queued up for "
            "the same few engineers. Letting an AI agent push code was not acceptable without "
            "sandboxing, least privilege, audit, and a person approving anything that ships.",
        "role_scope": "Task: Platform architect and developer — designed the phased plan and decisions, "
            "built the webhook gateway, router and role adapters, task store, operator console, "
            "observability, secrets handling, and the offline / local-LLM variants.",
        "quantified_results": [
            {"label": "Agent profiles", "value": "6", "unit": "coordinator plus 5 roles"},
            {"label": "Delivery phases", "value": "0–3", "unit": "closed with exit criteria"},
            {"label": "Webhook dedupe window", "value": "24 h", "unit": "per delivery id"},
            {"label": "Auto-push to main", "value": "0", "unit": "approver ≠ developer"},
        ],
        "methodology": "Action: GitLab and GitHub webhooks arrive through a tunnel at a FastAPI gateway that "
            "verifies tokens or HMAC signatures, dedupes deliveries, checks the project allowlist and "
            "RBAC, and only queues issues labelled agent-ready. Tasks go to Redis Streams; a router "
            "fans out to one adapter per role, each driving a Hermes agent profile in a Docker sandbox "
            "with a token budget and self-heal limit. Handoffs, approvals, and audit events land in "
            "PostgreSQL, and artifacts in MinIO. A policy file blocks pushes to main and requires a "
            "different approver than the developer. The operator console (Vite SPA) dispatches tasks "
            "and approves actions over the internal API with session auth. Prometheus, Loki, and "
            "Grafana dashboards alert to Telegram; gitleaks and redaction keep secrets out of logs. "
            "Sensitive repos route to Ollama, and an air-gap pack runs all six agents on local models.",
        "lessons_learned": "Result: Agents take the repetitive work while people keep the decisions. "
            "Building the gateway in-house on FastAPI, Redis Streams, and PostgreSQL kept every "
            "action auditable, and growing in phases with written exit criteria kept scope honest.",
        "business_impact": "AI agents that fix, review, and triage code inside sandboxes, with every risky "
            "step approved by a person and every action audited.",
        "skill_slugs": [
            "multi-agent",
            "ollama",
            "fastapi",
            "redis",
            "postgresql",
            "docker",
            "prometheus-grafana",
            "gitlab-ci",
            "gitleaks",
            "jwt-rbac",
            "solution-architecture",
        ],
        "cover_image_url": "/assets/architecture-multi-agent.svg",
        "featured": False,
        "featured_rank": None,
        "category": "Applied AI & Automation",
        "client": "Independent R&D",
        "period": "2026",
        "gallery": [
            {
                "url": "/assets/architecture-multi-agent.svg",
                "altText": "Telegram, the operator console, and Git webhooks feed a gateway, Redis Streams, role adapters, and sandboxed agents.",
                "caption": "Agent workspace topology",
            },
        ],
        "artifacts": [
            {
                "title": "Multi-agent workspace topology",
                "kind": ArtifactKind.DIAGRAM.value,
                "url": "/assets/architecture-multi-agent.svg",
                "alt_text": (
                    "Diagram of Telegram, an operator console, and GitLab or GitHub webhooks entering a "
                    "FastAPI webhook gateway, Redis Streams routing to role adapters and Hermes agents in "
                    "Docker sandboxes, with PostgreSQL, MinIO, audit, and human approvals."
                ),
                "caption": "Public architecture only — tokens, domains, and repo names stay private.",
            },
        ],
    },
]

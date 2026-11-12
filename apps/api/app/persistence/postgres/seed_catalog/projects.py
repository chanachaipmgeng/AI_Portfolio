"""Project kwargs dicts for ``_ensure_project`` (``skills`` passed at seed time)."""

from __future__ import annotations

from typing import Any

from app.domain.enums import ArtifactKind
from app.persistence.postgres.seed_catalog.projects_ecosystem import ECOSYSTEM_PROJECT_SPECS

PROJECT_SPECS: list[dict[str, Any]] = [
    {
        "slug": "enterprise-hr-dashboard",
        "title": "Enterprise HR & Dashboard Platform (myHRPLUS)",
        "summary": "At myHR Corporation Limited — led Angular architecture and upgrades for an enterprise "
            "HR platform with Azure AD SSO, RBAC, row-level filtering, and high-density Syncfusion dashboards.",
        "problem_context": "Situation: myHR Thailand needed a modern Angular foundation for HR modules while preserving "
            "enterprise identity, authorization, and reporting for large employee datasets.",
        "role_scope": "Task: Front-End Developer Manager / R&D Lead — owned structure for Angular upgrades "
            "(through modern Signals-ready patterns), SSO integration, UX/UI and database design, "
            "and dashboard UX for complex grids.",
        "quantified_results": [
            {"label": "Angular upgrade path", "value": "14→22", "unit": "enterprise SPA"},
            {"label": "Identity stack", "value": "Azure AD", "unit": "SSO + RBAC + row filters"},
            {"label": "myHR delivery span", "value": "6+", "unit": "years on platform"},
        ],
        "methodology": "Action: Led migration and architecture design on Angular with Syncfusion UI "
            "(Grids, Charts, OrgChart) and Bold Reports. Integrated Azure AD SSO, Role-Based Access "
            "Control, and row-level filtering. Automated delivery with Jenkins/GitLab CI patterns used "
            "across the myHR engineering team.",
        "lessons_learned": "Result: The platform handles high-volume HR data with organization-grade security and "
            "dashboards that remain usable under dense operational reporting. Confidential source "
            "stays internal — the architecture narrative and diagrams carry the story.",
        "business_impact": "Core HR platform for large enterprises — Angular architecture scaled for tens of "
            "thousands of employees, with SSO/RBAC-grade security and high-density operational dashboards.",
        "skill_slugs": [
            "angular",
            "typescript",
            "syncfusion",
            "spring-boot",
            "java-enterprise",
            "jboss",
            "oracle-db",
            "azure-ad",
            "rls",
            "docker",
            "solution-architecture",
            "technical-mentorship",
        ],
        "cover_image_url": "/assets/architecture-hr.svg",
        "preview_video_url": "/assets/previews/feature-loop.webm",
        "featured": True,
        "featured_rank": 4,
        "category": "Enterprise Platform",
        "client": "myHR Corporation Limited",
        "period": "2018 – Present",
        "gallery": [
            {
                "url": "/assets/architecture-hr.svg",
                "altText": "HR platform topology linking the Angular SPA, Azure AD SSO, API services, and reporting databases.",
                "caption": "Platform topology",
            },
            {
                "url": "/assets/architecture-overview.svg",
                "altText": "Reverse proxy fronting the SPA and API with PostgreSQL, graph, and cache tiers.",
                "caption": "Delivery topology shared across myHR services",
            },
        ],
        "artifacts": [
            {
                "title": "High-level HR platform topology",
                "kind": ArtifactKind.DIAGRAM.value,
                "url": "/assets/architecture-hr.svg",
                "alt_text": (
                    "Architecture sketch relating Angular SPA, Azure AD SSO, API services, "
                    "and reporting databases for an enterprise HR platform."
                ),
                "caption": "Public diagram only — proprietary HR source remains confidential.",
            }
        ],
    },
    {
        "slug": "myhrplus-v4-migration",
        "title": "myHRPLUS v4 App Migration",
        "summary": "Led the myHRPLUS v4 modernization and trained the programmer team to migrate it: "
            "Angular 14 to 22 on the ESS SPA, Spring Boot API PLUS, and a rethemed JBoss backoffice "
            "behind one domain, with GitLab merge-request gates.",
        "problem_context": "Situation: myHR needed a modern employee portal without rewriting back-office "
            "business logic. Programmers had to change three repositories under one domain and know "
            "which merge updates which runtime.",
        "role_scope": "Task: Front-End Developer Manager (R&D) — owned the migration standards and "
            "trained the programmer team on Angular 22, the Spring API, the JBoss backoffice, and "
            "the merge-request workflow.",
        "quantified_results": [
            {"label": "Angular upgrade", "value": "14→22", "unit": "standalone zoneless SPA"},
            {"label": "Repositories", "value": "3", "unit": "ESS, API PLUS, Backoffice"},
            {"label": "Route conversion", "value": "26→13", "unit": "NgModules to route files"},
            {"label": "Screen catalog", "value": "~160", "unit": "pages in the page suite"},
        ],
        "methodology": "Action: Rebuilt the ESS front end on Angular 22 with standalone components, "
            "signals, zoneless change detection, OnPush, the esbuild application builder, "
            "ngx-translate, ng-bootstrap, and Syncfusion. Kept API PLUS on Spring Boot 2.7 "
            "(JDK 17, Maven, Spring Security with JWT). Left Backoffice JSP in place and rethemed "
            "it with shared design tokens and Tailwind. Taught the team GitLab CI on three pipelines: "
            "Vitest and Playwright gates, gitleaks, Kaniko image builds, and a JBoss restart rule "
            "that hot-deploys static files and fully restarts only when the deployment descriptor changes.",
        "lessons_learned": "Result: The team can open a merge request against the right repository "
            "and predict which runtime updates. Merging the SPA does not deploy the API or the "
            "backoffice. Confidential hostnames, deploy paths, and secrets stay off this page.",
        "business_impact": "One employee domain after the v4 migration, with the Angular portal, "
            "Spring API, and JBoss backoffice updated independently under shared team standards.",
        "skill_slugs": [
            "angular",
            "typescript",
            "angular-signals",
            "zoneless",
            "esbuild",
            "syncfusion",
            "rxjs",
            "tailwind",
            "ngx-translate",
            "ng-bootstrap",
            "spring-boot",
            "java-enterprise",
            "jboss",
            "maven",
            "docker",
            "gitlab-ci",
            "kaniko",
            "playwright",
            "vitest",
            "gitleaks",
            "solution-architecture",
            "technical-mentorship",
        ],
        "cover_image_url": "/assets/architecture-myhrplus-v4.svg",
        "featured": False,
        "featured_rank": None,
        "category": "Enterprise Platform",
        "client": "myHR Corporation Limited",
        "period": "2026",
        "gallery": [
            {
                "url": "/assets/architecture-myhrplus-v4.svg",
                "altText": "One domain fronting an Angular ESS SPA, a Spring API, and a JBoss backoffice.",
                "caption": "myHRPLUS v4 runtime split",
            },
        ],
        "artifacts": [
            {
                "title": "myHRPLUS v4 runtime split",
                "kind": ArtifactKind.DIAGRAM.value,
                "url": "/assets/architecture-myhrplus-v4.svg",
                "alt_text": (
                    "Public diagram of one domain routing to an Angular 22 ESS app, "
                    "a Spring Boot API, and a JBoss backoffice."
                ),
                "caption": "Public architecture only — lab hostnames and deploy paths stay private.",
            },
        ],
    },
    {
        "slug": "ai-vision-detection-pipelines",
        "title": "Intelligent Video Analytics Platform (IVAP)",
        "summary": "Multi-tenant CCTV analytics SaaS (AI_VISION) - Angular 21 zoneless ops UI, FastAPI "
            "gateway, GPU inference/training workers (YOLOv8 + InsightFace), Redis event path, and "
            "optional Triton / MediaMTX / Kafka / ClickHouse behind feature flags.",
        "problem_context": "Situation: Security and operations teams needed real-time detection and face recognition "
            "across many camera protocols and tenants without saturating GPUs, plus RBAC, live wall/map "
            "ops, retention, and outbound alerts that stay reliable under load.",
        "role_scope": "Task: Full-stack / R&D owner for IVAP - Angular Material shell and SignalStores, FastAPI "
            "multi-tenant API + WebSocket, inference and training workers, AI Studio, Command Center "
            "(map/wall), face enrollment, PPE/object pipelines, and Prometheus/Grafana observability.",
        "quantified_results": [
            {"label": "API availability SLO", "value": "99.9%", "unit": "30-day window"},
            {"label": "API latency SLO", "value": "95%", "unit": "requests <= 500ms"},
            {"label": "Event e2e latency", "value": "p95 < 5s", "unit": "detect to persist/notify"},
            {"label": "Product surface", "value": "~50", "unit": "screens; Alembic head 044"},
        ],
        "methodology": "Action: Cameras (RTSP/RTMP/HTTP/file/browser ingest) feed pipelines with JSON ai_config, "
            "ROI polygons, schedules, and cascade smart-crop. Redis carries task queues and an events "
            "stream (XREADGROUP + fanout) into FastAPI event_consumer for partition inserts, heatmap MV "
            "refresh, and notify channels (LINE/Telegram/Discord/webhook/email). Face enrollment stores "
            "embeddings in PostgreSQL 16 + pgvector; YOLO/InsightFace run on GPU workers with shared "
            "model cache, optional NVDEC, and optional NVIDIA Triton. AI Studio covers model trials, "
            "datasets, and YOLO training workers. Frontend is Angular 21 zoneless + Signals, NgRx "
            "SignalStore, Tailwind/M3 shell, HLS.js / WebSocket JPEG / optional MediaMTX WHEP, ECharts, "
            "and ngx-translate. Docker Compose ships api, workers, PgBouncer, Redis, MediaMTX, Prom/"
            "Grafana; Kafka KRaft and ClickHouse stay feature-flagged for durable broker / OLAP. "
            "The API and workers can opt in to the shared ai-core-service (face, vision, registry, "
            "stream, and guardrail scopes) through AI_CORE_MGMT_URL, keeping local engines as fallback.",
        "lessons_learned": "Result: A production path from camera to GPU worker to events to ops dashboard, with "
            "worker start/stop ack lifecycles and separate stream vs AI FPS to protect GPUs. The "
            "detection work is reproduced on this site at /vision, where object, pose, and face "
            "recognition run entirely in the browser — no tenant media or GPU workers involved.",
        "business_impact": "Enterprise CCTV analytics platform that turns camera feeds into real-time alerts, "
            "reducing the monitoring burden on security teams while keeping multi-camera coverage accurate.",
        "skill_slugs": [
            "angular",
            "typescript",
            "angular-signals",
            "zoneless",
            "ngrx",
            "fastapi",
            "postgresql",
            
            "redis",
            "yolov8",
            "insightface",
            "face-api-js",
            "triton",
            "echarts",
            "docker",
            "edge-ai-hw",
            "ai-core",
            "solution-architecture",
        ],
        "cover_image_url": "/assets/architecture-vision.svg",
        "preview_video_url": "/assets/previews/feature-loop.webm",
        "featured": True,
        "featured_rank": 3,
        "category": "AI & Computer Vision",
        "client": "myHR Corporation Limited",
        "period": "2023 – Present",
        "gallery": [
            {
                "url": "/assets/architecture-vision.svg",
                "altText": "Angular ops UI, FastAPI gateway, PostgreSQL with pgvector, Redis queues, and GPU inference workers.",
                "caption": "IVAP platform topology",
            },
            {
                "url": "/assets/architecture-overview.svg",
                "altText": "Reverse proxy fronting the SPA and API with PostgreSQL, graph, and cache tiers.",
                "caption": "Service and edge layout",
            },
        ],
        "artifacts": [
            {
                "title": "IVAP platform topology",
                "kind": ArtifactKind.DIAGRAM.value,
                "url": "/assets/architecture-vision.svg",
                "alt_text": (
                    "Public diagram of Angular ops UI, FastAPI gateway, PostgreSQL with pgvector, "
                    "Redis queues, and GPU inference/training workers with optional Triton and MediaMTX."
                ),
                "caption": (
                    "Public architecture only - production secrets, tenant media, and customer PII stay private."
                ),
            },
            {
                "title": "On-device vision and face recognition",
                "kind": ArtifactKind.LINK.value,
                "url": "/vision",
                "alt_text": "Link to browser-side object, pose, and face recognition on this site.",
                "caption": (
                    "Object detection, pose estimation, and face enroll/match — frames never leave the browser."
                ),
            },
            {
                "title": "Face sign-in for the CMS",
                "kind": ArtifactKind.LINK.value,
                "url": "/admin/login",
                "alt_text": "Admin CMS sign-in with optional face scan.",
                "caption": (
                    "The face descriptor is computed in the browser and matched server-side; "
                    "password sign-in remains available."
                ),
            },
            {
                "title": "Six-Beat case study",
                "kind": ArtifactKind.LINK.value,
                "url": "/work/ai-vision-detection-pipelines",
                "alt_text": "Case study page for the Intelligent Video Analytics Platform.",
                "caption": "Narrative distilled from AI_VISION architecture, SLO, and full-stack docs.",
            },
        ],
    },
    {
        "slug": "graph-rag-portfolio-platform",
        "title": "AI Portfolio GraphRAG Platform",
        "summary": "Personal portfolio monorepo with hybrid GraphRAG chat, ECharts 2D knowledge graph, "
            "Admin CMS, and on-device vision — Angular 19 zoneless + FastAPI + PostgreSQL SoT, "
            "Neo4j vectors, and Redis semantic cache.",
        "problem_context": "Situation: Hiring teams and collaborators need grounded answers about skills and "
            "shipped work across many case studies; plain keyword search cannot cite multi-hop "
            "Skill→Project→Technology relationships or keep CMS edits from lagging chat answers.",
        "role_scope": "Task: Lead / System Architect — owned Angular zoneless public shell, FastAPI GraphRAG "
            "orchestration, PostgreSQL CMS as source of truth, Neo4j derived graph + vector indexes, "
            "Redis cache/rate limits, Compose/Nginx edge, and agent docs/skills for durable delivery.",
        "quantified_results": [
            {"label": "Projects in knowledge graph", "value": "14", "unit": "synced from CMS"},
            {"label": "Ask retrieval", "value": "hybrid", "unit": "ANN + sparse + multi-hop"},
            {"label": "Public answers", "value": "cited", "unit": "grounded in case studies"},
            {"label": "Dense retrieve", "value": "768-d", "unit": "Neo4j · gemini-embedding-001"},
        ],
        "methodology": "Action: Hybrid retrieve fuses Neo4j vector ANN, sparse matching, and Cypher multi-hop "
            "over (:Skill)-[:APPLIED_IN]->(:Project), WRRF-ranked before Gemini SSE. One "
            "RETRIEVAL_QUERY embed per Ask feeds semantic cache + dense retrieve. Densified "
            "contextText packs Browse meta, Six-Beat, gallery, and Skills (Grounding v2). CMS "
            "writes commit to PostgreSQL; BackgroundTasks sync Neo4j (centrality, Leiden, layout) "
            "and flush Redis cache; startup re-embeds on embeddingDim / grounding-version drift. "
            "`/graph` is ECharts 2D with Project slug → case study; `/vision` stays on-device YOLO + face-api. "
            "With AI_CORE_API_KEY set, embeddings, STT, TTS, and answer streaming route through the shared "
            "ai-core-service BFF (GraphRAG prompts and retrieval stay local), and the ai-core case study "
            "shows live process health.",
        "lessons_learned": "Result: Answers stay retrieved from published case studies with citations. Lean "
            "BackgroundTasks beat Kafka at this scale; Neo4j vectors stay behind the API (no "
            "pgvector migration); Google embed failures fail closed instead of writing 64-d into "
            "a 768-d index. Agent rules/skills keep OpenAPI, verify scripts, and intake maps aligned.",
        "business_impact": "Personal knowledge architecture combining a graph database and AI embeddings "
            "for high-precision skill and project retrieval through natural-language Ask.",
        "i18n": {
            "th": {
                "title": "แพลตฟอร์มพอร์ตโฟลิโอ GraphRAG",
                "summary": (
                    "โมโนเรโพพอร์ตโฟลิโอส่วนตัว — แชท GraphRAG แบบ hybrid, กราฟความรู้ ECharts 2D, "
                    "CMS แอดมิน และวิชัน on-device (Angular 19 zoneless + FastAPI + PostgreSQL SoT)"
                ),
                "businessImpact": (
                    "สถาปัตยกรรมความรู้ส่วนตัวที่ผสานกราฟกับ embedding เพื่อค้นหาทักษะและโปรเจกต์ "
                    "ผ่าน Ask ภาษธรรมชาติได้แม่นยำ"
                ),
                "problemContext": (
                    "ทีมจ้างงานและผู้ร่วมงานต้องการคำตอบที่อ้างอิงได้จากเคสสตัดดีหลายโปรเจกต์ "
                    "การค้นหาแบบ keyword อย่างเดียวไม่พอ"
                ),
                "roleScope": (
                    "Lead / System Architect — ดูแล Angular, FastAPI GraphRAG, PostgreSQL CMS, "
                    "Neo4j, Redis และ Compose/Nginx"
                ),
                "methodology": (
                    "Hybrid retrieve รวม vector ANN, sparse และ multi-hop บน Neo4j ก่อน Gemini SSE; "
                    "CMS เขียน PostgreSQL แล้ว sync Neo4j แบบ BackgroundTasks"
                ),
                "lessonsLearned": (
                    "คำตอบยังอ้างอิงจากเคสที่เผยแพร่; BackgroundTasks เพียงพอในระดับพอร์ตโฟลิโอ "
                    "และ Neo4j vectors ยังเป็นค่าเริ่มต้นสำหรับ dense retrieve"
                ),
            }
        },
        "skill_slugs": [
            "angular",
            "typescript",
            "angular-signals",
            "zoneless",
            "esbuild",
            "fastapi",
            "postgresql",
            "neo4j",
            "redis",
            "graphrag",
            "gemini",
            "echarts",
            "docker",
            "playwright",
            "ai-core",
            "solution-architecture",
        ],
        "cover_image_url": "/assets/architecture-overview.svg",
        "preview_video_url": "/assets/previews/feature-loop.webm",
        "featured": True,
        "featured_rank": 5,
        "category": "Applied AI & Knowledge Graph",
        "client": "Independent R&D",
        "period": "2025 – Present",
        "gallery": [],
        "artifacts": [
            {
                "title": "AI Portfolio GraphRAG topology",
                "kind": ArtifactKind.DIAGRAM.value,
                "url": "/assets/architecture-overview.svg",
                "alt_text": (
                    "Architecture diagram showing Nginx reverse proxy in front of Angular SPA and FastAPI, "
                    "with PostgreSQL as source of truth, Neo4j derived graph and vector indexes, "
                    "Redis semantic cache, and Gemini."
                ),
                "caption": "Browser never connects to Neo4j; all graph access is FastAPI-mediated.",
            },
            {
                "title": "OpenAPI contract",
                "kind": ArtifactKind.LINK.value,
                "url": "/docs",
                "alt_text": "Link to the FastAPI OpenAPI documentation for the portfolio API contract.",
                "caption": "contracts/openapi.yaml is the shared source of truth for web and api.",
            },
            {
                "title": "Case study page",
                "kind": ArtifactKind.LINK.value,
                "url": "/work/graph-rag-portfolio-platform",
                "alt_text": "Six-Beat case study for this GraphRAG portfolio platform.",
                "caption": "Narrative for the monorepo that powers this site.",
            },
        ],
    },
    {
        "slug": "testing-cicd-automation",
        "title": "Testing & CI/CD Automation Standards",
        "summary": "Team standards for automated testing and delivery — Playwright E2E, unit testing, "
            "Dockerized edges, and CI pipelines that gate regressions.",
        "problem_context": "Situation: Feature velocity without shared quality gates produced fragile releases "
            "and inconsistent local vs CI environments.",
        "role_scope": "Task: Raise the engineering bar — introduce E2E/unit patterns, containerized delivery, "
            "and pipeline conventions the team can reuse across Angular and API services.",
        "quantified_results": [
            {"label": "Playwright suites", "value": "5+", "unit": "browser specs"},
            {"label": "API smoke scripts", "value": "8+", "unit": "verify_*.py"},
            {"label": "CI gate", "value": "every push", "unit": "Actions + Compose"},
        ],
        "methodology": "Action: Established Playwright E2E flows, Vitest unit-test practices, Docker packaging, "
            "and CI/CD — Jenkins with automated pipeline cloning at myHR; GitHub Actions on this "
            "portfolio. Documented Nginx/IIS edge concerns so environments stay reproducible.",
        "lessons_learned": "Result: Quality becomes a shared contract. Mentorship includes CI/CD training and "
            "standard Git workflows, and the same gates run on the public repository behind this site.",
        "business_impact": "Team testing and CI/CD standards that catch regression bugs before production, "
            "cutting breaking releases and reclaiming sprint time spent on manual checks.",
        "skill_slugs": [
            "playwright",
            "docker",
            "angular",
            "fastapi",
            "gitlab-ci",
            "technical-mentorship",
            "solution-architecture",
        ],
        "cover_image_url": "/assets/architecture-cicd.svg",
        "preview_video_url": "/assets/previews/feature-loop.webm",
        "featured": False,
        "featured_rank": None,
        "category": "Platform Engineering",
        "client": "myHR Corporation Limited",
        "period": "2019 – Present",
        "gallery": [
            {
                "url": "/assets/architecture-cicd.svg",
                "altText": "Git push flowing through unit and browser gates into containerized Nginx or IIS deployment edges.",
                "caption": "Quality-gate topology",
            },
        ],
        "artifacts": [
            {
                "title": "CI / quality-gate topology",
                "kind": ArtifactKind.DIAGRAM.value,
                "url": "/assets/architecture-cicd.svg",
                "alt_text": (
                    "Diagram of git push through unit and Playwright gates into Dockerized "
                    "Nginx or IIS deployment edges."
                ),
                "caption": "Enterprise teams used GitLab CI; the public repository uses GitHub Actions.",
            },
            {
                "title": "GitHub Actions workflows",
                "kind": ArtifactKind.LINK.value,
                "url": "https://github.com/chanachaipmgeng/AI_Portfolio/actions",
                "alt_text": "Link to GitHub Actions workflows for this portfolio repository.",
                "caption": "verify_all + Playwright gate every push.",
            },
        ],
    },
    {
        "slug": "dgf-enterprise-ynex",
        "title": "DGF Enterprise Ops Platform (YNEX)",
        "summary": "Enterprise business-management SPA (DGF/YNEX) on Angular 17 - seven domain modules "
            "for install, service tickets, sales, product, presale, and marketing, talking to four "
            "microservice APIs behind JWT RBAC.",
        "problem_context": "Situation: An installation-and-service company needed one web ops console so install, "
            "after-sales, sales, product, and marketing teams could work from shared masters without "
            "losing role boundaries or duplicating SAP-fed data entry.",
        "role_scope": "Task: Frontend owner for the YNEX Angular app - feature modules, shared Material/"
            "Tailwind UI, auth/guards/permissions, HTTP interceptors, dashboards, ticket workflows, "
            "install file uploads, and Bitbucket pipeline delivery.",
        "quantified_results": [
            {"label": "Business modules", "value": "7", "unit": "routed domains"},
            {"label": "Backend APIs", "value": "4", "unit": "microservices via gateway"},
            {"label": "Angular / Material", "value": "17.1", "unit": "TypeScript 5.2 SPA"},
            {"label": "Access model", "value": "RBAC", "unit": "JWT + route guards"},
        ],
        "methodology": "Action: Built a modular monolithic Angular 17 frontend (Tailwind + Angular Material, "
            "RxJS/BehaviorSubject state) with lazy-loaded domains: Common (users/org/SAP import), "
            "Install (projects, contractors, schedules, file upload), Service (tickets/claims), "
            "Sale, Product, Presale, and Marketing (including lead-lost reasons). Integrated four "
            "REST microservices (Common 8110, Installer 8120, Support 8130, Product 8140) through "
            "shared HTTP services, JWT interceptors, and permission flags (view/create/edit/remove). "
            "Ops surfaces include ECharts dashboards, ticket type/search/status rules, Google Maps/"
            "Leaflet where needed, and Bitbucket Pipelines for CI. Bundle work moved heavy libs to "
            "lazy routes and trimmed unused spreadsheet/moment weight.",
        "lessons_learned": "Result: Department workflows stay in one SPA while authorization stays route- and "
            "permission-scoped. The engineering focus was modular front-end boundaries against a "
            "multi-API backend - without exposing customer data, SAP credentials, or proprietary templates.",
        "business_impact": "Unifies workflows across seven departments (sales–install–service) on one system "
            "that works with SAP data without duplicate entry across business units.",
        "skill_slugs": [
            "angular",
            "typescript",
            "angular-material",
            "rxjs",
            "echarts",
            "bitbucket",
            "jwt-rbac",
            "jwt-token-exchange",
            "solution-architecture",
        ],
        "cover_image_url": "/assets/architecture-dgf.svg",
        "preview_video_url": "/assets/previews/feature-loop.webm",
        "featured": False,
        "featured_rank": None,
        "category": "Enterprise Platform",
        "client": "Installation & service enterprise (DGF)",
        "period": "2023 – 2024",
        "gallery": [
            {
                "url": "/assets/architecture-dgf.svg",
                "altText": "Angular YNEX SPA with seven business modules calling four microservice APIs through a gateway under JWT RBAC.",
                "caption": "Module and API topology",
            },
        ],
        "artifacts": [
            {
                "title": "DGF module topology",
                "kind": ArtifactKind.DIAGRAM.value,
                "url": "/assets/architecture-dgf.svg",
                "alt_text": (
                    "Public diagram of the Angular YNEX SPA with seven business modules calling "
                    "four microservice APIs through a gateway under JWT RBAC."
                ),
                "caption": "Public architecture only - customer data and SAP credentials stay private.",
            },
            {
                "title": "Six-Beat case study",
                "kind": ArtifactKind.LINK.value,
                "url": "/work/dgf-enterprise-ynex",
                "alt_text": "Case study page for the DGF Enterprise Ops Platform.",
                "caption": "Narrative distilled from DGF architecture and module docs.",
            },
        ],
    },
    {
        "slug": "planetarium-eticket-booking",
        "title": "eTicket - Planetarium Booking Platform",
        "summary": "Production eTicket booking for Planetarium shows — Angular seat maps, FastAPI booking "
            "lifecycle, SQL Server domain model, and CPW QR payments with timed seat holds.",
        "problem_context": "Situation: Venue operators needed reliable online booking where seats cannot double-sell, "
            "QR payment windows stay aligned with hold timeouts, and admins can recover paid bookings "
            "without corrupting the seat map.",
        "role_scope": "Task: Full-stack owner across eTicket-Web (Angular) and eTicket-API (FastAPI) — booking "
            "CRUD, seat hold/release, payment status handling, admin mark-paid/refund/restore, and "
            "DEV/UAT/PRD delivery discipline.",
        "quantified_results": [
            {"label": "Seat hold / QR TTL", "value": "10", "unit": "minutes (PAYMENT_TIMEOUT)"},
            {"label": "Expire sweep", "value": "60s", "unit": "job + startup cleanup"},
            {"label": "Environments", "value": "DEV/UAT/PRD", "unit": "branched API + Web"},
            {"label": "Services", "value": "2", "unit": "Angular SPA + FastAPI"},
        ],
        "methodology": "Action: Modeled Event → Showtime → Zone/Seat → Booking → Ticket/BookedSeat → Payment. "
            "Only pending/paid bookings hold seats; cancel/expire/refund delete tickets and booked "
            "seats rather than flipping status alone. FastAPI sets expires_at to match QR TTL, runs "
            "expire_pending_bookings on a 60s cadence, and promotes gateway-completed payments to paid "
            "instead of falsely expiring them. Angular covers seat selection, my-bookings, admin "
            "booking manage (mark paid / refund / restore-paid), and QR modals. SQL Server is the "
            "transactional store; CPW is the payment gateway. E2E screen guides and booking-hold "
            "regression tests guard the seat invariants.",
        "lessons_learned": "Result: Seat inventory stays consistent under cancel, timeout, and admin recovery paths. "
            "The hard parts were hold invariants, payment/gateway race handling, and "
            "environment-separated API/Web deploys — without exposing production secrets or customer data.",
        "business_impact": "Seat-lifecycle ticketing designed to prevent double-selling 100%, "
            "with QR payment integration and real-time inventory under cancel and timeout paths.",
        "skill_slugs": [
            "angular",
            "typescript",
            "fastapi",
            "sql-server",
            "payment-gateway",
            "playwright",
            "docker",
        ],
        "cover_image_url": "/assets/architecture-eticket.svg",
        "preview_video_url": "/assets/previews/feature-loop.webm",
        "featured": False,
        "featured_rank": None,
        "category": "Booking & Payments",
        "client": "Planetarium venue operator",
        "period": "2024 – 2025",
        "gallery": [
            {
                "url": "/assets/architecture-eticket.svg",
                "altText": "Angular booking UI and FastAPI services with SQL Server, seat-hold lifecycle, and QR payment.",
                "caption": "Booking and payment topology",
            },
        ],
        "artifacts": [
            {
                "title": "eTicket booking topology",
                "kind": ArtifactKind.DIAGRAM.value,
                "url": "/assets/architecture-eticket.svg",
                "alt_text": (
                    "Public diagram of Angular booking UI and FastAPI services with SQL Server, "
                    "seat-hold lifecycle, and CPW QR payment."
                ),
                "caption": (
                    "Public architecture only — production .env, CPW keys, and customer PII stay private."
                ),
            },
            {
                "title": "Planetarium eTicket",
                "kind": ArtifactKind.LINK.value,
                "url": "https://app.cpw.ac.th/eticket",
                "alt_text": "Public booking site for the Planetarium eTicket platform.",
                "caption": "Live booking site at https://app.cpw.ac.th/eticket.",
            },
        ],
    },
    {
        "slug": "myskill-x-hrd",
        "title": "mySkill-X HRD Platform (synto)",
        "summary": "Angular 21 Nx monorepo SPA for myHR HRD workflows — Onboarding, Talent/Successor, "
            "Career Path, Training Roadmap, Leadership, and Performance & Competency — with Syncfusion "
            "UI, zoneless signals, and GitLab/Docker delivery.",
        "problem_context": "Situation: myHR needed a modern HRD product surface for employees and HR admins across "
            "six pipeline modules, with strict Nx library boundaries, bilingual chrome, and CI gates "
            "while the HRD API path was still coming online (feature data starts on mocks).",
        "role_scope": "Task: Front-End / R&D ownership for synto — Angular 21 standalone zoneless architecture, "
            "Syncfusion + Tailwind design system wrappers, HRD feature libs, Playwright/Vitest quality "
            "bars, and GitLab CI images; coordinate with the FastAPI/PostgreSQL hrd-microservice path.",
        "quantified_results": [
            {"label": "HRD feature libs", "value": "6", "unit": "Nx packages"},
            {"label": "System manual screens", "value": "205", "unit": "documented UI states"},
            {"label": "Angular app", "value": "21", "unit": "standalone zoneless"},
            {"label": "Quality stack", "value": "Playwright + Vitest", "unit": "E2E + unit gates"},
        ],
        "methodology": "Action: Built synto as a 100% standalone, zoneless Angular 21 app in an Nx workspace with "
            "hash routing and signal-based state. Organized six `@myskillx/hrd-feature-*` libs plus "
            "shared hrd-ui/data layers on Syncfusion EJ2 and Tailwind/SCSS. Enforced module boundaries, "
            "i18n parity (ngx-translate), a11y smoke, Storybook, and GitLab CI (Kaniko → registry → "
            "Docker/nginx). HRD microservice skeleton uses FastAPI, PostgreSQL, JWT/RBAC, and optional Redis.",
        "lessons_learned": "Result: Enterprise HRD UX ships behind hard architecture and CI gates even while API "
            "integration is phased. The hard parts were Nx boundary discipline, Syncfusion wrapper "
            "standards, bilingual hardcode prevention, and keeping mock→API seams clean without "
            "exposing customer HR data.",
        "business_impact": "Unifies six core HRD lifecycle modules in one platform, eliminating scattered "
            "competency and development data across the organization.",
        "skill_slugs": [
            "angular",
            "typescript",
            "syncfusion",
            "rxjs",
            "tailwind",
            "ngx-translate",
            "nx",
            "angular-signals",
            "zoneless",
            "esbuild",
            "gitlab-ci",
            "docker",
            "playwright",
            "vitest",
            "storybook",
            "sentry",
            "fastapi",
            "postgresql",
            "redis",
            "jwt-rbac",
        ],
        "cover_image_url": "/assets/architecture-myskillx.svg",
        "featured": False,
        "featured_rank": None,
        "category": "Enterprise Platform",
        "client": "myHR Corporation Limited",
        "period": "2025 – Present",
        "gallery": [
            {
                "url": "/assets/architecture-myskillx.svg",
                "altText": "synto SPA, HRD feature libs, Syncfusion UI, Docker/nginx delivery, and FastAPI PostgreSQL path.",
                "caption": "mySkill-X topology",
            },
        ],
        "artifacts": [
            {
                "title": "mySkill-X HRD topology",
                "kind": ArtifactKind.DIAGRAM.value,
                "url": "/assets/architecture-myskillx.svg",
                "alt_text": (
                    "Public diagram of Angular 21 synto SPA, Nx HRD feature libs, Syncfusion UI, "
                    "Docker/nginx delivery, and FastAPI/PostgreSQL microservice path."
                ),
                "caption": "Public architecture only — HR employee data and internal URLs stay private.",
            },
            {
                "title": "Case study page",
                "kind": ArtifactKind.LINK.value,
                "url": "/work/myskill-x-hrd",
                "alt_text": "Six-Beat case study for mySkill-X HRD.",
                "caption": "Narrative distilled from mySkill-X SYSTEM_OVERVIEW and README.",
            },
        ],
    },
    {
        "slug": "zeeme-plus-mobile-ess",
        "title": "ZeemePlus Mobile ESS (myHR)",
        "summary": "Angular 15 + Ionic Employee Self-Service WebView for myHR — native face-scan timestamp, "
            "HR documents, supervisor tools, welfare/insurance, mySOS emergency reporting, and a "
            "partner-services hub — delivered via GitLab CI to zeemeplus.myhr.co.th.",
        "problem_context": "Situation: myHR employees and supervisors needed one mobile entry point for clock-in, leave, "
            "payslips, approvals, welfare, and emergency workflows inside Android/iOS shells, with "
            "per-company menus and Thai/English UI — without shipping a separate app per feature domain.",
        "role_scope": "Task: Front-End / R&D ownership for ZeemePlus — Angular 15 + Ionic SPA structure, "
            "NativeMobileService bridge contracts, JWT + Azure AD auth, lazy company modules, "
            "ngx-translate chrome, ECharts/WebSocket emergency surfaces, and GitLab CI → nginx delivery.",
        "quantified_results": [
            {"label": "Angular + Ionic", "value": "15 / 6", "unit": "SPA shell"},
            {"label": "Company feature folders", "value": "77", "unit": "ESS modules"},
            {"label": "i18n locales", "value": "EN + TH", "unit": "ngx-translate"},
            {"label": "Delivery", "value": "GitLab CI", "unit": "nginx artifact deploy"},
        ],
        "methodology": "Action: Built ZeemePlus as a hash-routed Angular 15 SPA with Ionic 6 chrome and AuthGuard. "
            "Used a dual-token model (Zeeme session + per-company myHR JWT) and Azure AD sign-in. "
            "Exposed HR domains under lazy `company/` modules with backend-driven menus. Bridged "
            "biometrics, PIN, files, and deep links through NativeMobileService (Android/iOS WebView). "
            "Emergency (mySOS) dashboards use ECharts with WebSocket updates; Syncfusion Speech-to-Text "
            "supports field follow-ups. GitLab customer-runner builds with raised Node heap, packages "
            "artifacts, and deploys to nginx (dev/prod product hosts).",
        "lessons_learned": "Result: One WebView ESS scales across tenants when native bridge contracts own face/timestamp "
            "and backend menus own IA. Hard parts were dual-token company switch, keeping FinMobile template "
            "debt out of production routes, CI memory for a large Angular tree, and never leaking Maps/"
            "Syncfusion keys or per-company allowlists into public artifacts.",
        "business_impact": "Mobile self-service gateway connecting face-timestamp attendance and 77+ HR "
            "functions in one app, with multi-company switching across the corporate group.",
        "skill_slugs": [
            "angular",
            "typescript",
            "ionic",
            "rxjs",
            "ngx-translate",
            "echarts",
            "syncfusion",
            "azure-ad",
            "jwt-rbac",
            "jwt-token-exchange",
            "websocket",
            "gitlab-ci",
        ],
        "cover_image_url": "/assets/architecture-zeemeplus.svg",
        "featured": False,
        "featured_rank": None,
        "category": "Enterprise Platform",
        "client": "myHR Corporation Limited",
        "period": "2024 – Present",
        "gallery": [
            {
                "url": "/assets/architecture-zeemeplus.svg",
                "altText": (
                    "ZeemePlus Angular Ionic WebView, native bridge, company ESS modules, "
                    "and GitLab to nginx delivery."
                ),
                "caption": "ZeemePlus mobile ESS topology",
            },
        ],
        "artifacts": [
            {
                "title": "ZeemePlus ESS topology",
                "kind": ArtifactKind.DIAGRAM.value,
                "url": "/assets/architecture-zeemeplus.svg",
                "alt_text": (
                    "Public diagram of Angular 15 + Ionic WebView, NativeMobileService bridge, "
                    "company ESS modules, mySOS WebSocket path, and GitLab CI nginx delivery."
                ),
                "caption": (
                    "Public architecture only — Maps/Syncfusion keys, GitLab tokens, and employee PII stay private."
                ),
            },
            {
                "title": "Case study page",
                "kind": ArtifactKind.LINK.value,
                "url": "/work/zeeme-plus-mobile-ess",
                "alt_text": "Six-Beat case study for ZeemePlus mobile ESS.",
                "caption": "Narrative distilled from ZeemePlus README, CI, and company module map.",
            },
        ],
    },
    {
        "slug": "smartasset-analytics",
        "title": "SmartAsset Analytics (Device Stock & Field Lifecycle)",
        "summary": "Full-stack inventory platform that tracks time-clock devices from warehouse "
            "check-in through customer transfer, field install, repair, and retirement, with "
            "PostgreSQL row-level security per customer group.",
        "problem_context": "Situation: Field teams needed one stock record per serial — where the "
            "device is, which customer group owns it, and every move — without letting one group "
            "read another group's rows. Spreadsheets and ad-hoc status notes could not enforce "
            "the lifecycle or keep install coordinates.",
        "role_scope": "Task: Full-stack owner — Angular 22 SPA, FastAPI application layer, "
            "PostgreSQL/PostGIS with row-level security, Docker Compose delivery, and the "
            "illustrated operator guide.",
        "quantified_results": [
            {"label": "Device lifecycle", "value": "7", "unit": "statuses"},
            {"label": "Access roles", "value": "4", "unit": "viewer to superadmin"},
            {"label": "Runtime services", "value": "4", "unit": "nginx, web, API, database"},
            {"label": "Spreadsheet import", "value": "1,000", "unit": "rows per file, 2 MB cap"},
        ],
        "methodology": "Action: Modeled the device lifecycle as one state machine kept in sync "
            "in Python and TypeScript. Every status change writes an inventory transaction in "
            "the same database transaction; send-to-repair and QC fail open a repair order, and "
            "repair-done closes it. Tenant isolation is Row-Level Security on the application "
            "role, not a filter only in the API. Installations store PostGIS points and support "
            "radius search. Operators import devices, customers, and installations from Excel or "
            "CSV with a validate-then-commit step. The SPA is Angular 22 (zoneless, signals, "
            "OnPush) with Syncfusion grids and Tailwind. Delivery is Docker Compose: nginx, "
            "static frontend, FastAPI, and PostgreSQL 16 with PostGIS. Analytics on the request "
            "path stay deterministic (stock forecast, repair rate, keyword issue summary) with "
            "no external model call.",
        "lessons_learned": "Result: Operators can follow one serial from the warehouse to the "
            "site and back, and a customer group cannot read another group's devices. The hard "
            "parts were keeping the frontend and backend state machines identical, writing the "
            "history row in the same transaction as the status change, and deactivating customers "
            "and users instead of deleting them so the ledger stays intact. Hostnames, deploy "
            "paths, and live customer rows stay off this page.",
        "business_impact": "One serial-level stock ledger for field devices, from warehouse "
            "receipt through install and repair, with customer groups isolated in the database.",
        "skill_slugs": [
            "angular",
            "typescript",
            "angular-signals",
            "zoneless",
            "syncfusion",
            "tailwind",
            "fastapi",
            "postgresql",
            "postgis",
            "rls",
            "jwt-rbac",
            "docker",
        ],
        "cover_image_url": "/assets/architecture-smartasset.svg",
        "featured": False,
        "featured_rank": None,
        "category": "Field Operations",
        "client": "myHR Corporation Limited",
        "period": "2026",
        "gallery": [
            {
                "url": "/assets/architecture-smartasset.svg",
                "altText": "Nginx in front of an Angular SPA and FastAPI, with PostgreSQL and PostGIS row-level security.",
                "caption": "SmartAsset runtime",
            },
            {
                "url": "/assets/smartasset/dashboard.png",
                "altText": "Operations dashboard with device status counts and a seven-day trend.",
                "caption": "Status dashboard",
            },
            {
                "url": "/assets/smartasset/devices.png",
                "altText": "Device list with lifecycle status chips and row actions.",
                "caption": "Serial inventory",
            },
            {
                "url": "/assets/smartasset/installations.png",
                "altText": "Installation map with site markers for devices in the field.",
                "caption": "Field installations",
            },
            {
                "url": "/assets/smartasset/repairs.png",
                "altText": "Open repair orders with cost, parts, and due dates.",
                "caption": "Repair work orders",
            },
            {
                "url": "/assets/smartasset/reports.png",
                "altText": "Risk report ranking device models by repair rate and stock pressure.",
                "caption": "Risk and stock reports",
            },
        ],
        "artifacts": [
            {
                "title": "SmartAsset runtime",
                "kind": ArtifactKind.DIAGRAM.value,
                "url": "/assets/architecture-smartasset.svg",
                "alt_text": (
                    "Public diagram of nginx, the Angular SPA, FastAPI, and PostgreSQL 16 "
                    "with PostGIS and row-level security per customer group."
                ),
                "caption": "Public architecture only — hostnames, deploy paths, and customer data stay private.",
            },
            {
                "title": "Operator guide screens",
                "kind": ArtifactKind.IMAGE.value,
                "url": "/assets/smartasset/dashboard.png",
                "alt_text": "Dashboard captured from sample data for the operator guide.",
                "caption": "Sample-data screens from the operator guide. Live customer rows are not published.",
            },
            {
                "title": "Case study page",
                "kind": ArtifactKind.LINK.value,
                "url": "/work/smartasset-analytics",
                "alt_text": "Six-Beat case study for SmartAsset Analytics.",
                "caption": "Narrative distilled from the product architecture and operator guide.",
            },
        ],
    },
    {
        "slug": "sentinelvision-attendance",
        "title": "SentinelVision (Face Attendance & Access)",
        "summary": "Multi-tenant walk-up attendance, watchlist, and access-control platform. "
            "Kiosks match InsightFace embeddings in pgvector, then apply shift, door, visitor, "
            "and event rules on one FastAPI service.",
        "problem_context": "Situation: A workforce site needed one walk-up flow for employees, visitors, "
            "and event guests, plus watchlist alerts and door rules, without a separate face stack "
            "per use case. Several kiosks had to share one GPU host and stay inside a 550 ms p95 "
            "identify budget with frame drop at or below 5%.",
        "role_scope": "Task: Full-stack owner of SentinelVision — the Angular console and realtime kiosk, "
            "the FastAPI attendance and access rules, InsightFace matching, and the measured GPU "
            "process layout.",
        "quantified_results": [
            {"label": "Dense rush-hour kiosks", "value": "24", "unit": "screens, quad, inside SLO"},
            {"label": "One person per kiosk", "value": "32", "unit": "screens, quad, inside SLO"},
            {"label": "Morning identifies", "value": "~18,000", "unit": "in 20 min at 24 kiosks"},
            {"label": "Gallery still inside SLO", "value": "~35,000", "unit": "faces/company at 16 kiosks"},
        ],
        "methodology": "Action: nginx fronts an Angular 20 console (kiosk, HR and PDPA, security center) "
            "and FastAPI. InsightFace buffalo_l embeddings (512-d) are searched with two pgvector HNSW "
            "cosine indexes: active employees, and watchlist, VIP, visitor, and event identities inside "
            "their valid window. Match priority is a watchlist alarm, then door-zone rules with an async "
            "relay webhook, then an event welcome, a visitor pass, or shift late and overtime. Kiosks "
            "stream over a device-token WebSocket. An hourly sweep expires visitor biometrics and nulls "
            "the embedding. On the measured two-GPU host, production attendance is four API processes "
            "(two per GPU) with three GPU workers each. A separate Face Core path was load-tested and "
            "left off that host because it did not raise the kiosk ceiling. Face and people YOLO can "
            "move to the shared ai-core-service when AI_CORE_MGMT_URL is set, with the local engine as "
            "fallback, and the Ask AI copilot streams through its gateway. Hostnames and addresses "
            "stay off this page.",
        "lessons_learned": "Result: On the same two-GPU host, the attendance ceiling moved from about "
            "4–5 kiosks on the early single-process setup to 24 dense rush-hour screens and 32 "
            "one-person screens under the SLO, without a hardware purchase. The limiter was CPU and "
            "the GIL per process, not a saturated GPU. A six-process layout helped identify-only runs "
            "and hurt check-in, so production stayed at four processes. Gallery size to about 35,000 "
            "faces, check-in dedupe, and splitting the same screen count across companies were not the "
            "ceiling — concurrent kiosks were.",
        "business_impact": "Walk-up face attendance and access for a multi-tenant workforce, with a "
            "measured rush-hour ceiling of 24 kiosks on one two-GPU host.",
        "skill_slugs": [
            "angular",
            "typescript",
            "tailwind",
            "ngx-translate",
            "echarts",
            "fastapi",
            "postgresql",
            "pgvector",
            "insightface",
            "docker",
            "websocket",
            "jwt-rbac",
            "ai-core",
            "solution-architecture",
        ],
        "cover_image_url": "/assets/architecture-sentinelvision.svg",
        "featured": True,
        "featured_rank": 2,
        "category": "Workforce Biometrics",
        "client": "Dhurakij Pundit University (DPU)",
        "period": "2023 – 2026",
        "gallery": [
            {
                "url": "/assets/sentinelvision/dashboard.png",
                "altText": "Attendance dashboard with a seven-day trend, today's mix, and live punch counts.",
                "caption": "Attendance dashboard",
            },
            {
                "url": "/assets/sentinelvision/sentinel-center.png",
                "altText": "Security center with watchlist, door zones, visitor passes, and a live access feed.",
                "caption": "Security and access center",
            },
            {
                "url": "/assets/sentinelvision/attendance-log.png",
                "altText": "Punch history cards with check-in, check-out, and approval status.",
                "caption": "Punch history",
            },
            {
                "url": "/assets/sentinelvision/employees.png",
                "altText": "Employee cards with department, role, and face-enrollment actions.",
                "caption": "Employee and face registry",
            },
            {
                "url": "/assets/architecture-sentinelvision.svg",
                "altText": "Nginx in front of an Angular kiosk console and FastAPI, with InsightFace on GPU and PostgreSQL pgvector.",
                "caption": "SentinelVision kiosk runtime",
            },
        ],
        "artifacts": [
            {
                "title": "Operator console",
                "kind": ArtifactKind.IMAGE.value,
                "url": "/assets/sentinelvision/dashboard.png",
                "alt_text": "Attendance dashboard captured from demo seed data.",
                "caption": "Demo-seed screens from the operator console. Live biometric rows are not published.",
            },
            {
                "title": "SentinelVision kiosk runtime",
                "kind": ArtifactKind.DIAGRAM.value,
                "url": "/assets/architecture-sentinelvision.svg",
                "alt_text": (
                    "Public diagram of nginx, the Angular console, FastAPI, InsightFace on a "
                    "two-GPU host, and PostgreSQL with two pgvector HNSW indexes."
                ),
                "caption": "Public architecture only — hostnames, addresses, and biometric data stay private.",
            },
            {
                "title": "Case study page",
                "kind": ArtifactKind.LINK.value,
                "url": "/work/sentinelvision-attendance",
                "alt_text": "Six-Beat case study for SentinelVision face attendance and access.",
                "caption": "Narrative distilled from the product architecture and kiosk capacity guide.",
            },
        ],
    },
    *ECOSYSTEM_PROJECT_SPECS,
]

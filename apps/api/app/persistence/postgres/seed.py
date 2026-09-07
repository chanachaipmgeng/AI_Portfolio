from datetime import UTC, datetime
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.security import hash_password
from app.core.settings import get_settings
from app.domain.enums import ArtifactKind, Neo4jSyncStatus, UserRole
from app.persistence.postgres.models import Artifact, ProfileSettings, Project, Skill, User

DEFAULT_PROFILE = {
    "name": "Chanachai Otepim",
    "headline": "R&D Lead Developer | Full-Stack (Angular, FastAPI, Spring Boot) | AI Integration",
    "jobTitle": "Front-End R&D Lead & Full-Stack Engineer",
    "location": "Nonthaburi, Thailand",
    "email": "chanachai.pmg.eng@gmail.com",
    "linkedIn": "https://www.linkedin.com/in/chanachai-otepim-715890373",
    "github": "https://github.com/chanachaipmgeng",
    "company": "myHR Corporation Limited",
    # Upload a headshot in Admin → Media, then paste its URL in Admin → Profile.
    # Seed default ships a web-optimized headshot under /assets for reproducible demos.
    "avatarUrl": "/assets/avatar-chanachai.jpg",
    "resumeUrl": "/resume.html",
    "availability": "",
    "yearsExperience": 8,
    "about": [
        "Seasoned software developer with 8+ years in tech, currently Front-End R&D Lead at myHR Thailand.",
        "Full-stack focus on Angular, Python FastAPI, and Java Spring Boot; CI/CD with Jenkins (including automated pipeline cloning), Docker, pgvector, and GitHub.",
        "Hands-on AI/ML for computer vision and facial recognition — InsightFace, YOLOv8, and face-api.js in enterprise platforms.",
        "Leads mentorship: technical assessments, standard Git workflows, and CI/CD training to raise engineering quality.",
    ],
    "experience": [
        {
            "title": "Front-End Developer Manager",
            "org": "myHR Corporation Limited",
            "period": "May 2024 – Present",
            "location": "Nonthaburi, Thailand",
            "bullets": [
                "Analyze and design solutions for customer satisfaction.",
                "Design systems, UX/UI, databases, and web prototypes from requirements.",
                "Develop web applications and lead Front-End R&D direction.",
                "Delivered Planetarium eTicket (Angular + FastAPI + SQL Server) with seat-hold, QR payment, and admin recover flows.",
                "Built IVAP multi-tenant video analytics (Angular zoneless + FastAPI + GPU workers) with YOLO/InsightFace pipelines and ops SLOs.",
                "Led DGF/YNEX enterprise Angular frontend across 7 business modules with JWT RBAC and four backend microservice APIs.",
            ],
        },
        {
            "title": "Senior Web Development Specialist",
            "org": "myHR Corporation Limited",
            "period": "Sep 2018 – May 2024",
            "location": "Nonthaburi, Thailand",
            "bullets": [
                "Built TypeScript / Angular products; researched standards and resolved production issues.",
                "Owned design-to-delivery, R&D for new products, and project coaching for the team.",
            ],
        },
        {
            "title": "Software Engineer",
            "org": "Freewill Solutions Company Limited",
            "period": "Sep 2017 – Aug 2018",
            "location": "Khon Kaen, Thailand",
            "bullets": ["Software engineering delivery across web application workstreams."],
        },
    ],
    "education": [
        {
            "school": "Dhurakij Pundit University (DPU)",
            "credential": "Bachelor’s — Information Technology and Data Science",
            "period": "2023 – 2025",
            "detail": "GPA 3.97 · Python, Big Data, AI/ML, analytics. Capstone: multi-tenant face recognition web app (Angular + FastAPI).",
        },
        {
            "school": "Rajamangala University of Technology Isan",
            "credential": "Vocational Certificate — Computer Technology",
            "period": "",
            "detail": "GPA 2.98",
        },
    ],
    "certifications": [
        "AI for All: From Basics to GenAI Practice — NVIDIA (Sep 2023)",
        "Introduction to Programming with Python — Samsung Innovation Campus Thailand (Jun 2023)",
        "Information Technology Passport Examination (IP) — THIP23A0023 (Dec 2023)",
        "Gemini Certified Educator — Google for Education (Sep 2023 – Sep 2028)",
    ],
    "i18n": {
        "th": {
            "headline": "R&D Lead Developer | ฟูลสแต็ก (Angular, FastAPI, Spring Boot) | ผสาน AI",
            "jobTitle": "Front-End R&D Lead และวิศวกรฟูลสแต็ก",
            "location": "นนทบุรี ประเทศไทย",
            "company": "myHR Corporation Limited",
            "about": [
                "นักพัฒนาซอฟต์แวร์มากประสบการณ์กว่า 8 ปี ปัจจุบันเป็น Front-End R&D Lead ที่ myHR ประเทศไทย",
                "โฟกัสฟูลสแต็ก Angular, Python FastAPI และ Java Spring Boot รวม CI/CD ด้วย Jenkins, Docker, pgvector และ GitHub",
                "ลงมือ AI/ML สำหรับคอมพิวเตอร์วิชันและการรู้จำใบหน้า — InsightFace, YOLOv8 และ face-api.js ในแพลตฟอร์มองค์กร",
                "นำเมนเทอร์: ประเมินทางเทคนิค มาตรฐาน Git และฝึก CI/CD เพื่อยกระดับคุณภาพวิศวกรรม",
            ],
        }
    },
}


async def ensure_profile(session: AsyncSession) -> None:
    result = await session.execute(select(ProfileSettings).where(ProfileSettings.key == "default"))
    row = result.scalar_one_or_none()
    if row is None:
        session.add(ProfileSettings(key="default", payload=DEFAULT_PROFILE))
        await session.commit()
        return

    from sqlalchemy.orm.attributes import flag_modified

    payload = dict(row.payload or {})
    changed = False

    # Backfill profile keys added after the first seed (avatar, resume link, headline facts).
    for key in ("avatarUrl", "resumeUrl", "availability", "yearsExperience"):
        if key not in payload:
            payload[key] = DEFAULT_PROFILE[key]
            changed = True

    # Prefer seeded headshot when CMS still has an empty avatarUrl.
    seed_avatar = str(DEFAULT_PROFILE.get("avatarUrl") or "").strip()
    if seed_avatar and not str(payload.get("avatarUrl") or "").strip():
        payload["avatarUrl"] = seed_avatar
        changed = True

    # Merge Thai i18n block when missing (existing DBs from earlier seeds).
    th = (payload.get("i18n") or {}).get("th") if isinstance(payload.get("i18n"), dict) else None
    if not th:
        payload["i18n"] = DEFAULT_PROFILE.get("i18n", {})
        changed = True

    # Soft-merge new seed experience bullets (e.g. eTicket) without wiping CMS edits.
    seed_jobs = DEFAULT_PROFILE.get("experience") or []
    jobs = list(payload.get("experience") or [])
    if isinstance(seed_jobs, list) and isinstance(jobs, list):
        for seed_job in seed_jobs:
            if not isinstance(seed_job, dict):
                continue
            title = str(seed_job.get("title") or "")
            seed_bullets = [
                str(b).strip()
                for b in (seed_job.get("bullets") or [])
                if str(b).strip()
            ]
            if not title or not seed_bullets:
                continue
            match = next(
                (
                    j
                    for j in jobs
                    if isinstance(j, dict) and str(j.get("title") or "") == title
                ),
                None,
            )
            if match is None:
                continue
            existing_bullets = [
                str(b).strip() for b in (match.get("bullets") or []) if str(b).strip()
            ]
            merged = list(existing_bullets)
            for bullet in seed_bullets:
                if bullet not in merged:
                    merged.append(bullet)
                    changed = True
            match["bullets"] = merged
        payload["experience"] = jobs

    if changed:
        row.payload = payload
        flag_modified(row, "payload")
        await session.commit()


async def ensure_admin_user(session: AsyncSession) -> User:
    settings = get_settings()
    result = await session.execute(select(User).where(User.email == settings.admin_email))
    user = result.scalar_one_or_none()
    if user is not None:
        return user

    user = User(
        email=settings.admin_email,
        password_hash=hash_password(settings.admin_password),
        role=UserRole.ADMIN.value,
    )
    session.add(user)
    await session.commit()
    await session.refresh(user)
    return user


async def _ensure_skills(session: AsyncSession, specs: list[tuple[str, str, str]]) -> dict[str, Skill]:
    by_slug: dict[str, Skill] = {}
    for name, slug, category in specs:
        found = await session.execute(select(Skill).where(Skill.slug == slug))
        skill = found.scalar_one_or_none()
        if skill is None:
            skill = Skill(name=name, slug=slug, category=category)
            session.add(skill)
            await session.flush()
        by_slug[slug] = skill
    return by_slug


async def _ensure_project(
    session: AsyncSession,
    *,
    slug: str,
    title: str,
    summary: str,
    problem_context: str,
    role_scope: str,
    quantified_results: list[dict[str, Any]],
    methodology: str,
    lessons_learned: str,
    skill_slugs: list[str],
    skills: dict[str, Skill],
    artifacts: list[dict[str, Any]],
    cover_image_url: str | None = None,
    preview_video_url: str | None = None,
    featured: bool = True,
    featured_rank: int | None = None,
    category: str | None = None,
    client: str | None = None,
    period: str | None = None,
    gallery: list[dict[str, Any]] | None = None,
) -> None:
    gallery = gallery or []
    existing = await session.execute(
        select(Project)
        .options(selectinload(Project.skills))
        .where(Project.slug == slug)
    )
    project = existing.scalar_one_or_none()
    linked = [skills[s] for s in skill_slugs if s in skills]

    if project is None:
        project = Project(
            slug=slug,
            title=title,
            summary=summary,
            problem_context=problem_context,
            role_scope=role_scope,
            quantified_results=quantified_results,
            methodology=methodology,
            lessons_learned=lessons_learned,
            cover_image_url=cover_image_url,
            preview_video_url=preview_video_url,
            featured=featured,
            featured_rank=featured_rank,
            category=category,
            client=client,
            period=period,
            gallery=gallery,
            published=True,
            neo4j_sync_status=Neo4jSyncStatus.PENDING.value,
            published_at=datetime.now(UTC),
            skills=linked,
        )
        session.add(project)
        await session.flush()
        for idx, artifact in enumerate(artifacts):
            session.add(
                Artifact(
                    project_id=project.id,
                    title=artifact["title"],
                    kind=artifact["kind"],
                    url=artifact.get("url"),
                    alt_text=artifact.get("alt_text"),
                    caption=artifact.get("caption"),
                    sort_order=idx,
                )
            )
        return

    # Refresh narrative on existing seed so content stays current across redeploys.
    skills_changed = {s.id for s in project.skills} != {s.id for s in linked}
    graph_dirty = (
        project.title != title
        or (project.summary or "") != summary
        or project.problem_context != problem_context
        or project.role_scope != role_scope
        or project.methodology != methodology
        or project.lessons_learned != lessons_learned
        or skills_changed
    )
    project.title = title
    project.summary = summary
    project.problem_context = problem_context
    project.role_scope = role_scope
    project.quantified_results = quantified_results
    project.methodology = methodology
    project.lessons_learned = lessons_learned
    project.published = True
    project.featured = featured
    project.featured_rank = featured_rank if featured else None
    project.category = category
    project.client = client
    project.period = period
    project.skills = linked
    # Seed the slideshow only while it still holds seeded /assets images (keep admin uploads).
    if gallery and all(
        str(item.get("url", "")).startswith("/assets/") for item in (project.gallery or [])
    ):
        project.gallery = gallery
    # Seed architecture covers when empty or still the previous seeded /assets path;
    # preserve admin uploads under /media/.
    if cover_image_url and (
        not project.cover_image_url or project.cover_image_url.startswith("/assets/")
    ):
        project.cover_image_url = cover_image_url
    if preview_video_url and (
        not project.preview_video_url or project.preview_video_url.startswith("/assets/")
    ):
        project.preview_video_url = preview_video_url
    # Cover/metrics-only updates do not need a Neo4j resync.
    if graph_dirty and project.neo4j_sync_status == Neo4jSyncStatus.SYNCED.value:
        project.neo4j_sync_status = Neo4jSyncStatus.PENDING.value

    existing_artifacts = await session.execute(
        select(Artifact).where(Artifact.project_id == project.id).order_by(Artifact.sort_order)
    )
    for old in existing_artifacts.scalars().all():
        await session.delete(old)
    await session.flush()
    for idx, artifact in enumerate(artifacts):
        session.add(
            Artifact(
                project_id=project.id,
                title=artifact["title"],
                kind=artifact["kind"],
                url=artifact.get("url"),
                alt_text=artifact.get("alt_text"),
                caption=artifact.get("caption"),
                sort_order=idx,
            )
        )


async def ensure_sample_portfolio(session: AsyncSession) -> None:
    skills = await _ensure_skills(
        session,
        [
            ("Angular", "angular", "Frontend"),
            ("TypeScript", "typescript", "Frontend"),
            ("Syncfusion", "syncfusion", "Frontend"),
            ("FastAPI", "fastapi", "Backend"),
            ("Spring Boot", "spring-boot", "Backend"),
            ("PostgreSQL", "postgresql", "Data"),
            ("SQL Server", "sql-server", "Data"),
            ("Neo4j", "neo4j", "Data"),
            ("GraphRAG", "graphrag", "AI"),
            ("YOLOv8", "yolov8", "AI"),
            ("InsightFace", "insightface", "AI"),
            ("Gemini", "gemini", "AI"),
            ("Docker", "docker", "DevOps"),
            ("Playwright", "playwright", "QA"),
            ("Azure AD", "azure-ad", "Security"),
            ("Payment Gateway", "payment-gateway", "Integrations"),
            ("Redis", "redis", "Data"),
            ("pgvector", "pgvector", "Data"),
            ("NVIDIA Triton", "triton", "AI"),
            ("face-api.js", "face-api-js", "AI"),
            ("ECharts", "echarts", "Frontend"),
            ("Angular Material", "angular-material", "Frontend"),
            ("RxJS", "rxjs", "Frontend"),
            ("Bitbucket Pipelines", "bitbucket", "DevOps"),
        ],
    )

    await _ensure_project(
        session,
        slug="enterprise-hr-dashboard",
        title="Enterprise HR & Dashboard Platform (myHRPLUS)",
        summary=(
            "At myHR Corporation Limited — led Angular architecture and upgrades for an enterprise "
            "HR platform with Azure AD SSO, RBAC, row-level filtering, and high-density Syncfusion dashboards."
        ),
        problem_context=(
            "Situation: myHR Thailand needed a modern Angular foundation for HR modules while preserving "
            "enterprise identity, authorization, and reporting for large employee datasets."
        ),
        role_scope=(
            "Task: Front-End Developer Manager / R&D Lead — owned structure for Angular upgrades "
            "(through modern Signals-ready patterns), SSO integration, UX/UI and database design, "
            "and dashboard UX for complex grids."
        ),
        quantified_results=[
            {"label": "Angular upgrade path", "value": "14→22", "unit": "enterprise SPA"},
            {"label": "Identity stack", "value": "Azure AD", "unit": "SSO + RBAC + row filters"},
            {"label": "myHR delivery span", "value": "6+", "unit": "years on platform"},
        ],
        methodology=(
            "Action: Led migration and architecture design on Angular with Syncfusion UI "
            "(Grids, Charts, OrgChart) and Bold Reports. Integrated Azure AD SSO, Role-Based Access "
            "Control, and row-level filtering. Automated delivery with Jenkins/GitLab CI patterns used "
            "across the myHR engineering team."
        ),
        lessons_learned=(
            "Result: The platform handles high-volume HR data with organization-grade security and "
            "dashboards that remain usable under dense operational reporting. Confidential source "
            "stays internal — the architecture narrative and diagrams carry the story."
        ),
        skill_slugs=["angular", "typescript", "syncfusion", "azure-ad", "docker"],
        skills=skills,
        cover_image_url="/assets/architecture-hr.svg",
        preview_video_url="/assets/previews/feature-loop.webm",
        featured=True,
        featured_rank=1,
        category="Enterprise Platform",
        client="myHR Corporation Limited",
        period="2018 – Present",
        gallery=[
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
        artifacts=[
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
    )

    await _ensure_project(
        session,
        slug="ai-vision-detection-pipelines",
        title="Intelligent Video Analytics Platform (IVAP)",
        summary=(
            "Multi-tenant CCTV analytics SaaS (AI_VISION) - Angular 21 zoneless ops UI, FastAPI "
            "gateway, GPU inference/training workers (YOLOv8 + InsightFace), Redis event path, and "
            "optional Triton / MediaMTX / Kafka / ClickHouse behind feature flags."
        ),
        problem_context=(
            "Situation: Security and operations teams needed real-time detection and face recognition "
            "across many camera protocols and tenants without saturating GPUs, plus RBAC, live wall/map "
            "ops, retention, and outbound alerts that stay reliable under load."
        ),
        role_scope=(
            "Task: Full-stack / R&D owner for IVAP - Angular Material shell and SignalStores, FastAPI "
            "multi-tenant API + WebSocket, inference and training workers, AI Studio, Command Center "
            "(map/wall), face enrollment, PPE/object pipelines, and Prometheus/Grafana observability."
        ),
        quantified_results=[
            {"label": "API availability SLO", "value": "99.9%", "unit": "30-day window"},
            {"label": "API latency SLO", "value": "95%", "unit": "requests <= 500ms"},
            {"label": "Event e2e latency", "value": "p95 < 5s", "unit": "detect to persist/notify"},
            {"label": "Product surface", "value": "~50", "unit": "screens; Alembic head 044"},
        ],
        methodology=(
            "Action: Cameras (RTSP/RTMP/HTTP/file/browser ingest) feed pipelines with JSON ai_config, "
            "ROI polygons, schedules, and cascade smart-crop. Redis carries task queues and an events "
            "stream (XREADGROUP + fanout) into FastAPI event_consumer for partition inserts, heatmap MV "
            "refresh, and notify channels (LINE/Telegram/Discord/webhook/email). Face enrollment stores "
            "embeddings in PostgreSQL 16 + pgvector; YOLO/InsightFace run on GPU workers with shared "
            "model cache, optional NVDEC, and optional NVIDIA Triton. AI Studio covers model trials, "
            "datasets, and YOLO training workers. Frontend is Angular 21 zoneless + Signals, NgRx "
            "SignalStore, Tailwind/M3 shell, HLS.js / WebSocket JPEG / optional MediaMTX WHEP, ECharts, "
            "and ngx-translate. Docker Compose ships api, workers, PgBouncer, Redis, MediaMTX, Prom/"
            "Grafana; Kafka KRaft and ClickHouse stay feature-flagged for durable broker / OLAP."
        ),
        lessons_learned=(
            "Result: A production path from camera to GPU worker to events to ops dashboard, with "
            "worker start/stop ack lifecycles and separate stream vs AI FPS to protect GPUs. The "
            "detection work is reproduced on this site at /vision, where object, pose, and face "
            "recognition run entirely in the browser — no tenant media or GPU workers involved."
        ),
        skill_slugs=[
            "angular",
            "typescript",
            "fastapi",
            "postgresql",
            "pgvector",
            "redis",
            "yolov8",
            "insightface",
            "face-api-js",
            "triton",
            "echarts",
            "docker",
        ],
        skills=skills,
        cover_image_url="/assets/architecture-vision.svg",
        preview_video_url="/assets/previews/feature-loop.webm",
        featured=True,
        featured_rank=2,
        category="AI & Computer Vision",
        client="myHR Corporation Limited",
        period="2023 – Present",
        gallery=[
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
        artifacts=[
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
    )

    await _ensure_project(
        session,
        slug="graph-rag-portfolio-platform",
        title="Intelligent Assistant & GraphRAG Platform",
        summary=(
            "Hybrid GraphRAG assistant over skills and case studies — Neo4j relationships, "
            "dense/sparse retrieval, Gemini streaming, and lean PG→graph sync."
        ),
        problem_context=(
            "Situation: Answering questions about experience requires multi-hop reasoning across "
            "skills, projects, and technologies that plain vector search cannot ground reliably."
        ),
        role_scope=(
            "Task: Lead / System Architect — owned Angular zoneless UI, FastAPI orchestration, "
            "PostgreSQL source of truth, Neo4j graph, Redis cost controls, and Docker/Nginx edge."
        ),
        quantified_results=[
            {"label": "Chat cost control", "value": ">=0.92", "unit": "semantic cache hit"},
            {"label": "Public chat rate limit", "value": "5", "unit": "req/min/IP"},
            {"label": "Graph render target", "value": "60", "unit": "FPS WebGL"},
        ],
        methodology=(
            "Action: Hybrid retrieval combines dense Neo4j vector indexes, sparse matching, and "
            "Cypher multi-hop over (:Skill)-[:APPLIED_IN]->(:Project), fused with WRRF before Gemini "
            "SSE. CMS writes commit to PostgreSQL; BackgroundTasks sync Neo4j with centrality, Leiden, "
            "and server layout. Experience with Gemini API / Genkit informs the assistant design."
        ),
        lessons_learned=(
            "Result: Every answer is retrieved from the published case studies and cites its sources. "
            "Lean BackgroundTasks beat Kafka at this scale; Neo4j stays behind the API; graph math runs "
            "at sync time. Data Science / IT foundations show up in embedding strategy and graph "
            "topology choices."
        ),
        skill_slugs=["angular", "fastapi", "neo4j", "graphrag", "gemini", "postgresql"],
        skills=skills,
        cover_image_url="/assets/architecture-overview.svg",
        preview_video_url="/assets/previews/feature-loop.webm",
        featured=True,
        featured_rank=3,
        category="Applied AI & Knowledge Graph",
        client="Independent R&D",
        period="2025 – Present",
        gallery=[
            {
                "url": "/assets/architecture-overview.svg",
                "altText": "Reverse proxy in front of the Angular SPA and FastAPI, with PostgreSQL as source of truth, a derived graph, cache, and the language model.",
                "caption": "Balanced distributed architecture",
            },
        ],
        artifacts=[
            {
                "title": "Balanced distributed architecture",
                "kind": ArtifactKind.DIAGRAM.value,
                "url": "/assets/architecture-overview.svg",
                "alt_text": (
                    "Architecture diagram showing Nginx reverse proxy in front of Angular SPA and FastAPI, "
                    "with PostgreSQL as source of truth, Neo4j derived graph, Redis cache, and Gemini."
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
        ],
    )

    await _ensure_project(
        session,
        slug="testing-cicd-automation",
        title="Testing & CI/CD Automation Standards",
        summary=(
            "Team standards for automated testing and delivery — Playwright E2E, unit testing, "
            "Dockerized edges, and CI pipelines that gate regressions."
        ),
        problem_context=(
            "Situation: Feature velocity without shared quality gates produced fragile releases "
            "and inconsistent local vs CI environments."
        ),
        role_scope=(
            "Task: Raise the engineering bar — introduce E2E/unit patterns, containerized delivery, "
            "and pipeline conventions the team can reuse across Angular and API services."
        ),
        quantified_results=[
            {"label": "Playwright suites", "value": "5+", "unit": "browser specs"},
            {"label": "API smoke scripts", "value": "8+", "unit": "verify_*.py"},
            {"label": "CI gate", "value": "every push", "unit": "Actions + Compose"},
        ],
        methodology=(
            "Action: Established Playwright E2E flows, Vitest unit-test practices, Docker packaging, "
            "and CI/CD — Jenkins with automated pipeline cloning at myHR; GitHub Actions on this "
            "portfolio. Documented Nginx/IIS edge concerns so environments stay reproducible."
        ),
        lessons_learned=(
            "Result: Quality becomes a shared contract. Mentorship includes CI/CD training and "
            "standard Git workflows, and the same gates run on the public repository behind this site."
        ),
        skill_slugs=["playwright", "docker", "angular", "fastapi"],
        skills=skills,
        cover_image_url="/assets/architecture-cicd.svg",
        preview_video_url="/assets/previews/feature-loop.webm",
        featured=False,
        featured_rank=None,
        category="Platform Engineering",
        client="myHR Corporation Limited",
        period="2019 – Present",
        gallery=[
            {
                "url": "/assets/architecture-cicd.svg",
                "altText": "Git push flowing through unit and browser gates into containerized Nginx or IIS deployment edges.",
                "caption": "Quality-gate topology",
            },
        ],
        artifacts=[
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
    )

    await _ensure_project(
        session,
        slug="dgf-enterprise-ynex",
        title="DGF Enterprise Ops Platform (YNEX)",
        summary=(
            "Enterprise business-management SPA (DGF/YNEX) on Angular 17 - seven domain modules "
            "for install, service tickets, sales, product, presale, and marketing, talking to four "
            "microservice APIs behind JWT RBAC."
        ),
        problem_context=(
            "Situation: An installation-and-service company needed one web ops console so install, "
            "after-sales, sales, product, and marketing teams could work from shared masters without "
            "losing role boundaries or duplicating SAP-fed data entry."
        ),
        role_scope=(
            "Task: Frontend owner for the YNEX Angular app - feature modules, shared Material/"
            "Tailwind UI, auth/guards/permissions, HTTP interceptors, dashboards, ticket workflows, "
            "install file uploads, and Bitbucket pipeline delivery."
        ),
        quantified_results=[
            {"label": "Business modules", "value": "7", "unit": "routed domains"},
            {"label": "Backend APIs", "value": "4", "unit": "microservices via gateway"},
            {"label": "Angular / Material", "value": "17.1", "unit": "TypeScript 5.2 SPA"},
            {"label": "Access model", "value": "RBAC", "unit": "JWT + route guards"},
        ],
        methodology=(
            "Action: Built a modular monolithic Angular 17 frontend (Tailwind + Angular Material, "
            "RxJS/BehaviorSubject state) with lazy-loaded domains: Common (users/org/SAP import), "
            "Install (projects, contractors, schedules, file upload), Service (tickets/claims), "
            "Sale, Product, Presale, and Marketing (including lead-lost reasons). Integrated four "
            "REST microservices (Common 8110, Installer 8120, Support 8130, Product 8140) through "
            "shared HTTP services, JWT interceptors, and permission flags (view/create/edit/remove). "
            "Ops surfaces include ECharts dashboards, ticket type/search/status rules, Google Maps/"
            "Leaflet where needed, and Bitbucket Pipelines for CI. Bundle work moved heavy libs to "
            "lazy routes and trimmed unused spreadsheet/moment weight."
        ),
        lessons_learned=(
            "Result: Department workflows stay in one SPA while authorization stays route- and "
            "permission-scoped. The engineering focus was modular front-end boundaries against a "
            "multi-API backend - without exposing customer data, SAP credentials, or proprietary templates."
        ),
        skill_slugs=[
            "angular",
            "typescript",
            "angular-material",
            "rxjs",
            "echarts",
            "bitbucket",
        ],
        skills=skills,
        cover_image_url="/assets/architecture-dgf.svg",
        preview_video_url="/assets/previews/feature-loop.webm",
        featured=True,
        featured_rank=4,
        category="Enterprise Platform",
        client="Installation & service enterprise (DGF)",
        period="2023 – 2024",
        gallery=[
            {
                "url": "/assets/architecture-dgf.svg",
                "altText": "Angular YNEX SPA with seven business modules calling four microservice APIs through a gateway under JWT RBAC.",
                "caption": "Module and API topology",
            },
        ],
        artifacts=[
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
    )

    await _ensure_project(
        session,
        slug="planetarium-eticket-booking",
        title="eTicket - Planetarium Booking Platform",
        summary=(
            "Production eTicket booking for Planetarium shows — Angular seat maps, FastAPI booking "
            "lifecycle, SQL Server domain model, and CPW QR payments with timed seat holds."
        ),
        problem_context=(
            "Situation: Venue operators needed reliable online booking where seats cannot double-sell, "
            "QR payment windows stay aligned with hold timeouts, and admins can recover paid bookings "
            "without corrupting the seat map."
        ),
        role_scope=(
            "Task: Full-stack owner across eTicket-Web (Angular) and eTicket-API (FastAPI) — booking "
            "CRUD, seat hold/release, payment status handling, admin mark-paid/refund/restore, and "
            "DEV/UAT/PRD delivery discipline."
        ),
        quantified_results=[
            {"label": "Seat hold / QR TTL", "value": "10", "unit": "minutes (PAYMENT_TIMEOUT)"},
            {"label": "Expire sweep", "value": "60s", "unit": "job + startup cleanup"},
            {"label": "Environments", "value": "DEV/UAT/PRD", "unit": "branched API + Web"},
            {"label": "Services", "value": "2", "unit": "Angular SPA + FastAPI"},
        ],
        methodology=(
            "Action: Modeled Event → Showtime → Zone/Seat → Booking → Ticket/BookedSeat → Payment. "
            "Only pending/paid bookings hold seats; cancel/expire/refund delete tickets and booked "
            "seats rather than flipping status alone. FastAPI sets expires_at to match QR TTL, runs "
            "expire_pending_bookings on a 60s cadence, and promotes gateway-completed payments to paid "
            "instead of falsely expiring them. Angular covers seat selection, my-bookings, admin "
            "booking manage (mark paid / refund / restore-paid), and QR modals. SQL Server is the "
            "transactional store; CPW is the payment gateway. E2E screen guides and booking-hold "
            "regression tests guard the seat invariants."
        ),
        lessons_learned=(
            "Result: Seat inventory stays consistent under cancel, timeout, and admin recovery paths. "
            "The hard parts were hold invariants, payment/gateway race handling, and "
            "environment-separated API/Web deploys — without exposing production secrets or customer data."
        ),
        skill_slugs=[
            "angular",
            "typescript",
            "fastapi",
            "sql-server",
            "payment-gateway",
            "playwright",
            "docker",
        ],
        skills=skills,
        cover_image_url="/assets/architecture-eticket.svg",
        preview_video_url="/assets/previews/feature-loop.webm",
        featured=True,
        featured_rank=5,
        category="Booking & Payments",
        client="Planetarium venue operator",
        period="2024 – 2025",
        gallery=[
            {
                "url": "/assets/architecture-eticket.svg",
                "altText": "Angular booking UI and FastAPI services with SQL Server, seat-hold lifecycle, and QR payment.",
                "caption": "Booking and payment topology",
            },
        ],
        artifacts=[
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
                "title": "Booking lifecycle notes",
                "kind": ArtifactKind.LINK.value,
                "url": "/work/planetarium-eticket-booking",
                "alt_text": "Case study page for the Planetarium eTicket platform.",
                "caption": "Six-Beat narrative distilled from the eTicket SYSTEM docs.",
            },
        ],
    )

    await session.commit()


async def seed_all(session: AsyncSession) -> None:
    await ensure_admin_user(session)
    await ensure_profile(session)
    await ensure_sample_portfolio(session)

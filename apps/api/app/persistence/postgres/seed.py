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

    # Merge Thai i18n block when missing (existing DBs from earlier seeds).
    payload = dict(row.payload or {})
    th = (payload.get("i18n") or {}).get("th") if isinstance(payload.get("i18n"), dict) else None
    if not th:
        from sqlalchemy.orm.attributes import flag_modified

        payload["i18n"] = DEFAULT_PROFILE.get("i18n", {})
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
) -> None:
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
    project.skills = linked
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
            ("Neo4j", "neo4j", "Data"),
            ("GraphRAG", "graphrag", "AI"),
            ("YOLOv8", "yolov8", "AI"),
            ("InsightFace", "insightface", "AI"),
            ("Gemini", "gemini", "AI"),
            ("Docker", "docker", "DevOps"),
            ("Playwright", "playwright", "QA"),
            ("Azure AD", "azure-ad", "Security"),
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
            "stays internal — architecture narrative and diagrams carry the interview story."
        ),
        skill_slugs=["angular", "typescript", "syncfusion", "azure-ad", "docker"],
        skills=skills,
        cover_image_url="/assets/architecture-hr.svg",
        preview_video_url="/assets/previews/feature-loop.webm",
        featured=True,
        featured_rank=1,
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
            "Multi-tenant video analytics SaaS — cascading YOLOv8/InsightFace pipelines, RBAC, "
            "Zoneless Angular dashboards, camera streaming, and GPU-accelerated inference workers."
        ),
        problem_context=(
            "Situation: Product and security teams needed real-time detection and recognition "
            "that could scale across tenants and camera protocols without saturating GPU capacity."
        ),
        role_scope=(
            "Task: R&D / full-stack owner — designed AI pipelines, multi-tenant security, frontend "
            "operations UI, streaming playback, and infrastructure monitoring for production load."
        ),
        quantified_results=[
            {"label": "Cascading models", "value": "2+", "unit": "YOLOv8 + InsightFace"},
            {"label": "Camera protocols", "value": "4", "unit": "RTSP/RTMP/HTTP/GB28181"},
            {"label": "Worker observability", "value": "Prom+Grafana", "unit": "GPU Docker workers"},
        ],
        methodology=(
            "Action: Built cascading multi-model pipelines (YOLOv8, InsightFace) with JSONB configs "
            "and an AI Studio for model management / YOLO fine-tuning. Frontend on Zoneless Angular "
            "with Tailwind and ECharts. Multi-protocol cameras (RTSP, RTMP, HTTP, GB28181) with HLS.js "
            "playback, clip buffers, and WebSocket alerts (LINE/Telegram/Discord). Docker Compose "
            "workers with frame-skip optimization, pipeline scheduling, Prometheus/Grafana, and "
            "automated retention. Embeddings/search via PostgreSQL (pgvector)."
        ),
        lessons_learned=(
            "Result: A production-shaped story from camera → GPU worker → embeddings → ops dashboard. "
            "This portfolio also ships an on-device YOLOv8 playground so interviewers can feel "
            "WebGPU/WASM trade-offs live without accessing proprietary IVAP source."
        ),
        skill_slugs=["yolov8", "insightface", "fastapi", "postgresql", "docker"],
        skills=skills,
        cover_image_url="/assets/architecture-vision.svg",
        preview_video_url="/assets/previews/feature-loop.webm",
        featured=True,
        featured_rank=2,
        artifacts=[
            {
                "title": "Vision pipeline schematic",
                "kind": ArtifactKind.DIAGRAM.value,
                "url": "/assets/architecture-vision.svg",
                "alt_text": (
                    "Flow from camera capture through edge inference models to backend embedding "
                    "storage and dashboard consumers."
                ),
                "caption": "Try the live /vision playground for browser-side YOLOv8 inference.",
            }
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
            "Situation: Recruiters and hiring managers need multi-hop answers about experience "
            "(skills ↔ projects ↔ tech) that naive vector RAG cannot ground reliably."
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
            "Result: Ask-my-AI is a real GraphRAG path, not a mocked widget. Prefer lean "
            "BackgroundTasks over Kafka at portfolio scale; keep Neo4j behind the API; push graph "
            "math to sync time. Data Science / IT foundations show up in embedding strategy and "
            "graph topology choices."
        ),
        skill_slugs=["angular", "fastapi", "neo4j", "graphrag", "gemini", "postgresql"],
        skills=skills,
        cover_image_url="/assets/architecture-overview.svg",
        preview_video_url="/assets/previews/feature-loop.webm",
        featured=True,
        featured_rank=3,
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
            "standard Git workflows. This repo’s verify_all + Playwright jobs are the public proof."
        ),
        skill_slugs=["playwright", "docker", "angular", "fastapi"],
        skills=skills,
        cover_image_url="/assets/architecture-cicd.svg",
        preview_video_url="/assets/previews/feature-loop.webm",
        featured=True,
        featured_rank=4,
        artifacts=[
            {
                "title": "CI / quality-gate topology",
                "kind": ArtifactKind.DIAGRAM.value,
                "url": "/assets/architecture-cicd.svg",
                "alt_text": (
                    "Diagram of git push through unit and Playwright gates into Dockerized "
                    "Nginx or IIS deployment edges."
                ),
                "caption": "Enterprise teams used GitLab CI; this public monorepo uses GitHub Actions.",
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

    await session.commit()


async def seed_all(session: AsyncSession) -> None:
    await ensure_admin_user(session)
    await ensure_profile(session)
    await ensure_sample_portfolio(session)

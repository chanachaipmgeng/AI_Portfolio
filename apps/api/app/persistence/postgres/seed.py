from datetime import UTC, datetime
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.security import hash_password
from app.core.settings import get_settings
from app.domain.enums import ArtifactKind, Neo4jSyncStatus, UserRole
from app.persistence.postgres.models import Artifact, Project, Skill, User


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
    project.title = title
    project.summary = summary
    project.problem_context = problem_context
    project.role_scope = role_scope
    project.quantified_results = quantified_results
    project.methodology = methodology
    project.lessons_learned = lessons_learned
    project.published = True
    project.skills = linked
    if project.neo4j_sync_status == Neo4jSyncStatus.SYNCED.value:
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
            "Led Angular architecture and upgrades for an enterprise HR platform with Azure AD SSO, "
            "RBAC, row-level filtering, and high-density Syncfusion dashboards."
        ),
        problem_context=(
            "Situation: Legacy HR modules needed a modern Angular foundation while preserving "
            "enterprise identity, authorization, and reporting for large employee datasets."
        ),
        role_scope=(
            "Task: Technical Lead / Front-End Architect — owned structure for Angular upgrades "
            "(through modern Signals-ready patterns), SSO integration, and dashboard UX for complex grids."
        ),
        quantified_results=[
            {"label": "Auth model", "value": "Azure AD SSO", "unit": "+ RBAC"},
            {"label": "UI density", "value": "Enterprise", "unit": "grids & charts"},
            {"label": "Delivery", "value": "GitLab CI", "unit": "pipeline"},
        ],
        methodology=(
            "Action: Led migration and architecture design on Angular with Syncfusion UI "
            "(Grids, Charts, OrgChart) and Bold Reports. Integrated Azure AD SSO, Role-Based Access "
            "Control, and row-level filtering. Automated delivery with GitLab CI/CD."
        ),
        lessons_learned=(
            "Result: The platform handles high-volume HR data with organization-grade security and "
            "dashboards that remain usable under dense operational reporting. Confidential source "
            "stays internal — architecture narrative and diagrams carry the interview story."
        ),
        skill_slugs=["angular", "typescript", "syncfusion", "azure-ad", "docker"],
        skills=skills,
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
        title="AI & Computer Vision Detection Pipelines",
        summary=(
            "R&D pipelines for video analytics — detection, face recognition, tracking, and "
            "hardware evaluation for edge camera deployments."
        ),
        problem_context=(
            "Situation: Product and security teams needed real-time detection and recognition "
            "pipelines that could run near cameras without shipping all video to a central GPU farm."
        ),
        role_scope=(
            "Task: R&D Engineer — evaluated edge hardware (camera systems / edge compute), "
            "prototyped detection and recognition stacks, and designed how embeddings flow into backends."
        ),
        quantified_results=[
            {"label": "Models", "value": "YOLOv8", "unit": "+ InsightFace"},
            {"label": "Tracking", "value": "DeepSORT", "unit": "pipeline"},
            {"label": "Embeddings", "value": "pgvector", "unit": "Postgres"},
        ],
        methodology=(
            "Action: Built end-to-end processing with YOLOv8, InsightFace, DeepSORT, and face-api.js "
            "experiments. Assessed edge hardware options and integrated vector storage/search via "
            "PostgreSQL (pgvector) for rapid retrieval of face/object embeddings."
        ),
        lessons_learned=(
            "Result: A practical pipeline story from camera → edge model → embeddings → query API. "
            "This portfolio also ships an on-device YOLOv8 playground so interviewers can feel the "
            "WebGPU/WASM trade-offs live."
        ),
        skill_slugs=["yolov8", "insightface", "fastapi", "postgresql", "docker"],
        skills=skills,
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
            {"label": "E2E", "value": "Playwright", "unit": "suite"},
            {"label": "Unit", "value": "Vitest", "unit": "patterns"},
            {"label": "Edge", "value": "Docker", "unit": "+ Nginx/IIS"},
        ],
        methodology=(
            "Action: Established Playwright E2E flows, Vitest unit-test practices, Docker packaging, "
            "and CI/CD (GitLab in enterprise teams; GitHub Actions on this portfolio). Documented "
            "Nginx/IIS edge concerns so environments stay reproducible."
        ),
        lessons_learned=(
            "Result: Quality becomes a shared contract. This repo’s verify_all + Playwright jobs "
            "are the public proof — every push exercises health, graph, chat, and hardening checks."
        ),
        skill_slugs=["playwright", "docker", "angular", "fastapi"],
        skills=skills,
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
    await ensure_sample_portfolio(session)

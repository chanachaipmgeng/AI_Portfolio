from datetime import UTC, datetime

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


async def ensure_sample_portfolio(session: AsyncSession) -> None:
    existing = await session.execute(
        select(Project).where(Project.slug == "graph-rag-portfolio-platform")
    )
    if existing.scalar_one_or_none() is not None:
        return

    skill_specs = [
        ("Angular", "angular", "Frontend"),
        ("FastAPI", "fastapi", "Backend"),
        ("Neo4j", "neo4j", "Data"),
        ("GraphRAG", "graphrag", "AI"),
    ]
    skills: list[Skill] = []
    for name, slug, category in skill_specs:
        found = await session.execute(select(Skill).where(Skill.slug == slug))
        skill = found.scalar_one_or_none()
        if skill is None:
            skill = Skill(name=name, slug=slug, category=category)
            session.add(skill)
        skills.append(skill)

    await session.flush()

    project = Project(
        slug="graph-rag-portfolio-platform",
        title="GraphRAG Portfolio Platform",
        summary=(
            "Enterprise-grade personal portfolio with hybrid GraphRAG retrieval, "
            "edge computer vision, and polyglot persistence."
        ),
        problem_context=(
            "Static portfolio sites fail both human screeners (30–60s attention) and AI parsers. "
            "They cannot demonstrate multi-hop reasoning over skills and case studies, "
            "nor prove edge ML competence without shipping private video off-device."
        ),
        role_scope=(
            "Lead / System Architect — owned end-to-end architecture: Angular zoneless frontend, "
            "FastAPI gateway, PostgreSQL source of truth, Neo4j derived knowledge graph, "
            "Redis cost controls, and Docker/Nginx production topology."
        ),
        quantified_results=[
            {"label": "Chat cost control", "value": ">=0.92", "unit": "semantic cache hit"},
            {"label": "Public chat rate limit", "value": "5", "unit": "req/min/IP"},
            {"label": "Graph render target", "value": "60", "unit": "FPS WebGL"},
        ],
        methodology=(
            "Hybrid retrieval combines dense vectors, sparse full-text, and Cypher multi-hop "
            "over (:Skill)-[:APPLIED_IN]->(:Project), fused with Weighted Reciprocal Rank Fusion "
            "before Gemini streaming. CMS writes commit to PostgreSQL under ACID, then "
            "BackgroundTasks sync Neo4j with pre-computed centrality and Leiden communities."
        ),
        lessons_learned=(
            "Prefer lean BackgroundTasks over Kafka/CDC at personal-portfolio scale; "
            "keep Neo4j behind a strict API gateway; and push heavy graph metrics to sync time "
            "so the browser only renders. Trade-off: eventual consistency requires visible "
            "PENDING/FAILED sync states and an admin retry path."
        ),
        published=True,
        neo4j_sync_status=Neo4jSyncStatus.PENDING.value,
        published_at=datetime.now(UTC),
        skills=skills,
    )
    session.add(project)
    await session.flush()

    session.add(
        Artifact(
            project_id=project.id,
            title="Balanced distributed architecture",
            kind=ArtifactKind.DIAGRAM.value,
            url="/assets/architecture-overview.svg",
            alt_text=(
                "Architecture diagram showing Nginx reverse proxy in front of Angular SPA and FastAPI, "
                "with PostgreSQL as source of truth, Neo4j derived graph, Redis cache, and Gemini via Genkit."
            ),
            caption="Browser never connects to Neo4j; all graph access is FastAPI-mediated.",
            sort_order=0,
        )
    )
    session.add(
        Artifact(
            project_id=project.id,
            title="OpenAPI contract",
            kind=ArtifactKind.LINK.value,
            url="/docs",
            alt_text="Link to the FastAPI OpenAPI documentation for the portfolio API contract.",
            caption="contracts/openapi.yaml is the shared source of truth for web and api.",
            sort_order=1,
        )
    )

    await session.commit()


async def seed_all(session: AsyncSession) -> None:
    await ensure_admin_user(session)
    await ensure_sample_portfolio(session)

from __future__ import annotations

from datetime import UTC, datetime

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.domain.enums import Neo4jSyncStatus
from app.persistence.postgres.models import Artifact, Project, Skill
from app.schemas.admin import ProjectWrite


async def apply_project_write(db: AsyncSession, project: Project, body: ProjectWrite) -> None:
    if body.skillIds:
        skills_result = await db.execute(select(Skill).where(Skill.id.in_(body.skillIds)))
        skills = list(skills_result.scalars().all())
        if len(skills) != len(set(body.skillIds)):
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Unknown skillIds")
    else:
        skills = []

    was_published = project.published
    project.slug = body.slug
    project.title = body.title
    project.summary = body.summary
    project.problem_context = body.problemContext
    project.role_scope = body.roleScope
    project.quantified_results = [item.model_dump() for item in body.quantifiedResults]
    project.methodology = body.methodology
    project.lessons_learned = body.lessonsLearned
    project.business_impact = body.businessImpact
    project.cover_image_url = body.coverImageUrl
    project.preview_video_url = body.previewVideoUrl
    project.category = (body.category or "").strip() or None
    project.client = (body.client or "").strip() or None
    project.period = (body.period or "").strip() or None
    project.gallery = [item.model_dump() for item in body.gallery]
    if body.i18n is None:
        project.i18n = None
    else:
        dumped = body.i18n.model_dump(exclude_none=True)
        th = dumped.get("th") if isinstance(dumped, dict) else None
        if not th:
            project.i18n = None
        else:
            project.i18n = dumped
    project.published = body.published
    project.featured = body.featured
    project.featured_rank = body.featuredRank if body.featured else None
    project.skills = skills
    project.neo4j_sync_status = Neo4jSyncStatus.PENDING.value
    project.sync_error = None

    if body.published and not was_published:
        project.published_at = datetime.now(UTC)
    if not body.published:
        project.published_at = None
        project.featured = False
        project.featured_rank = None

    project.artifacts.clear()
    await db.flush()
    for index, item in enumerate(body.evidence):
        project.artifacts.append(
            Artifact(
                title=item.title,
                kind=item.kind,
                url=item.url,
                alt_text=item.altText,
                caption=item.caption,
                sort_order=index,
            )
        )

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import selectinload
from sqlalchemy.ext.asyncio import AsyncSession

from app.persistence.postgres.database import get_db
from app.persistence.postgres.models import Project
from app.schemas.projects import (
    EvidenceItem,
    ProjectDetail,
    ProjectListResponse,
    ProjectSummary,
    QuantifiedResult,
)

router = APIRouter(tags=["projects"])


def _quantified_results(raw: list | None) -> list[QuantifiedResult]:
    if not raw:
        return []
    return [QuantifiedResult.model_validate(item) for item in raw]


def _to_summary(project: Project) -> ProjectSummary:
    return ProjectSummary(
        id=project.id,
        slug=project.slug,
        title=project.title,
        summary=project.summary,
        quantifiedResults=_quantified_results(project.quantified_results),
        skillNames=[skill.name for skill in project.skills],
        coverImageUrl=project.cover_image_url,
        previewVideoUrl=project.preview_video_url,
        featured=bool(project.featured),
        featuredRank=project.featured_rank,
    )


def _to_detail(project: Project) -> ProjectDetail:
    evidence = [
        EvidenceItem(
            title=artifact.title,
            kind=artifact.kind,
            url=artifact.url,
            altText=artifact.alt_text,
            caption=artifact.caption,
        )
        for artifact in sorted(project.artifacts, key=lambda a: a.sort_order)
    ]
    summary = _to_summary(project)
    return ProjectDetail(
        **summary.model_dump(),
        problemContext=project.problem_context,
        roleScope=project.role_scope,
        methodology=project.methodology,
        evidence=evidence,
        lessonsLearned=project.lessons_learned,
        publishedAt=project.published_at,
    )


@router.get("/projects", response_model=ProjectListResponse)
async def list_projects(
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    featured: bool | None = Query(None, description="When true, only featured projects (max useful for home)"),
    db: AsyncSession = Depends(get_db),
) -> ProjectListResponse:
    filters = [Project.published.is_(True)]
    if featured is True:
        filters.append(Project.featured.is_(True))
        limit = min(limit, 5)

    total_result = await db.execute(select(func.count()).select_from(Project).where(*filters))
    total = int(total_result.scalar_one())

    order = (
        Project.featured_rank.asc().nullslast(),
        Project.published_at.desc().nullslast(),
        Project.created_at.desc(),
    )
    if featured is not True:
        order = (Project.published_at.desc().nullslast(), Project.created_at.desc())

    result = await db.execute(
        select(Project)
        .where(*filters)
        .options(selectinload(Project.skills))
        .order_by(*order)
        .offset(offset)
        .limit(limit)
    )
    projects = result.scalars().unique().all()
    return ProjectListResponse(items=[_to_summary(p) for p in projects], total=total)


@router.get("/projects/{slug}", response_model=ProjectDetail)
async def get_project_by_slug(slug: str, db: AsyncSession = Depends(get_db)) -> ProjectDetail:
    result = await db.execute(
        select(Project)
        .where(Project.slug == slug, Project.published.is_(True))
        .options(selectinload(Project.skills), selectinload(Project.artifacts))
    )
    project = result.scalar_one_or_none()
    if project is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")
    return _to_detail(project)

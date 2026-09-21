from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import selectinload
from sqlalchemy.ext.asyncio import AsyncSession

from app.persistence.postgres.database import get_db
from app.persistence.postgres.models import Project, ProjectSkill, Skill
from app.schemas.projects import (
    EvidenceItem,
    FacetValue,
    GalleryImage,
    ProjectDetail,
    ProjectFacetsResponse,
    ProjectI18n,
    ProjectListResponse,
    ProjectSummary,
    QuantifiedResult,
    SkillFacet,
)

router = APIRouter(tags=["projects"])


def _quantified_results(raw: list | None) -> list[QuantifiedResult]:
    if not raw:
        return []
    return [QuantifiedResult.model_validate(item) for item in raw]


def _gallery(raw: list | None) -> list[GalleryImage]:
    if not raw:
        return []
    return [GalleryImage.model_validate(item) for item in raw]


def _project_i18n(raw: dict | None) -> ProjectI18n | None:
    if not raw:
        return None
    return ProjectI18n.model_validate(raw)


def _to_summary(project: Project) -> ProjectSummary:
    return ProjectSummary(
        id=project.id,
        slug=project.slug,
        title=project.title,
        summary=project.summary,
        businessImpact=project.business_impact,
        quantifiedResults=_quantified_results(project.quantified_results),
        skillNames=[skill.name for skill in project.skills],
        coverImageUrl=project.cover_image_url,
        previewVideoUrl=project.preview_video_url,
        featured=bool(project.featured),
        featuredRank=project.featured_rank,
        category=project.category,
        client=project.client,
        period=project.period,
        gallery=_gallery(project.gallery),
        i18n=_project_i18n(project.i18n),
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
    category: str | None = Query(None, description="Exact project category, e.g. 'Enterprise Platform'"),
    skill: list[str] | None = Query(None, description="Skill slug; repeat to require all of them"),
    skillCategory: str | None = Query(None, description="Skill grouping, e.g. 'AI', 'Frontend'"),
    q: str | None = Query(None, max_length=120, description="Free text over title and summary"),
    db: AsyncSession = Depends(get_db),
) -> ProjectListResponse:
    filters = [Project.published.is_(True)]
    if featured is True:
        filters.append(Project.featured.is_(True))
        limit = min(limit, 5)
    if category:
        filters.append(Project.category == category)
    if q:
        needle = f"%{q.strip()}%"
        filters.append(or_(Project.title.ilike(needle), Project.summary.ilike(needle)))
    for slug in skill or []:
        filters.append(
            Project.id.in_(
                select(ProjectSkill.project_id)
                .join(Skill, Skill.id == ProjectSkill.skill_id)
                .where(Skill.slug == slug)
            )
        )
    if skillCategory:
        filters.append(
            Project.id.in_(
                select(ProjectSkill.project_id)
                .join(Skill, Skill.id == ProjectSkill.skill_id)
                .where(Skill.category == skillCategory)
            )
        )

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


@router.get("/projects/facets", response_model=ProjectFacetsResponse)
async def list_project_facets(db: AsyncSession = Depends(get_db)) -> ProjectFacetsResponse:
    """Filter options for the work index, counted over published projects only."""
    published = Project.published.is_(True)

    total = int(
        (await db.execute(select(func.count()).select_from(Project).where(published))).scalar_one()
    )

    category_rows = await db.execute(
        select(Project.category, func.count(Project.id))
        .where(published, Project.category.isnot(None), Project.category != "")
        .group_by(Project.category)
        .order_by(func.count(Project.id).desc(), Project.category.asc())
    )
    categories = [
        FacetValue(value=value, label=value, count=int(count))
        for value, count in category_rows.all()
    ]

    skill_rows = await db.execute(
        select(Skill.slug, Skill.name, Skill.category, func.count(Project.id))
        .join(ProjectSkill, ProjectSkill.skill_id == Skill.id)
        .join(Project, Project.id == ProjectSkill.project_id)
        .where(published)
        .group_by(Skill.slug, Skill.name, Skill.category)
        .order_by(func.count(Project.id).desc(), Skill.name.asc())
    )
    skills = [
        SkillFacet(slug=slug, name=name, category=skill_category, count=int(count))
        for slug, name, skill_category, count in skill_rows.all()
    ]

    skill_category_rows = await db.execute(
        select(Skill.category, func.count(func.distinct(Project.id)))
        .join(ProjectSkill, ProjectSkill.skill_id == Skill.id)
        .join(Project, Project.id == ProjectSkill.project_id)
        .where(published, Skill.category.isnot(None), Skill.category != "")
        .group_by(Skill.category)
        .order_by(func.count(func.distinct(Project.id)).desc(), Skill.category.asc())
    )
    skill_categories = [
        FacetValue(value=value, label=value, count=int(count))
        for value, count in skill_category_rows.all()
    ]

    return ProjectFacetsResponse(
        categories=categories,
        skills=skills,
        skillCategories=skill_categories,
        total=total,
    )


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

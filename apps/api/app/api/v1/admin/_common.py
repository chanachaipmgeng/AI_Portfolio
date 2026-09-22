from __future__ import annotations

from uuid import UUID

from fastapi import Request
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.security import create_access_token
from app.persistence.postgres.models import MediaAsset, Project, Skill, User
from app.schemas.admin import AdminProject, MediaAssetOut, SkillOut
from app.schemas.auth import LoginResponse
from app.schemas.projects import (
    EvidenceItem,
    GalleryImage,
    ProjectI18n,
    QuantifiedResult,
)

PROFILE_KEY = "default"


def _client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def _issue_token(user: User) -> LoginResponse:
    token, expires_in = create_access_token(
        subject=str(user.id),
        extra_claims={"email": user.email, "role": user.role},
    )
    return LoginResponse(accessToken=token, tokenType="bearer", expiresIn=expires_in)


def _to_admin_project(project: Project) -> AdminProject:
    evidence = [
        EvidenceItem(
            title=a.title,
            kind=a.kind,
            url=a.url,
            altText=a.alt_text,
            caption=a.caption,
        )
        for a in sorted(project.artifacts, key=lambda x: x.sort_order)
    ]
    return AdminProject(
        id=project.id,
        slug=project.slug,
        title=project.title,
        summary=project.summary,
        businessImpact=project.business_impact,
        quantifiedResults=[QuantifiedResult.model_validate(item) for item in (project.quantified_results or [])],
        skillNames=[s.name for s in project.skills],
        coverImageUrl=project.cover_image_url,
        previewVideoUrl=project.preview_video_url,
        featured=bool(project.featured),
        featuredRank=project.featured_rank,
        category=project.category,
        client=project.client,
        period=project.period,
        gallery=[GalleryImage.model_validate(item) for item in (project.gallery or [])],
        i18n=ProjectI18n.model_validate(project.i18n) if project.i18n else None,
        problemContext=project.problem_context,
        roleScope=project.role_scope,
        methodology=project.methodology,
        evidence=evidence,
        lessonsLearned=project.lessons_learned,
        publishedAt=project.published_at,
        published=project.published,
        neo4jSyncStatus=project.neo4j_sync_status,
        syncError=project.sync_error,
        updatedAt=project.updated_at,
    )


def _skill_out(skill: Skill) -> SkillOut:
    return SkillOut(id=skill.id, name=skill.name, slug=skill.slug, category=skill.category)


def _media_out(asset: MediaAsset) -> MediaAssetOut:
    return MediaAssetOut(
        id=asset.id,
        filename=asset.filename,
        mimeType=asset.mime_type,
        sizeBytes=asset.size_bytes,
        url=asset.url_path,
        altText=asset.alt_text,
        createdAt=asset.created_at,
    )


async def _load_project(db: AsyncSession, project_id: UUID) -> Project | None:
    result = await db.execute(
        select(Project)
        .where(Project.id == project_id)
        .options(selectinload(Project.skills), selectinload(Project.artifacts), selectinload(Project.sync_logs))
    )
    return result.scalar_one_or_none()

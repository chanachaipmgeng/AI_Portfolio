from __future__ import annotations

import logging
from datetime import UTC, datetime
from uuid import UUID

from fastapi import (
    APIRouter,
    BackgroundTasks,
    Depends,
    File,
    Form,
    HTTPException,
    Request,
    Response,
    UploadFile,
    status,
)
from sqlalchemy import func, select
from sqlalchemy.orm import selectinload
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_admin
from app.core.rate_limit import allow_face_login_request
from app.core.security import create_access_token, verify_password
from app.core.settings import get_settings
from app.domain.enums import Neo4jSyncStatus
from app.persistence.postgres.database import get_db
from app.persistence.postgres.models import Artifact, MediaAsset, ProfileSettings, Project, Skill, SyncLog, User
from app.schemas.admin import (
    AdminProject,
    AdminProjectListResponse,
    MediaAssetOut,
    MediaListResponse,
    MediaUpdate,
    ProfilePayload,
    ProjectWrite,
    SkillListResponse,
    SkillOut,
    SkillWrite,
    SyncLogOut,
)
from app.schemas.auth import (
    FaceDescriptorRequest,
    FaceLoginRequest,
    FaceStatusResponse,
    LoginRequest,
    LoginResponse,
)
from app.schemas.projects import (
    EvidenceItem,
    GalleryImage,
    ProjectI18n,
    QuantifiedResult,
)
from app.services.auth.face_match import is_face_match
from app.services.graph.metrics import upsert_person_profile
from app.services.media.storage import delete_stored_file, public_url, store_upload
from app.services.sync.project_sync import enqueue_project_delete_sync, enqueue_project_sync

router = APIRouter(prefix="/admin", tags=["admin"])
logger = logging.getLogger(__name__)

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


async def _apply_write(db: AsyncSession, project: Project, body: ProjectWrite) -> None:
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


@router.post("/auth/login", response_model=LoginResponse)
async def admin_login(body: LoginRequest, db: AsyncSession = Depends(get_db)) -> LoginResponse:
    result = await db.execute(select(User).where(User.email == body.email))
    user = result.scalar_one_or_none()
    if user is None or not verify_password(body.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )
    return _issue_token(user)


@router.post("/auth/face-login", response_model=LoginResponse)
async def admin_face_login(
    body: FaceLoginRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> LoginResponse:
    allowed, remaining = await allow_face_login_request(_client_ip(request))
    if not allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Face login rate limit exceeded",
            headers={"X-RateLimit-Remaining": str(remaining)},
        )

    result = await db.execute(select(User).where(User.email == body.email))
    user = result.scalar_one_or_none()
    settings = get_settings()
    gallery = user.face_embedding if user is not None else None
    if (
        user is None
        or not isinstance(gallery, list)
        or len(gallery) != len(body.descriptor)
        or not is_face_match(body.descriptor, [float(x) for x in gallery], settings.face_match_threshold)
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Face login failed",
        )
    return _issue_token(user)


@router.get("/auth/face", response_model=FaceStatusResponse)
async def admin_face_status(
    admin: User = Depends(get_current_admin),
) -> FaceStatusResponse:
    enrolled = isinstance(admin.face_embedding, list) and len(admin.face_embedding) > 0
    enrolled_at = admin.face_enrolled_at.isoformat() if admin.face_enrolled_at else None
    return FaceStatusResponse(enrolled=enrolled, enrolledAt=enrolled_at)


@router.post("/auth/face/enroll", response_model=FaceStatusResponse)
async def admin_face_enroll(
    body: FaceDescriptorRequest,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(get_current_admin),
) -> FaceStatusResponse:
    admin.face_embedding = [float(x) for x in body.descriptor]
    admin.face_enrolled_at = datetime.now(UTC)
    await db.commit()
    await db.refresh(admin)
    return FaceStatusResponse(
        enrolled=True,
        enrolledAt=admin.face_enrolled_at.isoformat() if admin.face_enrolled_at else None,
    )


@router.delete("/auth/face", response_model=FaceStatusResponse)
async def admin_face_clear(
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(get_current_admin),
) -> FaceStatusResponse:
    admin.face_embedding = None
    admin.face_enrolled_at = None
    await db.commit()
    return FaceStatusResponse(enrolled=False, enrolledAt=None)


@router.get("/projects", response_model=AdminProjectListResponse)
async def admin_list_projects(
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_admin),
) -> AdminProjectListResponse:
    total = int((await db.execute(select(func.count()).select_from(Project))).scalar_one())
    result = await db.execute(
        select(Project)
        .options(selectinload(Project.skills), selectinload(Project.artifacts))
        .order_by(Project.updated_at.desc())
    )
    projects = result.scalars().unique().all()
    return AdminProjectListResponse(items=[_to_admin_project(p) for p in projects], total=total)


@router.get("/projects/{project_id}", response_model=AdminProject)
async def admin_get_project(
    project_id: UUID,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_admin),
) -> AdminProject:
    project = await _load_project(db, project_id)
    if project is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")
    return _to_admin_project(project)


@router.post("/projects", response_model=AdminProject, status_code=status.HTTP_201_CREATED)
async def admin_create_project(
    body: ProjectWrite,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(get_current_admin),
) -> AdminProject:
    existing = await db.execute(select(Project).where(Project.slug == body.slug))
    if existing.scalar_one_or_none() is not None:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Slug already exists")

    project = Project()
    db.add(project)
    await db.flush()
    await _apply_write(db, project, body)
    await db.commit()

    project = await _load_project(db, project.id)
    assert project is not None
    background_tasks.add_task(enqueue_project_sync, project.id, admin.id)
    return _to_admin_project(project)


@router.put("/projects/{project_id}", response_model=AdminProject)
async def admin_update_project(
    project_id: UUID,
    body: ProjectWrite,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(get_current_admin),
) -> AdminProject:
    project = await _load_project(db, project_id)
    if project is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")

    clash = await db.execute(select(Project).where(Project.slug == body.slug, Project.id != project_id))
    if clash.scalar_one_or_none() is not None:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Slug already exists")

    await _apply_write(db, project, body)
    await db.commit()
    project = await _load_project(db, project_id)
    assert project is not None
    background_tasks.add_task(enqueue_project_sync, project.id, admin.id)
    return _to_admin_project(project)


@router.delete("/projects/{project_id}", status_code=status.HTTP_204_NO_CONTENT)
async def admin_delete_project(
    project_id: UUID,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_admin),
) -> Response:
    project = await _load_project(db, project_id)
    if project is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")
    await db.delete(project)
    await db.commit()
    background_tasks.add_task(enqueue_project_delete_sync, project_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/skills", response_model=SkillListResponse)
async def admin_list_skills(
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_admin),
) -> SkillListResponse:
    result = await db.execute(select(Skill).order_by(Skill.name))
    skills = result.scalars().all()
    return SkillListResponse(items=[_skill_out(s) for s in skills])


@router.post("/skills", response_model=SkillOut, status_code=status.HTTP_201_CREATED)
async def admin_create_skill(
    body: SkillWrite,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_admin),
) -> SkillOut:
    existing = await db.execute(select(Skill).where(Skill.slug == body.slug))
    if existing.scalar_one_or_none() is not None:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Skill slug exists")
    skill = Skill(name=body.name, slug=body.slug, category=body.category)
    db.add(skill)
    await db.commit()
    await db.refresh(skill)
    return _skill_out(skill)


@router.put("/skills/{skill_id}", response_model=SkillOut)
async def admin_update_skill(
    skill_id: UUID,
    body: SkillWrite,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_admin),
) -> SkillOut:
    result = await db.execute(select(Skill).where(Skill.id == skill_id))
    skill = result.scalar_one_or_none()
    if skill is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Skill not found")
    clash = await db.execute(select(Skill).where(Skill.slug == body.slug, Skill.id != skill_id))
    if clash.scalar_one_or_none() is not None:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Skill slug exists")
    skill.name = body.name
    skill.slug = body.slug
    skill.category = body.category
    await db.commit()
    await db.refresh(skill)
    return _skill_out(skill)


@router.delete("/skills/{skill_id}", status_code=status.HTTP_204_NO_CONTENT)
async def admin_delete_skill(
    skill_id: UUID,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_admin),
) -> Response:
    result = await db.execute(
        select(Skill).where(Skill.id == skill_id).options(selectinload(Skill.projects))
    )
    skill = result.scalar_one_or_none()
    if skill is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Skill not found")
    if skill.projects:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Skill is linked to {len(skill.projects)} project(s)",
        )
    await db.delete(skill)
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/media", response_model=MediaListResponse)
async def admin_list_media(
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_admin),
) -> MediaListResponse:
    total = int((await db.execute(select(func.count()).select_from(MediaAsset))).scalar_one())
    result = await db.execute(select(MediaAsset).order_by(MediaAsset.created_at.desc()))
    items = result.scalars().all()
    return MediaListResponse(items=[_media_out(a) for a in items], total=total)


@router.post("/media", response_model=MediaAssetOut, status_code=status.HTTP_201_CREATED)
async def admin_upload_media(
    file: UploadFile = File(...),
    altText: str | None = Form(default=None),
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(get_current_admin),
) -> MediaAssetOut:
    settings = get_settings()
    try:
        original, stored, mime, size = await store_upload(file, settings)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)) from exc

    asset = MediaAsset(
        filename=original,
        stored_name=stored,
        mime_type=mime,
        size_bytes=size,
        url_path=public_url(stored, settings),
        alt_text=altText,
        uploaded_by=admin.id,
    )
    db.add(asset)
    await db.commit()
    await db.refresh(asset)
    return _media_out(asset)


@router.patch("/media/{media_id}", response_model=MediaAssetOut)
async def admin_update_media(
    media_id: UUID,
    body: MediaUpdate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_admin),
) -> MediaAssetOut:
    result = await db.execute(select(MediaAsset).where(MediaAsset.id == media_id))
    asset = result.scalar_one_or_none()
    if asset is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Media not found")
    asset.alt_text = body.altText
    await db.commit()
    await db.refresh(asset)
    return _media_out(asset)


@router.delete("/media/{media_id}", status_code=status.HTTP_204_NO_CONTENT)
async def admin_delete_media(
    media_id: UUID,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_admin),
) -> Response:
    settings = get_settings()
    result = await db.execute(select(MediaAsset).where(MediaAsset.id == media_id))
    asset = result.scalar_one_or_none()
    if asset is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Media not found")

    refs = await db.execute(
        select(func.count())
        .select_from(Artifact)
        .where(Artifact.url == asset.url_path)
    )
    cover_refs = await db.execute(
        select(func.count()).select_from(Project).where(Project.cover_image_url == asset.url_path)
    )
    gallery_refs = await db.execute(
        select(func.count())
        .select_from(Project)
        .where(Project.gallery.contains([{"url": asset.url_path}]))
    )
    in_use = int(refs.scalar_one()) + int(cover_refs.scalar_one()) + int(gallery_refs.scalar_one())
    if in_use:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Media is referenced by {in_use} project field(s)",
        )

    stored = asset.stored_name
    await db.delete(asset)
    await db.commit()
    delete_stored_file(stored, settings)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/profile", response_model=ProfilePayload)
async def admin_get_profile(
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_admin),
) -> ProfilePayload:
    result = await db.execute(select(ProfileSettings).where(ProfileSettings.key == PROFILE_KEY))
    row = result.scalar_one_or_none()
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Profile not seeded")
    return ProfilePayload.model_validate(row.payload)


@router.put("/profile", response_model=ProfilePayload)
async def admin_put_profile(
    body: ProfilePayload,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_admin),
) -> ProfilePayload:
    result = await db.execute(select(ProfileSettings).where(ProfileSettings.key == PROFILE_KEY))
    row = result.scalar_one_or_none()
    payload = body.model_dump(exclude_none=True)
    if row is None:
        row = ProfileSettings(key=PROFILE_KEY, payload=payload)
        db.add(row)
    else:
        # Preserve locale overlays when Admin chrome form omits i18n.
        existing = dict(row.payload or {})
        if "i18n" not in payload and existing.get("i18n"):
            payload["i18n"] = existing["i18n"]
        row.payload = payload
    await db.commit()
    # Keep Neo4j Person node aligned for career / profile GraphRAG grounding.
    background_tasks.add_task(upsert_person_profile, payload)
    try:
        from app.core.semantic_cache import invalidate_semantic_cache

        await invalidate_semantic_cache()
    except Exception:  # noqa: BLE001
        logger.warning(
            "Semantic cache invalidate failed after profile save",
            extra={"event": "semcache_invalidate_failed", "source": "admin_profile"},
        )
    return ProfilePayload.model_validate(payload)


@router.post("/sync/{project_id}/retry", response_model=AdminProject, status_code=status.HTTP_202_ACCEPTED)
async def admin_retry_sync(
    project_id: UUID,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(get_current_admin),
) -> AdminProject:
    project = await _load_project(db, project_id)
    if project is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")
    project.neo4j_sync_status = Neo4jSyncStatus.PENDING.value
    project.sync_error = None
    await db.commit()
    project = await _load_project(db, project_id)
    assert project is not None
    background_tasks.add_task(enqueue_project_sync, project.id, admin.id)
    return _to_admin_project(project)


@router.get("/projects/{project_id}/sync-logs", response_model=list[SyncLogOut])
async def admin_list_sync_logs(
    project_id: UUID,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_admin),
) -> list[SyncLogOut]:
    project = await _load_project(db, project_id)
    if project is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")
    result = await db.execute(
        select(SyncLog).where(SyncLog.project_id == project_id).order_by(SyncLog.started_at.desc()).limit(50)
    )
    logs = result.scalars().all()
    return [
        SyncLogOut(
            id=log.id,
            projectId=log.project_id,
            status=log.status,
            message=log.message,
            startedAt=log.started_at,
            finishedAt=log.finished_at,
        )
        for log in logs
    ]

from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_admin
from app.core.settings import get_settings
from app.persistence.postgres.database import get_db
from app.persistence.postgres.models import Artifact, MediaAsset, Project, User
from app.schemas.admin import MediaAssetOut, MediaListResponse, MediaUpdate
from app.services.media.storage import delete_stored_file, public_url, store_upload

from ._common import _media_out

router = APIRouter()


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

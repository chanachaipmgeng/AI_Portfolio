from __future__ import annotations

import logging

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_admin
from app.persistence.postgres.database import get_db
from app.persistence.postgres.models import ProfileSettings, User
from app.schemas.admin import ProfilePayload
from app.services.graph.metrics import upsert_person_profile

from ._common import PROFILE_KEY

router = APIRouter()
logger = logging.getLogger(__name__)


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

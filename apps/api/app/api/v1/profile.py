from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.persistence.postgres.database import get_db
from app.persistence.postgres.models import ProfileSettings
from app.schemas.admin import ProfilePayload

router = APIRouter(tags=["profile"])

PROFILE_KEY = "default"


@router.get("/profile", response_model=ProfilePayload)
async def get_public_profile(db: AsyncSession = Depends(get_db)) -> ProfilePayload:
    result = await db.execute(select(ProfileSettings).where(ProfileSettings.key == PROFILE_KEY))
    row = result.scalar_one_or_none()
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Profile not found")
    return ProfilePayload.model_validate(row.payload)

from __future__ import annotations

from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_admin
from app.core.rate_limit import allow_face_login_request
from app.core.security import verify_password
from app.core.settings import get_settings
from app.persistence.postgres.database import get_db
from app.persistence.postgres.models import User
from app.schemas.auth import (
    FaceDescriptorRequest,
    FaceLoginRequest,
    FaceStatusResponse,
    LoginRequest,
    LoginResponse,
)
from app.services.auth.face_match import is_face_match

from ._common import _client_ip, _issue_token

router = APIRouter()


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

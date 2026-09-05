from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import hash_password
from app.core.settings import get_settings
from app.domain.enums import UserRole
from app.persistence.postgres.models import User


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

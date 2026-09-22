from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import get_current_admin
from app.persistence.postgres.database import get_db
from app.persistence.postgres.models import Skill, User
from app.schemas.admin import SkillListResponse, SkillOut, SkillWrite

from ._common import _skill_out

router = APIRouter()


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

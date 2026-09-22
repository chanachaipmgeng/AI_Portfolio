from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Response, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import get_current_admin
from app.domain.enums import Neo4jSyncStatus
from app.persistence.postgres.database import get_db
from app.persistence.postgres.models import Project, SyncLog, User
from app.schemas.admin import AdminProject, AdminProjectListResponse, ProjectWrite, SyncLogOut
from app.services.cms.project_write import apply_project_write
from app.services.sync.project_sync import enqueue_project_delete_sync, enqueue_project_sync

from ._common import _load_project, _to_admin_project

router = APIRouter()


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
    await apply_project_write(db, project, body)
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

    await apply_project_write(db, project, body)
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

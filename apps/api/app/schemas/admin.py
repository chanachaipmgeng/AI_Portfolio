from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field

from app.schemas.projects import EvidenceItem, ProjectDetail, QuantifiedResult


class ProjectWrite(BaseModel):
    slug: str = Field(pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
    title: str
    summary: str | None = None
    problemContext: str
    roleScope: str
    quantifiedResults: list[QuantifiedResult] = Field(default_factory=list)
    methodology: str
    evidence: list[EvidenceItem] = Field(default_factory=list)
    lessonsLearned: str
    skillIds: list[UUID] = Field(default_factory=list)
    published: bool = False


class AdminProject(ProjectDetail):
    published: bool
    neo4jSyncStatus: str
    syncError: str | None = None
    updatedAt: datetime | None = None


class AdminProjectListResponse(BaseModel):
    items: list[AdminProject]
    total: int


class SkillOut(BaseModel):
    id: UUID
    name: str
    slug: str
    category: str | None = None


class SkillWrite(BaseModel):
    name: str
    slug: str = Field(pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
    category: str | None = None


class SkillListResponse(BaseModel):
    items: list[SkillOut]


class SyncLogOut(BaseModel):
    id: UUID
    projectId: UUID
    status: str
    message: str | None = None
    startedAt: datetime
    finishedAt: datetime | None = None

from datetime import UTC, datetime
from uuid import UUID

from pydantic import BaseModel, Field


class QuantifiedResult(BaseModel):
    label: str
    value: str
    unit: str | None = None


class EvidenceItem(BaseModel):
    title: str
    kind: str
    url: str | None = None
    altText: str | None = None
    caption: str | None = None


class ProjectSummary(BaseModel):
    id: UUID
    slug: str
    title: str
    summary: str | None = None
    quantifiedResults: list[QuantifiedResult] = Field(default_factory=list)
    skillNames: list[str] = Field(default_factory=list)
    coverImageUrl: str | None = None
    previewVideoUrl: str | None = None
    featured: bool = False
    featuredRank: int | None = None


class ProjectDetail(ProjectSummary):
    problemContext: str
    roleScope: str
    methodology: str
    evidence: list[EvidenceItem] = Field(default_factory=list)
    lessonsLearned: str
    publishedAt: datetime | None = None


class ProjectListResponse(BaseModel):
    items: list[ProjectSummary]
    total: int

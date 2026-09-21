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


class GalleryImage(BaseModel):
    url: str
    altText: str | None = None
    caption: str | None = None


class ProjectLocaleOverlay(BaseModel):
    title: str | None = None
    summary: str | None = None
    businessImpact: str | None = None
    problemContext: str | None = None
    roleScope: str | None = None
    methodology: str | None = None
    lessonsLearned: str | None = None


class ProjectI18n(BaseModel):
    th: ProjectLocaleOverlay | None = None


class ProjectSummary(BaseModel):
    id: UUID
    slug: str
    title: str
    summary: str | None = None
    businessImpact: str = ""
    quantifiedResults: list[QuantifiedResult] = Field(default_factory=list)
    skillNames: list[str] = Field(default_factory=list)
    coverImageUrl: str | None = None
    previewVideoUrl: str | None = None
    featured: bool = False
    featuredRank: int | None = None
    category: str | None = None
    client: str | None = None
    period: str | None = None
    gallery: list[GalleryImage] = Field(default_factory=list)
    i18n: ProjectI18n | None = None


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


class FacetValue(BaseModel):
    value: str
    label: str
    count: int


class SkillFacet(BaseModel):
    slug: str
    name: str
    category: str | None = None
    count: int


class ProjectFacetsResponse(BaseModel):
    """Filter options for the work index (categories + skills/tools)."""

    categories: list[FacetValue] = Field(default_factory=list)
    skills: list[SkillFacet] = Field(default_factory=list)
    skillCategories: list[FacetValue] = Field(default_factory=list)
    total: int = 0

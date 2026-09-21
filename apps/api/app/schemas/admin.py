from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field, field_validator

from app.schemas.projects import (
    EvidenceItem,
    GalleryImage,
    ProjectDetail,
    ProjectI18n,
    QuantifiedResult,
)


class ProjectWrite(BaseModel):
    slug: str = Field(pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
    title: str
    summary: str | None = None
    businessImpact: str = ""
    problemContext: str
    roleScope: str
    quantifiedResults: list[QuantifiedResult] = Field(default_factory=list)
    methodology: str
    evidence: list[EvidenceItem] = Field(default_factory=list)
    lessonsLearned: str
    skillIds: list[UUID] = Field(default_factory=list)
    published: bool = False
    coverImageUrl: str | None = None
    previewVideoUrl: str | None = None
    featured: bool = False
    featuredRank: int | None = None
    category: str | None = None
    client: str | None = None
    period: str | None = None
    gallery: list[GalleryImage] = Field(default_factory=list)
    i18n: ProjectI18n | None = None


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


class MediaAssetOut(BaseModel):
    id: UUID
    filename: str
    mimeType: str
    sizeBytes: int
    url: str
    altText: str | None = None
    createdAt: datetime


class MediaListResponse(BaseModel):
    items: list[MediaAssetOut]
    total: int


class MediaUpdate(BaseModel):
    altText: str | None = None


class ExperienceItem(BaseModel):
    title: str
    org: str
    period: str
    location: str = ""
    bullets: list[str] = Field(default_factory=list)
    """Optional employer mark URL (/media or /assets). Empty renders a monogram."""
    logoUrl: str = ""


class EducationItem(BaseModel):
    school: str
    credential: str
    period: str = ""
    detail: str = ""
    """Optional public proof URL (PDF/image under /assets or /media). Prefer redacted docs."""
    evidenceUrl: str = ""


class LanguageItem(BaseModel):
    name: str
    level: str = ""


class CertificationItem(BaseModel):
    title: str
    """Optional public proof URL (PDF/image). Empty = title-only row."""
    evidenceUrl: str = ""


class ProfileLocaleOverlay(BaseModel):
    name: str | None = None
    headline: str | None = None
    jobTitle: str | None = None
    location: str | None = None
    company: str | None = None
    about: list[str] | None = None
    availability: str | None = None
    """Locale-specific language names and levels. Empty falls back to base `languages`."""
    languages: list[LanguageItem] | None = None
    experience: list[ExperienceItem] | None = None


class ProfileI18n(BaseModel):
    th: ProfileLocaleOverlay | None = None
    en: ProfileLocaleOverlay | None = None


class ProfilePayload(BaseModel):
    name: str
    headline: str
    jobTitle: str = ""
    location: str = ""
    email: str = ""
    linkedIn: str = ""
    github: str = ""
    company: str = ""
    avatarUrl: str = ""
    resumeUrl: str = ""
    availability: str = ""
    yearsExperience: int | None = None
    about: list[str] = Field(default_factory=list)
    languages: list[LanguageItem] = Field(default_factory=list)
    experience: list[ExperienceItem] = Field(default_factory=list)
    education: list[EducationItem] = Field(default_factory=list)
    certifications: list[CertificationItem] = Field(default_factory=list)
    i18n: ProfileI18n | None = None

    @field_validator("certifications", mode="before")
    @classmethod
    def _coerce_certifications(cls, value: object) -> object:
        """Accept legacy string[] from older CMS payloads."""
        if not isinstance(value, list):
            return value
        out: list[object] = []
        for item in value:
            if isinstance(item, str):
                title = item.strip()
                if title:
                    out.append({"title": title})
            else:
                out.append(item)
        return out
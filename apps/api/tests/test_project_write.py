from __future__ import annotations

import asyncio
from unittest.mock import AsyncMock, MagicMock
from uuid import uuid4

import pytest
from fastapi import HTTPException

from app.schemas.admin import ProjectWrite
from app.services.cms.project_write import apply_project_write


def _minimal_write(**overrides) -> ProjectWrite:
    base = {
        "slug": "test-slug",
        "title": "Title",
        "summary": "Summary",
        "problemContext": "Problem",
        "roleScope": "Role",
        "quantifiedResults": [],
        "methodology": "Method",
        "lessonsLearned": "Lessons",
        "businessImpact": "Impact",
        "evidence": [],
        "gallery": [],
        "published": True,
        "featured": False,
        "featuredRank": None,
        "skillIds": [],
    }
    base.update(overrides)
    return ProjectWrite.model_validate(base)


def test_unknown_skill_ids_raises_422():
    db = AsyncMock()
    skill_id = uuid4()
    other_id = uuid4()
    skill = MagicMock()
    skill.id = skill_id

    result_mock = MagicMock()
    result_mock.scalars.return_value.all.return_value = [skill]
    db.execute = AsyncMock(return_value=result_mock)
    db.flush = AsyncMock()

    project = MagicMock()
    project.published = False
    project.artifacts = MagicMock()
    project.artifacts.clear = MagicMock()
    project.artifacts.append = MagicMock()

    body = _minimal_write(skillIds=[skill_id, other_id])

    with pytest.raises(HTTPException) as exc:
        asyncio.run(apply_project_write(db, project, body))

    assert exc.value.status_code == 422
    assert exc.value.detail == "Unknown skillIds"


def test_unpublishing_clears_featured_and_published_at():
    db = AsyncMock()
    result_mock = MagicMock()
    result_mock.scalars.return_value.all.return_value = []
    db.execute = AsyncMock(return_value=result_mock)
    db.flush = AsyncMock()

    project = MagicMock()
    project.published = True
    project.published_at = object()
    project.featured = True
    project.featured_rank = 3
    project.artifacts = MagicMock()
    project.artifacts.clear = MagicMock()

    body = _minimal_write(published=False, featured=True, featuredRank=3)

    asyncio.run(apply_project_write(db, project, body))

    assert project.published is False
    assert project.published_at is None
    assert project.featured is False
    assert project.featured_rank is None


def test_first_publish_sets_published_at():
    db = AsyncMock()
    result_mock = MagicMock()
    result_mock.scalars.return_value.all.return_value = []
    db.execute = AsyncMock(return_value=result_mock)
    db.flush = AsyncMock()

    project = MagicMock()
    project.published = False
    project.published_at = None
    project.artifacts = MagicMock()
    project.artifacts.clear = MagicMock()
    project.artifacts.append = MagicMock()

    body = _minimal_write(published=True)

    asyncio.run(apply_project_write(db, project, body))

    assert project.published is True
    assert project.published_at is not None

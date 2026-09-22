"""Seed catalog: profile, skills, and project narrative specs."""

from app.persistence.postgres.seed_catalog.profile import PROFILE_PAYLOAD
from app.persistence.postgres.seed_catalog.projects import PROJECT_SPECS
from app.persistence.postgres.seed_catalog.skills import SKILL_SPECS

__all__ = ["PROFILE_PAYLOAD", "SKILL_SPECS", "PROJECT_SPECS"]

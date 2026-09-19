import pytest

from app.services.gemini_models import reset_cooldowns


@pytest.fixture(autouse=True)
def _isolated_gemini_cooldowns():
    """Model cooldowns are process-global; keep one test's 429 from reordering another's cascade."""
    reset_cooldowns()
    yield
    reset_cooldowns()

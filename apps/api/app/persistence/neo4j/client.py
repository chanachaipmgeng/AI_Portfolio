from neo4j import AsyncGraphDatabase

from app.core.settings import get_settings

_driver = None


def get_neo4j_driver():
    global _driver
    if _driver is None:
        settings = get_settings()
        _driver = AsyncGraphDatabase.driver(
            settings.neo4j_uri,
            auth=(settings.neo4j_user, settings.neo4j_password),
        )
    return _driver


async def close_neo4j_driver() -> None:
    global _driver
    if _driver is not None:
        await _driver.close()
        _driver = None


async def check_neo4j() -> bool:
    driver = get_neo4j_driver()
    try:
        await driver.verify_connectivity()
        return True
    except Exception:
        return False

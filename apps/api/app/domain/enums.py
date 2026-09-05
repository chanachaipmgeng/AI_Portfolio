from enum import StrEnum


class Neo4jSyncStatus(StrEnum):
    PENDING = "PENDING"
    SYNCED = "SYNCED"
    FAILED = "FAILED"


class ArtifactKind(StrEnum):
    IMAGE = "image"
    DIAGRAM = "diagram"
    CODE = "code"
    LINK = "link"


class UserRole(StrEnum):
    ADMIN = "admin"


class SyncLogStatus(StrEnum):
    PENDING = "PENDING"
    SYNCED = "SYNCED"
    FAILED = "FAILED"

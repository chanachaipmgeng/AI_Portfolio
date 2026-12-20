from typing import Literal

from pydantic import BaseModel, Field


class AiCoreProcessStatus(BaseModel):
    """One ai-core process as seen from this API. No URLs or error text leave the server."""

    id: str
    state: Literal["up", "down", "no-access"]
    latencyMs: int | None = None


class AiCoreStatusResponse(BaseModel):
    enabled: bool
    mode: Literal["off", "mgmt", "gateway"]
    ok: bool
    checkedAt: str
    processes: list[AiCoreProcessStatus] = Field(default_factory=list)
    routed: list[str] = Field(
        default_factory=list,
        description="Portfolio calls that go through ai-core while enabled",
    )

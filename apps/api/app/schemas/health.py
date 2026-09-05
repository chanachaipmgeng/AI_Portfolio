from pydantic import BaseModel, Field


class HealthResponse(BaseModel):
    status: str = Field(pattern="^(ok|degraded|error)$")
    postgres: str = Field(pattern="^(up|down)$")
    neo4j: str = Field(pattern="^(up|down)$")
    redis: str = Field(pattern="^(up|down)$")

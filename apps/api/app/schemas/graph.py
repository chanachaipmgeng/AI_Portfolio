from datetime import UTC, datetime

from pydantic import BaseModel, Field


class GraphNode(BaseModel):
    id: str
    label: str
    type: str
    degreeCentrality: float | None = None
    leidenCommunity: int | None = None
    size: float = 8.0
    color: str = "#6b7c8f"
    x: float | None = None
    y: float | None = None
    # Project case-study slug when type is Project.
    slug: str | None = None


class GraphEdge(BaseModel):
    id: str
    source: str
    target: str
    type: str


class GraphWorkspace(BaseModel):
    nodes: list[GraphNode] = Field(default_factory=list)
    edges: list[GraphEdge] = Field(default_factory=list)
    generatedAt: datetime = Field(default_factory=lambda: datetime.now(UTC))

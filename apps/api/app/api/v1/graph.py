from fastapi import APIRouter

from app.schemas.graph import GraphWorkspace
from app.services.graph.workspace import fetch_workspace

router = APIRouter(tags=["graph"])


@router.get("/graph/workspace", response_model=GraphWorkspace)
async def get_graph_workspace() -> GraphWorkspace:
    """Pre-computed knowledge graph for WebGL rendering. Browser never talks to Neo4j."""
    return await fetch_workspace()

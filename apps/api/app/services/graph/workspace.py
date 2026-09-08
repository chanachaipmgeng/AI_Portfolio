from __future__ import annotations

from datetime import UTC, datetime

from app.persistence.neo4j.client import get_neo4j_driver
from app.schemas.graph import GraphEdge, GraphNode, GraphWorkspace

# Distinct community palette (avoid purple-heavy AI-default look)
_COMMUNITY_COLORS = [
    "#1f6b5c",  # field green
    "#15202b",  # ink
    "#b35c2a",  # clay
    "#3a6ea5",  # steel blue
    "#8a6d1d",  # ochre
    "#5c6b4a",  # olive
    "#6b3f4f",  # wine
    "#2f5d62",  # teal slate
]

_TYPE_FALLBACK = {
    "Person": "#15202b",
    "Skill": "#1f6b5c",
    "Project": "#b35c2a",
    "Technology": "#3a6ea5",
}


def _node_size(degree: float | None) -> float:
    base = 8.0
    if degree is None:
        return base
    return base + min(float(degree) * 28.0, 28.0)


def _node_color(node_type: str, community: int | None) -> str:
    if community is not None:
        return _COMMUNITY_COLORS[int(community) % len(_COMMUNITY_COLORS)]
    return _TYPE_FALLBACK.get(node_type, "#6b7c8f")


def _display_label(props: dict, node_type: str) -> str:
    return (
        props.get("name")
        or props.get("title")
        or props.get("slug")
        or props.get("id")
        or node_type
    )


def _optional_float(value) -> float | None:
    if value is None:
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


async def fetch_workspace() -> GraphWorkspace:
    driver = get_neo4j_driver()
    async with driver.session() as session:
        nodes_result = await session.run(
            """
            MATCH (n)
            WHERE n:Person OR n:Skill OR n:Project OR n:Technology
            RETURN n.id AS id,
                   labels(n)[0] AS type,
                   properties(n) AS props
            """
        )
        nodes: list[GraphNode] = []
        async for record in nodes_result:
            props = dict(record["props"] or {})
            node_type = record["type"] or "Skill"
            degree = props.get("degreeCentrality")
            community = props.get("leidenCommunity")
            try:
                community_int = int(community) if community is not None else None
            except (TypeError, ValueError):
                community_int = None
            try:
                degree_f = float(degree) if degree is not None else None
            except (TypeError, ValueError):
                degree_f = None

            x = _optional_float(props.get("layoutX"))
            y = _optional_float(props.get("layoutY"))

            slug_raw = props.get("slug")
            slug = str(slug_raw).strip() if slug_raw else None
            if node_type != "Project":
                slug = None

            nodes.append(
                GraphNode(
                    id=str(record["id"]),
                    label=str(_display_label(props, node_type)),
                    type=str(node_type),
                    degreeCentrality=degree_f,
                    leidenCommunity=community_int,
                    size=_node_size(degree_f),
                    color=_node_color(str(node_type), community_int),
                    x=x,
                    y=y,
                    slug=slug or None,
                )
            )

        # Hide Technology nodes that duplicate a Skill display name (Skill wins).
        skill_labels = {n.label.lower() for n in nodes if n.type == "Skill"}
        drop_ids = {
            n.id
            for n in nodes
            if n.type == "Technology" and n.label.lower() in skill_labels
        }
        if drop_ids:
            nodes = [n for n in nodes if n.id not in drop_ids]

        edges_result = await session.run(
            """
            MATCH (a)-[r]->(b)
            WHERE (a:Person OR a:Skill OR a:Project OR a:Technology)
              AND (b:Person OR b:Skill OR b:Project OR b:Technology)
              AND type(r) IN ['HAS_SKILL', 'APPLIED_IN', 'USES_TECH']
            RETURN a.id AS source,
                   b.id AS target,
                   type(r) AS type,
                   elementId(r) AS rid
            """
        )
        edges: list[GraphEdge] = []
        async for record in edges_result:
            source = str(record["source"])
            target = str(record["target"])
            if source in drop_ids or target in drop_ids:
                continue
            rel_type = str(record["type"])
            edges.append(
                GraphEdge(
                    id=str(record["rid"] or f"{source}-{rel_type}-{target}"),
                    source=source,
                    target=target,
                    type=rel_type,
                )
            )

    return GraphWorkspace(nodes=nodes, edges=edges, generatedAt=datetime.now(UTC))

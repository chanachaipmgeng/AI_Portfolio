from __future__ import annotations

import logging
import re
from uuid import UUID

import networkx as nx

from app.persistence.neo4j.client import get_neo4j_driver
from app.persistence.neo4j.indexes import ensure_vector_indexes
from app.services.embeddings.service import (
    embed_texts,
    embedding_dimensions,
    embedding_provider,
)
from app.services.rag.grounding_text import (
    format_browse_meta,
    format_evidence,
    format_gallery,
    format_person_profile,
    format_project_context,
    format_quantified_results,
    format_skills_line,
)

logger = logging.getLogger(__name__)

PERSON_ID = "portfolio-person"
PERSON_NAME = "Chanachai Otepim"

_TECH_RE = re.compile(
    r"\b("
    r"Angular|FastAPI|Neo4j|PostgreSQL|Redis|Docker|Nginx|Gemini|Genkit|"
    r"WebGPU|ONNX|TypeScript|Python|GraphRAG|Tailwind|sigma\.js|"
    r"Ionic|Syncfusion|Nx|Playwright|Vitest|Storybook|ECharts|"
    r"Azure\s*AD|WebSocket|JWT|Bootstrap|FullCalendar|ngx-translate|"
    r"SQL\s*Server|Spring\s*Boot|YOLOv8|InsightFace|Triton|pgvector|"
    r"Bitbucket|GitLab\s*CI|Sentry|Karma"
    r")\b",
    re.IGNORECASE,
)


def _slugify(value: str) -> str:
    cleaned = re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")
    return cleaned or "tech"


def extract_technologies(*texts: str) -> list[tuple[str, str]]:
    found: dict[str, str] = {}
    canon_map = {
        "fastapi": "FastAPI",
        "neo4j": "Neo4j",
        "postgresql": "PostgreSQL",
        "redis": "Redis",
        "docker": "Docker",
        "nginx": "Nginx",
        "gemini": "Gemini",
        "genkit": "Genkit",
        "webgpu": "WebGPU",
        "onnx": "ONNX",
        "typescript": "TypeScript",
        "python": "Python",
        "graphrag": "GraphRAG",
        "tailwind": "Tailwind",
        "angular": "Angular",
        "sigma.js": "sigma.js",
        "ionic": "Ionic",
        "syncfusion": "Syncfusion",
        "nx": "Nx",
        "playwright": "Playwright",
        "vitest": "Vitest",
        "storybook": "Storybook",
        "echarts": "ECharts",
        "azure ad": "Azure AD",
        "azuread": "Azure AD",
        "websocket": "WebSocket",
        "jwt": "JWT",
        "bootstrap": "Bootstrap",
        "fullcalendar": "FullCalendar",
        "ngx-translate": "ngx-translate",
        "sql server": "SQL Server",
        "sqlserver": "SQL Server",
        "spring boot": "Spring Boot",
        "springboot": "Spring Boot",
        "yolov8": "YOLOv8",
        "insightface": "InsightFace",
        "triton": "Triton",
        "pgvector": "pgvector",
        "bitbucket": "Bitbucket",
        "gitlab ci": "GitLab CI",
        "gitlabci": "GitLab CI",
        "sentry": "Sentry",
        "karma": "Karma",
    }
    for text in texts:
        for match in _TECH_RE.findall(text or ""):
            key = re.sub(r"\s+", " ", match.lower()).strip()
            canon = canon_map.get(key, match)
            found[_slugify(canon)] = canon
    return [(slug, name) for slug, name in sorted(found.items())]


async def upsert_project_graph(payload: dict) -> None:
    await ensure_vector_indexes()
    driver = get_neo4j_driver()
    project = payload["project"]
    skills = payload["skills"]
    technologies = payload["technologies"]
    project_embedding = payload["project_embedding"]
    person = payload.get("person") or format_person_profile(None)
    provider = embedding_provider()
    dim = embedding_dimensions()

    async with driver.session() as session:
        await session.execute_write(_write_person, person)
        await session.execute_write(
            _write_project, project, project_embedding, provider, dim
        )
        for skill in skills:
            await session.execute_write(_write_skill, skill, project["id"], provider, dim)
        for tech in technologies:
            await session.execute_write(_write_technology, tech, project["id"])
        await session.execute_write(_prune_orphan_technologies)
        await session.execute_write(_recompute_metrics)


async def upsert_person_profile(payload: dict | None) -> None:
    """Refresh Person grounding from Profile CMS (admin profile save / sync)."""
    person = format_person_profile(payload)
    driver = get_neo4j_driver()
    async with driver.session() as session:
        await session.execute_write(_write_person, person)
        await session.execute_write(_recompute_metrics)


async def delete_project_graph(project_id: str) -> None:
    driver = get_neo4j_driver()
    async with driver.session() as session:
        await session.execute_write(_delete_project, project_id)
        await session.execute_write(_prune_orphan_technologies)
        await session.execute_write(_recompute_metrics)


async def _write_person(tx, person: dict | None = None) -> None:
    profile = person or format_person_profile(None)
    await tx.run(
        """
        MERGE (p:Person {id: $id})
        SET p.name = $name,
            p.headline = $headline,
            p.about = $about,
            p.experience = $experience,
            p.education = $education,
            p.certifications = $certifications,
            p.contextText = $contextText
        """,
        id=PERSON_ID,
        name=profile.get("name") or PERSON_NAME,
        headline=profile.get("headline") or "",
        about=profile.get("about") or "",
        experience=profile.get("experience") or "",
        education=profile.get("education") or "",
        certifications=profile.get("certifications") or "",
        contextText=profile.get("context") or "",
    )


async def _write_project(
    tx, project: dict, embedding: list[float], provider: str, dim: int
) -> None:
    await tx.run(
        """
        MERGE (proj:Project {id: $id})
        SET proj.slug = $slug,
            proj.title = $title,
            proj.summary = $summary,
            proj.methodology = $methodology,
            proj.problemContext = $problemContext,
            proj.roleScope = $roleScope,
            proj.lessonsLearned = $lessonsLearned,
            proj.quantifiedText = $quantifiedText,
            proj.contextText = $contextText,
            proj.embedding = $embedding,
            proj.embeddingProvider = $provider,
            proj.embeddingDim = $dim
        WITH proj
        OPTIONAL MATCH (proj)<-[r:APPLIED_IN]-()
        DELETE r
        WITH proj
        OPTIONAL MATCH (proj)-[t:USES_TECH]->()
        DELETE t
        """,
        id=project["id"],
        slug=project["slug"],
        title=project["title"],
        summary=project.get("summary") or "",
        methodology=project.get("methodology") or "",
        problemContext=project.get("problemContext") or "",
        roleScope=project.get("roleScope") or "",
        lessonsLearned=project.get("lessonsLearned") or "",
        quantifiedText=project.get("quantifiedText") or "",
        contextText=project.get("contextText") or "",
        embedding=embedding,
        provider=provider,
        dim=dim,
    )


async def _write_skill(
    tx, skill: dict, project_id: str, provider: str, dim: int
) -> None:
    embedding = skill.get("embedding") or []
    await tx.run(
        """
        MERGE (s:Skill {id: $id})
        SET s.name = $name,
            s.slug = $slug,
            s.category = $category,
            s.embedding = $embedding,
            s.embeddingProvider = $provider,
            s.embeddingDim = $dim
        WITH s
        MATCH (p:Person {id: $person_id})
        MERGE (p)-[:HAS_SKILL]->(s)
        WITH s
        MATCH (proj:Project {id: $project_id})
        MERGE (s)-[:APPLIED_IN]->(proj)
        """,
        id=skill["id"],
        name=skill["name"],
        slug=skill["slug"],
        category=skill.get("category"),
        embedding=embedding,
        provider=provider,
        dim=dim,
        person_id=PERSON_ID,
        project_id=project_id,
    )


async def _write_technology(tx, tech: dict, project_id: str) -> None:
    await tx.run(
        """
        MERGE (t:Technology {id: $id})
        SET t.name = $name,
            t.slug = $slug
        WITH t
        MATCH (proj:Project {id: $project_id})
        MERGE (proj)-[:USES_TECH]->(t)
        """,
        id=tech["id"],
        name=tech["name"],
        slug=tech["slug"],
        project_id=project_id,
    )


async def _prune_orphan_technologies(tx) -> None:
    """Drop Technology nodes with no USES_TECH (e.g. after skill-overlap skip)."""
    await tx.run(
        """
        MATCH (t:Technology)
        WHERE NOT (()-[:USES_TECH]->(t))
        DETACH DELETE t
        """
    )


async def _delete_project(tx, project_id: str) -> None:
    await tx.run(
        """
        MATCH (proj:Project {id: $id})
        DETACH DELETE proj
        """,
        id=project_id,
    )


def _leiden_communities(graph: nx.Graph) -> list[set]:
    """True Leiden via igraph/leidenalg; Louvain fallback if unavailable."""
    if graph.number_of_edges() == 0:
        return [{n} for n in graph.nodes]

    try:
        import igraph as ig
        import leidenalg as la
    except ImportError:
        logger.warning("leidenalg/igraph unavailable; falling back to Louvain")
        from networkx.algorithms.community import louvain_communities

        return list(louvain_communities(graph, seed=42))

    nodes = list(graph.nodes())
    index = {node: i for i, node in enumerate(nodes)}
    edges = [(index[u], index[v]) for u, v in graph.edges()]
    g = ig.Graph(n=len(nodes), edges=edges, directed=False)
    partition = la.find_partition(g, la.RBConfigurationVertexPartition, seed=42)
    return [{nodes[i] for i in community} for community in partition]


def _forceatlas2_positions(graph: nx.Graph) -> dict:
    """Literal ForceAtlas2 layout (NetworkX); spring/circular fallbacks."""
    try:
        return nx.forceatlas2_layout(graph, seed=42, max_iter=80)
    except Exception:  # noqa: BLE001
        logger.warning("nx.forceatlas2_layout failed; trying fa2 / spring", exc_info=True)

    try:
        from fa2 import ForceAtlas2

        layout = ForceAtlas2(
            outboundAttractionDistribution=True,
            linLogMode=False,
            adjustSizes=False,
            edgeWeightInfluence=1.0,
            jitterTolerance=1.0,
            barnesHutOptimize=graph.number_of_nodes() > 40,
            barnesHutTheta=1.2,
            scalingRatio=2.0,
            strongGravityMode=False,
            gravity=1.0,
            verbose=False,
        )
        return layout.forceatlas2_networkx_layout(graph, pos=None, iterations=80)
    except Exception:  # noqa: BLE001
        logger.warning("fa2 ForceAtlas2 unavailable", exc_info=True)

    try:
        return nx.spring_layout(graph, seed=42, iterations=50)
    except Exception:  # noqa: BLE001
        logger.exception("spring_layout failed; using circular fallback")
        return nx.circular_layout(graph)


async def _recompute_metrics(tx) -> None:
    """Degree centrality + Leiden + force-directed layout → layoutX/layoutY."""
    edge_result = await tx.run(
        """
        MATCH (a)-[r]-(b)
        WHERE (a:Person OR a:Skill OR a:Project OR a:Technology)
          AND (b:Person OR b:Skill OR b:Project OR b:Technology)
          AND elementId(a) < elementId(b)
        RETURN a.id AS source, b.id AS target
        """
    )
    graph = nx.Graph()
    async for edge in edge_result:
        graph.add_edge(edge["source"], edge["target"])

    node_result = await tx.run(
        """
        MATCH (n)
        WHERE n:Person OR n:Skill OR n:Project OR n:Technology
        RETURN n.id AS id
        """
    )
    async for node in node_result:
        graph.add_node(node["id"])

    if graph.number_of_nodes() == 0:
        return

    centrality = nx.degree_centrality(graph)
    communities = _leiden_communities(graph)
    community_of = {
        str(node_id): idx for idx, community in enumerate(communities) for node_id in community
    }
    # Server-side ForceAtlas2 (NetworkX); spring_layout fallback if unavailable.
    positions = _forceatlas2_positions(graph)
    scale = 120.0

    for node_id, score in centrality.items():
        pos = positions.get(node_id)
        if pos is None:
            pos = positions.get(str(node_id))
        if pos is None:
            pos = (0.0, 0.0)
        await tx.run(
            """
            MATCH (n {id: $id})
            SET n.degreeCentrality = $degree,
                n.leidenCommunity = $community,
                n.layoutX = $x,
                n.layoutY = $y
            """,
            id=str(node_id),
            degree=float(score),
            community=int(community_of.get(str(node_id), 0)),
            x=float(pos[0]) * scale,
            y=float(pos[1]) * scale,
        )


async def recompute_graph_metrics() -> None:
    """Run metrics + layout write outside a project sync (e.g. API startup)."""
    driver = get_neo4j_driver()
    async with driver.session() as session:
        await session.execute_write(_recompute_metrics)


async def build_sync_payload(
    project_id: UUID,
    *,
    slug: str,
    title: str,
    summary: str | None,
    methodology: str,
    problem_context: str,
    role_scope: str,
    lessons_learned: str,
    quantified_results: list | None = None,
    artifacts: list | None = None,
    gallery: list | None = None,
    category: str | None = None,
    client: str | None = None,
    period: str | None = None,
    skills: list[dict],
    profile_payload: dict | None = None,
) -> dict:
    quantified_text = format_quantified_results(quantified_results)
    evidence_text = format_evidence(artifacts)
    gallery_text = format_gallery(gallery)
    browse_text = format_browse_meta(category=category, client=client, period=period)
    skills_text = format_skills_line(skills)
    context_text = format_project_context(
        summary=summary or "",
        methodology=methodology,
        problem_context=problem_context,
        role_scope=role_scope,
        lessons_learned=lessons_learned,
        quantified_text=quantified_text,
        evidence_text=evidence_text,
        browse_text=browse_text,
        skills_text=skills_text,
        gallery_text=gallery_text,
    )
    text_blob = " ".join(
        filter(
            None,
            [
                title,
                browse_text,
                summary or "",
                quantified_text,
                problem_context,
                role_scope,
                methodology,
                evidence_text,
                gallery_text,
                skills_text,
                lessons_learned,
            ],
        )
    )
    skill_texts = [f"{s['name']} {s.get('category') or ''}" for s in skills]
    vectors = await embed_texts([text_blob, *skill_texts])
    project_embedding = vectors[0]
    skill_embeddings = vectors[1:]

    enriched_skills = []
    for skill, embedding in zip(skills, skill_embeddings, strict=True):
        enriched_skills.append({**skill, "embedding": embedding})

    skill_slugs = {(s.get("slug") or "").lower() for s in skills}
    skill_names = {(s.get("name") or "").lower() for s in skills}

    technologies = [
        {"id": f"tech:{tech_slug}", "slug": tech_slug, "name": name}
        for tech_slug, name in extract_technologies(
            methodology,
            problem_context,
            role_scope,
            summary or "",
            quantified_text,
            browse_text,
            skills_text,
            evidence_text,
            gallery_text,
        )
        if tech_slug not in skill_slugs and name.lower() not in skill_names
    ]
    return {
        "project": {
            "id": str(project_id),
            "slug": slug,
            "title": title,
            "summary": summary or "",
            "methodology": methodology,
            "problemContext": problem_context,
            "roleScope": role_scope,
            "lessonsLearned": lessons_learned,
            "quantifiedText": quantified_text,
            "contextText": context_text,
        },
        "skills": enriched_skills,
        "technologies": technologies,
        "project_embedding": project_embedding,
        "person": format_person_profile(profile_payload),
    }

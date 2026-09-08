"""Shared text packing for Neo4j grounding / GraphRAG retrieve."""

from __future__ import annotations

from typing import Any


def format_quantified_results(results: list | None) -> str:
    """Turn CMS quantified_results JSON into a short grounded blurb."""
    if not results:
        return ""
    parts: list[str] = []
    for item in results:
        if not isinstance(item, dict):
            continue
        label = str(item.get("label") or "").strip()
        value = str(item.get("value") or "").strip()
        unit = str(item.get("unit") or "").strip()
        if not label and not value:
            continue
        metric = " ".join(p for p in (value, unit) if p).strip()
        if label and metric:
            parts.append(f"{label}: {metric}")
        elif label:
            parts.append(label)
        else:
            parts.append(metric)
    return "; ".join(parts)


def join_nonempty(*parts: str, sep: str = "\n") -> str:
    return sep.join(p.strip() for p in parts if p and str(p).strip())


def format_evidence(artifacts: list | None) -> str:
    """Compact evidence titles/captions for grounding (skip empty / URL-only noise)."""
    if not artifacts:
        return ""
    parts: list[str] = []
    for item in artifacts:
        if not isinstance(item, dict):
            continue
        title = str(item.get("title") or "").strip()
        caption = str(item.get("caption") or "").strip()
        kind = str(item.get("kind") or "").strip()
        if not title and not caption:
            continue
        label = title or caption
        if title and caption and caption.lower() != title.lower():
            label = f"{title} — {caption}"
        if kind:
            label = f"{label} ({kind})"
        parts.append(label)
    return "; ".join(parts)


def format_project_context(
    *,
    summary: str = "",
    methodology: str = "",
    problem_context: str = "",
    role_scope: str = "",
    lessons_learned: str = "",
    quantified_text: str = "",
    evidence_text: str = "",
) -> str:
    """Full Six-Beat-ish pack for embeddings and LLM context (no coalesce drop)."""
    blocks: list[str] = []
    if summary.strip():
        blocks.append(f"Summary: {summary.strip()}")
    if quantified_text.strip():
        blocks.append(f"Quantified results: {quantified_text.strip()}")
    if problem_context.strip():
        blocks.append(f"Problem: {problem_context.strip()}")
    if role_scope.strip():
        blocks.append(f"Role & scope: {role_scope.strip()}")
    if methodology.strip():
        blocks.append(f"Methodology: {methodology.strip()}")
    if evidence_text.strip():
        blocks.append(f"Evidence: {evidence_text.strip()}")
    if lessons_learned.strip():
        blocks.append(f"Lessons: {lessons_learned.strip()}")
    return "\n".join(blocks)


def format_person_profile(payload: dict[str, Any] | None) -> dict[str, str]:
    """Flatten profile CMS JSON into Person node text fields."""
    data = payload or {}
    name = str(data.get("name") or "Chanachai Otepim").strip()
    headline = str(data.get("headline") or "").strip()
    thai_name = ""
    i18n = data.get("i18n")
    if isinstance(i18n, dict):
        th = i18n.get("th")
        if isinstance(th, dict):
            thai_name = str(th.get("name") or "").strip()
    about_list = data.get("about") or []
    if isinstance(about_list, list):
        about = " ".join(str(x).strip() for x in about_list if str(x).strip())
    else:
        about = str(about_list).strip()

    exp_parts: list[str] = []
    for job in data.get("experience") or []:
        if not isinstance(job, dict):
            continue
        title = str(job.get("title") or "").strip()
        org = str(job.get("org") or "").strip()
        period = str(job.get("period") or "").strip()
        location = str(job.get("location") or "").strip()
        header = " — ".join(p for p in (title, org, period, location) if p)
        bullets = job.get("bullets") or []
        if isinstance(bullets, list) and bullets:
            body = "; ".join(str(b).strip() for b in bullets if str(b).strip())
            exp_parts.append(f"{header}: {body}" if header else body)
        elif header:
            exp_parts.append(header)

    edu_parts: list[str] = []
    for edu in data.get("education") or []:
        if not isinstance(edu, dict):
            continue
        school = str(edu.get("school") or "").strip()
        credential = str(edu.get("credential") or "").strip()
        period = str(edu.get("period") or "").strip()
        detail = str(edu.get("detail") or "").strip()
        line = " — ".join(p for p in (credential, school, period) if p)
        if detail:
            line = f"{line}. {detail}" if line else detail
        if line:
            edu_parts.append(line)

    certs = data.get("certifications") or []
    cert_titles: list[str] = []
    if isinstance(certs, list):
        for c in certs:
            if isinstance(c, dict):
                title = str(c.get("title") or "").strip()
                if title:
                    cert_titles.append(title)
            else:
                title = str(c).strip()
                if title:
                    cert_titles.append(title)
        cert_text = "; ".join(cert_titles)
    else:
        cert_text = str(certs).strip()

    lang_parts: list[str] = []
    for lang in data.get("languages") or []:
        if not isinstance(lang, dict):
            continue
        lang_name = str(lang.get("name") or "").strip()
        level = str(lang.get("level") or "").strip()
        if lang_name and level:
            lang_parts.append(f"{lang_name} ({level})")
        elif lang_name:
            lang_parts.append(lang_name)
    languages = "; ".join(lang_parts)

    experience = " | ".join(exp_parts)
    education = " | ".join(edu_parts)
    context = join_nonempty(
        f"Headline: {headline}" if headline else "",
        f"Thai name: {thai_name}" if thai_name else "",
        f"About: {about}" if about else "",
        f"Languages: {languages}" if languages else "",
        f"Experience: {experience}" if experience else "",
        f"Education: {education}" if education else "",
        f"Certifications: {cert_text}" if cert_text else "",
    )
    return {
        "name": name,
        "headline": headline,
        "about": about,
        "experience": experience,
        "education": education,
        "certifications": cert_text,
        "context": context,
    }


def project_text_from_neo4j_props(props: dict[str, Any]) -> str:
    """Join Project node props for retrieve (prefer packed contextText)."""
    packed = str(props.get("contextText") or "").strip()
    if packed:
        return packed
    return format_project_context(
        summary=str(props.get("summary") or ""),
        methodology=str(props.get("methodology") or ""),
        problem_context=str(props.get("problemContext") or ""),
        role_scope=str(props.get("roleScope") or ""),
        lessons_learned=str(props.get("lessonsLearned") or ""),
        quantified_text=str(props.get("quantifiedText") or ""),
    )

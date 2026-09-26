from datetime import UTC, datetime
from typing import Any
import re

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.security import hash_password
from app.core.settings import get_settings
from app.domain.enums import Neo4jSyncStatus, UserRole
from app.persistence.postgres.models import Artifact, ProfileSettings, Project, Skill, User

from app.persistence.postgres.seed_catalog import PROFILE_PAYLOAD, PROJECT_SPECS, SKILL_SPECS



async def ensure_profile(session: AsyncSession) -> None:
    result = await session.execute(select(ProfileSettings).where(ProfileSettings.key == "default"))
    row = result.scalar_one_or_none()
    if row is None:
        session.add(ProfileSettings(key="default", payload=PROFILE_PAYLOAD))
        await session.commit()
        return

    from sqlalchemy.orm.attributes import flag_modified

    payload = dict(row.payload or {})
    changed = False

    # Backfill profile keys added after the first seed (avatar, resume link, headline facts).
    for key in ("avatarUrl", "resumeUrl", "availability", "yearsExperience", "languages"):
        if key not in payload:
            payload[key] = PROFILE_PAYLOAD[key]
            changed = True

    # Prefer seeded headshot when CMS still has an empty avatarUrl.
    seed_avatar = str(PROFILE_PAYLOAD.get("avatarUrl") or "").strip()
    if seed_avatar and not str(payload.get("avatarUrl") or "").strip():
        payload["avatarUrl"] = seed_avatar
        changed = True

    # Prefer seeded availability / languages when CMS left them empty.
    seed_availability = str(PROFILE_PAYLOAD.get("availability") or "").strip()
    if seed_availability and not str(payload.get("availability") or "").strip():
        payload["availability"] = seed_availability
        changed = True

    seed_languages = PROFILE_PAYLOAD.get("languages") or []
    if isinstance(seed_languages, list) and seed_languages and not payload.get("languages"):
        payload["languages"] = seed_languages
        changed = True

    # Soft-merge about paragraphs. Prefer full seed refresh when legacy seed copy is detected.
    seed_about = [
        str(line).strip()
        for line in (PROFILE_PAYLOAD.get("about") or [])
        if str(line).strip()
    ]
    about = [str(line).strip() for line in (payload.get("about") or []) if str(line).strip()]
    legacy_about_markers = (
        "Seasoned software developer",
        "Full-stack focus on Angular, Python FastAPI, and Java Spring Boot; CI/CD with Jenkins (including",
        "Leads mentorship:",
        "currently Front-End R&D Lead",
        "currently Front-End Developer Manager (R&D) at myHR Thailand.",
    )
    if seed_about:
        if not about or any(
            any(marker in line for marker in legacy_about_markers) for line in about
        ):
            if about != seed_about:
                payload["about"] = seed_about
                changed = True
        else:
            merged_about = list(about)
            for line in seed_about:
                prefix = line[:40]
                hit = next(
                    (i for i, existing in enumerate(merged_about) if existing.startswith(prefix[:28])),
                    None,
                )
                if hit is None:
                    if line not in merged_about:
                        merged_about.append(line)
                        changed = True
                elif merged_about[hit] != line:
                    merged_about[hit] = line
                    changed = True
            payload["about"] = merged_about

    # Merge Thai i18n block when missing (existing DBs from earlier seeds).
    th = (payload.get("i18n") or {}).get("th") if isinstance(payload.get("i18n"), dict) else None
    if not th:
        payload["i18n"] = PROFILE_PAYLOAD.get("i18n", {})
        changed = True
    else:
        seed_th = ((PROFILE_PAYLOAD.get("i18n") or {}).get("th") or {}) if isinstance(
            PROFILE_PAYLOAD.get("i18n"), dict
        ) else {}
        th = dict(th)
        th_changed = False
        seed_th_availability = str(seed_th.get("availability") or "").strip()
        if seed_th_availability and not str(th.get("availability") or "").strip():
            th["availability"] = seed_th_availability
            th_changed = True
        seed_th_name = str(seed_th.get("name") or "").strip()
        cur_th_name = str(th.get("name") or "").strip()
        if seed_th_name and (
            not cur_th_name
            or "โอ่เทพิม" in cur_th_name
            or cur_th_name != seed_th_name
        ):
            # Prefer legal Thai name from seed (fixes bad phonetic transliterations).
            if cur_th_name != seed_th_name:
                th["name"] = seed_th_name
                th_changed = True
        seed_th_about = [
            str(line).strip()
            for line in (seed_th.get("about") or [])
            if str(line).strip()
        ]
        th_about = [str(line).strip() for line in (th.get("about") or []) if str(line).strip()]
        legacy_th_markers = (
            "นักพัฒนาซอฟต์แวร์มากประสบการณ์กว่า 8 ปี",
            "โฟกัสฟูลสแต็ก Angular, Python FastAPI และ Java Spring Boot รวม CI/CD ด้วย Jenkins, Docker, pgvector",
            "นำเมนเทอร์: ประเมินทางเทคนิค",
        )
        if seed_th_about:
            if not th_about or any(
                any(marker in line for marker in legacy_th_markers) for line in th_about
            ):
                if th_about != seed_th_about:
                    th["about"] = seed_th_about
                    th_changed = True
            else:
                merged_th_about = list(th_about)
                for line in seed_th_about:
                    prefix = line[:40]
                    hit = next(
                        (
                            i
                            for i, existing in enumerate(merged_th_about)
                            if existing.startswith(prefix[:28])
                        ),
                        None,
                    )
                    if hit is None:
                        if line not in merged_th_about:
                            merged_th_about.append(line)
                            th_changed = True
                    elif merged_th_about[hit] != line:
                        merged_th_about[hit] = line
                        th_changed = True
                th["about"] = merged_th_about
        seed_th_languages = seed_th.get("languages") or []
        cur_th_languages = th.get("languages") or []
        if (
            isinstance(seed_th_languages, list)
            and seed_th_languages
            and not cur_th_languages
        ):
            th["languages"] = seed_th_languages
            th_changed = True

        seed_th_experience = seed_th.get("experience") or []
        cur_th_experience = list(th.get("experience") or [])
        if isinstance(seed_th_experience, list) and seed_th_experience and not cur_th_experience:
            th["experience"] = seed_th_experience
            th_changed = True
        elif isinstance(seed_th_experience, list) and isinstance(cur_th_experience, list):
            # Append new seed bullets onto an existing Thai overlay (keep CMS edits).
            for seed_job in seed_th_experience:
                if not isinstance(seed_job, dict):
                    continue
                title = str(seed_job.get("title") or "")
                match = next(
                    (
                        job
                        for job in cur_th_experience
                        if isinstance(job, dict) and str(job.get("title") or "") == title
                    ),
                    None,
                )
                if match is None:
                    continue
                existing_bullets = [
                    str(b).strip() for b in (match.get("bullets") or []) if str(b).strip()
                ]
                merged_bullets = list(existing_bullets)
                for bullet in seed_job.get("bullets") or []:
                    text = str(bullet).strip()
                    if text and text not in merged_bullets:
                        merged_bullets.append(text)
                        th_changed = True
                if merged_bullets != existing_bullets:
                    match["bullets"] = merged_bullets
            if th_changed:
                th["experience"] = cur_th_experience
        if th_changed:
            i18n = dict(payload.get("i18n") or {})
            i18n["th"] = th
            payload["i18n"] = i18n
            changed = True

    # Soft-merge new seed experience roles/bullets without wiping CMS edits.
    seed_jobs = PROFILE_PAYLOAD.get("experience") or []
    jobs = list(payload.get("experience") or [])
    if isinstance(seed_jobs, list) and isinstance(jobs, list):
        for seed_job in seed_jobs:
            if not isinstance(seed_job, dict):
                continue
            title = str(seed_job.get("title") or "")
            org = str(seed_job.get("org") or "")
            period = str(seed_job.get("period") or "")
            seed_bullets = [
                str(b).strip()
                for b in (seed_job.get("bullets") or [])
                if str(b).strip()
            ]
            if not title:
                continue
            match = next(
                (
                    j
                    for j in jobs
                    if isinstance(j, dict) and str(j.get("title") or "") == title
                ),
                None,
            )
            if match is None and org and period:
                match = next(
                    (
                        j
                        for j in jobs
                        if isinstance(j, dict)
                        and str(j.get("org") or "") == org
                        and str(j.get("period") or "") == period
                    ),
                    None,
                )
            if match is None:
                jobs.append(dict(seed_job))
                changed = True
                continue
            existing_title = str(match.get("title") or "")
            if title and existing_title and title != existing_title:
                if existing_title in title or title in existing_title:
                    match["title"] = title
                    changed = True
            existing_bullets = [
                str(b).strip() for b in (match.get("bullets") or []) if str(b).strip()
            ]
            legacy_experience_markers = (
                "Led Front-End R&D and team engineering quality",
                "Built IVAP (Video Analytics) & Planetarium eTicket",
                "Architected scalable Angular SPAs (mySkill-X, DGF/YNEX, ZeemePlus)",
                "Developed AI Portfolio GraphRAG platform combining",
                "Transformed myHR into myHR+ and spearheaded",
                "Designed and developed critical enterprise systems including Myjob",
                "Delivered specialized Front-End portals for ThaiPBS",
                "Designed UX and implemented core Java system improvements",
                "Diagnosed and resolved complex production defects with durable",
                "Designed and built Talent Management, Shift Planning, and Myjob recruitment modules.",
                "Managed Zeeme / Zeeserver and SHR; developed Zeesecurity",
            )
            if seed_bullets and (
                not existing_bullets
                or any(
                    any(marker in bullet for marker in legacy_experience_markers)
                    for bullet in existing_bullets
                )
                or existing_bullets != seed_bullets
                and set(existing_bullets).issubset(set(seed_bullets))
            ):
                if existing_bullets != seed_bullets:
                    match["bullets"] = list(seed_bullets)
                    changed = True
            elif seed_bullets:
                merged = list(existing_bullets)
                for bullet in seed_bullets:
                    if bullet not in merged:
                        merged.append(bullet)
                        changed = True
                match["bullets"] = merged
            seed_logo = str(seed_job.get("logoUrl") or "").strip()
            if seed_logo and not str(match.get("logoUrl") or "").strip():
                match["logoUrl"] = seed_logo
                changed = True
        payload["experience"] = jobs

    # Soft-fill education period/detail when CMS left them blank.
    seed_education = PROFILE_PAYLOAD.get("education") or []
    education = list(payload.get("education") or [])
    if isinstance(seed_education, list) and isinstance(education, list):
        for seed_ed in seed_education:
            if not isinstance(seed_ed, dict):
                continue
            school = str(seed_ed.get("school") or "")
            if not school:
                continue
            match = next(
                (
                    e
                    for e in education
                    if isinstance(e, dict)
                    and (
                        str(e.get("school") or "") == school
                        or school.startswith(str(e.get("school") or ""))
                        or str(e.get("school") or "").startswith(school.split(" (")[0])
                    )
                ),
                None,
            )
            if match is None:
                education.append(dict(seed_ed))
                changed = True
                continue
            for field in ("period", "detail", "credential", "school"):
                seed_val = str(seed_ed.get(field) or "").strip()
                cur = str(match.get(field) or "").strip()
                if seed_val and seed_val != cur:
                    match[field] = seed_val
                    changed = True
            seed_ev = str(seed_ed.get("evidenceUrl") or "").strip()
            if seed_ev and not str(match.get("evidenceUrl") or "").strip():
                match["evidenceUrl"] = seed_ev
                changed = True
        payload["education"] = education

    # Soft-merge certifications as {title, evidenceUrl} (coerce legacy strings).
    def _as_cert(item: object) -> dict[str, str] | None:
        if isinstance(item, dict):
            title = str(item.get("title") or "").strip()
            if not title:
                return None
            return {
                "title": title,
                "evidenceUrl": str(item.get("evidenceUrl") or "").strip(),
            }
        title = str(item or "").strip()
        if not title:
            return None
        return {"title": title, "evidenceUrl": ""}

    seed_certs = [
        c
        for c in (_as_cert(item) for item in (PROFILE_PAYLOAD.get("certifications") or []))
        if c is not None
    ]
    certs = [
        c
        for c in (_as_cert(item) for item in (payload.get("certifications") or []))
        if c is not None
    ]
    id_pat = re.compile(r"\b([A-Z]{2,}\d+[A-Z0-9]*)\b")

    def _cert_ids(text: str) -> set[str]:
        return {m.group(1) for m in id_pat.finditer(text)}

    def _cert_key(title: str) -> str:
        lower = title.lower()
        if "gemini certified educator" in lower:
            return "gemini-educator"
        if "ai for all" in lower and "nvidia" in lower:
            return "nvidia-ai-for-all"
        if "programming with python" in lower and "samsung" in lower:
            return "samsung-python"
        if "artificial intelligence in the workplace" in lower and "samsung" in lower:
            return "samsung-ai-workplace"
        if "insurtech" in lower:
            return "oic-insurtech"
        if "iso/iec 27001" in lower:
            return "iso-27001"
        if "acm-icpc" in lower:
            return "acm-icpc"
        if "inventor" in lower:
            return "inventors-day"
        ids = _cert_ids(title)
        if ids:
            return "id:" + sorted(ids)[0]
        return "title:" + lower

    for seed_cert in seed_certs:
        seed_key = _cert_key(seed_cert["title"])
        hit = next((i for i, c in enumerate(certs) if _cert_key(c["title"]) == seed_key), None)
        if hit is None:
            certs.append(dict(seed_cert))
            changed = True
            continue
        existing = certs[hit]
        if existing["title"] != seed_cert["title"]:
            existing["title"] = seed_cert["title"]
            changed = True
        if seed_cert["evidenceUrl"] and existing.get("evidenceUrl") != seed_cert["evidenceUrl"]:
            existing["evidenceUrl"] = seed_cert["evidenceUrl"]
            changed = True

    # Collapse exact-key duplicates (keep first after seed prefer).
    deduped: list[dict[str, str]] = []
    seen_keys: set[str] = set()
    for cert in certs:
        key = _cert_key(cert["title"])
        if key in seen_keys:
            changed = True
            continue
        seen_keys.add(key)
        deduped.append(cert)
    prev_certs = [
        c
        for c in (_as_cert(item) for item in (payload.get("certifications") or []))
        if c is not None
    ]
    if deduped != prev_certs:
        payload["certifications"] = deduped
        changed = True

    if changed:
        row.payload = payload
        flag_modified(row, "payload")
        await session.commit()


async def ensure_admin_user(session: AsyncSession) -> User:
    settings = get_settings()
    result = await session.execute(select(User).where(User.email == settings.admin_email))
    user = result.scalar_one_or_none()
    if user is not None:
        return user

    user = User(
        email=settings.admin_email,
        password_hash=hash_password(settings.admin_password),
        role=UserRole.ADMIN.value,
    )
    session.add(user)
    await session.commit()
    await session.refresh(user)
    return user


async def _ensure_skills(session: AsyncSession, specs: list[tuple[str, str, str]]) -> dict[str, Skill]:
    by_slug: dict[str, Skill] = {}
    for name, slug, category in specs:
        found = await session.execute(select(Skill).where(Skill.slug == slug))
        skill = found.scalar_one_or_none()
        if skill is None:
            skill = Skill(name=name, slug=slug, category=category)
            session.add(skill)
            await session.flush()
        else:
            if skill.name != name or skill.category != category:
                skill.name = name
                skill.category = category
        by_slug[slug] = skill
    return by_slug


async def _ensure_project(
    session: AsyncSession,
    *,
    slug: str,
    title: str,
    summary: str,
    problem_context: str,
    role_scope: str,
    quantified_results: list[dict[str, Any]],
    methodology: str,
    lessons_learned: str,
    business_impact: str,
    skill_slugs: list[str],
    skills: dict[str, Skill],
    artifacts: list[dict[str, Any]],
    cover_image_url: str | None = None,
    preview_video_url: str | None = None,
    featured: bool = True,
    featured_rank: int | None = None,
    category: str | None = None,
    client: str | None = None,
    period: str | None = None,
    gallery: list[dict[str, Any]] | None = None,
    i18n: dict[str, Any] | None = None,
) -> None:
    gallery = gallery or []
    existing = await session.execute(
        select(Project)
        .options(selectinload(Project.skills))
        .where(Project.slug == slug)
    )
    project = existing.scalar_one_or_none()
    linked = [skills[s] for s in skill_slugs if s in skills]

    if project is None:
        project = Project(
            slug=slug,
            title=title,
            summary=summary,
            problem_context=problem_context,
            role_scope=role_scope,
            quantified_results=quantified_results,
            methodology=methodology,
            lessons_learned=lessons_learned,
            business_impact=business_impact,
            cover_image_url=cover_image_url,
            preview_video_url=preview_video_url,
            featured=featured,
            featured_rank=featured_rank,
            category=category,
            client=client,
            period=period,
            gallery=gallery,
            i18n=i18n,
            published=True,
            neo4j_sync_status=Neo4jSyncStatus.PENDING.value,
            published_at=datetime.now(UTC),
            skills=linked,
        )
        session.add(project)
        await session.flush()
        for idx, artifact in enumerate(artifacts):
            session.add(
                Artifact(
                    project_id=project.id,
                    title=artifact["title"],
                    kind=artifact["kind"],
                    url=artifact.get("url"),
                    alt_text=artifact.get("alt_text"),
                    caption=artifact.get("caption"),
                    sort_order=idx,
                )
            )
        return

    # Refresh narrative on existing seed so content stays current across redeploys.
    skills_changed = {s.id for s in project.skills} != {s.id for s in linked}
    existing_arts_result = await session.execute(
        select(Artifact).where(Artifact.project_id == project.id).order_by(Artifact.sort_order)
    )
    existing_arts = list(existing_arts_result.scalars().all())
    old_art_sig = [
        (
            a.title or "",
            a.kind or "",
            a.caption or "",
            a.alt_text or "",
            a.url or "",
        )
        for a in existing_arts
    ]
    new_art_sig = [
        (
            str(a.get("title") or ""),
            str(a.get("kind") or ""),
            str(a.get("caption") or ""),
            str(a.get("alt_text") or ""),
            str(a.get("url") or ""),
        )
        for a in artifacts
    ]
    gallery_seed_managed = bool(gallery) and all(
        str(item.get("url", "")).startswith("/assets/") for item in (project.gallery or [])
    )
    gallery_changed = gallery_seed_managed and (project.gallery or []) != gallery
    graph_dirty = (
        project.title != title
        or (project.summary or "") != summary
        or project.problem_context != problem_context
        or project.role_scope != role_scope
        or project.methodology != methodology
        or project.lessons_learned != lessons_learned
        or project.business_impact != business_impact
        or (project.quantified_results or []) != quantified_results
        or (project.category or None) != (category or None)
        or (project.client or None) != (client or None)
        or (project.period or None) != (period or None)
        or gallery_changed
        or old_art_sig != new_art_sig
        or skills_changed
        or (i18n is not None and project.i18n != i18n)
    )
    project.title = title
    project.summary = summary
    project.problem_context = problem_context
    project.role_scope = role_scope
    project.quantified_results = quantified_results
    project.methodology = methodology
    project.lessons_learned = lessons_learned
    project.business_impact = business_impact
    project.published = True
    project.featured = featured
    project.featured_rank = featured_rank if featured else None
    project.category = category
    project.client = client
    project.period = period
    if i18n is not None:
        project.i18n = i18n
    project.skills = linked
    # Seed the slideshow only while it still holds seeded /assets images (keep admin uploads).
    if gallery and all(
        str(item.get("url", "")).startswith("/assets/") for item in (project.gallery or [])
    ):
        project.gallery = gallery
    # Seed architecture covers when empty or still the previous seeded /assets path;
    # preserve admin uploads under /media/.
    if cover_image_url and (
        not project.cover_image_url or project.cover_image_url.startswith("/assets/")
    ):
        project.cover_image_url = cover_image_url
    if preview_video_url and (
        not project.preview_video_url or project.preview_video_url.startswith("/assets/")
    ):
        project.preview_video_url = preview_video_url
    # Cover/metrics-only updates do not need a Neo4j resync.
    if graph_dirty and project.neo4j_sync_status == Neo4jSyncStatus.SYNCED.value:
        project.neo4j_sync_status = Neo4jSyncStatus.PENDING.value

    for old in existing_arts:
        await session.delete(old)
    await session.flush()
    for idx, artifact in enumerate(artifacts):
        session.add(
            Artifact(
                project_id=project.id,
                title=artifact["title"],
                kind=artifact["kind"],
                url=artifact.get("url"),
                alt_text=artifact.get("alt_text"),
                caption=artifact.get("caption"),
                sort_order=idx,
            )
        )


async def ensure_sample_portfolio(session: AsyncSession) -> None:
    skills = await _ensure_skills(session, SKILL_SPECS)
    for spec in PROJECT_SPECS:
        await _ensure_project(session, skills=skills, **spec)
    await session.commit()


async def seed_all(session: AsyncSession) -> None:
    await ensure_admin_user(session)
    await ensure_profile(session)
    await ensure_sample_portfolio(session)

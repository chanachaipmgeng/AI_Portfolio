from datetime import UTC, datetime
from typing import Any
import re

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.security import hash_password
from app.core.settings import get_settings
from app.domain.enums import ArtifactKind, Neo4jSyncStatus, UserRole
from app.persistence.postgres.models import Artifact, ProfileSettings, Project, Skill, User

DEFAULT_PROFILE = {
    "name": "Chanachai Otepim",
    "headline": "R&D Lead Developer | Full-Stack (Angular, FastAPI, Spring Boot) | AI Integration",
    "jobTitle": "Front-End Developer Manager (R&D) & Full-Stack Engineer",
    "location": "Nonthaburi, Thailand",
    "email": "chanachai.pmg.eng@gmail.com",
    "linkedIn": "https://www.linkedin.com/in/chanachai-otepim-715890373",
    "github": "https://github.com/chanachaipmgeng",
    "company": "myHR Corporation Limited",
    # Upload a headshot in Admin → Media, then paste its URL in Admin → Profile.
    # Seed default ships a web-optimized headshot under /assets for reproducible demos.
    "avatarUrl": "/assets/avatar-chanachai.jpg",
    "resumeUrl": "/resume.html",
    "availability": "Open to full-time and freelance · Bangkok metropolitan area",
    "yearsExperience": 8,
    "about": [
        "Programmer with eight years of experience leading and developing product teams — delivering scalable systems for large enterprises and improving application performance.",
        "Currently Front-End Developer Manager (R&D) at myHR Thailand; full-stack focus on Angular, Python FastAPI, and Java Spring Boot with CI/CD (Jenkins), Docker, and GitHub.",
        "Hands-on AI/ML for computer vision and facial recognition — InsightFace, YOLOv8, and face-api.js in enterprise platforms.",
        "Strong in system analysis, UX/UI prototyping, and mentoring: technical guidance, Git standards, and raising Front-End engineering quality.",
    ],
    "languages": [
        {
            "name": "Thai",
            "level": "Native — excellent speak / read / write",
        },
        {
            "name": "English",
            "level": "Working proficiency — fair speak; good read / write",
        },
    ],
    "experience": [
        {
            "title": "Front-End Developer Manager (R&D)",
            "org": "myHR Corporation Limited",
            "period": "May 2024 – Present",
            "location": "Nonthaburi, Thailand",
            "logoUrl": "/assets/employers/myhr.svg",
            "bullets": [
                "Oversee Front-End R&D: analyze requirements, design systems/UX/UI prototypes, and ship web applications for enterprise customers.",
                "Research and incubate new products while hardening existing platforms for performance and reliability.",
                "Delivered Planetarium eTicket (Angular + FastAPI + SQL Server) with seat-hold, QR payment, and admin recover flows.",
                "Built IVAP multi-tenant video analytics (Angular zoneless + FastAPI + GPU workers) with YOLO/InsightFace pipelines and ops SLOs.",
                "Led DGF/YNEX enterprise Angular frontend across 7 business modules with JWT RBAC and four backend microservice APIs.",
                "Coach the team: assign work, unblock delivery, and raise Front-End engineering quality.",
                "Led mySkill-X (synto) HRD Angular 21 Nx SPA — zoneless/signals, Syncfusion, six HRD feature libs, and GitLab CI with Playwright/Vitest gates.",
            ],
        },
        {
            "title": "Senior Web Development Specialist (R&D)",
            "org": "myHR Corporation Limited",
            "period": "Sep 2018 – May 2024",
            "location": "Nonthaburi, Thailand",
            "logoUrl": "/assets/employers/myhr.svg",
            "bullets": [
                "Analyzed and designed systems (HTML/CSS/Java/JavaScript/TypeScript/Angular); researched standards and resolved production issues.",
                "Designed UX/UI and executive prototypes; advised teammates and stakeholders on delivery techniques.",
                "Transformed myHR into myHR+ and owned Front-End delivery across HR product modules.",
                "Designed and built Talent Management and Shift Planning modules on the myHR platform.",
                "Designed, developed, and maintained Myjob (personnel recruitment) for myHR.",
                "Managed Zeeme / Zeeserver time-attendance and SHR human-resource systems; developed Zeesecurity.",
                "Collaborated on the e-procurement system for CP-ALL.",
                "Designed and built the annual evaluation Front-End for ThaiPBS (2021–2022).",
                "Designed and built the E-learning Front-End for Rajamangala University of Technology Thanyaburi (2023).",
            ],
        },
        {
            "title": "Software Engineer (Research & Development)",
            "org": "Freewill Solutions Company Limited",
            "period": "Sep 2017 – Aug 2018",
            "location": "Khon Kaen, Thailand",
            "logoUrl": "/assets/employers/freewill.svg",
            "bullets": [
                "Gathered requirements and designed UX for web applications.",
                "Implemented and improved systems in Java; researched technologies to raise delivery quality.",
                "Diagnosed root causes of production defects and shipped durable fixes.",
            ],
        },
        {
            "title": "Software Engineer Intern (Research & Development)",
            "org": "Freewill Solutions Company Limited",
            "period": "Sep 2016 – Dec 2016",
            "location": "Khon Kaen, Thailand",
            "logoUrl": "/assets/employers/freewill.svg",
            "bullets": ["Built an online inventory / stock web system as part of R&D delivery."],
        },
    ],
    "education": [
        {
            "school": "Dhurakij Pundit University (DPU)",
            "credential": "Bachelor of Science — Information Technology and Data Science",
            "period": "Aug 2023 – Aug 2025",
            "detail": "GPAX 3.97 · 132 credits · Graduated 8 Aug 2025 · College of Innovative Technology and Engineering. Capstone / project stream in IT & data (Angular + FastAPI face-recognition work).",
            "evidenceUrl": "",
        },
        {
            "school": "Rajamangala University of Technology Isan (Khon Kaen Campus)",
            "credential": "Diploma of Computer Technology (ปวส.)",
            "period": "Jun 2011 – Mar 2014",
            "detail": "GPA 2.98 · Faculty of Technical Education · Transcript closed 1 Apr 2014.",
            "evidenceUrl": "",
        },
    ],
    "certifications": [
        {
            "title": "OIC InsurTech Award 2025 — Top 80 Finalist (team myTrustInsurTech)",
            "evidenceUrl": "/assets/credentials/oic-insurtech-award-2025-finalist.jpg",
        },
        {
            "title": "Gemini Certified Educator — Google for Education (15 Sep 2025 – 14 Sep 2028)",
            "evidenceUrl": "/assets/credentials/gemini-certified-educator-2025-09.pdf",
        },
        {
            "title": "AI for All: From Basics to GenAI Practice — NVIDIA (Sep 2025)",
            "evidenceUrl": "/assets/credentials/nvidia-ai-for-all-2025-09.pdf",
        },
        {
            "title": "Introduction to Artificial Intelligence in the Workplace — Samsung Innovation Campus (19 Dec 2024)",
            "evidenceUrl": "/assets/credentials/samsung-ai-workplace-2024-12.jpg",
        },
        {
            "title": "Introduction to Programming with Python — Samsung Innovation Campus (16 Dec 2024)",
            "evidenceUrl": "/assets/credentials/samsung-python-2024-12.jpg",
        },
        {
            "title": "Information Technology Professionals Examination (ITPE / IP) — THIP23A0023 (22 Oct 2023 / Future Academy of Thailand & IPA Japan)",
            "evidenceUrl": "/assets/credentials/itpe-ip-thip23a0023.pdf",
        },
        {
            "title": "Implementing ISO/IEC 27001:2013 Information Security Management Systems — BSI Group Thailand (Sep 2020)",
            "evidenceUrl": "",
        },
        {
            "title": "ACM-ICPC Thailand Programming Contest — regional (2015–2016)",
            "evidenceUrl": "",
        },
        {
            "title": "National Inventor’s Day exhibit — National Research Council of Thailand (Feb 2016)",
            "evidenceUrl": "",
        },
    ],
    "i18n": {
        "th": {
            "name": "ชนะชัย โอดพิมพ์",
            "headline": "R&D Lead Developer | ฟูลสแต็ก (Angular, FastAPI, Spring Boot) | ผสาน AI",
            "jobTitle": "Front-End Developer Manager (R&D) และวิศวกรฟูลสแต็ก",
            "location": "นนทบุรี ประเทศไทย",
            "company": "myHR Corporation Limited",
            "about": [
                "โปรแกรมเมอร์ประสบการณ์กว่า 8 ปี นำทีมพัฒนาและยกระดับประสิทธิภาพระบบ IT สำหรับองค์กรขนาดใหญ่",
                "ปัจจุบันเป็น Front-End Developer Manager (R&D) ที่ myHR ประเทศไทย — โฟกัส Angular, Python FastAPI และ Java Spring Boot รวม CI/CD ด้วย Jenkins, Docker และ GitHub",
                "ลงมือ AI/ML สำหรับคอมพิวเตอร์วิชันและการรู้จำใบหน้า — InsightFace, YOLOv8 และ face-api.js ในแพลตฟอร์มองค์กร",
                "เข้มแข็งด้านการวิเคราะห์ระบบ ออกแบบ UX/UI และเมนเทอร์ทีมเพื่อยกระดับคุณภาพ Front-End",
            ],
            "availability": "สนใจงานประจำและฟรีแลนซ์ · กรุงเทพปริมณฑล",
            "languages": [
                {"name": "ไทย", "level": "ภาษาแม่ — พูด/อ่าน/เขียนดีเยี่ยม"},
                {"name": "อังกฤษ", "level": "ใช้ทำงานได้ — พูดพอใช้ อ่าน/เขียนดี"},
            ],
            "experience": [
                {
                    "title": "Front-End Developer Manager (R&D)",
                    "org": "myHR Corporation Limited",
                    "period": "พ.ค. 2024 – ปัจจุบัน",
                    "location": "นนทบุรี, ประเทศไทย",
                    "bullets": [
                        "ดูแลงาน R&D ฝั่ง Front-End: วิเคราะห์ความต้องการ ออกแบบระบบและต้นแบบ UX/UI รวมถึงส่งมอบแอปพลิเคชันเว็บสำหรับลูกค้าองค์กร",
                        "วิจัยและบ่มเพาะผลิตภัณฑ์ใหม่ พร้อมทั้งเสริมความแข็งแกร่งให้แพลตฟอร์มเดิมเพื่อประสิทธิาพและความเสถียร",
                        "ส่งมอบระบบ eTicket ท้องฟ้าจำลอง (Angular + FastAPI + SQL Server) ที่มีระบบล็อกที่นั่ง ชำระเงินผ่าน QR และระบบจัดการสำหรับแอดมิน",
                        "สร้างระบบวิเคราะห์วิดีโอ IVAP แบบ multi-tenant (Angular zoneless + FastAPI + GPU workers) ที่ใช้ไปป์ไลน์ YOLO/InsightFace และ ops SLOs",
                        "นำทีมพัฒนา DGF/YNEX enterprise Angular frontend ครอบคลุม 7 โมดูลธุรกิจ ด้วย JWT RBAC และ backend microservice APIs 4 ตัว",
                        "โค้ชทีม: มอบหมายงาน ช่วยแก้ปัญหา และยกระดับมาตรฐานวิศวกรรม Front-End",
                        "นำทีมพัฒนา mySkill-X (synto) ระบบทรัพยากรบุคคลด้วย Angular 21 Nx SPA — ใช้ zoneless/signals, Syncfusion, ไลบรารี 6 ตัว และ GitLab CI พร้อม Playwright/Vitest"
                    ]
                },
                {
                    "title": "Senior Web Development Specialist (R&D)",
                    "org": "myHR Corporation Limited",
                    "period": "ก.ย. 2018 – พ.ค. 2024",
                    "location": "นนทบุรี, ประเทศไทย",
                    "bullets": [
                        "วิเคราะห์และออกแบบระบบ (HTML/CSS/Java/JavaScript/TypeScript/Angular) วิจัยมาตรฐานและแก้ไขปัญหาบนโปรดักชัน",
                        "ออกแบบ UX/UI และต้นแบบระดับผู้บริหาร ให้คำปรึกษาทีมงานและผู้มีส่วนได้ส่วนเสียเรื่องเทคนิคการส่งมอบ",
                        "ปรับโฉม myHR เป็น myHR+ และเป็นแกนนำในการส่งมอบ Front-End ครอบคลุมหลายโมดูลผลิตภัณฑ์ HR",
                        "ออกแบบและสร้างโมดูล Talent Management และ Shift Planning บนแพลตฟอร์ม myHR",
                        "ออกแบบ พัฒนา และดูแลระบบ Myjob (สรรหาบุคลากร) สำหรับ myHR",
                        "จัดการระบบลงเวลา Zeeme / Zeeserver และระบบทรัพยากรบุคคล SHR รวมถึงพัฒนาระบบ Zeesecurity",
                        "ร่วมพัฒนาระบบ e-procurement สำหรับ CP-ALL",
                        "ออกแบบและสร้าง Front-End ระบบประเมินประจำปีสำหรับ ThaiPBS (2021–2022)",
                        "ออกแบบและสร้าง Front-End ระบบ E-learning สำหรับมหาวิทยาลัยเทคโนโลยีราชมงคลธัญบุรี (2023)"
                    ]
                },
                {
                    "title": "Software Engineer (Research & Development)",
                    "org": "Freewill Solutions Company Limited",
                    "period": "ก.ย. 2017 – ส.ค. 2018",
                    "location": "ขอนแก่น, ประเทศไทย",
                    "bullets": [
                        "รวบรวมความต้องการและออกแบบ UX สำหรับเว็บแอปพลิเคชัน",
                        "พัฒนาและปรับปรุงระบบด้วย Java วิจัยเทคโนโลยีเพื่อยกระดับคุณาพการส่งมอบ",
                        "วินิจฉัยหาสาเหตุของข้อบกพร่องบนโปรดักชันและแก้ไขอย่างยั่งยืน"
                    ]
                },
                {
                    "title": "Software Engineer Intern (Research & Development)",
                    "org": "Freewill Solutions Company Limited",
                    "period": "ก.ย. 2016 – ธ.ค. 2016",
                    "location": "ขอนแก่น, ประเทศไทย",
                    "bullets": [
                        "สร้างระบบจัดการคลังสินค้า/สต็อกออนไลน์ เป็นส่วนหนึ่งของงานวิจัยและพัฒนา"
                    ]
                }
            ],

        }
    },
}


async def ensure_profile(session: AsyncSession) -> None:
    result = await session.execute(select(ProfileSettings).where(ProfileSettings.key == "default"))
    row = result.scalar_one_or_none()
    if row is None:
        session.add(ProfileSettings(key="default", payload=DEFAULT_PROFILE))
        await session.commit()
        return

    from sqlalchemy.orm.attributes import flag_modified

    payload = dict(row.payload or {})
    changed = False

    # Backfill profile keys added after the first seed (avatar, resume link, headline facts).
    for key in ("avatarUrl", "resumeUrl", "availability", "yearsExperience", "languages"):
        if key not in payload:
            payload[key] = DEFAULT_PROFILE[key]
            changed = True

    # Prefer seeded headshot when CMS still has an empty avatarUrl.
    seed_avatar = str(DEFAULT_PROFILE.get("avatarUrl") or "").strip()
    if seed_avatar and not str(payload.get("avatarUrl") or "").strip():
        payload["avatarUrl"] = seed_avatar
        changed = True

    # Prefer seeded availability / languages when CMS left them empty.
    seed_availability = str(DEFAULT_PROFILE.get("availability") or "").strip()
    if seed_availability and not str(payload.get("availability") or "").strip():
        payload["availability"] = seed_availability
        changed = True

    seed_languages = DEFAULT_PROFILE.get("languages") or []
    if isinstance(seed_languages, list) and seed_languages and not payload.get("languages"):
        payload["languages"] = seed_languages
        changed = True

    # Soft-merge about paragraphs. Prefer full seed refresh when legacy seed copy is detected.
    seed_about = [
        str(line).strip()
        for line in (DEFAULT_PROFILE.get("about") or [])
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
        payload["i18n"] = DEFAULT_PROFILE.get("i18n", {})
        changed = True
    else:
        seed_th = ((DEFAULT_PROFILE.get("i18n") or {}).get("th") or {}) if isinstance(
            DEFAULT_PROFILE.get("i18n"), dict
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
        cur_th_experience = th.get("experience") or []
        if (
            isinstance(seed_th_experience, list)
            and seed_th_experience
            and not cur_th_experience
        ):
            th["experience"] = seed_th_experience
            th_changed = True
        if th_changed:
            i18n = dict(payload.get("i18n") or {})
            i18n["th"] = th
            payload["i18n"] = i18n
            changed = True

    # Soft-merge new seed experience roles/bullets without wiping CMS edits.
    seed_jobs = DEFAULT_PROFILE.get("experience") or []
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
    seed_education = DEFAULT_PROFILE.get("education") or []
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
        for c in (_as_cert(item) for item in (DEFAULT_PROFILE.get("certifications") or []))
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
        )
        for a in existing_arts
    ]
    new_art_sig = [
        (
            str(a.get("title") or ""),
            str(a.get("kind") or ""),
            str(a.get("caption") or ""),
            str(a.get("alt_text") or ""),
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
    skills = await _ensure_skills(
        session,
        [
            ("Angular", "angular", "Frontend"),
            ("TypeScript", "typescript", "Frontend"),
            ("Angular Signals", "angular-signals", "Frontend"),
            ("Zoneless", "zoneless", "Frontend"),
            ("NgRx", "ngrx", "Frontend"),
            ("Nx Monorepo", "nx", "Frontend"),
            ("Esbuild", "esbuild", "Frontend"),
            ("Syncfusion", "syncfusion", "Frontend"),
            ("ECharts", "echarts", "Frontend"),
            ("Angular Material", "angular-material", "Frontend"),
            ("RxJS", "rxjs", "Frontend"),
            ("Tailwind CSS", "tailwind", "Frontend"),
            ("ngx-translate", "ngx-translate", "Frontend"),
            ("Ionic", "ionic", "Frontend"),
            ("FastAPI", "fastapi", "Backend"),
            ("Spring Boot", "spring-boot", "Backend"),
            ("Java Enterprise", "java-enterprise", "Backend"),
            ("JBoss", "jboss", "Backend"),
            ("PostgreSQL", "postgresql", "Data"),
            ("SQL Server", "sql-server", "Data"),
            ("Oracle DB", "oracle-db", "Data"),
            ("Neo4j", "neo4j", "Data"),
            ("Redis", "redis", "Data"),
            
            ("GraphRAG", "graphrag", "AI"),
            ("YOLOv8", "yolov8", "AI"),
            ("InsightFace", "insightface", "AI"),
            ("Gemini", "gemini", "AI"),
            ("NVIDIA Triton", "triton", "AI"),
            ("face-api.js", "face-api-js", "AI"),
            ("Docker", "docker", "DevOps"),
            ("GitLab CI", "gitlab-ci", "DevOps"),
            ("Bitbucket Pipelines", "bitbucket", "DevOps"),
            ("Sentry", "sentry", "DevOps"),
            ("Playwright", "playwright", "QA"),
            ("Vitest", "vitest", "QA"),
            ("Storybook", "storybook", "QA"),
            ("Azure AD SSO/OIDC", "azure-ad", "Security"),
            ("RLS", "rls", "Security"),
            ("JWT Token Exchange", "jwt-token-exchange", "Security"),
            ("JWT RBAC", "jwt-rbac", "Security"),
            ("Payment Gateway", "payment-gateway", "Backend"),
            ("WebSocket", "websocket", "Backend"),
            ("Solution Architecture", "solution-architecture", "Leadership"),
            ("Technical Mentorship", "technical-mentorship", "Leadership"),
            ("Edge AI Hardware Evaluation", "edge-ai-hw", "Leadership"),
        ],
    )

    await _ensure_project(
        session,
        slug="enterprise-hr-dashboard",
        title="Enterprise HR & Dashboard Platform (myHRPLUS)",
        summary=(
            "At myHR Corporation Limited — led Angular architecture and upgrades for an enterprise "
            "HR platform with Azure AD SSO, RBAC, row-level filtering, and high-density Syncfusion dashboards."
        ),
        problem_context=(
            "Situation: myHR Thailand needed a modern Angular foundation for HR modules while preserving "
            "enterprise identity, authorization, and reporting for large employee datasets."
        ),
        role_scope=(
            "Task: Front-End Developer Manager / R&D Lead — owned structure for Angular upgrades "
            "(through modern Signals-ready patterns), SSO integration, UX/UI and database design, "
            "and dashboard UX for complex grids."
        ),
        quantified_results=[
            {"label": "Angular upgrade path", "value": "14→22", "unit": "enterprise SPA"},
            {"label": "Identity stack", "value": "Azure AD", "unit": "SSO + RBAC + row filters"},
            {"label": "myHR delivery span", "value": "6+", "unit": "years on platform"},
        ],
        methodology=(
            "Action: Led migration and architecture design on Angular with Syncfusion UI "
            "(Grids, Charts, OrgChart) and Bold Reports. Integrated Azure AD SSO, Role-Based Access "
            "Control, and row-level filtering. Automated delivery with Jenkins/GitLab CI patterns used "
            "across the myHR engineering team."
        ),
        lessons_learned=(
            "Result: The platform handles high-volume HR data with organization-grade security and "
            "dashboards that remain usable under dense operational reporting. Confidential source "
            "stays internal — the architecture narrative and diagrams carry the story."
        ),
        business_impact=(
            "Core HR platform for large enterprises — Angular architecture scaled for tens of "
            "thousands of employees, with SSO/RBAC-grade security and high-density operational dashboards."
        ),
        skill_slugs=[
            "angular",
            "typescript",
            "syncfusion",
            "spring-boot",
            "java-enterprise",
            "jboss",
            "oracle-db",
            "azure-ad",
            "rls",
            "docker",
            "solution-architecture",
            "technical-mentorship",
        ],
        skills=skills,
        cover_image_url="/assets/architecture-hr.svg",
        preview_video_url="/assets/previews/feature-loop.webm",
        featured=True,
        featured_rank=1,
        category="Enterprise Platform",
        client="myHR Corporation Limited",
        period="2018 – Present",
        gallery=[
            {
                "url": "/assets/architecture-hr.svg",
                "altText": "HR platform topology linking the Angular SPA, Azure AD SSO, API services, and reporting databases.",
                "caption": "Platform topology",
            },
            {
                "url": "/assets/architecture-overview.svg",
                "altText": "Reverse proxy fronting the SPA and API with PostgreSQL, graph, and cache tiers.",
                "caption": "Delivery topology shared across myHR services",
            },
        ],
        artifacts=[
            {
                "title": "High-level HR platform topology",
                "kind": ArtifactKind.DIAGRAM.value,
                "url": "/assets/architecture-hr.svg",
                "alt_text": (
                    "Architecture sketch relating Angular SPA, Azure AD SSO, API services, "
                    "and reporting databases for an enterprise HR platform."
                ),
                "caption": "Public diagram only — proprietary HR source remains confidential.",
            }
        ],
    )

    await _ensure_project(
        session,
        slug="ai-vision-detection-pipelines",
        title="Intelligent Video Analytics Platform (IVAP)",
        summary=(
            "Multi-tenant CCTV analytics SaaS (AI_VISION) - Angular 21 zoneless ops UI, FastAPI "
            "gateway, GPU inference/training workers (YOLOv8 + InsightFace), Redis event path, and "
            "optional Triton / MediaMTX / Kafka / ClickHouse behind feature flags."
        ),
        problem_context=(
            "Situation: Security and operations teams needed real-time detection and face recognition "
            "across many camera protocols and tenants without saturating GPUs, plus RBAC, live wall/map "
            "ops, retention, and outbound alerts that stay reliable under load."
        ),
        role_scope=(
            "Task: Full-stack / R&D owner for IVAP - Angular Material shell and SignalStores, FastAPI "
            "multi-tenant API + WebSocket, inference and training workers, AI Studio, Command Center "
            "(map/wall), face enrollment, PPE/object pipelines, and Prometheus/Grafana observability."
        ),
        quantified_results=[
            {"label": "API availability SLO", "value": "99.9%", "unit": "30-day window"},
            {"label": "API latency SLO", "value": "95%", "unit": "requests <= 500ms"},
            {"label": "Event e2e latency", "value": "p95 < 5s", "unit": "detect to persist/notify"},
            {"label": "Product surface", "value": "~50", "unit": "screens; Alembic head 044"},
        ],
        methodology=(
            "Action: Cameras (RTSP/RTMP/HTTP/file/browser ingest) feed pipelines with JSON ai_config, "
            "ROI polygons, schedules, and cascade smart-crop. Redis carries task queues and an events "
            "stream (XREADGROUP + fanout) into FastAPI event_consumer for partition inserts, heatmap MV "
            "refresh, and notify channels (LINE/Telegram/Discord/webhook/email). Face enrollment stores "
            "embeddings in PostgreSQL 16 + pgvector; YOLO/InsightFace run on GPU workers with shared "
            "model cache, optional NVDEC, and optional NVIDIA Triton. AI Studio covers model trials, "
            "datasets, and YOLO training workers. Frontend is Angular 21 zoneless + Signals, NgRx "
            "SignalStore, Tailwind/M3 shell, HLS.js / WebSocket JPEG / optional MediaMTX WHEP, ECharts, "
            "and ngx-translate. Docker Compose ships api, workers, PgBouncer, Redis, MediaMTX, Prom/"
            "Grafana; Kafka KRaft and ClickHouse stay feature-flagged for durable broker / OLAP."
        ),
        lessons_learned=(
            "Result: A production path from camera to GPU worker to events to ops dashboard, with "
            "worker start/stop ack lifecycles and separate stream vs AI FPS to protect GPUs. The "
            "detection work is reproduced on this site at /vision, where object, pose, and face "
            "recognition run entirely in the browser — no tenant media or GPU workers involved."
        ),
        business_impact=(
            "Enterprise CCTV analytics platform that turns camera feeds into real-time alerts, "
            "reducing the monitoring burden on security teams while keeping multi-camera coverage accurate."
        ),
        skill_slugs=[
            "angular",
            "typescript",
            "angular-signals",
            "zoneless",
            "ngrx",
            "fastapi",
            "postgresql",
            
            "redis",
            "yolov8",
            "insightface",
            "face-api-js",
            "triton",
            "echarts",
            "docker",
            "edge-ai-hw",
            "solution-architecture",
        ],
        skills=skills,
        cover_image_url="/assets/architecture-vision.svg",
        preview_video_url="/assets/previews/feature-loop.webm",
        featured=True,
        featured_rank=2,
        category="AI & Computer Vision",
        client="myHR Corporation Limited",
        period="2023 – Present",
        gallery=[
            {
                "url": "/assets/architecture-vision.svg",
                "altText": "Angular ops UI, FastAPI gateway, PostgreSQL with pgvector, Redis queues, and GPU inference workers.",
                "caption": "IVAP platform topology",
            },
            {
                "url": "/assets/architecture-overview.svg",
                "altText": "Reverse proxy fronting the SPA and API with PostgreSQL, graph, and cache tiers.",
                "caption": "Service and edge layout",
            },
        ],
        artifacts=[
            {
                "title": "IVAP platform topology",
                "kind": ArtifactKind.DIAGRAM.value,
                "url": "/assets/architecture-vision.svg",
                "alt_text": (
                    "Public diagram of Angular ops UI, FastAPI gateway, PostgreSQL with pgvector, "
                    "Redis queues, and GPU inference/training workers with optional Triton and MediaMTX."
                ),
                "caption": (
                    "Public architecture only - production secrets, tenant media, and customer PII stay private."
                ),
            },
            {
                "title": "On-device vision and face recognition",
                "kind": ArtifactKind.LINK.value,
                "url": "/vision",
                "alt_text": "Link to browser-side object, pose, and face recognition on this site.",
                "caption": (
                    "Object detection, pose estimation, and face enroll/match — frames never leave the browser."
                ),
            },
            {
                "title": "Face sign-in for the CMS",
                "kind": ArtifactKind.LINK.value,
                "url": "/admin/login",
                "alt_text": "Admin CMS sign-in with optional face scan.",
                "caption": (
                    "The face descriptor is computed in the browser and matched server-side; "
                    "password sign-in remains available."
                ),
            },
            {
                "title": "Six-Beat case study",
                "kind": ArtifactKind.LINK.value,
                "url": "/work/ai-vision-detection-pipelines",
                "alt_text": "Case study page for the Intelligent Video Analytics Platform.",
                "caption": "Narrative distilled from AI_VISION architecture, SLO, and full-stack docs.",
            },
        ],
    )

    await _ensure_project(
        session,
        slug="graph-rag-portfolio-platform",
        title="AI Portfolio GraphRAG Platform",
        summary=(
            "Personal portfolio monorepo with hybrid GraphRAG chat, ECharts 2D knowledge graph, "
            "Admin CMS, and on-device vision — Angular 19 zoneless + FastAPI + PostgreSQL SoT, "
            "Neo4j vectors, and Redis semantic cache."
        ),
        problem_context=(
            "Situation: Hiring teams and collaborators need grounded answers about skills and "
            "shipped work across many case studies; plain keyword search cannot cite multi-hop "
            "Skill→Project→Technology relationships or keep CMS edits from lagging chat answers."
        ),
        role_scope=(
            "Task: Lead / System Architect — owned Angular zoneless public shell, FastAPI GraphRAG "
            "orchestration, PostgreSQL CMS as source of truth, Neo4j derived graph + vector indexes, "
            "Redis cache/rate limits, Compose/Nginx edge, and agent docs/skills for durable delivery."
        ),
        quantified_results=[
            {"label": "Projects in knowledge graph", "value": "8", "unit": "synced from CMS"},
            {"label": "Ask retrieval", "value": "hybrid", "unit": "ANN + sparse + multi-hop"},
            {"label": "Public answers", "value": "cited", "unit": "grounded in case studies"},
            {"label": "Dense retrieve", "value": "768-d", "unit": "Neo4j · gemini-embedding-001"},
        ],
        methodology=(
            "Action: Hybrid retrieve fuses Neo4j vector ANN, sparse matching, and Cypher multi-hop "
            "over (:Skill)-[:APPLIED_IN]->(:Project), WRRF-ranked before Gemini SSE. One "
            "RETRIEVAL_QUERY embed per Ask feeds semantic cache + dense retrieve. Densified "
            "contextText packs Browse meta, Six-Beat, gallery, and Skills (Grounding v2). CMS "
            "writes commit to PostgreSQL; BackgroundTasks sync Neo4j (centrality, Leiden, layout) "
            "and flush Redis cache; startup re-embeds on embeddingDim / grounding-version drift. "
            "`/graph` is ECharts 2D with Project slug → case study; `/vision` stays on-device YOLO + face-api."
        ),
        lessons_learned=(
            "Result: Answers stay retrieved from published case studies with citations. Lean "
            "BackgroundTasks beat Kafka at this scale; Neo4j vectors stay behind the API (no "
            "pgvector migration); Google embed failures fail closed instead of writing 64-d into "
            "a 768-d index. Agent rules/skills keep OpenAPI, verify scripts, and intake maps aligned."
        ),
        business_impact=(
            "Personal knowledge architecture combining a graph database and AI embeddings "
            "for high-precision skill and project retrieval through natural-language Ask."
        ),
        i18n={
            "th": {
                "title": "แพลตฟอร์มพอร์ตโฟลิโอ GraphRAG",
                "summary": (
                    "โมโนเรโพพอร์ตโฟลิโอส่วนตัว — แชท GraphRAG แบบ hybrid, กราฟความรู้ ECharts 2D, "
                    "CMS แอดมิน และวิชัน on-device (Angular 19 zoneless + FastAPI + PostgreSQL SoT)"
                ),
                "businessImpact": (
                    "สถาปัตยกรรมความรู้ส่วนตัวที่ผสานกราฟกับ embedding เพื่อค้นหาทักษะและโปรเจกต์ "
                    "ผ่าน Ask ภาษธรรมชาติได้แม่นยำ"
                ),
                "problemContext": (
                    "ทีมจ้างงานและผู้ร่วมงานต้องการคำตอบที่อ้างอิงได้จากเคสสตัดดีหลายโปรเจกต์ "
                    "การค้นหาแบบ keyword อย่างเดียวไม่พอ"
                ),
                "roleScope": (
                    "Lead / System Architect — ดูแล Angular, FastAPI GraphRAG, PostgreSQL CMS, "
                    "Neo4j, Redis และ Compose/Nginx"
                ),
                "methodology": (
                    "Hybrid retrieve รวม vector ANN, sparse และ multi-hop บน Neo4j ก่อน Gemini SSE; "
                    "CMS เขียน PostgreSQL แล้ว sync Neo4j แบบ BackgroundTasks"
                ),
                "lessonsLearned": (
                    "คำตอบยังอ้างอิงจากเคสที่เผยแพร่; BackgroundTasks เพียงพอในระดับพอร์ตโฟลิโอ "
                    "และ Neo4j vectors ยังเป็นค่าเริ่มต้นสำหรับ dense retrieve"
                ),
            }
        },
        skill_slugs=[
            "angular",
            "typescript",
            "angular-signals",
            "zoneless",
            "esbuild",
            "fastapi",
            "postgresql",
            "neo4j",
            "redis",
            "graphrag",
            "gemini",
            "echarts",
            "docker",
            "playwright",
            "solution-architecture",
        ],
        skills=skills,
        cover_image_url="/assets/architecture-overview.svg",
        preview_video_url="/assets/previews/feature-loop.webm",
        featured=True,
        featured_rank=3,
        category="Applied AI & Knowledge Graph",
        client="Independent R&D",
        period="2025 – Present",
        gallery=[],
        artifacts=[
            {
                "title": "AI Portfolio GraphRAG topology",
                "kind": ArtifactKind.DIAGRAM.value,
                "url": "/assets/architecture-overview.svg",
                "alt_text": (
                    "Architecture diagram showing Nginx reverse proxy in front of Angular SPA and FastAPI, "
                    "with PostgreSQL as source of truth, Neo4j derived graph and vector indexes, "
                    "Redis semantic cache, and Gemini."
                ),
                "caption": "Browser never connects to Neo4j; all graph access is FastAPI-mediated.",
            },
            {
                "title": "OpenAPI contract",
                "kind": ArtifactKind.LINK.value,
                "url": "/docs",
                "alt_text": "Link to the FastAPI OpenAPI documentation for the portfolio API contract.",
                "caption": "contracts/openapi.yaml is the shared source of truth for web and api.",
            },
            {
                "title": "Case study page",
                "kind": ArtifactKind.LINK.value,
                "url": "/work/graph-rag-portfolio-platform",
                "alt_text": "Six-Beat case study for this GraphRAG portfolio platform.",
                "caption": "Narrative for the monorepo that powers this site.",
            },
        ],
    )

    await _ensure_project(
        session,
        slug="testing-cicd-automation",
        title="Testing & CI/CD Automation Standards",
        summary=(
            "Team standards for automated testing and delivery — Playwright E2E, unit testing, "
            "Dockerized edges, and CI pipelines that gate regressions."
        ),
        problem_context=(
            "Situation: Feature velocity without shared quality gates produced fragile releases "
            "and inconsistent local vs CI environments."
        ),
        role_scope=(
            "Task: Raise the engineering bar — introduce E2E/unit patterns, containerized delivery, "
            "and pipeline conventions the team can reuse across Angular and API services."
        ),
        quantified_results=[
            {"label": "Playwright suites", "value": "5+", "unit": "browser specs"},
            {"label": "API smoke scripts", "value": "8+", "unit": "verify_*.py"},
            {"label": "CI gate", "value": "every push", "unit": "Actions + Compose"},
        ],
        methodology=(
            "Action: Established Playwright E2E flows, Vitest unit-test practices, Docker packaging, "
            "and CI/CD — Jenkins with automated pipeline cloning at myHR; GitHub Actions on this "
            "portfolio. Documented Nginx/IIS edge concerns so environments stay reproducible."
        ),
        lessons_learned=(
            "Result: Quality becomes a shared contract. Mentorship includes CI/CD training and "
            "standard Git workflows, and the same gates run on the public repository behind this site."
        ),
        business_impact=(
            "Team testing and CI/CD standards that catch regression bugs before production, "
            "cutting breaking releases and reclaiming sprint time spent on manual checks."
        ),
        skill_slugs=[
            "playwright",
            "docker",
            "angular",
            "fastapi",
            "gitlab-ci",
            "technical-mentorship",
            "solution-architecture",
        ],
        skills=skills,
        cover_image_url="/assets/architecture-cicd.svg",
        preview_video_url="/assets/previews/feature-loop.webm",
        featured=False,
        featured_rank=None,
        category="Platform Engineering",
        client="myHR Corporation Limited",
        period="2019 – Present",
        gallery=[
            {
                "url": "/assets/architecture-cicd.svg",
                "altText": "Git push flowing through unit and browser gates into containerized Nginx or IIS deployment edges.",
                "caption": "Quality-gate topology",
            },
        ],
        artifacts=[
            {
                "title": "CI / quality-gate topology",
                "kind": ArtifactKind.DIAGRAM.value,
                "url": "/assets/architecture-cicd.svg",
                "alt_text": (
                    "Diagram of git push through unit and Playwright gates into Dockerized "
                    "Nginx or IIS deployment edges."
                ),
                "caption": "Enterprise teams used GitLab CI; the public repository uses GitHub Actions.",
            },
            {
                "title": "GitHub Actions workflows",
                "kind": ArtifactKind.LINK.value,
                "url": "https://github.com/chanachaipmgeng/AI_Portfolio/actions",
                "alt_text": "Link to GitHub Actions workflows for this portfolio repository.",
                "caption": "verify_all + Playwright gate every push.",
            },
        ],
    )

    await _ensure_project(
        session,
        slug="dgf-enterprise-ynex",
        title="DGF Enterprise Ops Platform (YNEX)",
        summary=(
            "Enterprise business-management SPA (DGF/YNEX) on Angular 17 - seven domain modules "
            "for install, service tickets, sales, product, presale, and marketing, talking to four "
            "microservice APIs behind JWT RBAC."
        ),
        problem_context=(
            "Situation: An installation-and-service company needed one web ops console so install, "
            "after-sales, sales, product, and marketing teams could work from shared masters without "
            "losing role boundaries or duplicating SAP-fed data entry."
        ),
        role_scope=(
            "Task: Frontend owner for the YNEX Angular app - feature modules, shared Material/"
            "Tailwind UI, auth/guards/permissions, HTTP interceptors, dashboards, ticket workflows, "
            "install file uploads, and Bitbucket pipeline delivery."
        ),
        quantified_results=[
            {"label": "Business modules", "value": "7", "unit": "routed domains"},
            {"label": "Backend APIs", "value": "4", "unit": "microservices via gateway"},
            {"label": "Angular / Material", "value": "17.1", "unit": "TypeScript 5.2 SPA"},
            {"label": "Access model", "value": "RBAC", "unit": "JWT + route guards"},
        ],
        methodology=(
            "Action: Built a modular monolithic Angular 17 frontend (Tailwind + Angular Material, "
            "RxJS/BehaviorSubject state) with lazy-loaded domains: Common (users/org/SAP import), "
            "Install (projects, contractors, schedules, file upload), Service (tickets/claims), "
            "Sale, Product, Presale, and Marketing (including lead-lost reasons). Integrated four "
            "REST microservices (Common 8110, Installer 8120, Support 8130, Product 8140) through "
            "shared HTTP services, JWT interceptors, and permission flags (view/create/edit/remove). "
            "Ops surfaces include ECharts dashboards, ticket type/search/status rules, Google Maps/"
            "Leaflet where needed, and Bitbucket Pipelines for CI. Bundle work moved heavy libs to "
            "lazy routes and trimmed unused spreadsheet/moment weight."
        ),
        lessons_learned=(
            "Result: Department workflows stay in one SPA while authorization stays route- and "
            "permission-scoped. The engineering focus was modular front-end boundaries against a "
            "multi-API backend - without exposing customer data, SAP credentials, or proprietary templates."
        ),
        business_impact=(
            "Unifies workflows across seven departments (sales–install–service) on one system "
            "that works with SAP data without duplicate entry across business units."
        ),
        skill_slugs=[
            "angular",
            "typescript",
            "angular-material",
            "rxjs",
            "echarts",
            "bitbucket",
            "jwt-rbac",
            "jwt-token-exchange",
            "solution-architecture",
        ],
        skills=skills,
        cover_image_url="/assets/architecture-dgf.svg",
        preview_video_url="/assets/previews/feature-loop.webm",
        featured=False,
        featured_rank=None,
        category="Enterprise Platform",
        client="Installation & service enterprise (DGF)",
        period="2023 – 2024",
        gallery=[
            {
                "url": "/assets/architecture-dgf.svg",
                "altText": "Angular YNEX SPA with seven business modules calling four microservice APIs through a gateway under JWT RBAC.",
                "caption": "Module and API topology",
            },
        ],
        artifacts=[
            {
                "title": "DGF module topology",
                "kind": ArtifactKind.DIAGRAM.value,
                "url": "/assets/architecture-dgf.svg",
                "alt_text": (
                    "Public diagram of the Angular YNEX SPA with seven business modules calling "
                    "four microservice APIs through a gateway under JWT RBAC."
                ),
                "caption": "Public architecture only - customer data and SAP credentials stay private.",
            },
            {
                "title": "Six-Beat case study",
                "kind": ArtifactKind.LINK.value,
                "url": "/work/dgf-enterprise-ynex",
                "alt_text": "Case study page for the DGF Enterprise Ops Platform.",
                "caption": "Narrative distilled from DGF architecture and module docs.",
            },
        ],
    )

    await _ensure_project(
        session,
        slug="planetarium-eticket-booking",
        title="eTicket - Planetarium Booking Platform",
        summary=(
            "Production eTicket booking for Planetarium shows — Angular seat maps, FastAPI booking "
            "lifecycle, SQL Server domain model, and CPW QR payments with timed seat holds."
        ),
        problem_context=(
            "Situation: Venue operators needed reliable online booking where seats cannot double-sell, "
            "QR payment windows stay aligned with hold timeouts, and admins can recover paid bookings "
            "without corrupting the seat map."
        ),
        role_scope=(
            "Task: Full-stack owner across eTicket-Web (Angular) and eTicket-API (FastAPI) — booking "
            "CRUD, seat hold/release, payment status handling, admin mark-paid/refund/restore, and "
            "DEV/UAT/PRD delivery discipline."
        ),
        quantified_results=[
            {"label": "Seat hold / QR TTL", "value": "10", "unit": "minutes (PAYMENT_TIMEOUT)"},
            {"label": "Expire sweep", "value": "60s", "unit": "job + startup cleanup"},
            {"label": "Environments", "value": "DEV/UAT/PRD", "unit": "branched API + Web"},
            {"label": "Services", "value": "2", "unit": "Angular SPA + FastAPI"},
        ],
        methodology=(
            "Action: Modeled Event → Showtime → Zone/Seat → Booking → Ticket/BookedSeat → Payment. "
            "Only pending/paid bookings hold seats; cancel/expire/refund delete tickets and booked "
            "seats rather than flipping status alone. FastAPI sets expires_at to match QR TTL, runs "
            "expire_pending_bookings on a 60s cadence, and promotes gateway-completed payments to paid "
            "instead of falsely expiring them. Angular covers seat selection, my-bookings, admin "
            "booking manage (mark paid / refund / restore-paid), and QR modals. SQL Server is the "
            "transactional store; CPW is the payment gateway. E2E screen guides and booking-hold "
            "regression tests guard the seat invariants."
        ),
        lessons_learned=(
            "Result: Seat inventory stays consistent under cancel, timeout, and admin recovery paths. "
            "The hard parts were hold invariants, payment/gateway race handling, and "
            "environment-separated API/Web deploys — without exposing production secrets or customer data."
        ),
        business_impact=(
            "Seat-lifecycle ticketing designed to prevent double-selling 100%, "
            "with QR payment integration and real-time inventory under cancel and timeout paths."
        ),
        skill_slugs=[
            "angular",
            "typescript",
            "fastapi",
            "sql-server",
            "payment-gateway",
            "playwright",
            "docker",
        ],
        skills=skills,
        cover_image_url="/assets/architecture-eticket.svg",
        preview_video_url="/assets/previews/feature-loop.webm",
        featured=True,
        featured_rank=5,
        category="Booking & Payments",
        client="Planetarium venue operator",
        period="2024 – 2025",
        gallery=[
            {
                "url": "/assets/architecture-eticket.svg",
                "altText": "Angular booking UI and FastAPI services with SQL Server, seat-hold lifecycle, and QR payment.",
                "caption": "Booking and payment topology",
            },
        ],
        artifacts=[
            {
                "title": "eTicket booking topology",
                "kind": ArtifactKind.DIAGRAM.value,
                "url": "/assets/architecture-eticket.svg",
                "alt_text": (
                    "Public diagram of Angular booking UI and FastAPI services with SQL Server, "
                    "seat-hold lifecycle, and CPW QR payment."
                ),
                "caption": (
                    "Public architecture only — production .env, CPW keys, and customer PII stay private."
                ),
            },
            {
                "title": "Booking lifecycle notes",
                "kind": ArtifactKind.LINK.value,
                "url": "/work/planetarium-eticket-booking",
                "alt_text": "Case study page for the Planetarium eTicket platform.",
                "caption": "Six-Beat narrative distilled from the eTicket SYSTEM docs.",
            },
        ],
    )

    await _ensure_project(
        session,
        slug="myskill-x-hrd",
        title="mySkill-X HRD Platform (synto)",
        summary=(
            "Angular 21 Nx monorepo SPA for myHR HRD workflows — Onboarding, Talent/Successor, "
            "Career Path, Training Roadmap, Leadership, and Performance & Competency — with Syncfusion "
            "UI, zoneless signals, and GitLab/Docker delivery."
        ),
        problem_context=(
            "Situation: myHR needed a modern HRD product surface for employees and HR admins across "
            "six pipeline modules, with strict Nx library boundaries, bilingual chrome, and CI gates "
            "while the HRD API path was still coming online (feature data starts on mocks)."
        ),
        role_scope=(
            "Task: Front-End / R&D ownership for synto — Angular 21 standalone zoneless architecture, "
            "Syncfusion + Tailwind design system wrappers, HRD feature libs, Playwright/Vitest quality "
            "bars, and GitLab CI images; coordinate with the FastAPI/PostgreSQL hrd-microservice path."
        ),
        quantified_results=[
            {"label": "HRD feature libs", "value": "6", "unit": "Nx packages"},
            {"label": "System manual screens", "value": "205", "unit": "documented UI states"},
            {"label": "Angular app", "value": "21", "unit": "standalone zoneless"},
            {"label": "Quality stack", "value": "Playwright + Vitest", "unit": "E2E + unit gates"},
        ],
        methodology=(
            "Action: Built synto as a 100% standalone, zoneless Angular 21 app in an Nx workspace with "
            "hash routing and signal-based state. Organized six `@myskillx/hrd-feature-*` libs plus "
            "shared hrd-ui/data layers on Syncfusion EJ2 and Tailwind/SCSS. Enforced module boundaries, "
            "i18n parity (ngx-translate), a11y smoke, Storybook, and GitLab CI (Kaniko → registry → "
            "Docker/nginx). HRD microservice skeleton uses FastAPI, PostgreSQL, JWT/RBAC, and optional Redis."
        ),
        lessons_learned=(
            "Result: Enterprise HRD UX ships behind hard architecture and CI gates even while API "
            "integration is phased. The hard parts were Nx boundary discipline, Syncfusion wrapper "
            "standards, bilingual hardcode prevention, and keeping mock→API seams clean without "
            "exposing customer HR data."
        ),
        business_impact=(
            "Unifies six core HRD lifecycle modules in one platform, eliminating scattered "
            "competency and development data across the organization."
        ),
        skill_slugs=[
            "angular",
            "typescript",
            "syncfusion",
            "rxjs",
            "tailwind",
            "ngx-translate",
            "nx",
            "angular-signals",
            "zoneless",
            "esbuild",
            "gitlab-ci",
            "docker",
            "playwright",
            "vitest",
            "storybook",
            "sentry",
            "fastapi",
            "postgresql",
            "redis",
            "jwt-rbac",
        ],
        skills=skills,
        cover_image_url="/assets/architecture-myskillx.svg",
        featured=True,
        featured_rank=4,
        category="Enterprise Platform",
        client="myHR Corporation Limited",
        period="2025 – Present",
        gallery=[
            {
                "url": "/assets/architecture-myskillx.svg",
                "altText": "synto SPA, HRD feature libs, Syncfusion UI, Docker/nginx delivery, and FastAPI PostgreSQL path.",
                "caption": "mySkill-X topology",
            },
        ],
        artifacts=[
            {
                "title": "mySkill-X HRD topology",
                "kind": ArtifactKind.DIAGRAM.value,
                "url": "/assets/architecture-myskillx.svg",
                "alt_text": (
                    "Public diagram of Angular 21 synto SPA, Nx HRD feature libs, Syncfusion UI, "
                    "Docker/nginx delivery, and FastAPI/PostgreSQL microservice path."
                ),
                "caption": "Public architecture only — HR employee data and internal URLs stay private.",
            },
            {
                "title": "Case study page",
                "kind": ArtifactKind.LINK.value,
                "url": "/work/myskill-x-hrd",
                "alt_text": "Six-Beat case study for mySkill-X HRD.",
                "caption": "Narrative distilled from mySkill-X SYSTEM_OVERVIEW and README.",
            },
        ],
    )

    await _ensure_project(
        session,
        slug="zeeme-plus-mobile-ess",
        title="ZeemePlus Mobile ESS (myHR)",
        summary=(
            "Angular 15 + Ionic Employee Self-Service WebView for myHR — native face-scan timestamp, "
            "HR documents, supervisor tools, welfare/insurance, mySOS emergency reporting, and a "
            "partner-services hub — delivered via GitLab CI to zeemeplus.myhr.co.th."
        ),
        problem_context=(
            "Situation: myHR employees and supervisors needed one mobile entry point for clock-in, leave, "
            "payslips, approvals, welfare, and emergency workflows inside Android/iOS shells, with "
            "per-company menus and Thai/English UI — without shipping a separate app per feature domain."
        ),
        role_scope=(
            "Task: Front-End / R&D ownership for ZeemePlus — Angular 15 + Ionic SPA structure, "
            "NativeMobileService bridge contracts, JWT + Azure AD auth, lazy company modules, "
            "ngx-translate chrome, ECharts/WebSocket emergency surfaces, and GitLab CI → nginx delivery."
        ),
        quantified_results=[
            {"label": "Angular + Ionic", "value": "15 / 6", "unit": "SPA shell"},
            {"label": "Company feature folders", "value": "77", "unit": "ESS modules"},
            {"label": "i18n locales", "value": "EN + TH", "unit": "ngx-translate"},
            {"label": "Delivery", "value": "GitLab CI", "unit": "nginx artifact deploy"},
        ],
        methodology=(
            "Action: Built ZeemePlus as a hash-routed Angular 15 SPA with Ionic 6 chrome and AuthGuard. "
            "Used a dual-token model (Zeeme session + per-company myHR JWT) and Azure AD sign-in. "
            "Exposed HR domains under lazy `company/` modules with backend-driven menus. Bridged "
            "biometrics, PIN, files, and deep links through NativeMobileService (Android/iOS WebView). "
            "Emergency (mySOS) dashboards use ECharts with WebSocket updates; Syncfusion Speech-to-Text "
            "supports field follow-ups. GitLab customer-runner builds with raised Node heap, packages "
            "artifacts, and deploys to nginx (dev/prod product hosts)."
        ),
        lessons_learned=(
            "Result: One WebView ESS scales across tenants when native bridge contracts own face/timestamp "
            "and backend menus own IA. Hard parts were dual-token company switch, keeping FinMobile template "
            "debt out of production routes, CI memory for a large Angular tree, and never leaking Maps/"
            "Syncfusion keys or per-company allowlists into public artifacts."
        ),
        business_impact=(
            "Mobile self-service gateway connecting face-timestamp attendance and 77+ HR "
            "functions in one app, with multi-company switching across the corporate group."
        ),
        skill_slugs=[
            "angular",
            "typescript",
            "ionic",
            "rxjs",
            "ngx-translate",
            "echarts",
            "syncfusion",
            "azure-ad",
            "jwt-rbac",
            "jwt-token-exchange",
            "websocket",
            "gitlab-ci",
        ],
        skills=skills,
        cover_image_url="/assets/architecture-zeemeplus.svg",
        featured=False,
        featured_rank=None,
        category="Enterprise Platform",
        client="myHR Corporation Limited",
        period="2024 – Present",
        gallery=[
            {
                "url": "/assets/architecture-zeemeplus.svg",
                "altText": (
                    "ZeemePlus Angular Ionic WebView, native bridge, company ESS modules, "
                    "and GitLab to nginx delivery."
                ),
                "caption": "ZeemePlus mobile ESS topology",
            },
        ],
        artifacts=[
            {
                "title": "ZeemePlus ESS topology",
                "kind": ArtifactKind.DIAGRAM.value,
                "url": "/assets/architecture-zeemeplus.svg",
                "alt_text": (
                    "Public diagram of Angular 15 + Ionic WebView, NativeMobileService bridge, "
                    "company ESS modules, mySOS WebSocket path, and GitLab CI nginx delivery."
                ),
                "caption": (
                    "Public architecture only — Maps/Syncfusion keys, GitLab tokens, and employee PII stay private."
                ),
            },
            {
                "title": "Case study page",
                "kind": ArtifactKind.LINK.value,
                "url": "/work/zeeme-plus-mobile-ess",
                "alt_text": "Six-Beat case study for ZeemePlus mobile ESS.",
                "caption": "Narrative distilled from ZeemePlus README, CI, and company module map.",
            },
        ],
    )

    await session.commit()


async def seed_all(session: AsyncSession) -> None:
    await ensure_admin_user(session)
    await ensure_profile(session)
    await ensure_sample_portfolio(session)

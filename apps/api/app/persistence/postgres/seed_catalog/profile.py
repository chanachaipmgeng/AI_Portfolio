"""Default CMS profile payload for seed and backfill."""

from __future__ import annotations

from typing import Any

PROFILE_PAYLOAD: dict[str, Any] = {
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
                "Built ai-core-service, a shared AI backend (LLM, speech, face, YOLO, model registry) behind a metered per-project BFF, and moved SentinelVision, IVAP, myTask, and this portfolio onto it.",
                "Led DGF/YNEX enterprise Angular frontend across 7 business modules with JWT RBAC and four backend microservice APIs.",
                "Coach the team: assign work, unblock delivery, and raise Front-End engineering quality.",
                "Led mySkill-X (synto) HRD Angular 21 Nx SPA — zoneless/signals, Syncfusion, six HRD feature libs, and GitLab CI with Playwright/Vitest gates.",
                "Supported a third-round gray-box penetration test of the Khon Kaen University HR web application (August 2026), with remediation checked on revisit under OWASP web-application testing.",
                "Trained the programmer team and led the myHRPLUS v4 migration from Angular 14 to 22 across the ESS SPA, Spring API, and JBoss backoffice, with GitLab merge-request gates.",
                "Built SentinelVision walk-up face attendance and access (Angular + FastAPI + InsightFace/pgvector), with a measured rush-hour ceiling of 24 kiosks on one two-GPU host.",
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
                        "สร้าง ai-core-service ระบบ AI กลาง (LLM, เสียง, ใบหน้า, YOLO, model registry) ที่มี BFF คุมคีย์และโควต้ารายโปรเจกต์ และย้าย SentinelVision, IVAP, myTask และพอร์ตโฟลิโอนี้มาใช้งานร่วมกัน",
                        "นำทีมพัฒนา DGF/YNEX enterprise Angular frontend ครอบคลุม 7 โมดูลธุรกิจ ด้วย JWT RBAC และ backend microservice APIs 4 ตัว",
                        "โค้ชทีม: มอบหมายงาน ช่วยแก้ปัญหา และยกระดับมาตรฐานวิศวกรรม Front-End",
                        "นำทีมพัฒนา mySkill-X (synto) ระบบทรัพยากรบุคคลด้วย Angular 21 Nx SPA — ใช้ zoneless/signals, Syncfusion, ไลบรารี 6 ตัว และ GitLab CI พร้อม Playwright/Vitest",
                        "ร่วมการทดสอบเจาะระบบเว็บแบบกล่องเทา รอบที่ 3 ของระบบ HR มหาวิทยาลัยขอนแก่น (สิงหาคม 2026) โดยตรวจซ้ำหลังแก้ไขตามแนวทาง OWASP",
                        "เทรนทีมโปรแกรมเมอร์และนำการ migrate myHRPLUS v4 จาก Angular 14 เป็น 22 ครอบคลุม ESS, Spring API และหลังบ้าน JBoss พร้อมเกต Merge Request บน GitLab",
                        "สร้าง SentinelVision ระบบลงเวลาและควบคุมการเข้าออกด้วยใบหน้า (Angular + FastAPI + InsightFace/pgvector) โดยวัดเพดานชั่วโมงเร่งด่วนได้ 24 จอคีออสบนโฮสต์ GPU สองใบ"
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

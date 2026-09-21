import re
import os

with open('apps/api/app/persistence/postgres/seed.py', 'r', encoding='utf-8') as f:
    content = f.read()

# Add experience to i18n.th
th_experience_str = """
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
"""

# Insert th_experience_str into DEFAULT_PROFILE["i18n"]["th"]
# We will find `"languages": [` block and insert experience after it inside the 'th' dictionary.

search_str = """                {"name": "อังกฤษ", "level": "ใช้ทำงานได้ — พูดพอใช้ อ่าน/เขียนดี"},
            ],"""

if search_str in content:
    content = content.replace(search_str, search_str + th_experience_str)

# Also update the sync logic in seed.py to merge `th["experience"]`
sync_logic = """
        seed_th_languages = seed_th.get("languages") or []
        cur_th_languages = th.get("languages") or []
        if (
            isinstance(seed_th_languages, list)
            and seed_th_languages
            and not cur_th_languages
        ):
            th["languages"] = seed_th_languages
            th_changed = True
"""

new_sync_logic = sync_logic + """
        seed_th_experience = seed_th.get("experience") or []
        cur_th_experience = th.get("experience") or []
        if (
            isinstance(seed_th_experience, list)
            and seed_th_experience
            and not cur_th_experience
        ):
            th["experience"] = seed_th_experience
            th_changed = True
"""

content = content.replace(sync_logic, new_sync_logic)

with open('apps/api/app/persistence/postgres/seed.py', 'w', encoding='utf-8') as f:
    f.write(content)
print("Updated seed.py with Thai experience translations")

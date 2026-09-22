# Planning docs

แยกแผนตามสถานะ — **อย่าผสม** เอกสารระบบที่ยังแก้ต่อ (`docs/system/`) กับแผนงาน

| Folder | ความหมาย | ชื่อไฟล์ |
|---|---|---|
| [done/](./done/) | ทำครบแล้ว / เก็บเป็นประวัติ | `topic_YYYY-MM-DD.md` (วันที่ปิดงาน) |
| [open/](./open/) | ยังไม่ทำ / ask-first / backlog | `topic_YYYY-MM-DD.md` (วันที่สร้างหรืออัปเดตล่าสุด) |

Ask-first Epics 1–6 ปิดแล้ว: [done/ask-first-backlog_2026-09-22.md](./done/ask-first-backlog_2026-09-22.md) · module split: [done/module-split_2026-09-22.md](./done/module-split_2026-09-22.md) · อื่นๆ: [done/ux-ui-portfolio-critique_2026-09-22.md](./done/ux-ui-portfolio-critique_2026-09-22.md). โฟลเดอร์ `open/` ว่างได้เมื่อไม่มีงานค้าง

## กฎสั้น ๆ

1. แผนใหม่ → สร้างใน `open/` ด้วยวันที่วันนี้
2. เมื่องานครบ → `git mv` ไป `done/` และตั้งวันที่เป็นวันปิด (อย่าแก้ชื่อเดิมทับ)
3. อย่าแก้ไฟล์ใน `done/` เพื่อเพิ่มงานใหม่ — เปิดไฟล์ใหม่ใน `open/` แทน
4. เอกสาร SoT ของระบบ (API / frontend / architecture) อยู่ที่ `docs/system/` — **ไม่มีวันที่ในชื่อ** เพราะแก้ทับที่เดิม

ดูดัชนีหลัก: [../README.md](../README.md)

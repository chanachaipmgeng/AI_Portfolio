# วิจารณ์ UX/UI การนำเสนอพอร์ตโฟลิโอ (ทีละหน้าจอ)

**สถานะ:** done · **วันที่ปิด:** 2026-09-22  
**ขอบเขตเดิม:** หน้าสาธารณะที่ใช้สัมภาษณ์ / นำเสนอ  
**ผลลัพธ์:** polish sprint ปิด P0/P1 จาก backlog ด้านล่างแล้ว (ดู `docs/system/frontend.md`)  
**อ้างอิงภาพ:** [`docs/artifacts/ui-guide/screenshots/`](../artifacts/ui-guide/screenshots/) · SoT [`docs/system/frontend.md`](../system/frontend.md) · IA ปัจจุบันใน [`AGENTS.md`](../../AGENTS.md)

> หมายเหตุ: บาง screenshot ใน UI guide ยังโชว์ **Chat ใน header** — โค้ดปัจจุบันเอา Chat ออกจาก primary nav แล้ว (เหลือ Work · Profile · Graph; Chat = Ask FAB / tab / hub). วิจารณ์ด้านล่างยึด **สถานะโค้ดปัจจุบัน** และอ้างภาพเมื่อช่วยชี้ปัญหา layout/density

**ผู้ชมหลัก:** hiring manager / tech lead ที่สแกน 30–90 วินาที แล้วเจาะเคสหรือถาม GraphRAG

---

## สรุประดับพอร์ตโฟลิโอ

**จุดแข็งรวม:** IA ชัดหลังเคลียร์ Chat ออกจาก header · storytelling case study (impact → metrics → Six-Beat) ครบ · Ask dock เป็น differentiator จริง · design system JARVIS สอดคล้องกันทั้ง SPA และ resume

**จุดอ่อนรวม:** ความหนาแน่นของข้อมูลและจุดเข้า Ask ซ้ำ · hero/home แข่งกันหลาย CTA ใน viewport แรก · กราฟและ Vision สื่อสารคุณค่าให้คนที่ไม่ใช่ engineer ช้า · บาง metrics เป็น structural มากกว่า business

---

## 1. Shell ร่วม (header · FAB · tab · footer · palette · Appearance)

**สรุป:** Shell มืออาชีพและควบคุมได้ดีหลังแยก Chat ออกจาก header — ยังมี ความซ้ำของทางลัด (footer link cloud + hub + FAB) และ Appearance/palette ที่ผู้สัมภาษณ์อาจไม่จำเป็นต้องเห็นก่อน

### สิ่งที่ทำได้ดีแล้ว

- Primary nav สั้น: Work · Profile · Graph; More = Vision · Contact; Admin footer-only
- Ask FAB ทุกหน้า public รวม `/graph`; มือถือใช้แท็บ Chat แทน FAB (ถูกต้องตาม breakpoint)
- Command palette (Ctrl/Cmd+K) และ Appearance panel ครบสำหรับ power user
- Drawer มือถือมี focus-trap / Escape / scroll lock

### ควรปรับปรุง

| ระดับ | ประเด็น |
|---|---|
| P1 | Footer เป็น “เมฆลิงก์” (Email · GitHub · LinkedIn · Work · Profile · Graph · Vision · Resume · Ask AI · Admin) ทับกับ tab bar + header — บนมือถือดูรกและแข่งกับเนื้อหา |
| P1 | จุดเข้า Ask ซ้ำมาก (FAB, footer Ask AI, hub Chat, hero CTA, case CTA) — ดีต่อ discoverability แต่ทำให้ hierarchy อ่อน |
| P2 | ปุ่ม Look / Ctrl+K ใน header ดีสำหรับตัวเอง แต่ผู้สัมภาษณ์อาจไม่ต้องการ theme picker ก่อนเนื้อหา — พิจารณาพับ Look เข้า More บน viewport แคบ |
| P2 | FAB ซ่อนเมื่อ footer ใน viewport — บางครั้งทำให้หายตอนเลื่อนถึง Contact (สับสนว่า “Ask หายไปไหน”) |

### คำแนะนำเชิงปฏิบัติ

- ย่อ footer ให้เหลือ contact + resume + admin; ตัดลิงก์ที่ซ้ำกับ primary nav/tab
- คง FAB เป็น primary Ask entry บนเดสก์ท็อป; ลดป้าย “Ask AI” ใน footer เป็นข้อความรองหรือเอาออก
- อ้างภาพ: `flow-appearance.png`, `flow-palette.png`, `m-home-drawer.png`

---

## 2. Home `/`

**สรุป:** Landing บอกบทบาทและ stack ได้เร็ว แต่ **viewport แรกแน่นเกินไป** (headline + 2 CTA + hero-ask + diagram + availability) และส่วนหลัง hero ยาวมากก่อนถึง featured ที่เป็นหัวใจของการสัมภาษณ์

ภาพอ้างอิง: `01-home.png`, `m-home.png`, `th-home.png`, `dark-home.png`

### สิ่งที่ทำได้ดีแล้ว

- Brand signal “AI Portfolio” + role headline + dual CTA (Work / Ask)
- Hub bento 5 จุดหมายชัด (Work · Profile · Chat · Graph · Vision)
- Featured เป็นเคสจริง (รวม mySkill-X) ไม่โปรโมต Graph/Vision ซ้ำใน featured
- Competency cards ลิงก์ไปเคสที่เกี่ยวข้อง

### ควรปรับปรุง

| ระดับ | ประเด็น |
|---|---|
| P0 | **JARVIS intro** overlay (“Hello, I am JARVIS…”) + ปุ่ม **Skip Intro** hardcode EN — เสี่ยงโทน demo/ตัวละคร และ i18n ไม่ครบ; ผู้สัมภาษณ์อาจรู้สึกว่าเป็น playground |
| P1 | Hero มีทั้งปุ่ม Ask **และ** ช่อง hero-ask — งานเดียวกันซ้ำใน first viewport |
| P1 | Competencies lede ยังพูดถึง `PostgreSQL/pgvector` ในประโยคอธิบาย (แท็กเป็น Neo4j แล้ว) — เสี่ยงโดนถาม ADR |
| P1 | ลำดับหน้า: Competencies → Featured → Leadership → About → Ask banner → Contact — featured มาช้า; Contact ซ้ำกับ footer `#contact` |
| P2 | Cover ของ featured เป็น architecture SVG ซ้ำหลายเคส — น้อย visual product ที่ “จำได้” |
| P2 | บนมือถือ hub/competency ยาวมากก่อน featured; Ask ถูกย้ำหลายชั้น |

### คำแนะนำเชิงปฏิบัติ

- ทำให้ intro เป็น opt-in หรือเอาออกสำหรับโหมดสัมภาษณ์; i18n ปุ่ม Skip ให้ครบ EN/TH
- เหลือ CTA คู่ + diagram ใน hero; ย้ายช่องพิมพ์ถามไป Ask dock / แบนเนอร์ท้ายหน้า
- เลื่อน Featured ให้ขึ้นก่อนหรือถัดจาก hub; ตัด/ยุบ Contact section บน home ให้เหลือ footer
- แก้ copy competency ให้ไม่สื่อว่า GraphRAG ของพอร์ตนี้อยู่บน pgvector
- ไฟล์หลัก: `features/home/home.page.html`, `home.page.ts`, `assets/i18n/{en,th}.json`

---

## 3. Work `/work`

**สรุป:** ดัชนีกรองได้ดีและสอดคล้อง engineering portfolio — แต่การ์ดหนา (diagram + impact + tags) และ filter rail ยาว ทำให้สแกน “เลือกเคสไหนก่อน” ช้า

ภาพอ้างอิง: `02-work-grid.png`, `02b-work-list.png`, `flow-work-filter.png`, `m-work.png`

### สิ่งที่ทำได้ดีแล้ว

- Sticky filter rail (desktop) + Filters collapsible (mobile)
- Grid/List + deep link `?skill=&category=`
- การ์ดมี businessImpact และเมตา category/client/period

### ควรปรับปรุง

| ระดับ | ประเด็น |
|---|---|
| P1 | การ์ดสูงมาก (topology + impact box + skill chips) — ในกริด 2 คอลัมน์ เห็นได้น้อยเคสต่อ viewport |
| P1 | หมวด **Enterprise Platform** รวมหลายเคส — facet แยกยาก (ซ้ำกับ audit เนื้อหาก่อนหน้า) |
| P1 | สถานะ error “Could not load projects” (เห็นใน `m-work.png` ตอน capture) ไม่มี Retry / คำอธิบาย — ถ้าเกิดตอน demo จะดูพัง |
| P2 | List vs Grid ประโยชน์ยังไม่ชัดใน copy; sort Recent/Impact ถ้ามีควบบอกเกณฑ์ |
| P2 | Preview video / cover ซ้ำลดความจำเคส |

### คำแนะนำเชิงปฏิบัติ

- โหมด Grid: ย่อการ์ดเหลือ title + 1 บรรทัด impact + 3 skill; เก็บ diagram ไว้ในเคส
- Empty/error state: Retry + ข้อความสั้น + ลิงก์กลับ home
- พิจารณา facet ย่อยหรือไฮไลต์ “Featured” ที่ท็อปของ `/work`
- ไฟล์: `features/work/*`, i18n `work.*`

---

## 4. Case study `/work/:slug`

**สรุป:** โครง meta → title → businessImpact → metrics → gallery → Six-Beat **เหมาะสัมภาษณ์มาก** — จุดอ่อนคือ metrics บางตัวเป็นตัวเลขระบบ (rate limit, embedding dims) และ diagram ซ้ำใน Evidence

ภาพอ้างอิง: `case-graph-rag-portfolio-platform.png`, `case-myskill-x-hrd.png`, `flow-ask-dock-case.png`, `m-case.png`, `dark-case.png`

### สิ่งที่ทำได้ดีแล้ว

- ลำดับ storytelling ตาม SoT
- “On this page” + reading progress
- Ask AI + `setPageContext` (“Reading: {title}”) ใน dock
- Prev/next และ Copy link

### ควรปรับปรุง

| ระดับ | ประเด็น |
|---|---|
| P0 | Metrics บางเคส (เช่น GraphRAG: cache threshold, rate limit, 768-d) อ่านเป็น **infra knobs** มากกว่าผลลัพธ์ธุรกิจ — เสี่ยงถูกถาม “แล้ว impact คืออะไร” |
| P1 | Gallery/Evidence ใช้ architecture SVG ซ้ำกับ cover — รู้สึกว่าไม่มีหลักฐานภาพผลิตภัณฑ์ |
| P1 | Methodology / Six-Beat หนาเป็นกำแพงข้อความบนมือถือ |
| P2 | ปุ่ม Ask บนหน้า + FAB ทับกันทาง visual เมื่อ dock ปิด |
| P2 | Business impact ยังเป็น EN ทั้งหน้าขณะ chrome เป็น TH |

### คำแนะนำเชิงปฏิบัติ

- แทนที่ 1–2 metric ต่อเคสด้วยตัวเลข ops/business จาก source จริง (ตาม plan เนื้อหาก่อนหน้า); เก็บ structural เป็น footnote ใน Six-Beat
- Evidence: เพิ่มอย่างน้อย 1 ภาพ UI/flow ต่อเคสเมื่อมี asset; อย่าซ้ำ diagram เป็น slide เดียวกับ cover
- พิจารณาย่อ beat เป็น disclosure บนมือถือ
- ไฟล์: seed Six-Beat/metrics, `features/case-studies/*`

---

## 5. Profile `/profile`

**สรุป:** หน้าบุคคลครบและ scannable ด้วย sub-nav + matrix — ประสบการณ์ยาว (Show more) และ cert รายการยาวอาจกลืนเวลาสัมภาษณ์

ภาพอ้างอิง: `03-profile.png`, `flow-profile-matrix.png`, `m-profile.png`

### สิ่งที่ทำได้ดีแล้ว

- Hero + CTAs (Work / Contact / Resume)
- Sticky sub-nav + competency matrix 6 กลุ่ม + radar
- Experience มี logoUrl (myHR / Freewill)
- i18n ปุ่ม Show more / Show less

### ควรปรับปรุง

| ระดับ | ประเด็น |
|---|---|
| P1 | Bullet ประสบการณ์ยังเป็นภาษาอังกฤษเมื่อ UI เป็นไทย — ไม่แปลกตาม ADR-013 แต่ควรมีเลดภาษาไทยสั้นเหนือรายการหรือ chip “เนื้อหาโปรไฟล์เป็นภาษาอังกฤษ” |
| P1 | Certifications ยาวมาก — แนะนำ “featured 4–5” + Show more ทั้งหมวด |
| P2 | Matrix ตัวเลขโปรเจกต์ดี แต่คนนอกอาจอ่านเป็น “คะแนนสกิล” — lede มีแล้ว แต่ควรเน้นใกล้หัวข้อมากขึ้นบนมือถือ |
| P2 | Ask FAB บนหน้าโปรไฟล์แข่งกับ CTA Resume/Contact |

### คำแนะนำเชิงปฏิบัติ

- ย่อรายการ cert ที่โชว์แรก; คง evidence link
- ตรวจว่ารูป logo ขนาด/คอนทราสต์อ่านได้ทั้ง light/dark
- ไฟล์: `features/profile/*`, seed profile payload

---

## 6. Resume `/resume.html`

**สรุป:** พิมพ์/PDF ได้และตามธีมไซต์ — หนาแน่นแบบ ATS ซึ่งดีต่อไฟล์ แต่บนหน้าจอสแกนยาก

ภาพอ้างอิง: `07-resume.png`, `dark-resume.png`

### สิ่งที่ทำได้ดีแล้ว

- ตาม lighting / style / accent ของไซต์
- Print actions ชัด; evidence links
- Selected impact จากโปรเจกต์ API

### ควรปรับปรุง

| ระดับ | ประเด็น |
|---|---|
| P1 | Skills block ยัง static — เสี่ยงเลื่อนจาก seed categories (ระบุใน content audit แล้ว) |
| P1 | Selected Impact เป็นย่อหน้ายาว — บนจอควรเป็น bullet 1 บรรทัดต่อเคส |
| P2 | ไม่มี Ask/FAB (ถูกต้องเพราะ static) แต่ลิงก์กลับ Portfolio ควรเด่นกว่าแถวปุ่มอื่น |
| P2 | ตรวจความสูงหน้าสำหรับ A4 — อย่าให้ตัดกลางประโยคตอนพิมพ์ |

### คำแนะนำเชิงปฏิบัติ

- Sync skills กับหมวด seed เมื่อแตะ resume ครั้งถัดไป
- ย่อ Selected Impact เป็น title + 1 metric + 1 บรรทัด
- ไฟล์: `apps/web/public/resume.html`

---

## 7. Graph `/graph`

**สรุป:** Differentiator แข็งและเชื่อมเคสได้ — แต่ **first paint หนา (HUD + labels)** และบนมือถือ control bar กินพื้นที่กราฟ

ภาพอ้างอิง: `04-graph.png`, `flow-graph-core.png`, `flow-graph-list.png`, `m-graph.png`, `m-graph-list.png`

### สิ่งที่ทำได้ดีแล้ว

- Project click → `/work/{slug}`
- Core density + Graph/List บนมือถือ
- Jump to project เป็นทางลัดข้อความ
- Ask จาก inspector เปิด dock (หลังอัปเดตล่าสุด) + FAB บน `/graph`

### ควรปรับปรุง

| ระดับ | ประเด็น |
|---|---|
| P0 | Labels ทับกันกลางกราฟเมื่อ density = All — ดู “hairball” ใน demo ถ้าไม่ได้กด Core/Lengthen ก่อน |
| P1 | Toolbar ปุ่มเยอะ (type · density · labels · spread · zoom · lengthen · reset) — ผู้ชมใหม่ไม่รู้จุดเริ่ม |
| P1 | Inspector ว่างตอนเข้าครั้งแรกดูเหมือนพื้นที่ตาย |
| P2 | สถิติ Nodes/Edges ดีสำหรับ engineer แต่ควรมี one-liner “คลิกโปรเจกต์เพื่อเปิดเคส” เด่นกว่า |

### คำแนะนำเชิงปฏิบัติ

- Default desktop: Labels on + แนะนำ Core เป็น preset แรก หรือ auto-fit หลังโหลด
- พับ advanced controls เข้า “Controls” disclosure; เหลือ Search + Graph/List + Core/All
- Empty inspector: แสดง hint + โปรเจกต์แนะนำ 3 รายการ
- ไฟล์: `features/graph-workspace/*`, i18n `graph.*`

---

## 8. Ask dock (Chat panel)

**สรุป:** จุดขายหลักของพอร์ต — UX ดีเมื่อเปิดจากเคส (context chip) แต่ **ทับเนื้อหาเคส/เวิร์ก** กว้าง และ empty state / voice options อาจเยอะสำหรับผู้ชมครั้งแรก

ภาพอ้างอิง: `05-chat.png`, `flow-ask-dock.png`, `flow-ask-dock-case.png`, `flow-chat-chip.png`, `flow-speak-stage.png`, `m-chat.png`, `th-chat.png`

### สิ่งที่ทำได้ดีแล้ว

- Thread ร่วมทุก entry; Escape คืน focus
- Context “Reading: {title}” + chip Tell me about…
- Voice + Speak stage + citations + Stop
- มือถือเข้าผ่านแท็บ Chat

### ควรปรับปรุง

| ระดับ | ประเด็น |
|---|---|
| P1 | ความกว้าง dock (~27rem) บัง diagram/metrics ของเคส — พิจารณาแคบลงบน `<1280px` หรือโหมด overlay จางพื้นหลัง |
| P1 | Checkbox “Send voice automatically” + suggestion chips + default question ในช่อง — cognitive load สูงก่อนถามครั้งแรก |
| P1 | บนมือถือ dock `display:none` ขณะมีแท็บ Chat — ต้องแน่ใจว่าแท็บเปิดประสบการณ์เต็ม (ไม่ใช่หน้าว่างสั้น ๆ อย่างที่บาง capture ดูแคบ) |
| P2 | Speak stage แรงมาก — ดีตอน demo เสียง; ควรมีทางปิด auto-speak ชัดถ้าผู้ใช้ไม่อยากได้เสียงตอนสัมภาษณ์เงียบ |
| P2 | Header nav เคยมี Chat ซ้ำ FAB — แก้แล้ว; จับตา screenshot/docs เก่า |

### คำแนะนำเชิงปฏิบัติ

- Empty state: เหลือ 3 chips + composer; ย้าย voice autosend ไปเมนูตั้งค่าในแผง
- Responsive: dock `min(22rem, 100vw)` บนโน้ตบุ๊ก
- ไฟล์: `shared/ask-dock.*`, `features/chat/chat-panel.*`, `core/chat-session.service.ts`

---

## 9. Vision `/vision`

**สรุป:** พิสูจน์ on-device ML ได้ชัดสำหรับ technical audience — สำหรับ hiring manager ทั่วไป **idle state ไม่เล่าเรื่อง** และ meters หนา

ภาพอ้างอิง: `06-vision.png`, `m-vision.png`

### สิ่งที่ทำได้ดีแล้ว

- Privacy line ก่อน Start
- Mode pills ครบ (boxes / pose / both / face / hands)
- Details / meters สำหรับคนที่อยากเห็น WebGPU / FPS

### ควรปรับปรุง

| ระดับ | ประเด็น |
|---|---|
| P1 | ก่อน Start: กรอบว่าง + RUNTIME idle — ใส่ thumbnail/loop หรือ 1 ประโยค “ใช้แสดง IVAP / on-device path” เชื่อมเคส IVAP |
| P1 | Runtime details แข่งกับปุ่ม Start — ซ่อนหลัง Details เป็นค่าเริ่มต้นบนทุกความกว้างจนกว่าจะ Start |
| P2 | FAB Ask ทับ sidebar meters |
| P2 | Hands/Face เป็น advanced — อย่าให้เป็นค่าเริ่มต้นของ demo สัมภาษณ์ (คง YOLO เป็น default) |

### คำแนะนำเชิงปฏิบัติ

- Hero เชื่อมลิงก์ “เปิดเคส IVAP” ข้าง Start
- Default collapse meters จนกล้องทำงาน
- ไฟล์: `features/vision/*`, i18n `vision.*`

---

## 10. Cross-cutting (EN/TH · theme · mobile · a11y)

### ควรปรับปรุง

| ระดับ | ประเด็น |
|---|---|
| P0 | โทน intro JARVIS / บาง copy ที่ฟังเป็นตัวละคร — ขัด guideline เลี่ยง demo vibe |
| P1 | CMS body / Six-Beat / experience เป็น EN ขณะ chrome TH — ควรมี hint สั้นบนเคส/โปรไฟล์เมื่อ `locale=th` |
| P1 | Mobile: ความสูงหน้า home/work/graph ยาว + tab bar + footer ลิงก์ซ้ำ |
| P1 | High contrast / simple style มีแล้ว — ตรวจว่า diagram SVG และ metric cards ยังอ่านได้ |
| P2 | Dark theme ขาด shot บางหน้าใน UI guide (Profile/Vision) — อัปเดต guide เมื่อ polish |
| P2 | Reduced motion: ตรวจ intro/orb/graph Lengthen ไม่บังคับแอนิเมชัน |

---

## 11. Admin (นอกขอบเขตนำเสนอสาธารณะ)

Admin เป็น CMS ไม่ใช่หน้า demo สัมภาษณ์ — **ไม่วิจารณ์ละเอียด**

ข้อที่กระทบการนำเสนอ:

- Public preview จาก project edit ควรเปิดเคสในแท็บใหม่ด้วย chrome สาธารณะจริง
- Sync failed badge ต้องมองเห็นก่อน demo GraphRAG (เนื้อหาค้าง)

---

## Priority backlog รวม (actionable)

เรียงสำหรับ sprint ถัดไป (ประมาณ 12 ข้อ):

1. **P0** — ปิดหรือทำให้ JARVIS intro เป็น opt-in + i18n Skip; ลดโทนตัวละครบน first paint  
2. **P0** — ปรับ metric cards เคส featured (โดยเฉพาะ GraphRAG) ให้มีอย่างน้อย 1 ตัวเลข business/ops ต่อเคส  
3. **P0** — Graph: ลด hairball ตอนเข้าครั้งแรก (default Core หรือ Labels น้อยลง + hint)  
4. **P1** — Home: ตัด hero-ask ซ้ำ / เลื่อน Featured ขึ้น / ยุบ Contact ซ้ำ footer  
5. **P1** — แก้ competency copy ที่พาดพิง pgvector ของพอร์ตนี้  
6. **P1** — Work cards: ย่อความสูงใน Grid; ทำ error/empty มี Retry  
7. **P1** — Case Evidence: ลด diagram ซ้ำ; เพิ่มภาพผลิตภัณฑ์เมื่อมี  
8. **P1** — Ask dock: ลดความกว้างบนโน้ตบุ๊ก + ย่อ empty-state controls  
9. **P1** — Vision: idle storytelling + collapse meters จน Start  
10. **P1** — Footer: ตัดลิงก์ซ้ำ nav  
11. **P1** — Profile/Cert: featured subset + Show more ทั้งหมวด  
12. **P1** — Resume: sync skills + ย่อ Selected Impact  
13. **P2** — Hint “เนื้อหาเคสเป็นภาษาอังกฤษ” เมื่อ UI เป็นไทย  
14. **P2** — Recapture UI guide หลังแก้ header Chat / Ask บน graph ให้เอกสารภาพตรงโค้ด  

---

## วิธีใช้เอกสารนี้

1. เลือก P0 ทั้งก้อนก่อน demo สำคัญ  
2. P1 ทำเป็น polish sprint 1–2  
3. เมื่อปิดรายการ → `git mv` ไฟล์นี้ไป `docs/planning/done/` ตาม skill `maintain-docs` (อย่าแก้ทับใน done เพื่อเพิ่มงานใหม่)

**ไม่รวมในเอกสารนี้:** redesign แบรนด์ใหม่, เพิ่ม DDL, ย้ายไป pgvector/Kafka, หรือวิจารณ์ Admin แบบหน้าต่อหน้า

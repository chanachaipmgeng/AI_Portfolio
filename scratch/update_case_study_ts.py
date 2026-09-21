with open("apps/web/src/app/features/case-studies/case-study.page.ts", "r", encoding="utf-8") as f:
    content = f.read()

import re
new_method = """  askAbout(event: Event, title: string): void {
    event.preventDefault();
    const q = this.locale.t('caseStudy.askAboutQ', { title });
    this.chatSession.openDock();
    this.chatSession.question.set(q);
    void this.chatSession.ask();
  }

  ngOnInit(): void {"""
content = re.sub(r'  ngOnInit\(\): void \{', new_method, content)

with open("apps/web/src/app/features/case-studies/case-study.page.ts", "w", encoding="utf-8") as f:
    f.write(content)

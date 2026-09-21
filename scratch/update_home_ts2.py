with open("apps/web/src/app/features/home/home.page.ts", "r", encoding="utf-8") as f:
    content = f.read()

import re
new_method = """  openDock(event: Event): void {
    event.preventDefault();
    this.chatSession.openDock();
  }

  askFromHero(event: Event): void {"""
content = re.sub(r'  askFromHero\(event: Event\): void \{', new_method, content)

with open("apps/web/src/app/features/home/home.page.ts", "w", encoding="utf-8") as f:
    f.write(content)

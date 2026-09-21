with open("apps/web/src/app/features/case-studies/case-study.page.html", "r", encoding="utf-8") as f:
    content = f.read()

import re
old_link = r"""            <a
              class="icon-inline"
              routerLink="/chat"
              \[queryParams\]="\{ q: locale\.t\('caseStudy\.askAboutQ', \{ title: current\.title \}\) \}"
            >"""
new_link = """            <a
              href="#"
              class="icon-inline"
              (click)="askAbout($event, current.title)"
            >"""
content = re.sub(old_link, new_link, content)

with open("apps/web/src/app/features/case-studies/case-study.page.html", "w", encoding="utf-8") as f:
    f.write(content)

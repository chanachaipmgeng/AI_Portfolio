with open("apps/web/src/app/features/graph-workspace/graph-workspace.page.html", "r", encoding="utf-8") as f:
    content = f.read()

import re
old_link = r"""              <a
                class="graph__cta"
                routerLink="/chat"
                \[queryParams\]="\{ q: locale\.t\('graph\.askAboutQ', \{ label: node\.label, type: node\.type \}\) \}"
              >"""
new_link = """              <a
                href="#"
                class="graph__cta"
                (click)="askAbout($event, node.label, node.type)"
              >"""
content = re.sub(old_link, new_link, content)

with open("apps/web/src/app/features/graph-workspace/graph-workspace.page.html", "w", encoding="utf-8") as f:
    f.write(content)

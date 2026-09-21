with open("apps/web/src/app/features/home/home.page.html", "r", encoding="utf-8") as f:
    content = f.read()

import re
content = content.replace('routerLink="/chat"', 'href="#" (click)="openDock($event)"')

with open("apps/web/src/app/features/home/home.page.html", "w", encoding="utf-8") as f:
    f.write(content)

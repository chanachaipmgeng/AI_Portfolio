with open("apps/web/src/app/app.component.html", "r", encoding="utf-8") as f:
    content = f.read()

import re

# Primary Nav
content = re.sub(r'<a routerLink="/chat" routerLinkActive="is-active" \(click\)="closeNav\(\)">\{\{\n          \'nav\.chat\' \| translate:locale\.locale\(\)\n        \}\}</a>', r'<a href="#" (click)="openAskDock($event); closeNav(); $event.preventDefault()">{{ \'nav.chat\' | translate:locale.locale() }}</a>', content)

# Footer
content = re.sub(r'<li><a routerLink="/chat">\{\{ \'common\.askAi\' \| translate:locale\.locale\(\) \}\}</a></li>', r'<li><a href="#" (click)="openAskDock($event); $event.preventDefault()">{{ \'common.askAi\' | translate:locale.locale() }}</a></li>', content)

# Tab Bar
tab_bar_chat = r"""    <a routerLink="/chat" routerLinkActive="is-active">
      <svg lucideSparkles \[size\]="18" aria-hidden="true"></svg>
      <span>\{\{ 'nav\.chat' \| translate:locale\.locale\(\) \}\}</span>
    </a>"""

new_tab_bar = """    <a href="#" (click)="openAskDock($event); $event.preventDefault()" [class.is-active]="chatSession.dockOpen()">
      <svg lucideSparkles [size]="18" aria-hidden="true"></svg>
      <span>{{ 'nav.chat' | translate:locale.locale() }}</span>
    </a>"""

content = re.sub(tab_bar_chat, new_tab_bar, content)

with open("apps/web/src/app/app.component.html", "w", encoding="utf-8") as f:
    f.write(content)

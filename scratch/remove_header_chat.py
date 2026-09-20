with open("apps/web/src/app/app.component.html", "r", encoding="utf-8") as f:
    content = f.read()

import re
# Remove the header chat link
content = re.sub(r'        <a href="#" \(click\)="openAskDock\(\$event\); closeNav\(\); \$event.preventDefault\(\)">\{\{ \'nav.chat\' \| translate:locale.locale\(\) \}\}</a>\n', '', content)

with open("apps/web/src/app/app.component.html", "w", encoding="utf-8") as f:
    f.write(content)

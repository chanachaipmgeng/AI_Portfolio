with open("apps/web/src/app/app.component.html", "r", encoding="utf-8") as f:
    content = f.read()

import re
content = content.replace(r"{{ \'nav.chat\' | translate:locale.locale() }}", r"{{ 'nav.chat' | translate:locale.locale() }}")
content = content.replace(r"{{ \'common.askAi\' | translate:locale.locale() }}", r"{{ 'common.askAi' | translate:locale.locale() }}")

with open("apps/web/src/app/app.component.html", "w", encoding="utf-8") as f:
    f.write(content)

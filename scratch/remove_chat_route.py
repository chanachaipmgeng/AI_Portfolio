with open("apps/web/src/app/app.routes.ts", "r", encoding="utf-8") as f:
    content = f.read()

import re
content = re.sub(r"  \{\n    path: 'chat',\n    loadComponent: \(\) =>\n      import\('./features/chat/chat\.page'\)\.then\(\(m\) => m\.ChatPage\),\n  \},\n", "", content)

with open("apps/web/src/app/app.routes.ts", "w", encoding="utf-8") as f:
    f.write(content)

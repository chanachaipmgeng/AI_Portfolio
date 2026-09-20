with open("apps/web/src/app/features/chat/chat-panel.component.scss", "r", encoding="utf-8") as f:
    content = f.read()

import re
content = re.sub(r'  to \{ opacity: 1; transform: translate\(-50%, 0\); \}\n\}\n\}', r'  to { opacity: 1; transform: translate(-50%, 0); }\n}', content)

with open("apps/web/src/app/features/chat/chat-panel.component.scss", "w", encoding="utf-8") as f:
    f.write(content)

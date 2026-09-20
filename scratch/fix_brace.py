with open("apps/web/src/app/features/chat/chat-panel.component.scss", "r", encoding="utf-8") as f:
    content = f.read()

import re
content = re.sub(r'@keyframes hologram-drop \{\n    from \{ opacity: 0; transform: translate\(-50%, -20px\); \}\n    to \{ opacity: 1; transform: translate\(-50%, 0\); \}\n  \}\n  \}', r'@keyframes hologram-drop {\n    from { opacity: 0; transform: translate(-50%, -20px); }\n    to { opacity: 1; transform: translate(-50%, 0); }\n  }', content)

with open("apps/web/src/app/features/chat/chat-panel.component.scss", "w", encoding="utf-8") as f:
    f.write(content)

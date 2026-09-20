with open("apps/web/src/app/features/chat/chat-panel.component.html", "r", encoding="utf-8") as f:
    content = f.read()

import re

# Remove the __subtitle block completely
content = re.sub(r'\s*@if \(speakingMessage\(\); as msg\) \{\s*<div class="speak-stage__subtitle">\s*<div class="prose" \[innerHTML\]="msg.text \| markdown"></div>\s*</div>\s*\}', '', content)

with open("apps/web/src/app/features/chat/chat-panel.component.html", "w", encoding="utf-8") as f:
    f.write(content)

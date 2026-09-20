with open("apps/web/src/app/features/chat/chat-panel.component.scss", "r", encoding="utf-8") as f:
    content = f.read()

import re

# Remove unnecessary CSS for the removed big orb
content = re.sub(r'  &__hud \{[\s\S]*?\}\n\n  &__glow \{[\s\S]*?\}\n\n  &__core \{[\s\S]*?\}\n\n  &__orb \{[\s\S]*?\}\n\n', '', content)

with open("apps/web/src/app/features/chat/chat-panel.component.scss", "w", encoding="utf-8") as f:
    f.write(content)

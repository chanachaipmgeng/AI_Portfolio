with open("apps/web/src/app/features/chat/chat-panel.component.scss", "r", encoding="utf-8") as f:
    content = f.read()

import re

new_mark_css = """.bubble__mark {
  display: grid;
  place-items: center;
  width: 1.65rem;
  height: 1.65rem;
  margin-top: 0.1rem;
  border-radius: 999px;
  background: color-mix(in srgb, var(--accent) 16%, var(--panel));
  color: var(--accent);
  
  &--speaking {
    background: transparent;
  }
}"""

content = re.sub(r'\.bubble__mark \{[\s\S]*?color: var\(--accent\);\n\}', new_mark_css, content)

with open("apps/web/src/app/features/chat/chat-panel.component.scss", "w", encoding="utf-8") as f:
    f.write(content)

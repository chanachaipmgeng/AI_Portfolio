with open("apps/web/src/app/features/chat/chat-panel.component.html", "r", encoding="utf-8") as f:
    content = f.read()

import re

new_mark = """          <span class="bubble__mark" [class.bubble__mark--speaking]="speakingId() === message.id" aria-hidden="true">
            @if (speakingId() === message.id) {
              <app-aura-orb state="speaking" [level]="auraLevel()" [inline]="true" />
            } @else {
              <svg lucideSparkles [size]="14"></svg>
            }
          </span>"""

content = re.sub(r'          <span class="bubble__mark" aria-hidden="true">\s*<svg lucideSparkles \[size\]="14"></svg>\s*</span>', new_mark, content)

with open("apps/web/src/app/features/chat/chat-panel.component.html", "w", encoding="utf-8") as f:
    f.write(content)

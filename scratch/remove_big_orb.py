with open("apps/web/src/app/features/chat/chat-panel.component.html", "r", encoding="utf-8") as f:
    content = f.read()

import re

# Remove the big orb and its effects from speak-stage
# the speak-stage now ONLY contains the footer (stop button)
new_stage = """@defer (when speakingId(); prefetch on idle) {
  <div
    class="speak-stage"
    role="dialog"
    aria-modal="true"
    [attr.aria-label]="'chat.speakingStage' | translate:locale.locale()"
  >
    <div class="speak-stage__footer">
      <p class="speak-stage__caption">{{ 'chat.speakingCaption' | translate:locale.locale() }}</p>
      <p class="speak-stage__hint">{{ 'chat.bargeInHint' | translate:locale.locale() }}</p>
      <button type="button" class="speak-stage__stop icon-btn" (click)="stopSpeaking()">
        <svg lucideSquare [size]="14" aria-hidden="true"></svg>
        {{ 'chat.stop' | translate:locale.locale() }}
      </button>
    </div>
  </div>
}"""

content = re.sub(r'@defer \(when speakingId\(\); prefetch on idle\) \{[\s\S]*?</div>\n  </div>\n\}', new_stage, content)

with open("apps/web/src/app/features/chat/chat-panel.component.html", "w", encoding="utf-8") as f:
    f.write(content)

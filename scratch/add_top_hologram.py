with open("apps/web/src/app/features/chat/chat-panel.component.html", "r", encoding="utf-8") as f:
    content = f.read()

import re

new_speak_stage = """@defer (when speakingId(); prefetch on idle) {
  <div
    class="speak-stage"
    role="dialog"
    aria-modal="false"
    [attr.aria-label]="'chat.speakingStage' | translate:locale.locale()"
  >
    <div class="speak-stage__hologram" aria-hidden="true">
      <div class="speak-stage__glow" [style.transform]="'scale(' + (1 + auraLevel() * 0.2) + ')'" [style.opacity]="0.4 + auraLevel() * 0.4"></div>
      <app-aura-orb class="speak-stage__orb" state="speaking" [level]="auraLevel()" [stage]="true" />
    </div>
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

content = re.sub(r'@defer \(when speakingId\(\); prefetch on idle\) \{[\s\S]*?</div>\n  </div>\n\}', new_speak_stage, content)

with open("apps/web/src/app/features/chat/chat-panel.component.html", "w", encoding="utf-8") as f:
    f.write(content)

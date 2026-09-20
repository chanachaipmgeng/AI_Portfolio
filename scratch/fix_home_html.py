with open("apps/web/src/app/features/home/home.page.html", "r", encoding="utf-8") as f:
    content = f.read()

import re
# Find all occurrences of the block and replace with just one
content = re.sub(r'(@if \(showIntro\(\)\) \{[\s\S]*?\}\n\n)+', r'@if (showIntro()) {\n  <div class="jarvis-intro" [class.shrinking]="isShrinking()" role="dialog" aria-modal="true" [style.--speak-level]="introLevel()">\n    <div class="jarvis-intro__glow" aria-hidden="true"></div>\n    <div class="jarvis-intro__hud" aria-hidden="true"></div>\n    <div class="jarvis-intro__core">\n      <app-aura-orb class="jarvis-intro__orb" state="speaking" [level]="introLevel()" [stage]="true" />\n      <div class="jarvis-intro__subtitle">\n        <p>{{ introText() }}</p>\n      </div>\n    </div>\n    <div class="jarvis-intro__footer">\n      <button type="button" class="jarvis-intro__skip" (click)="skipIntro()">\n        Skip Intro\n      </button>\n    </div>\n  </div>\n}\n\n', content)

with open("apps/web/src/app/features/home/home.page.html", "w", encoding="utf-8") as f:
    f.write(content)

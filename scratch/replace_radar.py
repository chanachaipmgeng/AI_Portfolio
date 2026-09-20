with open("apps/web/src/app/shared/skill-radar.component.ts", "r", encoding="utf-8") as f:
    content = f.read()

import re

# Add <div class="radar__sweep"></div> inside <figure class="radar">
content = content.replace('<figure class="radar">', '<figure class="radar">\n        <div class="radar__sweep" aria-hidden="true"></div>')

css = """
      .radar__sweep {
        position: absolute;
        top: 50%;
        left: 50%;
        width: 65%;
        aspect-ratio: 1;
        border-radius: 50%;
        background: conic-gradient(from 0deg, transparent 55%, color-mix(in srgb, var(--accent) 45%, transparent) 100%);
        animation: radar-spin 3s linear infinite;
        pointer-events: none;
        z-index: 1;
        mix-blend-mode: plus-lighter;
        transform: translate(-50%, -50%);
      }

      @keyframes radar-spin {
        from { transform: translate(-50%, -50%) rotate(0deg); }
        to { transform: translate(-50%, -50%) rotate(360deg); }
      }
      
      .radar__svg {
"""

content = content.replace('.radar__svg {', css)
content = content.replace(".radar__area,\n        .radar__outline {", ".radar__sweep,\n        .radar__area,\n        .radar__outline {")

with open("apps/web/src/app/shared/skill-radar.component.ts", "w", encoding="utf-8") as f:
    f.write(content)

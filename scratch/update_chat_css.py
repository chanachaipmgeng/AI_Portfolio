with open("apps/web/src/app/features/chat/chat-panel.component.scss", "r", encoding="utf-8") as f:
    content = f.read()

subtitle_css = """
  &__subtitle {
    position: absolute;
    top: calc(100% + 2rem);
    width: min(90vw, 42rem);
    max-height: 35vh;
    overflow-y: auto;
    background: color-mix(in srgb, var(--panel) 40%, transparent);
    backdrop-filter: blur(16px);
    border: 1px solid color-mix(in srgb, var(--speak-neon) 25%, transparent);
    border-radius: 16px;
    padding: 1.5rem 2rem;
    box-shadow: 0 8px 32px color-mix(in srgb, var(--speak-neon) 12%, transparent);
    animation: speak-stage-in 0.5s ease-out both;

    .prose {
      color: var(--brand);
      font-size: 1.15rem;
      line-height: 1.6;
      text-shadow: 0 1px 4px rgba(0,0,0,0.4);
      margin: 0;
      
      ::ng-deep p { margin-top: 0; }
      ::ng-deep p:last-child { margin-bottom: 0; }
    }
  }
"""

content = content.replace("  &__orb {", subtitle_css + "\n  &__orb {")

with open("apps/web/src/app/features/chat/chat-panel.component.scss", "w", encoding="utf-8") as f:
    f.write(content)

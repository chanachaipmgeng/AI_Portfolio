with open("apps/web/src/app/features/chat/chat-panel.component.scss", "r", encoding="utf-8") as f:
    content = f.read()

import re

# Remove the old bubble__mark--speaking first
content = re.sub(r'  &--speaking \{\n    background: transparent;\n  \}\n', '', content)

# Redesign speak-stage
new_speak_stage = """  .speak-stage {
    --speak-neon: var(--accent-ice, #a8d8ff);
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 70;
    display: flex;
    flex-direction: column;
    pointer-events: none;

    &__hologram {
      position: absolute;
      top: -2rem;
      left: 50%;
      transform: translateX(-50%);
      width: 20rem;
      height: 20rem;
      display: grid;
      place-items: center;
      mask-image: linear-gradient(to bottom, black 50%, transparent 100%);
      -webkit-mask-image: linear-gradient(to bottom, black 50%, transparent 100%);
      animation: hologram-drop 0.6s cubic-bezier(0.22, 1, 0.36, 1) both;
    }

    &__glow {
      position: absolute;
      top: 50%;
      left: 50%;
      width: 16rem;
      height: 16rem;
      margin: -8rem 0 0 -8rem;
      border-radius: 50%;
      background: radial-gradient(circle, color-mix(in srgb, var(--speak-neon) 40%, transparent) 0%, transparent 70%);
      filter: blur(24px);
      transition: transform 100ms linear, opacity 100ms linear;
    }

    &__orb {
      position: relative;
      z-index: 1;
      transform: scale(0.65);
    }

    &__footer {
      position: absolute;
      bottom: 2rem;
      right: 2rem;
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 0.5rem;
      pointer-events: auto;
      background: color-mix(in srgb, var(--panel) 80%, transparent);
      backdrop-filter: blur(12px);
      padding: 1rem;
      border-radius: 12px;
      border: 1px solid color-mix(in srgb, var(--line) 50%, transparent);
      box-shadow: 0 4px 16px rgba(0,0,0,0.1);
      animation: speak-stage-in 0.4s cubic-bezier(0.22, 1, 0.36, 1) both;
    }

    &__caption {
      margin: 0;
      font-size: 0.9rem;
      color: var(--brand);
      font-weight: 500;
    }

    &__hint {
      margin: 0;
      font-size: 0.8rem;
      color: var(--ink-muted);
    }

    &__stop {
      margin-top: 0.25rem;
    }
  }

  @keyframes hologram-drop {
    from { opacity: 0; transform: translate(-50%, -20px); }
    to { opacity: 1; transform: translate(-50%, 0); }
  }"""

content = re.sub(r'  \.speak-stage \{[\s\S]*?animation: speak-stage-in[\s\S]*?\}\n\n', new_speak_stage + '\n\n', content)

with open("apps/web/src/app/features/chat/chat-panel.component.scss", "w", encoding="utf-8") as f:
    f.write(content)

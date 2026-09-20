with open("apps/web/src/app/features/home/home.page.scss", "r", encoding="utf-8") as f:
    content = f.read()

import re

new_jarvis_intro = """.jarvis-intro {
  --speak-neon: var(--accent-ice, #a8d8ff);
  --speak-level: 0;
  position: fixed;
  bottom: 2rem;
  right: 2rem;
  z-index: 1000;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  pointer-events: none;
  animation: intro-stage-in 0.48s cubic-bezier(0.22, 1, 0.36, 1) both;

  &__hud {
    position: absolute;
    width: 14rem;
    height: 14rem;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    border-radius: 50%;
    pointer-events: none;
    background: repeating-conic-gradient(from 0deg, color-mix(in srgb, var(--speak-neon) 70%, transparent) 0 1.2deg, transparent 1.2deg 6deg);
    mask: radial-gradient(circle, transparent 46%, #000 47.2%, #000 48.2%, transparent 49.4%, transparent 58%, #000 59%, #000 59.6%, transparent 60.6%, transparent 72%, #000 73%, transparent 74.2%);
    -webkit-mask: radial-gradient(circle, transparent 46%, #000 47.2%, #000 48.2%, transparent 49.4%, transparent 58%, #000 59%, #000 59.6%, transparent 60.6%, transparent 72%, #000 73%, transparent 74.2%);
    opacity: 0.55;
    animation: intro-hud-spin 48s linear infinite;
  }

  &__glow {
    position: absolute;
    width: 16rem;
    height: 16rem;
    top: 50%;
    left: 50%;
    transform-origin: center;
    border-radius: 50%;
    background: radial-gradient(ellipse 70% 62% at 48% 52%, color-mix(in srgb, var(--speak-neon) 30%, transparent), transparent 68%);
    filter: blur(24px);
    pointer-events: none;
    opacity: calc(0.28 + var(--speak-level) * 0.4);
    transform: translate(-50%, -50%) scale(calc(1 + var(--speak-level) * 0.1)) rotate(8deg);
    transition: opacity 260ms ease-out, transform 260ms ease-out;
  }

  &__core {
    position: relative;
    z-index: 1;
    transform: scale(0.5); /* Scale down the orb */
    margin-bottom: -1rem; /* Pull subtitle closer */
  }

  &__orb {
    position: relative;
    z-index: 1;
  }

  &__subtitle {
    position: relative;
    z-index: 2;
    pointer-events: auto;
    width: 22rem;
    text-align: center;
    background: color-mix(in srgb, var(--panel) 80%, transparent);
    backdrop-filter: blur(12px);
    border: 1px solid color-mix(in srgb, var(--line) 50%, transparent);
    border-radius: 16px;
    padding: 1rem 1.5rem;
    box-shadow: 0 4px 16px rgba(0,0,0,0.2);
    
    p {
      color: var(--brand);
      font-size: 0.95rem;
      line-height: 1.5;
      margin: 0;
    }
  }

  &__footer {
    position: absolute;
    top: -1rem;
    right: -1rem;
    z-index: 3;
    pointer-events: auto;
  }

  &__skip {
    background: color-mix(in srgb, var(--panel) 80%, transparent);
    backdrop-filter: blur(8px);
    color: var(--ink-muted);
    border: 1px solid color-mix(in srgb, var(--line) 50%, transparent);
    padding: 0.4rem 0.8rem;
    border-radius: 999px;
    cursor: pointer;
    font-size: 0.75rem;
    transition: all 0.2s;
    box-shadow: 0 2px 8px rgba(0,0,0,0.1);
    
    &:hover {
      background: color-mix(in srgb, var(--speak-neon) 15%, var(--panel));
      color: var(--ink);
    }
  }
}"""

content = re.sub(r'\.jarvis-intro \{.*&__skip \{.*?\}\n\}', new_jarvis_intro, content, flags=re.DOTALL)

with open("apps/web/src/app/features/home/home.page.scss", "w", encoding="utf-8") as f:
    f.write(content)

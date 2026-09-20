with open("apps/web/src/app/features/chat/chat-panel.component.scss", "r", encoding="utf-8") as f:
    content = f.read()

import re

# Remove the __subtitle block
content = re.sub(r'  &__subtitle \{.*?\n    \}\n  \}\n', '', content, flags=re.DOTALL)

# Replace .speak-stage styles to float bottom right instead of full screen
new_speak_stage = """.speak-stage {
  --speak-neon: var(--accent-ice, #a8d8ff);
  --speak-level: 0;
  position: fixed;
  bottom: 2rem;
  right: 2rem;
  z-index: 70;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  pointer-events: none;
  animation: speak-stage-in 0.48s cubic-bezier(0.22, 1, 0.36, 1) both;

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
    animation: speak-hud-spin 48s linear infinite;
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
    margin-bottom: -1.5rem; /* Pull footer closer */
    animation: speak-orb-slide 0.62s cubic-bezier(0.22, 1, 0.36, 1) both;
  }

  &__orb {
    position: relative;
    z-index: 1;
  }"""

# Replace everything from .speak-stage { to &__footer {
content = re.sub(r'\.speak-stage \{[\s\S]*?&__footer \{', new_speak_stage + '\n\n  &__footer {\n', content)

# Change footer styles
new_footer = """  &__footer {
    position: relative;
    z-index: 2;
    pointer-events: auto;
    text-align: center;
    background: color-mix(in srgb, var(--panel) 70%, transparent);
    backdrop-filter: blur(12px);
    border-radius: 16px;
    padding: 0.75rem 1rem;
    border: 1px solid color-mix(in srgb, var(--line) 50%, transparent);
    box-shadow: 0 4px 16px rgba(0,0,0,0.2);
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.5rem;"""
content = re.sub(r'&__footer \{[\s\S]*?align-items: center;\n    gap: 0.75rem;\n    transform: translateX\(-50%\);\n    animation: speak-stage-in 0.5s cubic-bezier\(0.22, 1, 0.36, 1\) 0.12s both;', new_footer, content)

with open("apps/web/src/app/features/chat/chat-panel.component.scss", "w", encoding="utf-8") as f:
    f.write(content)

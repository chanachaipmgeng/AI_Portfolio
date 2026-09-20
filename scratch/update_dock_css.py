with open("apps/web/src/app/shared/ask-dock.component.scss", "r", encoding="utf-8") as f:
    content = f.read()

import re

# Update width to be wider on desktop, and full screen on mobile
new_dock_css = """.ask-dock {
  position: fixed;
  top: 4.25rem;
  right: 0;
  bottom: 0;
  z-index: 100;
  display: flex;
  flex-direction: column;
  width: min(34rem, 100vw);
  box-sizing: border-box;
  padding: 0.85rem 1rem calc(0.65rem + env(safe-area-inset-bottom, 0px));
  background: var(--surface);
  border-left: 1px solid color-mix(in srgb, var(--brand) 14%, transparent);
  box-shadow: -18px 0 42px color-mix(in srgb, var(--brand) 14%, transparent);
  animation: dock-in 220ms ease-out both;

  @media (max-width: 719px) {
    top: 0;
    width: 100vw;
    border-left: none;
    padding-top: max(0.85rem, env(safe-area-inset-top, 0px));
  }
}"""

content = re.sub(r'\.ask-dock \{[\s\S]*?\}\n\}', new_dock_css, content)

with open("apps/web/src/app/shared/ask-dock.component.scss", "w", encoding="utf-8") as f:
    f.write(content)

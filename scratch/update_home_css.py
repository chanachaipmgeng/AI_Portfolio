with open("apps/web/src/app/features/home/home.page.scss", "r", encoding="utf-8") as f:
    content = f.read()

intro_css = """
.jarvis-intro {
  --speak-neon: var(--accent-ice, #a8d8ff);
  --speak-level: 0;
  position: fixed;
  inset: 0;
  z-index: 1000;
  display: grid;
  place-items: center;
  background:
    radial-gradient(
      ellipse 70% 62% at 50% 48%,
      color-mix(in srgb, var(--speak-neon) 28%, transparent),
      transparent 72%
    ),
    color-mix(in srgb, #020b2e 86%, transparent);
  backdrop-filter: blur(22px) saturate(1.25);
  -webkit-backdrop-filter: blur(22px) saturate(1.25);
  animation: intro-stage-in 0.48s cubic-bezier(0.22, 1, 0.36, 1) both;

  &__hud {
    position: absolute;
    inset: 0;
    pointer-events: none;
    background:
      repeating-conic-gradient(
        from 0deg,
        color-mix(in srgb, var(--speak-neon) 70%, transparent) 0 1.2deg,
        transparent 1.2deg 6deg
      );
    mask: radial-gradient(circle, transparent 46%, #000 47.2%, #000 48.2%, transparent 49.4%, transparent 58%, #000 59%, #000 59.6%, transparent 60.6%, transparent 72%, #000 73%, transparent 74.2%);
    -webkit-mask: radial-gradient(circle, transparent 46%, #000 47.2%, #000 48.2%, transparent 49.4%, transparent 58%, #000 59%, #000 59.6%, transparent 60.6%, transparent 72%, #000 73%, transparent 74.2%);
    opacity: 0.55;
    animation: intro-hud-spin 48s linear infinite;
  }

  &__glow {
    position: absolute;
    width: min(96vmin, 40rem);
    height: min(80vmin, 34rem);
    border-radius: 58% 42% 54% 46%;
    background: radial-gradient(
      ellipse 70% 62% at 48% 52%,
      color-mix(in srgb, var(--speak-neon) 22%, transparent),
      transparent 68%
    );
    filter: blur(42px);
    pointer-events: none;
    opacity: calc(0.28 + var(--speak-level) * 0.4);
    transform: scale(calc(1 + var(--speak-level) * 0.1)) rotate(8deg);
    transition: opacity 260ms ease-out, transform 260ms ease-out;
  }

  &__core {
    position: relative;
    z-index: 1;
    display: grid;
    place-items: center;
  }

  &__orb {
    position: relative;
    z-index: 1;
  }

  &__subtitle {
    position: absolute;
    top: calc(100% + 2rem);
    width: min(90vw, 42rem);
    text-align: center;
    background: color-mix(in srgb, var(--panel) 40%, transparent);
    backdrop-filter: blur(16px);
    border: 1px solid color-mix(in srgb, var(--speak-neon) 25%, transparent);
    border-radius: 16px;
    padding: 1.5rem 2rem;
    box-shadow: 0 8px 32px color-mix(in srgb, var(--speak-neon) 12%, transparent);
    
    p {
      color: var(--brand);
      font-size: 1.25rem;
      line-height: 1.6;
      text-shadow: 0 1px 4px rgba(0,0,0,0.4);
      margin: 0;
    }
  }

  &__footer {
    position: absolute;
    bottom: 2rem;
    z-index: 2;
  }

  &__skip {
    background: transparent;
    color: color-mix(in srgb, var(--speak-neon) 60%, white);
    border: 1px solid color-mix(in srgb, var(--speak-neon) 40%, transparent);
    padding: 0.5rem 1rem;
    border-radius: 999px;
    cursor: pointer;
    font-size: 0.9rem;
    transition: all 0.2s;
    &:hover {
      background: color-mix(in srgb, var(--speak-neon) 15%, transparent);
    }
  }
}

@keyframes intro-stage-in {
  from { opacity: 0; }
  to { opacity: 1; }
}

@keyframes intro-hud-spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}
"""

with open("apps/web/src/app/features/home/home.page.scss", "w", encoding="utf-8") as f:
    f.write(content + "\n" + intro_css)

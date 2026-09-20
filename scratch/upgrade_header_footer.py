with open("apps/web/src/app/app.component.scss", "r", encoding="utf-8") as f:
    content = f.read()

import re

# Update .site-header
new_header = """.site-header {
  position: sticky;
  top: 0;
  z-index: 40;
  background: transparent;
  border-bottom: 1px solid color-mix(in srgb, var(--accent-ice, var(--accent)) 25%, transparent);
  box-shadow: 0 4px 24px color-mix(in srgb, var(--accent-ice, var(--accent)) 8%, transparent);

  &::before {
    content: '';
    position: absolute;
    inset: 0;
    z-index: 0;
    pointer-events: none;
    background: color-mix(in srgb, var(--surface) 65%, transparent);
    backdrop-filter: blur(16px) saturate(1.6);
    -webkit-backdrop-filter: blur(16px) saturate(1.6);
  }

  &::after {
    content: '';
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 1px;
    background: linear-gradient(90deg, transparent, color-mix(in srgb, var(--accent-ice, var(--accent)) 50%, transparent), transparent);
  }"""
content = re.sub(r'\.site-header \{[\s\S]*?&::before \{[\s\S]*?\}\n', new_header, content)

# Update .brand__mark
new_brand_mark = """.brand__mark {
  position: relative;
  width: 0.95rem;
  height: 0.95rem;
  background: transparent;
  border: 1px solid var(--accent);
  border-radius: 2px;
  transform: rotate(45deg);
  animation: brand-pulse 4s ease-in-out infinite;
  box-shadow: 0 0 12px color-mix(in srgb, var(--accent) 40%, transparent), inset 0 0 8px color-mix(in srgb, var(--accent) 30%, transparent);

  &::after {
    content: '';
    position: absolute;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    width: 0.35rem;
    height: 0.35rem;
    background: var(--accent);
    box-shadow: 0 0 8px var(--accent);
  }
}

.brand__name {
  font-family: theme('fontFamily.display');
  font-weight: 700;
  font-size: 1.25rem;
  letter-spacing: -0.01em;
  text-transform: uppercase;
  color: var(--brand);
  text-shadow: 0 0 16px color-mix(in srgb, var(--brand) 30%, transparent);
}"""
content = re.sub(r'\.brand__mark \{[\s\S]*?\}\n\n\.brand__name \{[\s\S]*?\}\n', new_brand_mark + '\n', content)

# Update .nav a
new_nav_a = """    a {
      text-decoration: none;
      font-size: 0.85rem;
      font-weight: 600;
      color: var(--ink-muted);
      position: relative;
      padding: 0.25rem 0.5rem;
      white-space: nowrap;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      transition: color 240ms ease, text-shadow 240ms ease;

      &::after, &::before {
        content: '';
        position: absolute;
        bottom: 0;
        height: 1px;
        background: var(--accent);
        transition: transform 320ms cubic-bezier(0.22, 1, 0.36, 1), opacity 320ms;
        opacity: 0.2;
      }
      
      &::after {
        left: 0;
        width: 100%;
        transform: scaleX(0);
        transform-origin: right;
      }

      &::before {
        left: 0;
        width: 4px;
        height: 4px;
        bottom: -1px;
        background: transparent;
        border: 1px solid var(--accent);
        border-right: none;
        border-top: none;
        opacity: 0;
        transform: translate(-4px, 4px);
      }

      &:hover,
      &.is-active,
      &:focus-visible {
        color: var(--brand);
        text-shadow: 0 0 12px color-mix(in srgb, var(--brand) 40%, transparent);

        &::after {
          transform: scaleX(1);
          transform-origin: left;
          opacity: 1;
          box-shadow: 0 0 8px var(--accent);
        }
        
        &::before {
          opacity: 1;
          transform: translate(-4px, 0);
        }
      }
    }"""
content = re.sub(r'    a \{[\s\S]*?&\:hover,[\s\S]*?&\.is-active,[\s\S]*?&\:focus-visible \{[\s\S]*?\}\n    \}\n', new_nav_a + '\n', content)

# Update .site-footer
new_footer = """.site-footer {
  position: relative;
  max-width: var(--page-max);
  margin: 4rem auto 0;
  padding: 3.5rem 1.25rem 4rem;
  color: var(--ink-muted);
  font-size: 0.85rem;
  border-top: 1px solid color-mix(in srgb, var(--accent-ice, var(--brand)) 15%, transparent);
  background: radial-gradient(ellipse at top, color-mix(in srgb, var(--accent-ice, var(--brand)) 4%, transparent) 0%, transparent 70%);

  &::before {
    content: '';
    position: absolute;
    top: 0;
    left: 50%;
    transform: translateX(-50%);
    width: 60%;
    height: 1px;
    background: linear-gradient(90deg, transparent, color-mix(in srgb, var(--accent-ice, var(--brand)) 50%, transparent), transparent);
  }

  &::after {
    content: '[ SYSTEM.ONLINE ]';
    position: absolute;
    top: -0.65rem;
    left: 50%;
    transform: translateX(-50%);
    background: var(--panel);
    padding: 0 1rem;
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace;
    font-size: 0.7rem;
    letter-spacing: 0.1em;
    color: var(--accent);
    opacity: 0.8;
  }
}

.site-footer__grid {
  position: relative;
  z-index: 1;
  max-width: var(--page-max);
  margin: 0 auto;
  padding: 0 var(--page-gutter);
  display: flex;
  flex-wrap: wrap;
  gap: 2rem;
  justify-content: space-between;
  align-items: flex-start;

  p {
    margin: 0;
    max-width: 32rem;
    line-height: 1.65;
    font-size: 0.9rem;
  }
}

.site-footer__links {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1rem 2rem;

  a {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    text-decoration: none;
    font-weight: 500;
    font-size: 0.85rem;
    color: var(--ink);
    transition: color 0.2s, text-shadow 0.2s;

    svg {
      opacity: 0.5;
      transition: opacity 0.2s, transform 0.2s;
    }

    &:hover {
      color: var(--accent);
      text-shadow: 0 0 12px color-mix(in srgb, var(--accent) 40%, transparent);

      svg {
        opacity: 1;
        transform: translate(2px, -2px);
      }
    }
  }
}"""
content = re.sub(r'\.site-footer \{[\s\S]*?\.site-footer__links \{[\s\S]*?&:hover \{[\s\S]*?\}\n    \}\n  \}\n', new_footer + '\n', content)

with open("apps/web/src/app/app.component.scss", "w", encoding="utf-8") as f:
    f.write(content)

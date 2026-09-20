with open("apps/web/src/app/features/chat/aura-orb.component.ts", "r", encoding="utf-8") as f:
    content = f.read()

content = content.replace("readonly compact = input(false);", "readonly compact = input(false);\n  readonly inline = input(false);")
content = content.replace("'[class.compact]': 'compact()',", "'[class.compact]': 'compact()',\n    '[class.inline]': 'inline()',")

css_addition = """    :host.compact { height: 3.75rem; }
    :host.inline { height: 1.65rem; width: 1.65rem; }
    :host.stage {"""
content = content.replace("    :host.compact { height: 3.75rem; }\n    :host.stage {", css_addition)

css_addition2 = """    :host.compact canvas { width: 3.75rem; }
    :host.inline canvas { width: 1.65rem; height: 1.65rem; filter: drop-shadow(0 0 4px rgba(80, 210, 255, 0.4)); }
    :host.stage canvas {"""
content = content.replace("    :host.compact canvas { width: 3.75rem; }\n    :host.stage canvas {", css_addition2)

with open("apps/web/src/app/features/chat/aura-orb.component.ts", "w", encoding="utf-8") as f:
    f.write(content)

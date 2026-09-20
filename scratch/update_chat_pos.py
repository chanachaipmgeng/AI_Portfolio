with open("apps/web/src/app/features/chat/chat-panel.component.scss", "r", encoding="utf-8") as f:
    content = f.read()

content = content.replace("  position: fixed;\n  bottom: 2rem;\n  right: 2rem;", "  position: absolute;\n  bottom: 2rem;\n  right: 2rem;")

with open("apps/web/src/app/features/chat/chat-panel.component.scss", "w", encoding="utf-8") as f:
    f.write(content)

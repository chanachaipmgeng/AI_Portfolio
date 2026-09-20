with open("apps/web/src/app/shared/ask-dock.component.ts", "r", encoding="utf-8") as f:
    content = f.read()

content = content.replace(", LucideMaximize2", "")

with open("apps/web/src/app/shared/ask-dock.component.ts", "w", encoding="utf-8") as f:
    f.write(content)

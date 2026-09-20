with open("apps/web/src/app/features/chat/chat-panel.component.ts", "r", encoding="utf-8") as f:
    content = f.read()

content = content.replace("implements OnInit, OnDestroy", "implements OnDestroy")
content = content.replace("  OnInit,\n", "")

with open("apps/web/src/app/features/chat/chat-panel.component.ts", "w", encoding="utf-8") as f:
    f.write(content)

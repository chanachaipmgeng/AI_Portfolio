with open("apps/web/src/app/features/chat/chat-panel.component.ts", "r", encoding="utf-8") as f:
    content = f.read()

content = content.replace("async ask(): Promise<void> {", "async ask(): Promise<void> {\n    this.sfx.playTick();")
content = content.replace("toggleVoice(): void {\n    if (this.streaming()", "toggleVoice(): void {\n    this.sfx.playTick();\n    if (this.streaming()")

with open("apps/web/src/app/features/chat/chat-panel.component.ts", "w", encoding="utf-8") as f:
    f.write(content)

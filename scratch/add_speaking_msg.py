with open("apps/web/src/app/features/chat/chat-panel.component.ts", "r", encoding="utf-8") as f:
    content = f.read()

new_computed = """  readonly speakingId = signal<string | null>(null);
  readonly speakingMessage = computed(() => {
    const id = this.speakingId();
    if (!id) return null;
    return this.messages().find((m) => m.id === id) ?? null;
  });"""

content = content.replace("  readonly speakingId = signal<string | null>(null);", new_computed)

with open("apps/web/src/app/features/chat/chat-panel.component.ts", "w", encoding="utf-8") as f:
    f.write(content)

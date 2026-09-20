with open("apps/web/src/app/features/chat/chat-panel.component.html", "r", encoding="utf-8") as f:
    content = f.read()

new_core = """    <div class="speak-stage__core">
      <app-aura-orb
        class="speak-stage__orb"
        state="speaking"
        [level]="auraLevel()"
        [stage]="true"
      />
      @if (speakingMessage(); as msg) {
        <div class="speak-stage__subtitle">
          <div class="prose" [innerHTML]="msg.text | markdown"></div>
        </div>
      }
    </div>"""

content = content.replace("""    <div class="speak-stage__core">
      <app-aura-orb
        class="speak-stage__orb"
        state="speaking"
        [level]="auraLevel()"
        [stage]="true"
      />
    </div>""", new_core)

with open("apps/web/src/app/features/chat/chat-panel.component.html", "w", encoding="utf-8") as f:
    f.write(content)

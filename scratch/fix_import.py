with open("apps/web/src/app/features/chat/chat-panel.component.ts", "r", encoding="utf-8") as f:
    lines = f.readlines()

# Clean up empty lines that might have been left by regex
lines = [l for l in lines if l.strip() != "import { AudioSfxService } from '../../core/audio-sfx.service';"]
lines.insert(0, "import { AudioSfxService } from '../../core/audio-sfx.service';\n")
with open("apps/web/src/app/features/chat/chat-panel.component.ts", "w", encoding="utf-8") as f:
    f.writelines(lines)

with open("AGENTS.md", "r", encoding="utf-8") as f:
    content = f.read()

import re

# Update Public IA CTA
content = content.replace("hero desktop **60/40** with two primary CTAs (`/work`, `/chat`);", "hero desktop **60/40** with two primary CTAs (`/work`, Ask AI Dock);")

# Update Shell / Ask dock text
content = content.replace("shares the thread with `/chat` via `core/chat-session.service.ts`; hidden on `/chat`, `/graph`, and `/admin/**`.", "shares the thread globally via `core/chat-session.service.ts`; Ask FAB is hidden on `/graph` and `/admin/**`.")

with open("AGENTS.md", "w", encoding="utf-8") as f:
    f.write(content)

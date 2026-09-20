with open("apps/web/src/app/shared/ask-dock.component.ts", "r", encoding="utf-8") as f:
    content = f.read()

import re
# Remove the routerLink import if needed, but it's used by others? Wait, ask-dock might not use RouterLink anymore if we remove it.
# Let's just remove the anchor tag.
content = re.sub(r'        <a class="ask-dock__tool" routerLink="/chat"[\s\S]*?</a>\n', '', content)
content = content.replace("imports: [RouterLink, TranslatePipe", "imports: [TranslatePipe")

with open("apps/web/src/app/shared/ask-dock.component.ts", "w", encoding="utf-8") as f:
    f.write(content)

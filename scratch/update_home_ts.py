with open("apps/web/src/app/features/home/home.page.ts", "r", encoding="utf-8") as f:
    content = f.read()

import re

# Add import
content = re.sub(r'import \{ Router, RouterLink \} from \'@angular/router\';', 'import { Router, RouterLink } from \'@angular/router\';\nimport { ChatSessionService } from \'../../core/chat-session.service\';', content)

# Add injected service inside the class
content = re.sub(r'  private readonly router = inject\(Router\);\n', '  private readonly router = inject(Router);\n  private readonly chatSession = inject(ChatSessionService);\n', content)

# Change askFromHero
new_ask = """  askFromHero(event: Event): void {
    event.preventDefault();
    const q = this.heroQuestion().trim() || this.heroPlaceholder();
    this.chatSession.openDock();
    this.chatSession.question.set(q);
    void this.chatSession.ask();
  }"""
content = re.sub(r'  askFromHero\(event: Event\): void \{[\s\S]*?\}\n', new_ask + '\n', content)

with open("apps/web/src/app/features/home/home.page.ts", "w", encoding="utf-8") as f:
    f.write(content)

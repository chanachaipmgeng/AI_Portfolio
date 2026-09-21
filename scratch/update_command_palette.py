with open("apps/web/src/app/shared/command-palette.component.ts", "r", encoding="utf-8") as f:
    content = f.read()

import re
content = re.sub(r'import \{ Router \} from \'@angular/router\';', 'import { Router } from \'@angular/router\';\nimport { ChatSessionService } from \'../core/chat-session.service\';', content)

content = re.sub(r'  private readonly router = inject\(Router\);\n', '  private readonly router = inject(Router);\n  private readonly chatSession = inject(ChatSessionService);\n', content)

new_go = """  private go(path: string, fragment?: string, q?: string): void {
    this.close();
    if (path === '/chat' || q) {
      this.chatSession.openDock();
      if (q) {
        this.chatSession.question.set(q);
        void this.chatSession.ask();
      }
      return;
    }
    const url = fragment ? `${path}#${fragment}` : path;
    void this.router.navigateByUrl(url);
  }"""
content = re.sub(r'  private go\(path: string, fragment\?: string, q\?: string\): void \{[\s\S]*?\}\n', new_go + '\n', content)

with open("apps/web/src/app/shared/command-palette.component.ts", "w", encoding="utf-8") as f:
    f.write(content)

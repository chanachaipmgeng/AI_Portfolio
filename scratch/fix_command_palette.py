with open("apps/web/src/app/shared/command-palette.component.ts", "r", encoding="utf-8") as f:
    content = f.read()

import re
# We just need to fix the duplicate lines at the end.
# Look for the duplicated part and remove it.
# The duplicated part is:
#     }
#       const url = fragment ? `${path}#${fragment}` : path;
#       void this.router.navigateByUrl(url);
#     }

content = re.sub(r'  private go\(path: string, fragment\?: string, q\?: string\): void \{[\s\S]*?\}\n      const url = fragment \? `\$\{path\}#\$\{fragment\}` : path;\n      void this.router.navigateByUrl\(url\);\n    \}\n', """  private go(path: string, fragment?: string, q?: string): void {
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
  }\n""", content)

with open("apps/web/src/app/shared/command-palette.component.ts", "w", encoding="utf-8") as f:
    f.write(content)

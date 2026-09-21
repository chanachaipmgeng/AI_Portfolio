with open("apps/web/src/app/shared/command-palette.component.ts", "r", encoding="utf-8") as f:
    content = f.read()

bad_str = """  private go(path: string, fragment?: string, q?: string): void {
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
  }
    const url = fragment ? `${path}#${fragment}` : path;
    void this.router.navigateByUrl(url);
  }"""

good_str = """  private go(path: string, fragment?: string, q?: string): void {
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

content = content.replace(bad_str, good_str)

with open("apps/web/src/app/shared/command-palette.component.ts", "w", encoding="utf-8") as f:
    f.write(content)

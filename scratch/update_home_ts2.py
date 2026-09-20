with open("apps/web/src/app/features/home/home.page.ts", "r", encoding="utf-8") as f:
    content = f.read()

content = content.replace("  readonly showIntro = signal(false);", "  readonly showIntro = signal(false);\n  readonly isShrinking = signal(false);")

old_skip = """  skipIntro(): void {
    this.showIntro.set(false);
    if (typeof window !== 'undefined') {
      localStorage.setItem('ai-portfolio-intro-seen', '1');
      if (this.introUtterance) window.speechSynthesis.cancel();
      cancelAnimationFrame(this.introFrame);
    }
  }"""

new_skip = """  skipIntro(): void {
    this.isShrinking.set(true);
    setTimeout(() => {
      this.showIntro.set(false);
      this.isShrinking.set(false);
    }, 800); // Wait for animation
    
    if (typeof window !== 'undefined') {
      localStorage.setItem('ai-portfolio-intro-seen', '1');
      if (this.introUtterance) window.speechSynthesis.cancel();
      cancelAnimationFrame(this.introFrame);
    }
  }"""

content = content.replace(old_skip, new_skip)

with open("apps/web/src/app/features/home/home.page.ts", "w", encoding="utf-8") as f:
    f.write(content)

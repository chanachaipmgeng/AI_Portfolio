with open("apps/web/src/app/features/home/home.page.ts", "r", encoding="utf-8") as f:
    content = f.read()

import re

# Add isShrinking signal
content = content.replace("  readonly showIntro = signal(false);", "  readonly showIntro = signal(false);\n  readonly isShrinking = signal(false);")

# Update skipIntro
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

content = re.sub(r'  skipIntro\(\): void \{[\s\S]*?\}\n', new_skip + '\n', content)

with open("apps/web/src/app/features/home/home.page.ts", "w", encoding="utf-8") as f:
    f.write(content)

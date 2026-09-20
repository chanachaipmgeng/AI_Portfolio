with open("apps/web/src/app/features/home/home.page.html", "r", encoding="utf-8") as f:
    content = f.read()

intro_html = """@if (showIntro()) {
  <div class="jarvis-intro" role="dialog" aria-modal="true" [style.--speak-level]="introLevel()">
    <div class="jarvis-intro__glow" aria-hidden="true"></div>
    <div class="jarvis-intro__hud" aria-hidden="true"></div>
    <div class="jarvis-intro__core">
      <app-aura-orb class="jarvis-intro__orb" state="speaking" [level]="introLevel()" [stage]="true" />
      <div class="jarvis-intro__subtitle">
        <p>{{ introText() }}</p>
      </div>
    </div>
    <div class="jarvis-intro__footer">
      <button type="button" class="jarvis-intro__skip" (click)="skipIntro()">
        Skip Intro
      </button>
    </div>
  </div>
}

"""

content = content.replace('<section class="hero', intro_html + '<section class="hero')

with open("apps/web/src/app/features/home/home.page.html", "w", encoding="utf-8") as f:
    f.write(content)

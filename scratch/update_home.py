with open("apps/web/src/app/features/home/home.page.ts", "r", encoding="utf-8") as f:
    content = f.read()

import re

# Inject properties
properties = """  readonly showIntro = signal(false);
  readonly introLevel = signal(0);
  readonly introText = signal('');
  private introUtterance: SpeechSynthesisUtterance | null = null;
  private introFrame = 0;
"""

content = content.replace("  readonly projectTotal = signal(0);", "  readonly projectTotal = signal(0);\n" + properties)

# Add skipIntro() and checkIntro() to class
methods = """  ngAfterViewInit(): void {
    if (typeof window !== 'undefined' && !localStorage.getItem('ai-portfolio-intro-seen')) {
      this.showIntro.set(true);
      // Let the page render, then start
      setTimeout(() => this.startIntro(), 800);
    }
  }

  private startIntro(): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      this.skipIntro();
      return;
    }
    const msg = this.locale.locale() === 'th' 
      ? 'สวัสดีครับ ผมคือ JARVIS ยินดีต้อนรับสู่ AI Portfolio ของ ชนะชัย คุณสามารถดูผลงาน หรือสอบถามข้อมูลเพิ่มเติมผ่านระบบแชทได้เลยครับ'
      : 'Hello, I am JARVIS. Welcome to Chanachai\\'s AI Portfolio. Feel free to explore the work or ask me anything in the chat.';
    
    this.introText.set(msg);
    this.introUtterance = new SpeechSynthesisUtterance(msg);
    this.introUtterance.lang = this.locale.speechLang();
    this.introUtterance.rate = 1.05;
    
    const animate = () => {
      this.introLevel.set(Math.random() * 0.8 + 0.2);
      this.introFrame = requestAnimationFrame(animate);
    };
    
    this.introUtterance.onstart = () => animate();
    this.introUtterance.onend = () => this.skipIntro();
    this.introUtterance.onerror = () => this.skipIntro();
    
    window.speechSynthesis.speak(this.introUtterance);
  }

  skipIntro(): void {
    this.showIntro.set(false);
    if (typeof window !== 'undefined') {
      localStorage.setItem('ai-portfolio-intro-seen', '1');
      if (this.introUtterance) window.speechSynthesis.cancel();
      cancelAnimationFrame(this.introFrame);
    }
  }
"""

content = content.replace("  ngOnDestroy(): void {", methods + "\n  ngOnDestroy(): void {")

# Add AuraOrbComponent to imports
content = content.replace("import { NgOptimizedImage } from '@angular/common';", "import { NgOptimizedImage } from '@angular/common';\nimport { AuraOrbComponent } from '../../shared/aura-orb.component';")
content = content.replace("...HOME_ICONS,", "...HOME_ICONS,\n    AuraOrbComponent,")

# Wait, HomePage implements OnInit, OnDestroy. Add AfterViewInit.
content = content.replace("implements OnInit, OnDestroy", "implements OnInit, AfterViewInit, OnDestroy")
content = content.replace("import { Component, OnDestroy, OnInit", "import { Component, OnDestroy, OnInit, AfterViewInit")
content = content.replace("import { Component, OnInit, OnDestroy", "import { Component, OnInit, AfterViewInit, OnDestroy")

with open("apps/web/src/app/features/home/home.page.ts", "w", encoding="utf-8") as f:
    f.write(content)

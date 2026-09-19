import { Component, ElementRef, OnDestroy, OnInit, inject, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideDownload, LucideMaximize2, LucideSparkles, LucideX } from '@lucide/angular';

import { ChatSessionService } from '../core/chat-session.service';
import { LocaleService } from '../core/locale.service';
import { TranslatePipe } from '../core/translate.pipe';
import { ChatPanelComponent } from '../features/chat/chat-panel.component';
import { focusableWithin } from './focus-trap';

/**
 * Non-modal side drawer that hosts the shared chat thread on any public page
 * (desktop only — ≤719px uses the Chat tab). Escape closes; focus returns to the launcher.
 */
@Component({
  selector: 'app-ask-dock',
  standalone: true,
  imports: [RouterLink, TranslatePipe, ChatPanelComponent, LucideSparkles, LucideX, LucideMaximize2, LucideDownload],
  template: `
    <aside
      #root
      id="ask-dock"
      class="ask-dock"
      role="dialog"
      aria-modal="false"
      [attr.aria-label]="'dock.title' | translate:locale.locale()"
      (keydown)="onKey($event)"
    >
      <header class="ask-dock__head">
        <span class="ask-dock__mark" aria-hidden="true">
          <svg lucideSparkles [size]="15"></svg>
        </span>
        <div class="ask-dock__titles">
          <h2>{{ 'dock.title' | translate:locale.locale() }}</h2>
          @if (session.pageContext(); as context) {
            <p class="ask-dock__context">{{ 'dock.readingContext' | translate:locale.locale():{ title: context.title } }}</p>
          } @else {
            <p class="ask-dock__context">{{ 'dock.subtitle' | translate:locale.locale() }}</p>
          }
        </div>
        @if (session.messages().length) {
          <button type="button" class="ask-dock__tool" (click)="session.exportMarkdown()" [attr.aria-label]="'chat.exportMarkdown' | translate:locale.locale()" [title]="'chat.exportMarkdown' | translate:locale.locale()">
            <svg lucideDownload [size]="16" aria-hidden="true"></svg>
          </button>
        }
        <a class="ask-dock__tool" routerLink="/chat" [attr.aria-label]="'dock.openFull' | translate:locale.locale()" [title]="'dock.openFull' | translate:locale.locale()">
          <svg lucideMaximize2 [size]="16" aria-hidden="true"></svg>
        </a>
        <button type="button" class="ask-dock__tool" (click)="session.closeDock()" [attr.aria-label]="'dock.close' | translate:locale.locale()" [title]="'dock.close' | translate:locale.locale()">
          <svg lucideX [size]="18" aria-hidden="true"></svg>
        </button>
      </header>
      <app-chat-panel variant="dock" />
    </aside>
  `,
  styleUrl: './ask-dock.component.scss',
})
export class AskDockComponent implements OnInit, OnDestroy {
  readonly locale = inject(LocaleService);
  readonly session = inject(ChatSessionService);
  private readonly root = viewChild<ElementRef<HTMLElement>>('root');

  ngOnInit(): void {
    document.body.classList.add('has-ask-dock');
    queueMicrotask(() => {
      const el = this.root()?.nativeElement;
      if (!el) {
        return;
      }
      const box = el.querySelector<HTMLTextAreaElement>('textarea');
      (box ?? focusableWithin(el)[0])?.focus();
    });
  }

  ngOnDestroy(): void {
    document.body.classList.remove('has-ask-dock');
  }

  onKey(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.session.closeDock();
    }
  }
}

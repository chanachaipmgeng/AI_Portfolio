import { Component, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { take } from 'rxjs';

import { ChatSessionService } from '../../core/chat-session.service';
import { LocaleService } from '../../core/locale.service';
import { TranslatePipe } from '../../core/translate.pipe';
import { CHAT_ICONS } from '../../shared/icons';
import { ChatPanelComponent } from './chat-panel.component';

export { sanitizeSuggestions } from '../../core/chat-session.service';

@Component({
  selector: 'app-chat-page',
  standalone: true,
  imports: [TranslatePipe, ChatPanelComponent, ...CHAT_ICONS],
  templateUrl: './chat.page.html',
  styleUrl: './chat.page.scss',
})
export class ChatPage {
  readonly locale = inject(LocaleService);
  readonly session = inject(ChatSessionService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  constructor() {
    // The full page owns the thread while it is visible.
    this.session.closeDock(false);
    this.route.queryParamMap.pipe(take(1)).subscribe((params) => {
      const q = params.get('q')?.trim();
      if (!q) {
        return;
      }
      this.session.question.set(q);
      void this.router.navigate([], {
        queryParams: { q: null },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
      void this.session.ask();
    });
  }

  exportMarkdown(): void {
    this.session.exportMarkdown();
  }
}

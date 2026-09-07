import { Component, HostListener, computed, inject, input, signal } from '@angular/core';

import { LocaleService } from '../core/locale.service';
import { TranslatePipe } from '../core/translate.pipe';
import { QuantifiedResult } from '../data/project.models';
import { CountUpDirective } from './count-up.directive';
import { RevealDirective } from './reveal.directive';

type EvidenceItem = {
  title: string;
  kind: string;
  url?: string | null;
  altText?: string | null;
  caption?: string | null;
};

@Component({
  selector: 'app-six-beat',
  standalone: true,
  imports: [TranslatePipe, RevealDirective, CountUpDirective],
  templateUrl: './six-beat.component.html',
  styleUrl: './six-beat.component.scss',
})
export class SixBeatComponent {
  readonly locale = inject(LocaleService);
  readonly title = input.required<string>();
  readonly problemContext = input.required<string>();
  readonly roleScope = input.required<string>();
  readonly quantifiedResults = input.required<QuantifiedResult[]>();
  readonly methodology = input.required<string>();
  readonly lessonsLearned = input.required<string>();
  readonly evidence = input<EvidenceItem[]>([]);

  readonly primaryResults = computed(() => this.quantifiedResults().slice(0, 3));
  readonly lightbox = signal<EvidenceItem | null>(null);

  openLightbox(item: EvidenceItem): void {
    if (item.kind !== 'image' && item.kind !== 'diagram') {
      return;
    }
    this.lightbox.set(item);
  }

  closeLightbox(): void {
    this.lightbox.set(null);
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.lightbox()) {
      this.closeLightbox();
    }
  }
}

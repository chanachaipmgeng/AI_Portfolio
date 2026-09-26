import {
  AfterViewInit,
  Component,
  ElementRef,
  OnDestroy,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import { LocaleService } from '../core/locale.service';
import { TranslatePipe } from '../core/translate.pipe';
import { QuantifiedResult } from '../data/project.models';
import { CountUpDirective } from './count-up.directive';
import { SIX_BEAT_ICONS } from './icons';
import { LightboxComponent } from './lightbox.component';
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
  imports: [TranslatePipe, RevealDirective, CountUpDirective, LightboxComponent, ...SIX_BEAT_ICONS],
  templateUrl: './six-beat.component.html',
  styleUrl: './six-beat.component.scss',
})
export class SixBeatComponent implements AfterViewInit, OnDestroy {
  readonly locale = inject(LocaleService);
  private readonly host = inject(ElementRef<HTMLElement>);
  /** Heading id of the beat currently in view (`beat-problem`, …). */
  readonly activeBeat = output<string>();
  readonly problemContext = input.required<string>();
  readonly roleScope = input.required<string>();
  readonly quantifiedResults = input.required<QuantifiedResult[]>();
  readonly methodology = input.required<string>();
  readonly lessonsLearned = input.required<string>();
  readonly evidence = input<EvidenceItem[]>([]);

  readonly lightbox = signal<EvidenceItem | null>(null);
  /** Mobile ≤719px: collapse beats; first beat stays open. */
  readonly compactBeats = signal(
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 719px)').matches : false,
  );
  private beatObserver: IntersectionObserver | null = null;
  private compactMq: MediaQueryList | null = null;
  private compactListener: ((event: MediaQueryListEvent) => void) | null = null;

  beatOpen(index: number): boolean {
    return !this.compactBeats() || index === 0;
  }

  /** Visible-order number so a hidden Results beat does not leave a gap. */
  beatNo(id: 'problem' | 'role' | 'results' | 'method' | 'evidence' | 'lessons'): number {
    const order = ['problem', 'role', 'results', 'method', 'evidence', 'lessons'] as const;
    const visible = order.filter((item) => item !== 'results' || this.quantifiedResults().length > 0);
    return visible.indexOf(id) + 1;
  }

  externalLink(item: EvidenceItem): boolean {
    return /^https?:\/\//i.test(item.url ?? '');
  }

  diagramFrame(item: EvidenceItem): boolean {
    if (item.kind === 'diagram') {
      return true;
    }
    return /\/architecture-[^/?#]+\.svg(?:[?#]|$)/i.test(item.url ?? '');
  }

  ngAfterViewInit(): void {
    if (typeof window !== 'undefined') {
      this.compactMq = window.matchMedia('(max-width: 719px)');
      this.compactListener = (event) => this.compactBeats.set(event.matches);
      this.compactMq.addEventListener('change', this.compactListener);
    }

    const root = this.host.nativeElement as HTMLElement;
    const beats = root.querySelectorAll('.beat');
    if (!beats.length || typeof IntersectionObserver === 'undefined') {
      return;
    }
    this.beatObserver = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        const id = visible?.target.getAttribute('aria-labelledby');
        if (id) {
          this.activeBeat.emit(id);
        }
      },
      { rootMargin: '-18% 0px -55% 0px', threshold: [0.15, 0.4, 0.7] },
    );
    beats.forEach((beat) => {
      if (beat instanceof HTMLElement) {
        this.beatObserver?.observe(beat);
      }
    });
  }

  ngOnDestroy(): void {
    this.beatObserver?.disconnect();
    this.beatObserver = null;
    if (this.compactMq && this.compactListener) {
      this.compactMq.removeEventListener('change', this.compactListener);
    }
  }

  openLightbox(item: EvidenceItem): void {
    if (item.kind !== 'image' && item.kind !== 'diagram') {
      return;
    }
    this.lightbox.set(item);
  }

  closeLightbox(): void {
    this.lightbox.set(null);
  }
}

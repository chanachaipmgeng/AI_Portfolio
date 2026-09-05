import { Component, computed, inject, input } from '@angular/core';

import { LocaleService } from '../core/locale.service';
import { TranslatePipe } from '../core/translate.pipe';
import { QuantifiedResult } from '../data/project.models';

@Component({
  selector: 'app-six-beat',
  standalone: true,
  imports: [TranslatePipe],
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
  readonly evidence = input<
    { title: string; kind: string; url?: string | null; altText?: string | null; caption?: string | null }[]
  >([]);

  readonly primaryResults = computed(() => this.quantifiedResults().slice(0, 3));
}

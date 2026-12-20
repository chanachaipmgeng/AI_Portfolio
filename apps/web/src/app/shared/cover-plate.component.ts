import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import {
  LucideBuilding2,
  LucideCalendar,
  LucideGitBranch,
  LucideLayoutDashboard,
  LucideRoute,
  LucideScanEye,
  LucideWaypoints,
} from '@lucide/angular';

export type CoverPlateIcon = 'vision' | 'graph' | 'booking' | 'field' | 'platform' | 'enterprise';

/** Map a CMS category to a plate glyph (keyword match, EN category names). */
export function coverPlateIcon(category: string | null | undefined): CoverPlateIcon {
  const key = (category || '').toLowerCase();
  if (key.includes('vision')) return 'vision';
  if (key.includes('knowledge') || key.includes('graph') || key.includes('ai')) return 'graph';
  if (key.includes('book') || key.includes('pay') || key.includes('commerce')) return 'booking';
  if (key.includes('field') || key.includes('operation')) return 'field';
  if (key.includes('platform eng') || key.includes('ci') || key.includes('devops')) return 'platform';
  return 'enterprise';
}

/**
 * Cover art for project cards without a product screenshot: dark ink plate,
 * HUD rings + category glyph, blueprint grid, kicker and client name.
 * Decorative only — the card body carries the accessible title.
 */
@Component({
  selector: 'app-cover-plate',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    LucideBuilding2,
    LucideCalendar,
    LucideGitBranch,
    LucideLayoutDashboard,
    LucideRoute,
    LucideScanEye,
    LucideWaypoints,
  ],
  host: {
    class: 'cover-plate',
    'aria-hidden': 'true',
    '[attr.data-icon]': 'icon()',
    '[class.cover-plate--compact]': 'compact()',
  },
  template: `
    <span class="cover-plate__grid"></span>
    <span class="cover-plate__glyph">
      <span class="cover-plate__ring cover-plate__ring--outer"></span>
      <span class="cover-plate__ring cover-plate__ring--inner"></span>
      @switch (icon()) {
        @case ('vision') { <svg lucideScanEye [size]="glyphSize()" [strokeWidth]="1.4"></svg> }
        @case ('graph') { <svg lucideWaypoints [size]="glyphSize()" [strokeWidth]="1.4"></svg> }
        @case ('booking') { <svg lucideCalendar [size]="glyphSize()" [strokeWidth]="1.4"></svg> }
        @case ('field') { <svg lucideRoute [size]="glyphSize()" [strokeWidth]="1.4"></svg> }
        @case ('platform') { <svg lucideGitBranch [size]="glyphSize()" [strokeWidth]="1.4"></svg> }
        @default { <svg lucideLayoutDashboard [size]="glyphSize()" [strokeWidth]="1.4"></svg> }
      }
    </span>
    <span class="cover-plate__text">
      @if (kicker()) {
        <span class="cover-plate__kicker">{{ kicker() }}</span>
      }
      @if (client()) {
        <span class="cover-plate__client">
          <svg lucideBuilding2 [size]="14"></svg>
          {{ client() }}
        </span>
      }
    </span>
  `,
  styleUrl: './cover-plate.component.scss',
})
export class CoverPlateComponent {
  readonly category = input<string | null | undefined>(null);
  readonly kicker = input<string | null | undefined>(null);
  readonly client = input<string | null | undefined>(null);
  readonly compact = input(false);

  readonly icon = computed(() => coverPlateIcon(this.category()));
  readonly glyphSize = computed(() => (this.compact() ? 40 : 52));
}

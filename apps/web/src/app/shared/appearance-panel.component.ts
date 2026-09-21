import {
  Component,
  ElementRef,
  HostListener,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import {
  LucideCheck,
  LucideContrast,
  LucideMonitor,
  LucideMoon,
  LucidePalette,
  LucideSun,
  LucideX,
} from '@lucide/angular';

import { ContrastService } from '../core/contrast.service';
import { LocaleService } from '../core/locale.service';
import { AppearanceStyle } from '../core/theme-palette';
import { ThemePreference, ThemeService } from '../core/theme.service';
import { TranslatePipe } from '../core/translate.pipe';
import { focusableWithin, trapTab } from './focus-trap';

@Component({
  selector: 'app-appearance-panel',
  standalone: true,
  imports: [
    TranslatePipe,
    LucideSun,
    LucideMoon,
    LucideMonitor,
    LucidePalette,
    LucideContrast,
    LucideX,
    LucideCheck,
  ],
  templateUrl: './appearance-panel.component.html',
  styleUrl: './appearance-panel.component.scss',
})
export class AppearancePanelComponent {
  readonly locale = inject(LocaleService);
  readonly theme = inject(ThemeService);
  readonly contrast = inject(ContrastService);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly panel = viewChild<ElementRef<HTMLElement>>('panel');

  readonly hexDraft = signal('');
  readonly styles: AppearanceStyle[] = ['modern', 'simple', 'luxe'];
  readonly prefs: ThemePreference[] = ['system', 'light', 'dark'];

  readonly preview = computed(() => {
    this.theme.style();
    this.theme.theme();
    this.theme.accent();
    return this.theme.previewPalette();
  });

  readonly effectiveAccent = computed(
    () => this.theme.accent() ?? this.theme.defaultAccentFor(this.theme.style(), this.theme.theme()),
  );

  constructor() {
    effect(() => {
      if (!this.theme.panelOpen()) {
        return;
      }
      this.hexDraft.set(this.effectiveAccent());
      queueMicrotask(() => {
        const el = this.panel()?.nativeElement;
        focusableWithin(el ?? this.host.nativeElement)[0]?.focus();
      });
    });
  }

  @HostListener('document:keydown', ['$event'])
  onDocKey(event: KeyboardEvent): void {
    if (!this.theme.panelOpen()) {
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      this.close();
    }
  }

  @HostListener('document:pointerdown', ['$event'])
  onDocPointer(event: PointerEvent): void {
    if (!this.theme.panelOpen()) {
      return;
    }
    const target = event.target as Node | null;
    if (target && this.host.nativeElement.contains(target)) {
      return;
    }
    this.close();
  }

  close(): void {
    this.theme.closePanel();
  }

  toggle(): void {
    this.theme.togglePanel();
  }

  setPreference(next: ThemePreference): void {
    this.theme.setPreference(next);
    this.hexDraft.set(this.theme.accent() ?? this.theme.defaultAccentFor());
  }

  setStyle(next: AppearanceStyle): void {
    this.theme.setStyle(next);
    this.hexDraft.set(this.theme.accent() ?? this.theme.defaultAccentFor());
  }

  onColorInput(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.hexDraft.set(value);
    this.theme.setAccent(value);
  }

  onHexChange(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.hexDraft.set(value);
    this.theme.setAccent(value);
  }

  resetAccent(): void {
    this.theme.resetAccent();
    this.hexDraft.set(this.theme.defaultAccentFor());
  }

  setContrast(on: boolean): void {
    this.contrast.set(on);
  }

  resetAll(): void {
    this.contrast.set(false);
    this.theme.resetAppearance();
    this.hexDraft.set(this.theme.defaultAccentFor());
  }

  onPanelKey(event: KeyboardEvent): void {
    const el = this.panel()?.nativeElement;
    if (el) {
      trapTab(event, el);
    }
  }

  styleLabelKey(style: AppearanceStyle): string {
    return `appearance.style.${style}`;
  }

  prefLabelKey(pref: ThemePreference): string {
    if (pref === 'system') return 'nav.themeSystem';
    if (pref === 'dark') return 'nav.themeDark';
    return 'nav.themeLight';
  }
}

import { Pipe, PipeTransform, inject } from '@angular/core';

import { AppLocale, LocaleService } from './locale.service';

/**
 * Pure pipe — pass `locale.locale()` as the second arg so zoneless CD re-runs on switch:
 * `{{ 'nav.chat' | translate:locale.locale() }}`
 */
@Pipe({ name: 'translate', standalone: true, pure: true })
export class TranslatePipe implements PipeTransform {
  private readonly localeService = inject(LocaleService);

  transform(
    key: string,
    _locale: AppLocale,
    params?: Record<string, string | number>,
  ): string {
    return this.localeService.t(key, params);
  }
}

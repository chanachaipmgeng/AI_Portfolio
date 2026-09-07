import { Component, OnInit, inject, signal } from '@angular/core';

import { LocaleService } from '../../core/locale.service';
import { TranslatePipe } from '../../core/translate.pipe';
import { AdminApi, MediaAsset } from './admin.api';
import { AdminNavComponent } from './admin-nav.component';

@Component({
  selector: 'app-admin-media-page',
  standalone: true,
  imports: [AdminNavComponent, TranslatePipe],
  templateUrl: './media.page.html',
  styleUrl: './admin-shared.scss',
})
export class AdminMediaPage implements OnInit {
  private readonly adminApi = inject(AdminApi);
  readonly locale = inject(LocaleService);

  readonly items = signal<MediaAsset[]>([]);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);
  readonly uploading = signal(false);

  ngOnInit(): void {
    this.reload();
  }

  reload(): void {
    this.adminApi.listMedia().subscribe({
      next: (res) => this.items.set(res.items),
      error: () => this.error.set(this.locale.t('admin.loadMediaFailed')),
    });
  }

  onFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) {
      return;
    }
    this.uploading.set(true);
    this.error.set(null);
    this.adminApi.uploadMedia(file).subscribe({
      next: (asset) => {
        this.notice.set(`Uploaded ${asset.filename}`);
        this.uploading.set(false);
        input.value = '';
        this.reload();
      },
      error: (err) => {
        this.uploading.set(false);
        const detail = err?.error?.detail;
        this.error.set(typeof detail === 'string' ? detail : this.locale.t('admin.uploadFailed'));
      },
    });
  }

  remove(asset: MediaAsset): void {
    if (!confirm(`Delete “${asset.filename}”?`)) {
      return;
    }
    this.adminApi.deleteMedia(asset.id).subscribe({
      next: () => this.reload(),
      error: (err) => {
        const detail = err?.error?.detail;
        this.error.set(
          typeof detail === 'string' ? detail : this.locale.t('admin.deleteReferencedFailed'),
        );
      },
    });
  }

  copyUrl(url: string): void {
    navigator.clipboard?.writeText(url);
    this.notice.set(`Copied ${url}`);
  }
}

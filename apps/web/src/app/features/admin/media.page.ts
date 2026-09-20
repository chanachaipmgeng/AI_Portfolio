import { Component, OnInit, inject, signal } from '@angular/core';

import { LocaleService } from '../../core/locale.service';
import { TranslatePipe } from '../../core/translate.pipe';
import { ADMIN_CRUD_ICONS } from '../../shared/icons';
import { ToastService } from '../../shared/toast.service';
import { AdminApi, MediaAsset } from './admin.api';

@Component({
  selector: 'app-admin-media-page',
  standalone: true,
  imports: [TranslatePipe, ...ADMIN_CRUD_ICONS],
  templateUrl: './media.page.html',
  styleUrl: './admin-shared.scss',
})
export class AdminMediaPage implements OnInit {
  private readonly adminApi = inject(AdminApi);
  private readonly toast = inject(ToastService);
  readonly locale = inject(LocaleService);

  readonly items = signal<MediaAsset[]>([]);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);
  readonly uploading = signal(false);
  readonly savingAltId = signal<string | null>(null);
  private readonly altDrafts = signal<Record<string, string>>({});

  ngOnInit(): void {
    this.reload();
  }

  reload(): void {
    this.adminApi.listMedia().subscribe({
      next: (res) => {
        this.items.set(res.items);
        const drafts: Record<string, string> = {};
        for (const asset of res.items) {
          drafts[asset.id] = asset.altText ?? '';
        }
        this.altDrafts.set(drafts);
      },
      error: () => this.error.set(this.locale.t('admin.loadMediaFailed')),
    });
  }

  draftAlt(id: string, fallback?: string | null): string {
    return this.altDrafts()[id] ?? fallback ?? '';
  }

  setDraftAlt(id: string, value: string): void {
    this.altDrafts.update((prev) => ({ ...prev, [id]: value }));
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
        this.notice.set(this.locale.t('admin.mediaUploaded', { name: asset.filename }));
        this.toast.show(this.locale.t('admin.mediaUploaded', { name: asset.filename }), {
          tone: 'success',
        });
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

  saveAlt(asset: MediaAsset): void {
    const altText = (this.altDrafts()[asset.id] ?? '').trim() || null;
    this.savingAltId.set(asset.id);
    this.error.set(null);
    this.adminApi.updateMedia(asset.id, { altText }).subscribe({
      next: (updated) => {
        this.savingAltId.set(null);
        this.items.update((list) =>
          list.map((item) => (item.id === updated.id ? updated : item)),
        );
        this.setDraftAlt(updated.id, updated.altText ?? '');
        this.toast.show(this.locale.t('admin.mediaAltSaved'), { tone: 'success' });
        this.notice.set(this.locale.t('admin.mediaAltSaved'));
      },
      error: () => {
        this.savingAltId.set(null);
        this.error.set(this.locale.t('admin.mediaAltSaveFailed'));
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
    void navigator.clipboard?.writeText(url).then(
      () => {
        this.toast.show(this.locale.t('admin.mediaUrlCopied'), { tone: 'success' });
        this.notice.set(this.locale.t('admin.mediaUrlCopied'));
      },
      () => {
        this.notice.set(this.locale.t('admin.mediaUrlCopied'));
      },
    );
  }
}

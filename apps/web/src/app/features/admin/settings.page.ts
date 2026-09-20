import { Component, ElementRef, OnDestroy, OnInit, ViewChild, inject, signal } from '@angular/core';

import { LocaleService } from '../../core/locale.service';
import { TranslatePipe } from '../../core/translate.pipe';
import { ADMIN_CRUD_ICONS } from '../../shared/icons';
import { ensureFaceModels, extractPrimaryDescriptor } from '../vision/face-session';
import { AdminApi } from './admin.api';

@Component({
  selector: 'app-admin-settings-page',
  standalone: true,
  imports: [TranslatePipe, ...ADMIN_CRUD_ICONS],
  templateUrl: './settings.page.html',
  styleUrl: './admin-shared.scss',
})
export class AdminSettingsPage implements OnInit, OnDestroy {
  @ViewChild('enrollVideo') enrollVideoRef?: ElementRef<HTMLVideoElement>;

  private readonly adminApi = inject(AdminApi);
  readonly locale = inject(LocaleService);

  readonly error = signal<string | null>(null);
  readonly faceEnrolled = signal(false);
  readonly faceStatus = signal<string | null>(null);
  readonly faceBusy = signal(false);
  readonly facePreview = signal(false);

  private enrollStream: MediaStream | null = null;

  ngOnInit(): void {
    this.refreshFaceStatus();
  }

  ngOnDestroy(): void {
    this.stopEnrollCamera();
  }

  async enrollFace(): Promise<void> {
    this.faceBusy.set(true);
    this.faceStatus.set(this.locale.t('admin.facePreparing'));
    this.error.set(null);
    try {
      await ensureFaceModels();
      this.enrollStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      this.facePreview.set(true);
      await new Promise((r) => setTimeout(r, 50));
      const video = this.enrollVideoRef?.nativeElement;
      if (!video) {
        throw new Error('Video element missing');
      }
      video.srcObject = this.enrollStream;
      await video.play();
      this.faceStatus.set(this.locale.t('admin.faceLook'));
      await new Promise((r) => setTimeout(r, 700));
      const descriptor = await extractPrimaryDescriptor(video);
      if (!descriptor) {
        this.faceStatus.set(this.locale.t('admin.faceNoFace'));
        return;
      }
      await new Promise<void>((resolve, reject) => {
        this.adminApi.faceEnroll(descriptor).subscribe({
          next: (res) => {
            this.faceEnrolled.set(res.enrolled);
            this.faceStatus.set(this.locale.t('admin.faceEnrolledOk'));
            resolve();
          },
          error: () => reject(new Error(this.locale.t('admin.faceEnrollFailed'))),
        });
      });
    } catch (err) {
      this.faceStatus.set(err instanceof Error ? err.message : this.locale.t('admin.faceEnrollFailed'));
    } finally {
      this.stopEnrollCamera();
      this.faceBusy.set(false);
    }
  }

  clearFace(): void {
    this.faceBusy.set(true);
    this.adminApi.faceClear().subscribe({
      next: () => {
        this.faceEnrolled.set(false);
        this.faceStatus.set(this.locale.t('admin.faceCleared'));
        this.faceBusy.set(false);
      },
      error: () => {
        this.faceStatus.set(this.locale.t('admin.faceClearFailed'));
        this.faceBusy.set(false);
      },
    });
  }

  private refreshFaceStatus(): void {
    this.adminApi.faceStatus().subscribe({
      next: (res) => {
        this.faceEnrolled.set(res.enrolled);
        this.faceStatus.set(
          res.enrolled
            ? this.locale.t('admin.faceStatusEnrolled')
            : this.locale.t('admin.faceStatusEmpty'),
        );
      },
    });
  }

  private stopEnrollCamera(): void {
    if (this.enrollStream) {
      for (const track of this.enrollStream.getTracks()) {
        track.stop();
      }
      this.enrollStream = null;
    }
    const video = this.enrollVideoRef?.nativeElement;
    if (video) {
      video.srcObject = null;
    }
    this.facePreview.set(false);
  }
}

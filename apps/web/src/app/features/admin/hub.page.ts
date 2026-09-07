import { Component, ElementRef, OnDestroy, OnInit, ViewChild, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { LocaleService } from '../../core/locale.service';
import { TranslatePipe } from '../../core/translate.pipe';
import { CountUpDirective } from '../../shared/count-up.directive';
import { ADMIN_CRUD_ICONS } from '../../shared/icons';
import { ensureFaceModels, extractPrimaryDescriptor } from '../vision/face-session';
import { AdminApi } from './admin.api';

@Component({
  selector: 'app-admin-hub-page',
  standalone: true,
  imports: [RouterLink, TranslatePipe, CountUpDirective, ...ADMIN_CRUD_ICONS],
  templateUrl: './hub.page.html',
  styleUrl: './admin-shared.scss',
})
export class AdminHubPage implements OnInit, OnDestroy {
  @ViewChild('enrollVideo') enrollVideoRef?: ElementRef<HTMLVideoElement>;

  private readonly adminApi = inject(AdminApi);
  readonly locale = inject(LocaleService);

  readonly projectCount = signal(0);
  readonly skillCount = signal(0);
  readonly mediaCount = signal(0);
  readonly pendingSync = signal(0);
  readonly feedbackCount = signal(0);
  readonly recentFeedback = signal<
    { rating: string; question: string; createdAt: string }[]
  >([]);
  readonly penalties = signal<{ id: string; downs: number }[]>([]);
  readonly applyStatus = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly faceEnrolled = signal(false);
  readonly faceStatus = signal<string | null>(null);
  readonly faceBusy = signal(false);
  readonly facePreview = signal(false);

  private enrollStream: MediaStream | null = null;

  ngOnInit(): void {
    this.adminApi.listProjects().subscribe({
      next: (res) => {
        this.projectCount.set(res.total);
        this.pendingSync.set(res.items.filter((p) => p.neo4jSyncStatus !== 'SYNCED').length);
      },
      error: () => this.error.set(this.locale.t('admin.loadProjectsFailed')),
    });
    this.adminApi.listSkills().subscribe({
      next: (res) => this.skillCount.set(res.items.length),
      error: () => this.error.set(this.locale.t('admin.loadSkillsFailed')),
    });
    this.adminApi.listMedia().subscribe({
      next: (res) => this.mediaCount.set(res.total),
      error: () => this.error.set(this.locale.t('admin.loadMediaFailed')),
    });
    this.adminApi.listChatFeedback().subscribe({
      next: (res) => {
        this.feedbackCount.set(res.total);
        this.recentFeedback.set(
          res.items.slice(0, 5).map((f) => ({
            rating: f.rating,
            question: f.question || '(no question)',
            createdAt: f.createdAt,
          })),
        );
      },
    });
    this.adminApi.listChatFeedbackPenalties().subscribe({
      next: (res) => this.penalties.set(res.items ?? []),
    });
    this.refreshFaceStatus();
  }

  ngOnDestroy(): void {
    this.stopEnrollCamera();
  }

  applyFeedbackPolicy(): void {
    this.applyStatus.set('Applying…');
    this.adminApi.applyChatFeedbackPolicy().subscribe({
      next: (res) => {
        this.penalties.set(res.top ?? []);
        this.applyStatus.set(
          `Applied — ${res.penalizedSources} sources penalized from ${res.downVotes} downs.`,
        );
      },
      error: () => this.applyStatus.set('Apply failed.'),
    });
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

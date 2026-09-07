import { Component, ElementRef, OnDestroy, ViewChild, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { AuthService } from '../../core/auth.service';
import { LocaleService } from '../../core/locale.service';
import { TranslatePipe } from '../../core/translate.pipe';
import { ADMIN_CRUD_ICONS } from '../../shared/icons';
import { ensureFaceModels, extractPrimaryDescriptor } from '../vision/face-session';
import { AdminApi } from './admin.api';

@Component({
  selector: 'app-admin-login-page',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, TranslatePipe, ...ADMIN_CRUD_ICONS],
  templateUrl: './login.page.html',
  styleUrl: './login.page.scss',
})
export class AdminLoginPage implements OnDestroy {
  @ViewChild('faceVideo') faceVideoRef?: ElementRef<HTMLVideoElement>;

  private readonly fb = inject(FormBuilder);
  private readonly adminApi = inject(AdminApi);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  readonly locale = inject(LocaleService);

  readonly error = signal<string | null>(null);
  readonly submitting = signal(false);
  readonly faceScanning = signal(false);
  readonly faceHint = signal<string | null>(null);

  private faceStream: MediaStream | null = null;

  readonly form = this.fb.nonNullable.group({
    email: ['admin@example.com', [Validators.required, Validators.email]],
    password: ['change-me', Validators.required],
  });

  ngOnDestroy(): void {
    this.stopFaceCamera();
  }

  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.submitting.set(true);
    this.error.set(null);
    const { email, password } = this.form.getRawValue();
    this.adminApi.login(email, password).subscribe({
      next: (res) => {
        this.auth.setToken(res.accessToken);
        this.router.navigateByUrl('/admin');
      },
      error: () => {
        this.error.set(this.locale.t('admin.loginInvalid'));
        this.submitting.set(false);
      },
    });
  }

  async startFaceLogin(): Promise<void> {
    const email = this.form.controls.email.value.trim();
    if (!email) {
      this.error.set(this.locale.t('admin.faceEmailRequired'));
      return;
    }
    this.error.set(null);
    this.faceHint.set(this.locale.t('admin.facePreparing'));
    this.faceScanning.set(true);
    try {
      await ensureFaceModels();
      this.faceStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      const video = this.faceVideoRef?.nativeElement;
      if (!video) {
        throw new Error('Video element missing');
      }
      video.srcObject = this.faceStream;
      await video.play();
      this.faceHint.set(this.locale.t('admin.faceLook'));
      await new Promise((r) => setTimeout(r, 700));
      const descriptor = await extractPrimaryDescriptor(video);
      this.stopFaceCamera();
      this.faceScanning.set(false);
      if (!descriptor) {
        this.error.set(this.locale.t('admin.faceNoFace'));
        this.faceHint.set(this.locale.t('admin.faceEnrollFirst'));
        return;
      }
      this.submitting.set(true);
      this.adminApi.faceLogin(email, descriptor).subscribe({
        next: (res) => {
          this.auth.setToken(res.accessToken);
          this.router.navigateByUrl('/admin');
        },
        error: () => {
          this.error.set(this.locale.t('admin.faceLoginFailed'));
          this.faceHint.set(this.locale.t('admin.faceEnrollFirst'));
          this.submitting.set(false);
        },
      });
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : this.locale.t('admin.faceCameraDenied'));
      this.faceHint.set(this.locale.t('admin.faceEnrollFirst'));
      this.stopFaceCamera();
      this.faceScanning.set(false);
    }
  }

  private stopFaceCamera(): void {
    if (this.faceStream) {
      for (const track of this.faceStream.getTracks()) {
        track.stop();
      }
      this.faceStream = null;
    }
    const video = this.faceVideoRef?.nativeElement;
    if (video) {
      video.srcObject = null;
    }
  }
}

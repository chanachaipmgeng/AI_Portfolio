import { Component, OnInit, inject, signal } from '@angular/core';
import { FormArray, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { LocaleService } from '../../core/locale.service';
import { TranslatePipe } from '../../core/translate.pipe';
import { Profile } from '../../data/profile';
import { ADMIN_CRUD_ICONS } from '../../shared/icons';
import { AdminApi } from './admin.api';

@Component({
  selector: 'app-admin-profile-page',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, TranslatePipe, ...ADMIN_CRUD_ICONS],
  templateUrl: './profile.page.html',
  styleUrl: './admin-shared.scss',
})
export class AdminProfilePage implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly adminApi = inject(AdminApi);
  readonly locale = inject(LocaleService);

  readonly status = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly saving = signal(false);
  readonly uploading = signal(false);

  /** Keeps locale overlays and any future CMS-only keys from being dropped on save. */
  private loaded: Profile | null = null;

  readonly form = this.fb.nonNullable.group({
    name: ['', Validators.required],
    headline: ['', Validators.required],
    jobTitle: [''],
    location: [''],
    email: [''],
    linkedIn: [''],
    github: [''],
    company: [''],
    avatarUrl: [''],
    resumeUrl: [''],
    availability: [''],
    yearsExperience: [null as number | null],
    about: this.fb.nonNullable.array<string>([]),
    experience: this.fb.array([this.experienceGroup()]),
    education: this.fb.array([this.educationGroup()]),
    certifications: this.fb.nonNullable.array<string>([]),
  });

  get about(): FormArray {
    return this.form.controls.about;
  }
  get experience(): FormArray {
    return this.form.controls.experience;
  }
  get education(): FormArray {
    return this.form.controls.education;
  }
  get certifications(): FormArray {
    return this.form.controls.certifications;
  }

  ngOnInit(): void {
    this.adminApi.getProfile().subscribe({
      next: (profile) => this.patch(profile),
      error: () => this.error.set(this.locale.t('admin.loadProfileFailed')),
    });
  }

  experienceGroup() {
    return this.fb.nonNullable.group({
      title: ['', Validators.required],
      org: ['', Validators.required],
      period: [''],
      location: [''],
      bulletsText: [''],
    });
  }

  educationGroup() {
    return this.fb.nonNullable.group({
      school: ['', Validators.required],
      credential: [''],
      period: [''],
      detail: [''],
    });
  }

  addAbout(): void {
    this.about.push(this.fb.nonNullable.control(''));
  }
  addExperience(): void {
    this.experience.push(this.experienceGroup());
  }
  addEducation(): void {
    this.education.push(this.educationGroup());
  }
  addCert(): void {
    this.certifications.push(this.fb.nonNullable.control(''));
  }

  uploadAvatar(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) {
      return;
    }
    this.uploading.set(true);
    this.adminApi.uploadMedia(file, 'Profile photo').subscribe({
      next: (asset) => {
        this.form.patchValue({ avatarUrl: asset.url });
        this.uploading.set(false);
        this.status.set(this.locale.t('admin.avatarUploaded'));
      },
      error: () => {
        this.uploading.set(false);
        this.error.set(this.locale.t('admin.avatarUploadFailed'));
      },
    });
  }

  save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    const raw = this.form.getRawValue();
    const body: Profile = {
      ...this.loaded,
      name: raw.name,
      headline: raw.headline,
      jobTitle: raw.jobTitle,
      location: raw.location,
      email: raw.email,
      linkedIn: raw.linkedIn,
      github: raw.github,
      company: raw.company,
      avatarUrl: raw.avatarUrl.trim(),
      resumeUrl: raw.resumeUrl.trim(),
      availability: raw.availability.trim(),
      yearsExperience: raw.yearsExperience ?? null,
      about: raw.about.map((s) => s.trim()).filter(Boolean),
      experience: raw.experience.map((job) => ({
        title: job.title,
        org: job.org,
        period: job.period,
        location: job.location,
        bullets: job.bulletsText
          .split('\n')
          .map((b) => b.trim())
          .filter(Boolean),
      })),
      education: raw.education.map((ed) => ({
        school: ed.school,
        credential: ed.credential,
        period: ed.period,
        detail: ed.detail,
      })),
      certifications: raw.certifications.map((c) => c.trim()).filter(Boolean),
    };
    this.adminApi.saveProfile(body).subscribe({
      next: () => {
        this.status.set(this.locale.t('admin.profileSaved'));
        this.saving.set(false);
      },
      error: () => {
        this.error.set(this.locale.t('admin.saveFailed'));
        this.saving.set(false);
      },
    });
  }

  private patch(profile: Profile): void {
    this.loaded = profile;
    while (this.about.length) {
      this.about.removeAt(0);
    }
    for (const line of profile.about.length ? profile.about : ['']) {
      this.about.push(this.fb.nonNullable.control(line));
    }
    while (this.experience.length) {
      this.experience.removeAt(0);
    }
    for (const job of profile.experience.length ? profile.experience : [null]) {
      const group = this.experienceGroup();
      if (job) {
        group.patchValue({
          title: job.title,
          org: job.org,
          period: job.period,
          location: job.location,
          bulletsText: job.bullets.join('\n'),
        });
      }
      this.experience.push(group);
    }
    while (this.education.length) {
      this.education.removeAt(0);
    }
    for (const ed of profile.education.length ? profile.education : [null]) {
      const group = this.educationGroup();
      if (ed) {
        group.patchValue(ed);
      }
      this.education.push(group);
    }
    while (this.certifications.length) {
      this.certifications.removeAt(0);
    }
    for (const cert of profile.certifications.length ? profile.certifications : ['']) {
      this.certifications.push(this.fb.nonNullable.control(cert));
    }
    this.form.patchValue({
      name: profile.name,
      headline: profile.headline,
      jobTitle: profile.jobTitle,
      location: profile.location,
      email: profile.email,
      linkedIn: profile.linkedIn,
      github: profile.github,
      company: profile.company,
      avatarUrl: profile.avatarUrl ?? '',
      resumeUrl: profile.resumeUrl ?? '',
      availability: profile.availability ?? '',
      yearsExperience: profile.yearsExperience ?? null,
    });
  }
}

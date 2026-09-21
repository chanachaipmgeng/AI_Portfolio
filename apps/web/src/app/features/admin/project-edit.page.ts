import { Component, OnInit, inject, signal } from '@angular/core';
import { FormArray, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { LocaleService } from '../../core/locale.service';
import { TranslatePipe } from '../../core/translate.pipe';
import { ADMIN_CRUD_ICONS } from '../../shared/icons';
import { AdminApi, AdminProject, ProjectWrite, Skill, SyncLog } from './admin.api';
import { AdminMediaRowComponent } from './admin-media-row.component';

@Component({
  selector: 'app-admin-project-edit-page',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, TranslatePipe, AdminMediaRowComponent, ...ADMIN_CRUD_ICONS],
  templateUrl: './project-edit.page.html',
  styleUrl: './project-edit.page.scss',
})
export class AdminProjectEditPage implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly adminApi = inject(AdminApi);
  readonly locale = inject(LocaleService);

  readonly isNew = signal(true);
  readonly projectId = signal<string | null>(null);
  readonly skills = signal<Skill[]>([]);
  readonly selectedSkillIds = signal<string[]>([]);
  readonly syncLogs = signal<SyncLog[]>([]);
  readonly logsLoading = signal(false);
  readonly status = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly saving = signal(false);
  readonly uploading = signal(false);
  private skillNamesToSelect: string[] = [];

  readonly form = this.fb.nonNullable.group({
    slug: ['', [Validators.required, Validators.pattern(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)]],
    title: ['', Validators.required],
    summary: [''],
    category: [''],
    client: [''],
    period: [''],
    coverImageUrl: [''],
    previewVideoUrl: [''],
    problemContext: ['', Validators.required],
    roleScope: ['', Validators.required],
    methodology: ['', Validators.required],
    lessonsLearned: ['', Validators.required],
    businessImpact: [''],
    published: [false],
    featured: [false],
    featuredRank: [null as number | null],
    quantifiedResults: this.fb.array([this.resultGroup()]),
    evidence: this.fb.array([this.evidenceGroup()]),
    gallery: this.fb.array([] as ReturnType<AdminProjectEditPage['galleryGroup']>[]),
    i18nTh: this.fb.nonNullable.group({
      title: [''],
      summary: [''],
      businessImpact: [''],
      problemContext: [''],
      roleScope: [''],
      methodology: [''],
      lessonsLearned: [''],
    }),
  });

  get quantifiedResults(): FormArray {
    return this.form.controls.quantifiedResults;
  }

  get evidence(): FormArray {
    return this.form.controls.evidence;
  }

  get gallery(): FormArray {
    return this.form.controls.gallery;
  }

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    this.adminApi.listSkills().subscribe({
      next: (res) => {
        this.skills.set(res.items);
        this.applySkillSelection();
      },
    });

    if (!id || id === 'new') {
      this.isNew.set(true);
      return;
    }

    this.isNew.set(false);
    this.projectId.set(id);
    this.adminApi.getProject(id).subscribe({
      next: (project) => {
        this.patchProject(project);
        this.refreshLogs();
      },
      error: () => this.error.set(this.locale.t('admin.loadProjectFailed')),
    });
  }

  refreshLogs(): void {
    const id = this.projectId();
    if (!id) {
      return;
    }
    this.logsLoading.set(true);
    this.adminApi.syncLogs(id).subscribe({
      next: (logs) => {
        this.syncLogs.set(logs);
        this.logsLoading.set(false);
      },
      error: () => {
        this.logsLoading.set(false);
        this.error.set(this.locale.t('admin.loadSyncLogsFailed'));
      },
    });
  }

  formatWhen(value: string): string {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      return value;
    }
    return date.toLocaleString();
  }

  resultGroup() {
    return this.fb.nonNullable.group({
      label: ['', Validators.required],
      value: ['', Validators.required],
      unit: [''],
    });
  }

  evidenceGroup() {
    return this.fb.nonNullable.group({
      title: ['', Validators.required],
      kind: ['diagram', Validators.required],
      url: [''],
      altText: [''],
      caption: [''],
    });
  }

  galleryGroup() {
    return this.fb.nonNullable.group({
      url: ['', Validators.required],
      altText: [''],
      caption: [''],
    });
  }

  addResult(): void {
    this.quantifiedResults.push(this.resultGroup());
  }

  addGalleryImage(): void {
    this.gallery.push(this.galleryGroup());
  }

  moveGalleryImage(index: number, delta: number): void {
    const target = index + delta;
    if (target < 0 || target >= this.gallery.length) {
      return;
    }
    const ctrl = this.gallery.at(index);
    this.gallery.removeAt(index);
    this.gallery.insert(target, ctrl);
  }

  removeGalleryImage(index: number): void {
    this.gallery.removeAt(index);
  }

  uploadGalleryImage(index: number, event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) {
      return;
    }
    this.uploading.set(true);
    this.adminApi.uploadMedia(file, 'Project image').subscribe({
      next: (asset) => {
        const group = this.gallery.at(index);
        group.patchValue({
          url: asset.url,
          altText: group.value.altText || asset.filename,
        });
        this.uploading.set(false);
        this.status.set(this.locale.t('admin.galleryUploaded'));
      },
      error: () => {
        this.uploading.set(false);
        this.error.set(this.locale.t('admin.galleryUploadFailed'));
      },
    });
  }

  addEvidence(): void {
    this.evidence.push(this.evidenceGroup());
  }

  moveEvidence(index: number, delta: number): void {
    const target = index + delta;
    if (target < 0 || target >= this.evidence.length) {
      return;
    }
    const ctrl = this.evidence.at(index);
    this.evidence.removeAt(index);
    this.evidence.insert(target, ctrl);
  }

  removeEvidence(index: number): void {
    this.evidence.removeAt(index);
    if (!this.evidence.length) {
      this.addEvidence();
    }
  }

  uploadCover(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) {
      return;
    }
    this.uploading.set(true);
    this.adminApi.uploadMedia(file, 'Project cover').subscribe({
      next: (asset) => {
        this.form.patchValue({ coverImageUrl: asset.url });
        this.uploading.set(false);
        this.status.set(this.locale.t('admin.coverUploaded'));
      },
      error: () => {
        this.uploading.set(false);
        this.error.set(this.locale.t('admin.coverUploadFailed'));
      },
    });
  }

  uploadEvidence(index: number, event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) {
      return;
    }
    this.uploading.set(true);
    this.adminApi.uploadMedia(file).subscribe({
      next: (asset) => {
        const group = this.evidence.at(index);
        group.patchValue({
          url: asset.url,
          altText: group.value.altText || asset.filename,
          kind: group.value.kind === 'link' || group.value.kind === 'code' ? 'image' : group.value.kind,
          title: group.value.title || asset.filename,
        });
        this.uploading.set(false);
        this.status.set(this.locale.t('admin.evidenceUploaded'));
      },
      error: () => {
        this.uploading.set(false);
        this.error.set(this.locale.t('admin.evidenceUploadFailed'));
      },
    });
  }

  isImageEvidence(kind: string, url: string): boolean {
    return (kind === 'image' || kind === 'diagram') && !!url;
  }

  toggleSkill(id: string, checked: boolean): void {
    this.selectedSkillIds.update((ids) =>
      checked ? Array.from(new Set([...ids, id])) : ids.filter((x) => x !== id),
    );
  }

  isSkillSelected(id: string): boolean {
    return this.selectedSkillIds().includes(id);
  }

  save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    const raw = this.form.getRawValue();
    const body: ProjectWrite = {
      slug: raw.slug,
      title: raw.title,
      summary: raw.summary || null,
      category: raw.category.trim() || null,
      client: raw.client.trim() || null,
      period: raw.period.trim() || null,
      gallery: raw.gallery
        .filter((image) => image.url.trim())
        .map((image) => ({
          url: image.url.trim(),
          altText: image.altText || null,
          caption: image.caption || null,
        })),
      coverImageUrl: raw.coverImageUrl || null,
      previewVideoUrl: raw.previewVideoUrl || null,
      problemContext: raw.problemContext,
      roleScope: raw.roleScope,
      methodology: raw.methodology,
      lessonsLearned: raw.lessonsLearned,
      businessImpact: raw.businessImpact.trim() || null,
      published: raw.published,
      featured: raw.featured,
      featuredRank: raw.featured ? (raw.featuredRank ?? null) : null,
      quantifiedResults: raw.quantifiedResults.map((r) => ({
        label: r.label,
        value: r.value,
        unit: r.unit || null,
      })),
      evidence: raw.evidence
        .filter((e) => e.title.trim())
        .map((e) => ({
          title: e.title,
          kind: e.kind,
          url: e.url || null,
          altText: e.altText || null,
          caption: e.caption || null,
        })),
      skillIds: this.selectedSkillIds(),
      i18n: this.buildI18nPayload(raw.i18nTh),
    };

    const request$ = this.isNew()
      ? this.adminApi.createProject(body)
      : this.adminApi.updateProject(this.projectId()!, body);

    request$.subscribe({
      next: (project) => {
        this.status.set(this.locale.t('admin.savedSync', { status: project.neo4jSyncStatus }));
        this.saving.set(false);
        if (this.isNew()) {
          this.router.navigateByUrl(`/admin/projects/${project.id}`);
        } else {
          this.patchProject(project);
          this.refreshLogs();
          this.pollSyncStatus(project.id);
        }
      },
      error: () => {
        this.error.set(this.locale.t('admin.saveFailed'));
        this.saving.set(false);
      },
    });
  }

  retry(): void {
    const id = this.projectId();
    if (!id) {
      return;
    }
    this.adminApi.retrySync(id).subscribe({
      next: (project) => {
        this.status.set(this.locale.t('admin.retryQueued', { status: project.neo4jSyncStatus }));
        this.refreshLogs();
        this.pollSyncStatus(id);
      },
      error: () => this.error.set(this.locale.t('admin.retryFailed')),
    });
  }

  private pollSyncStatus(id: string, attempt = 0): void {
    const maxAttempts = 20;
    this.adminApi.getProject(id).subscribe({
      next: (project) => {
        this.status.set(this.locale.t('admin.syncStatus', { status: project.neo4jSyncStatus }));
        this.patchProject(project);
        this.refreshLogs();
        const done =
          project.neo4jSyncStatus === 'SYNCED' || project.neo4jSyncStatus === 'FAILED';
        if (!done && attempt < maxAttempts) {
          window.setTimeout(() => this.pollSyncStatus(id, attempt + 1), 2000);
        }
      },
    });
  }

  private refreshStatus(id: string): void {
    this.pollSyncStatus(id);
  }

  private patchProject(project: AdminProject): void {
    this.status.set(this.locale.t('admin.syncStatus', { status: project.neo4jSyncStatus }));
    while (this.quantifiedResults.length) {
      this.quantifiedResults.removeAt(0);
    }
    for (const result of project.quantifiedResults.length
      ? project.quantifiedResults
      : [{ label: '', value: '', unit: '' }]) {
      const group = this.resultGroup();
      group.patchValue({
        label: result.label,
        value: result.value,
        unit: result.unit ?? '',
      });
      this.quantifiedResults.push(group);
    }

    while (this.evidence.length) {
      this.evidence.removeAt(0);
    }
    for (const item of project.evidence.length
      ? project.evidence
      : [{ title: '', kind: 'diagram', url: '', altText: '', caption: '' }]) {
      const group = this.evidenceGroup();
      group.patchValue({
        title: item.title,
        kind: item.kind,
        url: item.url ?? '',
        altText: item.altText ?? '',
        caption: item.caption ?? '',
      });
      this.evidence.push(group);
    }

    while (this.gallery.length) {
      this.gallery.removeAt(0);
    }
    for (const image of project.gallery ?? []) {
      const group = this.galleryGroup();
      group.patchValue({
        url: image.url,
        altText: image.altText ?? '',
        caption: image.caption ?? '',
      });
      this.gallery.push(group);
    }

    this.form.patchValue({
      slug: project.slug,
      title: project.title,
      summary: project.summary ?? '',
      category: project.category ?? '',
      client: project.client ?? '',
      period: project.period ?? '',
      coverImageUrl: project.coverImageUrl ?? '',
      previewVideoUrl: project.previewVideoUrl ?? '',
      problemContext: project.problemContext,
      roleScope: project.roleScope,
      methodology: project.methodology,
      lessonsLearned: project.lessonsLearned,
      businessImpact: project.businessImpact ?? '',
      published: project.published,
      featured: project.featured ?? false,
      featuredRank: project.featuredRank ?? null,
      i18nTh: {
        title: project.i18n?.th?.title ?? '',
        summary: project.i18n?.th?.summary ?? '',
        businessImpact: project.i18n?.th?.businessImpact ?? '',
        problemContext: project.i18n?.th?.problemContext ?? '',
        roleScope: project.i18n?.th?.roleScope ?? '',
        methodology: project.i18n?.th?.methodology ?? '',
        lessonsLearned: project.i18n?.th?.lessonsLearned ?? '',
      },
    });

    this.skillNamesToSelect = project.skillNames;
    this.applySkillSelection();
  }

  private buildI18nPayload(th: {
    title: string;
    summary: string;
    businessImpact: string;
    problemContext: string;
    roleScope: string;
    methodology: string;
    lessonsLearned: string;
  }): ProjectWrite['i18n'] {
    const overlay: Record<string, string> = {};
    for (const [key, value] of Object.entries(th)) {
      const trimmed = value.trim();
      if (trimmed) {
        overlay[key] = trimmed;
      }
    }
    if (!Object.keys(overlay).length) {
      return null;
    }
    return { th: overlay };
  }

  private applySkillSelection(): void {
    if (!this.skillNamesToSelect.length || !this.skills().length) {
      return;
    }
    const matchIds = this.skills()
      .filter((s) => this.skillNamesToSelect.includes(s.name))
      .map((s) => s.id);
    this.selectedSkillIds.set(matchIds);
  }
}

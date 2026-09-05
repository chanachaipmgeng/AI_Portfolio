import { Component, OnInit, inject, signal } from '@angular/core';
import { FormArray, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { AdminApi, AdminProject, ProjectWrite, Skill, SyncLog } from './admin.api';

@Component({
  selector: 'app-admin-project-edit-page',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './project-edit.page.html',
  styleUrl: './project-edit.page.scss',
})
export class AdminProjectEditPage implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly adminApi = inject(AdminApi);

  readonly isNew = signal(true);
  readonly projectId = signal<string | null>(null);
  readonly skills = signal<Skill[]>([]);
  readonly selectedSkillIds = signal<string[]>([]);
  readonly syncLogs = signal<SyncLog[]>([]);
  readonly logsLoading = signal(false);
  readonly status = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly saving = signal(false);
  private skillNamesToSelect: string[] = [];

  readonly form = this.fb.nonNullable.group({
    slug: ['', [Validators.required, Validators.pattern(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)]],
    title: ['', Validators.required],
    summary: [''],
    problemContext: ['', Validators.required],
    roleScope: ['', Validators.required],
    methodology: ['', Validators.required],
    lessonsLearned: ['', Validators.required],
    published: [false],
    quantifiedResults: this.fb.array([this.resultGroup()]),
    evidence: this.fb.array([this.evidenceGroup()]),
  });

  get quantifiedResults(): FormArray {
    return this.form.controls.quantifiedResults;
  }

  get evidence(): FormArray {
    return this.form.controls.evidence;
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
    this.adminApi.listProjects().subscribe({
      next: (res) => {
        const project = res.items.find((p) => p.id === id);
        if (!project) {
          this.error.set('Project not found.');
          return;
        }
        this.patchProject(project);
        this.refreshLogs();
      },
      error: () => this.error.set('Failed to load project.'),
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
        this.error.set('Could not load sync logs.');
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

  addResult(): void {
    this.quantifiedResults.push(this.resultGroup());
  }

  addEvidence(): void {
    this.evidence.push(this.evidenceGroup());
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
      problemContext: raw.problemContext,
      roleScope: raw.roleScope,
      methodology: raw.methodology,
      lessonsLearned: raw.lessonsLearned,
      published: raw.published,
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
    };

    const request$ = this.isNew()
      ? this.adminApi.createProject(body)
      : this.adminApi.updateProject(this.projectId()!, body);

    request$.subscribe({
      next: (project) => {
        this.status.set(`Saved — sync ${project.neo4jSyncStatus}`);
        this.saving.set(false);
        if (this.isNew()) {
          this.router.navigateByUrl(`/admin/projects/${project.id}`);
        } else {
          this.patchProject(project);
          this.refreshLogs();
          setTimeout(() => this.refreshStatus(project.id), 1500);
        }
      },
      error: () => {
        this.error.set('Save failed.');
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
        this.status.set(`Retry queued — ${project.neo4jSyncStatus}`);
        this.refreshLogs();
        setTimeout(() => this.refreshStatus(id), 1500);
      },
      error: () => this.error.set('Retry failed.'),
    });
  }

  private refreshStatus(id: string): void {
    this.adminApi.listProjects().subscribe({
      next: (res) => {
        const project = res.items.find((p) => p.id === id);
        if (project) {
          this.status.set(`Sync ${project.neo4jSyncStatus}`);
          this.patchProject(project);
        }
        this.refreshLogs();
      },
    });
  }

  private patchProject(project: AdminProject): void {
    this.status.set(`Sync ${project.neo4jSyncStatus}`);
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

    this.form.patchValue({
      slug: project.slug,
      title: project.title,
      summary: project.summary ?? '',
      problemContext: project.problemContext,
      roleScope: project.roleScope,
      methodology: project.methodology,
      lessonsLearned: project.lessonsLearned,
      published: project.published,
    });

    this.skillNamesToSelect = project.skillNames;
    this.applySkillSelection();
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

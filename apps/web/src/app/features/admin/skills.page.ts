import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { LocaleService } from '../../core/locale.service';
import { TranslatePipe } from '../../core/translate.pipe';
import { AdminApi, Skill } from './admin.api';
import { AdminNavComponent } from './admin-nav.component';

@Component({
  selector: 'app-admin-skills-page',
  standalone: true,
  imports: [FormsModule, RouterLink, AdminNavComponent, TranslatePipe],
  templateUrl: './skills.page.html',
  styleUrl: './admin-shared.scss',
})
export class AdminSkillsPage implements OnInit {
  private readonly adminApi = inject(AdminApi);
  readonly locale = inject(LocaleService);

  readonly skills = signal<Skill[]>([]);
  readonly error = signal<string | null>(null);
  readonly editingId = signal<string | null>(null);
  name = '';
  slug = '';
  category = '';

  ngOnInit(): void {
    this.reload();
  }

  reload(): void {
    this.adminApi.listSkills().subscribe({
      next: (res) => this.skills.set(res.items),
      error: () => this.error.set(this.locale.t('admin.loadSkillsFailed')),
    });
  }

  startEdit(skill: Skill): void {
    this.editingId.set(skill.id);
    this.name = skill.name;
    this.slug = skill.slug;
    this.category = skill.category ?? '';
  }

  cancelEdit(): void {
    this.editingId.set(null);
    this.name = '';
    this.slug = '';
    this.category = '';
  }

  save(): void {
    const body = {
      name: this.name.trim(),
      slug: this.slug.trim(),
      category: this.category.trim() || undefined,
    };
    if (!body.name || !body.slug) {
      return;
    }
    const id = this.editingId();
    const req$ = id ? this.adminApi.updateSkill(id, body) : this.adminApi.createSkill(body);
    req$.subscribe({
      next: () => {
        this.cancelEdit();
        this.reload();
      },
      error: () => this.error.set(this.locale.t('admin.saveSkillFailed')),
    });
  }

  remove(skill: Skill): void {
    if (!confirm(`Delete skill “${skill.name}”?`)) {
      return;
    }
    this.adminApi.deleteSkill(skill.id).subscribe({
      next: () => this.reload(),
      error: (err) => {
        const detail = err?.error?.detail;
        this.error.set(
          typeof detail === 'string' ? detail : this.locale.t('admin.deleteLinkedFailed'),
        );
      },
    });
  }
}

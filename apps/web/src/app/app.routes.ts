import { Routes } from '@angular/router';

import { adminAuthGuard } from './core/auth.guard';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./features/home/home.page').then((m) => m.HomePage),
  },
  {
    path: 'work/:slug',
    loadComponent: () =>
      import('./features/case-studies/case-study.page').then((m) => m.CaseStudyPage),
  },
  {
    path: 'graph',
    loadComponent: () =>
      import('./features/placeholders/coming-soon.page').then((m) => m.ComingSoonPage),
    data: { title: 'Knowledge Graph', blurb: 'Interactive workspace arrives in Phase 4.' },
  },
  {
    path: 'chat',
    loadComponent: () =>
      import('./features/placeholders/coming-soon.page').then((m) => m.ComingSoonPage),
    data: { title: 'Chat with My Experience', blurb: 'GraphRAG streaming arrives in Phase 5.' },
  },
  {
    path: 'vision',
    loadComponent: () =>
      import('./features/placeholders/coming-soon.page').then((m) => m.ComingSoonPage),
    data: { title: 'Edge Vision', blurb: 'YOLOv8 on-device playground arrives in Phase 6.' },
  },
  {
    path: 'admin/login',
    loadComponent: () =>
      import('./features/admin/login.page').then((m) => m.AdminLoginPage),
  },
  {
    path: 'admin',
    canActivate: [adminAuthGuard],
    loadComponent: () =>
      import('./features/admin/projects.page').then((m) => m.AdminProjectsPage),
  },
  {
    path: 'admin/projects/new',
    canActivate: [adminAuthGuard],
    loadComponent: () =>
      import('./features/admin/project-edit.page').then((m) => m.AdminProjectEditPage),
  },
  {
    path: 'admin/projects/:id',
    canActivate: [adminAuthGuard],
    loadComponent: () =>
      import('./features/admin/project-edit.page').then((m) => m.AdminProjectEditPage),
  },
  { path: '**', redirectTo: '' },
];

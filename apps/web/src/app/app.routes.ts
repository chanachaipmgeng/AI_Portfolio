import { Routes } from '@angular/router';

import { adminAuthGuard } from './core/auth.guard';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./features/home/home.page').then((m) => m.HomePage),
  },
  {
    path: 'work',
    loadComponent: () => import('./features/work/work.page').then((m) => m.WorkPage),
  },
  {
    path: 'work/:slug',
    loadComponent: () =>
      import('./features/case-studies/case-study.page').then((m) => m.CaseStudyPage),
  },
  {
    path: 'profile',
    loadComponent: () => import('./features/profile/profile.page').then((m) => m.ProfilePage),
  },
  {
    path: 'graph',
    loadComponent: () =>
      import('./features/graph-workspace/graph-workspace.page').then((m) => m.GraphWorkspacePage),
  },
  {
    path: 'chat',
    loadComponent: () =>
      import('./features/chat/chat.page').then((m) => m.ChatPage),
  },
  {
    path: 'vision',
    loadComponent: () =>
      import('./features/vision/vision.page').then((m) => m.VisionPage),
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
      import('./features/admin/admin-shell.page').then((m) => m.AdminShellPage),
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./features/admin/hub.page').then((m) => m.AdminHubPage),
      },
      {
        path: 'projects',
        loadComponent: () =>
          import('./features/admin/projects.page').then((m) => m.AdminProjectsPage),
      },
      {
        path: 'projects/new',
        loadComponent: () =>
          import('./features/admin/project-edit.page').then((m) => m.AdminProjectEditPage),
      },
      {
        path: 'projects/:id',
        loadComponent: () =>
          import('./features/admin/project-edit.page').then((m) => m.AdminProjectEditPage),
      },
      {
        path: 'skills',
        loadComponent: () =>
          import('./features/admin/skills.page').then((m) => m.AdminSkillsPage),
      },
      {
        path: 'media',
        loadComponent: () =>
          import('./features/admin/media.page').then((m) => m.AdminMediaPage),
      },
      {
        path: 'profile',
        loadComponent: () =>
          import('./features/admin/profile.page').then((m) => m.AdminProfilePage),
      },
      {
        path: 'settings',
        loadComponent: () =>
          import('./features/admin/settings.page').then((m) => m.AdminSettingsPage),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];

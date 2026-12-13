/**
 * Static public-site content catalogs (not CMS body, not i18n chrome).
 * Edit here when changing brand, contact defaults, home competencies,
 * diagram fallbacks, profile matrix buckets, or palette destinations.
 */

export const SITE_BRAND = 'AI Portfolio';

/** Contact defaults — prefer live `/api/v1/profile`; keep in sync with PROFILE_FALLBACK. */
export const SITE_CONTACT = {
  name: 'Chanachai Otepim',
  jobTitle: 'Front-End R&D Lead & Full-Stack Engineer',
  email: 'chanachai.pmg.eng@gmail.com',
  linkedIn: 'https://www.linkedin.com/in/chanachai-otepim-715890373',
  github: 'https://github.com/chanachaipmgeng',
  /** Portfolio repo shown in the public footer. */
  githubRepo: 'https://github.com/chanachaipmgeng/AI_Portfolio',
  resumeUrl: '/resume.html',
  company: 'myHR Corporation Limited',
  location: 'Nonthaburi, Thailand',
  aboutLead:
    '8+ years enterprise software; Front-End R&D Lead at myHR with Information Technology and Data Science (DPU) applied to AI/vector pipelines.',
} as const;

export type CompetencyIcon = 'layoutDashboard' | 'gitBranch' | 'scanEye' | 'network';

export interface HomeCompetency {
  titleKey: string;
  blurbKey: string;
  tags: string[];
  link: string;
  linkLabelKey: string;
  icon: CompetencyIcon;
}

/** Home competency cards — i18n keys for copy; tags/links stay English SoT. */
export const HOME_COMPETENCIES: readonly HomeCompetency[] = [
  {
    titleKey: 'home.compFeTitle',
    blurbKey: 'home.compFeBlurb',
    tags: ['Angular 14–22', 'Signals', 'Zoneless', 'TypeScript', 'Tailwind', 'Syncfusion'],
    link: '/work/enterprise-hr-dashboard',
    linkLabelKey: 'home.compFeLink',
    icon: 'layoutDashboard',
  },
  {
    titleKey: 'home.compBeTitle',
    blurbKey: 'home.compBeBlurb',
    tags: ['FastAPI', 'Neo4j', 'PostgreSQL', 'Redis', 'GraphRAG', 'Gemini'],
    link: '/work/graph-rag-portfolio-platform',
    linkLabelKey: 'home.compBeLink',
    icon: 'gitBranch',
  },
  {
    titleKey: 'home.compAiTitle',
    blurbKey: 'home.compAiBlurb',
    tags: ['YOLOv8', 'InsightFace', 'face-api.js', 'Gemini', 'GraphRAG', 'Neo4j'],
    link: '/work/ai-vision-detection-pipelines',
    linkLabelKey: 'home.compAiLink',
    icon: 'scanEye',
  },
  {
    titleKey: 'home.compOpsTitle',
    blurbKey: 'home.compOpsBlurb',
    tags: ['Jenkins', 'Docker', 'Azure AD', 'RBAC', 'Playwright', 'Vitest'],
    link: '/work/testing-cicd-automation',
    linkLabelKey: 'home.compOpsLink',
    icon: 'network',
  },
];

export const HERO_DIAGRAM = '/assets/architecture-overview.svg';

/** Fallback cover when a project has no `coverImageUrl`. */
export const PROJECT_DIAGRAMS: Readonly<Record<string, string>> = {
  'enterprise-hr-dashboard': '/assets/architecture-hr.svg',
  'ai-vision-detection-pipelines': '/assets/architecture-vision.svg',
  'graph-rag-portfolio-platform': '/assets/architecture-overview.svg',
  'testing-cicd-automation': '/assets/architecture-cicd.svg',
  'dgf-enterprise-ynex': '/assets/architecture-dgf.svg',
  'planetarium-eticket-booking': '/assets/architecture-eticket.svg',
  'myhrplus-v4-migration': '/assets/architecture-myhrplus-v4.svg',
  'smartasset-analytics': '/assets/architecture-smartasset.svg',
  'ai-core-service-platform': '/assets/architecture-ai-core.svg',
  'sentinelvision-attendance': '/assets/architecture-sentinelvision.svg',
  'manday-scorecard': '/assets/architecture-mytask.svg',
  'enterprise-multi-agent-workspace': '/assets/architecture-multi-agent.svg',
};

/** Case studies that render the live ai-core-service status panel. */
export const AI_CORE_STATUS_SLUGS: readonly string[] = ['ai-core-service-platform'];

/** Profile competency matrix columns (DB category → display bucket). */
export const MATRIX_BUCKETS: readonly { key: string; sources: readonly string[] }[] = [
  { key: 'Frontend', sources: ['Frontend'] },
  { key: 'Backend', sources: ['Backend'] },
  { key: 'AI/Data', sources: ['AI', 'Data'] },
  { key: 'DevOps', sources: ['DevOps', 'QA'] },
  { key: 'Security', sources: ['Security'] },
  { key: 'Leadership', sources: ['Leadership'] },
];

export const RADAR_CATEGORY_ORDER = [
  'Frontend',
  'Backend',
  'AI/Data',
  'DevOps',
  'Security',
  'Leadership',
] as const;

export const RADAR_MAX_AXES = 6;

export const LEADERSHIP_KEYS = ['home.lead1', 'home.lead2', 'home.lead3', 'home.lead4'] as const;
export const LEADERSHIP_ICONS = ['award', 'users', 'layers', 'zap'] as const;

/** Command palette destinations (labels via i18n keys). */
export const PALETTE_PAGES: readonly {
  id: string;
  key: string;
  path: string;
  fragment?: string;
  icon: 'folderKanban' | 'user' | 'sparkles' | 'waypoints' | 'scanEye' | 'mail';
}[] = [
  { id: 'work', key: 'nav.work', path: '/work', icon: 'folderKanban' },
  { id: 'profile', key: 'nav.profile', path: '/profile', icon: 'user' },
  { id: 'chat', key: 'nav.chat', path: '/chat', icon: 'sparkles' },
  { id: 'graph', key: 'nav.graph', path: '/graph', icon: 'waypoints' },
  { id: 'vision', key: 'nav.vision', path: '/vision', icon: 'scanEye' },
  { id: 'contact', key: 'nav.contact', path: '/', fragment: 'contact', icon: 'mail' },
];

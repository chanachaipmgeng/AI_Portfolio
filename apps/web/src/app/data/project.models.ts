export interface QuantifiedResult {
  label: string;
  value: string;
  unit?: string | null;
}

export interface EvidenceItem {
  title: string;
  kind: 'image' | 'diagram' | 'code' | 'link' | string;
  url?: string | null;
  altText?: string | null;
  caption?: string | null;
}

export interface GalleryImage {
  url: string;
  altText?: string | null;
  caption?: string | null;
}

export interface ProjectLocaleOverlay {
  title?: string | null;
  summary?: string | null;
  businessImpact?: string | null;
  problemContext?: string | null;
  roleScope?: string | null;
  methodology?: string | null;
  lessonsLearned?: string | null;
}

export interface ProjectI18n {
  th?: ProjectLocaleOverlay | null;
}

export interface ProjectSummary {
  id: string;
  slug: string;
  title: string;
  summary?: string | null;
  businessImpact?: string;
  quantifiedResults: QuantifiedResult[];
  skillNames: string[];
  coverImageUrl?: string | null;
  previewVideoUrl?: string | null;
  featured?: boolean;
  featuredRank?: number | null;
  category?: string | null;
  client?: string | null;
  period?: string | null;
  gallery?: GalleryImage[];
  i18n?: ProjectI18n | null;
}

export interface ProjectDetail extends ProjectSummary {
  problemContext: string;
  roleScope: string;
  methodology: string;
  evidence: EvidenceItem[];
  lessonsLearned: string;
  publishedAt?: string | null;
}

export interface ProjectListResponse {
  items: ProjectSummary[];
  total: number;
}

export interface FacetValue {
  value: string;
  label: string;
  count: number;
}

export interface SkillFacet {
  slug: string;
  name: string;
  category?: string | null;
  count: number;
}

export interface ProjectFacets {
  categories: FacetValue[];
  skills: SkillFacet[];
  skillCategories: FacetValue[];
  total: number;
}

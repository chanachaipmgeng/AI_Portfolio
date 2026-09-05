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

export interface ProjectSummary {
  id: string;
  slug: string;
  title: string;
  summary?: string | null;
  quantifiedResults: QuantifiedResult[];
  skillNames: string[];
  coverImageUrl?: string | null;
  previewVideoUrl?: string | null;
  featured?: boolean;
  featuredRank?: number | null;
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

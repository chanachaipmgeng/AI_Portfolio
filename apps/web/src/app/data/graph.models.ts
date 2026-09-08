export interface GraphNodeDto {
  id: string;
  label: string;
  type: string;
  degreeCentrality?: number | null;
  leidenCommunity?: number | null;
  size: number;
  color: string;
  /** Pre-computed server layout (force-directed). */
  x?: number | null;
  y?: number | null;
  /** Case-study slug when type is Project. */
  slug?: string | null;
}

export interface GraphEdgeDto {
  id: string;
  source: string;
  target: string;
  type: string;
}

export interface GraphWorkspaceDto {
  nodes: GraphNodeDto[];
  edges: GraphEdgeDto[];
  generatedAt?: string;
}

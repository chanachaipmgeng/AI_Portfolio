export interface GraphNodeDto {
  id: string;
  label: string;
  type: string;
  degreeCentrality?: number | null;
  leidenCommunity?: number | null;
  size: number;
  color: string;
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

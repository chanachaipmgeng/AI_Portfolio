import {
  AfterViewInit,
  Component,
  ElementRef,
  OnDestroy,
  ViewChild,
  inject,
  signal,
} from '@angular/core';
import Graph from 'graphology';
import forceAtlas2 from 'graphology-layout-forceatlas2';
import Sigma from 'sigma';

import { GraphApi } from '../../core/graph.api';
import { GraphWorkspaceDto } from '../../data/graph.models';

@Component({
  selector: 'app-graph-workspace-page',
  standalone: true,
  templateUrl: './graph-workspace.page.html',
  styleUrl: './graph-workspace.page.scss',
})
export class GraphWorkspacePage implements AfterViewInit, OnDestroy {
  @ViewChild('canvasHost', { static: true }) canvasHost!: ElementRef<HTMLDivElement>;

  private readonly graphApi = inject(GraphApi);
  private sigma: Sigma | null = null;
  private graph: Graph | null = null;
  private resizeObserver: ResizeObserver | null = null;

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly empty = signal(false);
  readonly stats = signal({ nodes: 0, edges: 0 });
  readonly selected = signal<{ label: string; type: string; community: number | null } | null>(null);

  ngAfterViewInit(): void {
    this.graphApi.workspace().subscribe({
      next: (payload) => {
        this.empty.set(!payload.nodes?.length);
        this.renderGraph(payload);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Unable to load graph workspace from the API.');
        this.empty.set(false);
        this.loading.set(false);
      },
    });
  }

  ngOnDestroy(): void {
    this.teardown();
  }

  private renderGraph(payload: GraphWorkspaceDto): void {
    this.teardown();
    const container = this.canvasHost.nativeElement;
    const graph = new Graph({ type: 'directed' });
    const nodes = payload.nodes ?? [];
    let withServerLayout = 0;

    for (const node of nodes) {
      const hasLayout =
        typeof node.x === 'number' &&
        Number.isFinite(node.x) &&
        typeof node.y === 'number' &&
        Number.isFinite(node.y);
      if (hasLayout) {
        withServerLayout += 1;
      }
      graph.addNode(node.id, {
        label: node.label,
        size: node.size,
        color: node.color,
        nodeType: node.type,
        community: node.leidenCommunity ?? null,
        x: hasLayout
          ? (node.x as number)
          : Math.cos(Math.random() * Math.PI * 2) * (40 + Math.random() * 120),
        y: hasLayout
          ? (node.y as number)
          : Math.sin(Math.random() * Math.PI * 2) * (40 + Math.random() * 120),
      });
    }

    for (const edge of payload.edges ?? []) {
      if (!graph.hasNode(edge.source) || !graph.hasNode(edge.target)) {
        continue;
      }
      if (graph.hasEdge(edge.source, edge.target)) {
        continue;
      }
      graph.addEdgeWithKey(edge.id, edge.source, edge.target, {
        size: 1.2,
        color: 'rgba(58, 74, 90, 0.35)',
        edgeType: edge.type,
      });
    }

    this.stats.set({ nodes: graph.order, edges: graph.size });

    if (graph.order === 0) {
      this.graph = null;
      this.sigma = null;
      return;
    }

    // Prefer server layout; FA2 only when nodes predate layoutX/layoutY sync.
    if (withServerLayout < graph.order) {
      forceAtlas2.assign(graph, {
        iterations: Math.min(180, 40 + graph.order * 4),
        settings: {
          gravity: 0.8,
          scalingRatio: 12,
          slowDown: 2.5,
          barnesHutOptimize: graph.order > 40,
        },
      });
    }

    const sigma = new Sigma(graph, container, {
      allowInvalidContainer: true,
      renderEdgeLabels: false,
      labelFont: 'Sora, sans-serif',
      labelWeight: '600',
      labelColor: { color: '#15202b' },
      defaultEdgeType: 'line',
    });

    sigma.on('clickNode', ({ node }) => {
      const attrs = graph.getNodeAttributes(node);
      this.selected.set({
        label: String(attrs['label'] ?? node),
        type: String(attrs['nodeType'] ?? ''),
        community: (attrs['community'] as number | null) ?? null,
      });
    });

    sigma.on('clickStage', () => this.selected.set(null));

    this.graph = graph;
    this.sigma = sigma;

    this.resizeObserver = new ResizeObserver(() => {
      this.sigma?.refresh();
    });
    this.resizeObserver.observe(container);
  }

  private teardown(): void {
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.sigma?.kill();
    this.sigma = null;
    this.graph = null;
  }
}

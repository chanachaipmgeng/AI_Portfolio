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
import FA2Layout from 'graphology-layout-forceatlas2/worker';
import Sigma from 'sigma';

import { GraphApi } from '../../core/graph.api';
import { LocaleService } from '../../core/locale.service';
import { TranslatePipe } from '../../core/translate.pipe';
import { GraphWorkspaceDto } from '../../data/graph.models';
import { GRAPH_ICONS } from '../../shared/icons';
import { RevealDirective } from '../../shared/reveal.directive';

type ColorMode = 'leiden' | 'type';

const TYPE_COLORS: Record<string, string> = {
  Person: '#15202b',
  Skill: '#1f6b5c',
  Project: '#b35c2a',
  Technology: '#3a6ea5',
};

const COMMUNITY_COLORS = [
  '#1f6b5c',
  '#15202b',
  '#b35c2a',
  '#3a6ea5',
  '#8a6d1d',
  '#5c6b4a',
  '#6b3f4f',
  '#2f5d62',
];

function typeColor(nodeType: string): string {
  return TYPE_COLORS[nodeType] ?? '#6b7c8f';
}

function communityColor(community: number | null): string {
  if (community == null || !Number.isFinite(community)) {
    return '#6b7c8f';
  }
  return COMMUNITY_COLORS[Math.abs(Math.trunc(community)) % COMMUNITY_COLORS.length];
}

function parseHex(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const n = Number.parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mixHex(from: string, to: string, t: number): string {
  const a = parseHex(from);
  const b = parseHex(to);
  const u = Math.min(1, Math.max(0, t));
  const r = Math.round(a[0] + (b[0] - a[0]) * u);
  const g = Math.round(a[1] + (b[1] - a[1]) * u);
  const bl = Math.round(a[2] + (b[2] - a[2]) * u);
  return `#${((1 << 24) | (r << 16) | (g << 8) | bl).toString(16).slice(1)}`;
}

@Component({
  selector: 'app-graph-workspace-page',
  standalone: true,
  imports: [TranslatePipe, RevealDirective, ...GRAPH_ICONS],
  templateUrl: './graph-workspace.page.html',
  styleUrl: './graph-workspace.page.scss',
})
export class GraphWorkspacePage implements AfterViewInit, OnDestroy {
  @ViewChild('canvasHost', { static: true }) canvasHost!: ElementRef<HTMLDivElement>;

  private readonly graphApi = inject(GraphApi);
  readonly locale = inject(LocaleService);
  private sigma: Sigma | null = null;
  private graph: Graph | null = null;
  private layout: FA2Layout | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private draggedNode: string | null = null;
  private colorTweenRaf = 0;
  private readonly onMouseUp = (): void => this.endDrag();

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly empty = signal(false);
  readonly stats = signal({ nodes: 0, edges: 0 });
  readonly selected = signal<{ label: string; type: string; community: number | null } | null>(null);
  readonly physicsOn = signal(true);
  readonly colorMode = signal<ColorMode>('leiden');
  /** Project nodes for jump-to focus (label may be long on canvas). */
  readonly projectNodes = signal<{ id: string; label: string }[]>([]);

  ngAfterViewInit(): void {
    this.graphApi.workspace().subscribe({
      next: (payload) => {
        this.empty.set(!payload.nodes?.length);
        this.renderGraph(payload);
        this.loading.set(false);
      },
      error: () => {
        this.error.set(this.locale.t('graph.loadError'));
        this.empty.set(false);
        this.loading.set(false);
      },
    });
  }

  ngOnDestroy(): void {
    this.teardown();
  }

  togglePhysics(): void {
    const next = !this.physicsOn();
    this.physicsOn.set(next);
    if (next) {
      this.startPhysics();
    } else {
      this.stopPhysics();
    }
  }

  toggleCluster(): void {
    const next: ColorMode = this.colorMode() === 'leiden' ? 'type' : 'leiden';
    this.colorMode.set(next);
    this.tweenNodeColors(next);
  }

  fitView(): void {
    this.sigma?.getCamera().animatedReset({ duration: 350 });
  }

  focusProject(id: string): void {
    if (!this.sigma || !this.graph || !this.graph.hasNode(id)) {
      return;
    }
    const attrs = this.graph.getNodeAttributes(id);
    const x = Number(attrs['x']);
    const y = Number(attrs['y']);
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      return;
    }
    this.selected.set({
      label: String(attrs['label'] ?? id),
      type: String(attrs['nodeType'] ?? 'Project'),
      community: (attrs['community'] as number | null) ?? null,
    });
    this.sigma.getCamera().animate({ x, y, ratio: 0.28 }, { duration: 420 });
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
      const community = node.leidenCommunity ?? null;
      const nodeType = node.type;
      const leiden = communityColor(community);
      const byType = typeColor(nodeType);
      graph.addNode(node.id, {
        label: node.label,
        size: node.size,
        color: leiden,
        colorLeiden: leiden,
        colorType: byType,
        nodeType,
        community,
        fixed: false,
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
    this.colorMode.set('leiden');
    this.projectNodes.set(
      nodes
        .filter((n) => n.type === 'Project')
        .map((n) => ({ id: n.id, label: n.label }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    );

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

    sigma.on('downNode', (payload) => {
      this.draggedNode = payload.node;
      graph.setNodeAttribute(payload.node, 'fixed', true);
      if (!sigma.getCustomBBox()) {
        sigma.setCustomBBox(sigma.getBBox());
      }
      payload.preventSigmaDefault();
      sigma.getCamera().disable();
    });

    sigma.on('moveBody', (payload) => {
      if (!this.draggedNode || !this.graph || !this.sigma) {
        return;
      }
      const pos = this.sigma.viewportToGraph({ x: payload.event.x, y: payload.event.y });
      this.graph.setNodeAttribute(this.draggedNode, 'x', pos.x);
      this.graph.setNodeAttribute(this.draggedNode, 'y', pos.y);
      payload.preventSigmaDefault();
      this.sigma.refresh();
    });

    window.addEventListener('mouseup', this.onMouseUp);

    this.graph = graph;
    this.sigma = sigma;

    // Ensure newly synced outliers (e.g. eTicket) are inside the initial camera.
    queueMicrotask(() => {
      this.sigma?.getCamera().animatedReset({ duration: 0 });
    });

    this.resizeObserver = new ResizeObserver(() => {
      this.sigma?.refresh();
    });
    this.resizeObserver.observe(container);

    if (this.physicsOn()) {
      this.startPhysics();
    }
  }

  private endDrag(): void {
    if (!this.draggedNode || !this.graph) {
      this.sigma?.getCamera().enable();
      this.draggedNode = null;
      return;
    }
    this.graph.setNodeAttribute(this.draggedNode, 'fixed', false);
    this.draggedNode = null;
    this.sigma?.getCamera().enable();
    if (this.physicsOn() && this.layout && !this.layout.isRunning()) {
      this.layout.start();
    }
  }

  private startPhysics(): void {
    if (!this.graph || this.layout?.isRunning()) {
      return;
    }
    this.stopPhysics();
    this.layout = new FA2Layout(this.graph, {
      settings: {
        gravity: 0.65,
        scalingRatio: 14,
        slowDown: 3.2,
        barnesHutOptimize: this.graph.order > 40,
        strongGravityMode: true,
      },
    });
    this.layout.start();
  }

  private stopPhysics(): void {
    if (!this.layout) {
      return;
    }
    try {
      this.layout.stop();
      this.layout.kill();
    } catch {
      /* already stopped */
    }
    this.layout = null;
  }

  private tweenNodeColors(mode: ColorMode): void {
    if (!this.graph || !this.sigma) {
      return;
    }
    cancelAnimationFrame(this.colorTweenRaf);
    const graph = this.graph;
    const sigma = this.sigma;
    const reduceMotion =
      typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const duration = reduceMotion ? 0 : 400;
    const starts = new Map<string, string>();
    graph.forEachNode((id, attrs) => {
      starts.set(id, String(attrs['color'] ?? '#6b7c8f'));
    });

    const tick = (startedAt: number) => {
      const t = duration === 0 ? 1 : Math.min(1, (performance.now() - startedAt) / duration);
      graph.forEachNode((id, attrs) => {
        const from = starts.get(id) ?? '#6b7c8f';
        const to =
          mode === 'leiden'
            ? String(attrs['colorLeiden'] ?? communityColor((attrs['community'] as number | null) ?? null))
            : String(attrs['colorType'] ?? typeColor(String(attrs['nodeType'] ?? '')));
        graph.setNodeAttribute(id, 'color', mixHex(from, to, t));
      });
      sigma.refresh();
      if (t < 1) {
        this.colorTweenRaf = requestAnimationFrame(() => tick(startedAt));
      }
    };

    this.colorTweenRaf = requestAnimationFrame(() => tick(performance.now()));
  }

  private teardown(): void {
    cancelAnimationFrame(this.colorTweenRaf);
    window.removeEventListener('mouseup', this.onMouseUp);
    this.stopPhysics();
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.draggedNode = null;
    this.sigma?.kill();
    this.sigma = null;
    this.graph = null;
  }
}

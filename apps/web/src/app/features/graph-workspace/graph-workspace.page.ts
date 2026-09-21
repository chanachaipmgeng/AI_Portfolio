import {
  AfterViewInit,
  Component,
  ElementRef,
  OnDestroy,
  ViewChild,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import type { ECharts } from 'echarts';

import { ChatSessionService } from '../../core/chat-session.service';
import { GestureBridgeService } from '../../core/gesture-bridge.service';
import type { GestureLabel } from '../vision/hands-gestures';
import { GraphApi } from '../../core/graph.api';
import { LocaleService } from '../../core/locale.service';
import { ThemeService } from '../../core/theme.service';
import { TranslatePipe } from '../../core/translate.pipe';
import { GraphWorkspaceDto } from '../../data/graph.models';
import { GRAPH_ICONS } from '../../shared/icons';
import { RevealDirective } from '../../shared/reveal.directive';
import { EChartsGlobal, loadEcharts } from './echarts-loader';

type ColorMode = 'leiden' | 'type';
type NodeKind = 'Person' | 'Skill' | 'Project' | 'Technology';

interface GraphNodeState {
  id: string;
  label: string;
  type: NodeKind | string;
  community: number | null;
  degree: number | null;
  slug: string | null;
  size: number;
  colorLeiden: string;
  colorType: string;
  x: number;
  y: number;
  originX: number;
  originY: number;
}

interface GraphEdgeState {
  id: string;
  source: string;
  target: string;
  type: string;
}

const NODE_KINDS: NodeKind[] = ['Person', 'Skill', 'Project', 'Technology'];

const TYPE_COLORS: Record<string, string> = {
  Person: '#0b1a4a',
  Skill: '#1a3cff',
  Project: '#5b8cff',
  Technology: '#a8d8ff',
};

const COMMUNITY_COLORS = [
  '#1a3cff',
  '#0b1a4a',
  '#5b8cff',
  '#a8d8ff',
  '#8a6d1d',
  '#5c6b4a',
  '#6b3f4f',
  '#2f5d62',
];

/** Target span in chart coords — larger = longer edges + more room for labels. */
const LAYOUT_SPAN = 920;

function typeColor(nodeType: string): string {
  return TYPE_COLORS[nodeType] ?? '#6b7c8f';
}

function communityColor(community: number | null): string {
  if (community == null || !Number.isFinite(community)) {
    return '#6b7c8f';
  }
  return COMMUNITY_COLORS[Math.abs(Math.trunc(community)) % COMMUNITY_COLORS.length];
}

function prefersReducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function normalizeXY(
  nodes: { id: string; x: number; y: number }[],
): Map<string, { x: number; y: number }> {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const n of nodes) {
    minX = Math.min(minX, n.x);
    maxX = Math.max(maxX, n.x);
    minY = Math.min(minY, n.y);
    maxY = Math.max(maxY, n.y);
  }
  const span = Math.max(maxX - minX, maxY - minY, 1);
  const scale = LAYOUT_SPAN / span;
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const out = new Map<string, { x: number; y: number }>();
  for (const n of nodes) {
    out.set(n.id, {
      x: (n.x - cx) * scale,
      y: (n.y - cy) * scale,
    });
  }
  return out;
}

@Component({
  selector: 'app-graph-workspace-page',
  standalone: true,
  imports: [TranslatePipe, RevealDirective, RouterLink, ...GRAPH_ICONS],
  templateUrl: './graph-workspace.page.html',
  styleUrl: './graph-workspace.page.scss',
})
export class GraphWorkspacePage implements AfterViewInit, OnDestroy {
  @ViewChild('canvasHost', { static: true }) canvasHost!: ElementRef<HTMLDivElement>;

  private readonly graphApi = inject(GraphApi);
  private readonly theme = inject(ThemeService);
  private readonly router = inject(Router);
  private readonly chatSession = inject(ChatSessionService);
  private readonly gestureBridge = inject(GestureBridgeService);
  readonly locale = inject(LocaleService);

  askAbout(event: Event, label: string, type: string): void {
    event.preventDefault();
    const q = this.locale.t('graph.askAboutQ', { label, type });
    this.chatSession.openDock(event.currentTarget as HTMLElement | null);
    this.chatSession.question.set(q);
    void this.chatSession.ask();
  }

  private chart: ECharts | null = null;
  private echartsApi: EChartsGlobal | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private resizeTimer: ReturnType<typeof setTimeout> | null = null;
  private settleTimer: ReturnType<typeof setTimeout> | null = null;
  private nodes: GraphNodeState[] = [];
  private edges: GraphEdgeState[] = [];
  private neighborIds = new Set<string>();
  private focusNodeId: string | null = null;
  private lastGestureKind: GestureLabel | null = null;
  private lastGestureAppliedTs = 0;

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly empty = signal(false);
  readonly stats = signal({ nodes: 0, edges: 0 });
  readonly selected = signal<{
    id: string;
    label: string;
    type: string;
    community: number | null;
    degree: number | null;
    slug: string | null;
  } | null>(null);
  readonly neighbors = signal<{ id: string; label: string }[]>([]);
  readonly neighborExtra = signal(0);
  readonly minimap = signal<{
    dots: { cx: number; cy: number; color: string }[];
    view: { x: number; y: number; w: number; h: number };
  }>({ dots: [], view: { x: 0, y: 0, w: 100, h: 100 } });
  readonly pulse = signal<{ x: number; y: number } | null>(null);
  private bounds = { minX: 0, minY: 0, spanX: 1, spanY: 1 };
  private overlayFrame = 0;
  private overlayDirty = false;
  /** Short force burst to lengthen edges / settle layout. */
  readonly physicsOn = signal(false);
  readonly colorMode = signal<ColorMode>('type');
  readonly showLabels = signal(true);
  readonly query = signal('');
  private readonly isMobileViewport =
    typeof window !== 'undefined' && window.innerWidth < 720;

  readonly typeVisible = signal<Record<NodeKind, boolean>>({
    Person: true,
    Skill: true,
    Project: true,
    Technology: !this.isMobileViewport,
  });
  readonly projectNodes = signal<{ id: string; label: string }[]>([]);
  readonly searchable = signal<{ id: string; label: string; type: string }[]>([]);
  readonly nodeKinds = NODE_KINDS;

  /** Mobile starts on the graph with a core subset; desktop opens Core for readable first paint. */
  readonly viewMode = signal<'graph' | 'list'>('graph');
  /** Start on Core density so first paint stays readable (All is one click away). */
  readonly densityLevel = signal<'all' | 'top10' | 'top20' | 'core'>('core');

  readonly filteredByDensity = computed(() => {
    const base = this.nodes.filter((n) => this.isTypeVisible(String(n.type)));
    const density = this.densityLevel();
    if (density === 'all') {
      return base;
    }
    if (density === 'core') {
      const skills = base
        .filter((n) => n.type === 'Skill')
        .sort((a, b) => (b.degree ?? 0) - (a.degree ?? 0));
      const skillLimit = Math.max(8, Math.ceil(skills.length * 0.45));
      const topSkillIds = new Set(skills.slice(0, skillLimit).map((n) => n.id));
      const tech = base
        .filter((n) => n.type === 'Technology')
        .sort((a, b) => (b.degree ?? 0) - (a.degree ?? 0))
        .slice(0, 6);
      const topTechIds = new Set(tech.map((n) => n.id));
      return base.filter((n) => {
        if (n.type === 'Person' || n.type === 'Project') {
          return true;
        }
        if (n.type === 'Skill') {
          return topSkillIds.has(n.id);
        }
        return topTechIds.has(n.id);
      });
    }
    const limit = density === 'top10' ? 10 : 20;
    return [...base].sort((a, b) => (b.degree ?? 0) - (a.degree ?? 0)).slice(0, limit);
  });

  readonly groupedNodes = computed(() => {
    const nodes = this.filteredByDensity();
    const groups: { type: NodeKind; nodes: GraphNodeState[] }[] = [];
    for (const kind of NODE_KINDS) {
      const ofKind = nodes.filter((n) => n.type === kind);
      if (ofKind.length > 0) {
        ofKind.sort((a, b) => a.label.localeCompare(b.label));
        groups.push({ type: kind, nodes: ofKind });
      }
    }
    return groups;
  });

  readonly searchHits = computed(() => {
    const q = this.query().trim().toLowerCase();
    if (!q) {
      return [];
    }
    return this.searchable()
      .filter((n) => n.label.toLowerCase().includes(q))
      .slice(0, 8);
  });

  constructor() {
    effect(() => {
      this.theme.theme();
      if (this.chart && this.nodes.length) {
        this.renderOption({ animate: false });
      }
    });
    // Pan / zoom the ECharts graph from /vision Hands when gestureBridgeEnabled.
    effect(() => {
      const event = this.gestureBridge.lastGesture();
      if (event) {
        this.applyGesture(event);
      }
    });
  }

  /** Camera gestures → graph roam (pinch zoom, drag pan, palm fit). */
  applyGesture(event: {
    kind: GestureLabel;
    ts: number;
    dx?: number;
    dy?: number;
    scaleRatio?: number;
  }): void {
    if (!this.chart) {
      return;
    }
    const kind = event.kind;
    if (kind === 'palm' || kind === 'open_palm') {
      if (this.lastGestureKind === 'palm' && event.ts - this.lastGestureAppliedTs < 700) {
        return;
      }
      this.lastGestureKind = 'palm';
      this.lastGestureAppliedTs = event.ts;
      this.fitView();
      return;
    }
    if (kind === 'victory' || kind === 'thumb_down') {
      if (this.lastGestureKind === kind && event.ts - this.lastGestureAppliedTs < 400) {
        return;
      }
      this.lastGestureKind = kind;
      this.lastGestureAppliedTs = event.ts;
      this.zoomBy(1.5);
      return;
    }
    if (kind === 'thumb_up') {
      if (this.lastGestureKind === kind && event.ts - this.lastGestureAppliedTs < 400) {
        return;
      }
      this.lastGestureKind = kind;
      this.lastGestureAppliedTs = event.ts;
      this.zoomBy(0.5);
      return;
    }
    if (kind === 'pinch' || kind === 'closed_fist') {
      const ratio = event.scaleRatio;
      if (ratio != null && Number.isFinite(ratio) && ratio > 0) {
        const opt = this.chart.getOption() as { series?: Array<{ zoom?: number }> };
        const current = Number(opt.series?.[0]?.zoom ?? 1);
        const next = Math.min(3.5, Math.max(0.35, current * (ratio < 1 ? 1.06 : 0.94)));
        this.chart.setOption({ series: [{ zoom: next }] });
        this.scheduleOverlay();
      } else if (kind === 'closed_fist') {
        this.zoomBy(0.5);
      }
      this.lastGestureKind = kind;
      this.lastGestureAppliedTs = event.ts;
      return;
    }
    if (kind === 'drag' && event.dx != null && event.dy != null) {
      const opt = this.chart.getOption() as {
        series?: Array<{ center?: number[] }>;
      };
      const center = opt.series?.[0]?.center;
      const cx = Number(center?.[0] ?? 0);
      const cy = Number(center?.[1] ?? 0);
      const span = Math.max(this.bounds.spanX, this.bounds.spanY, 1);
      this.chart.setOption({
        series: [
          {
            center: [cx - event.dx * span * 1.4, cy - event.dy * span * 1.4],
          },
        ],
      });
      this.scheduleOverlay();
      this.lastGestureKind = kind;
      this.lastGestureAppliedTs = event.ts;
    }
  }

  ngAfterViewInit(): void {
    this.graphApi.workspace().subscribe({
      next: (payload) => {
        this.buildModel(payload);
        this.empty.set(!this.nodes.length);
        if (!this.nodes.length) {
          this.loading.set(false);
          return;
        }
        void this.mountChart()
          .then(() => this.error.set(null))
          .catch((err: unknown) => {
            console.error('[graph] chart bootstrap failed', err);
            this.error.set(this.locale.t('graph.chartError'));
            this.empty.set(false);
          })
          .finally(() => this.loading.set(false));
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
    if (this.physicsOn()) {
      this.stopForce();
      return;
    }
    this.startForce(prefersReducedMotion() ? 600 : 2800);
  }

  relayout(): void {
    this.startForce(prefersReducedMotion() ? 500 : 2200);
  }

  resetLayout(): void {
    this.stopForce();
    for (const node of this.nodes) {
      node.x = node.originX;
      node.y = node.originY;
    }
    this.renderOption({ force: false });
    this.fitView();
  }

  toggleCluster(): void {
    this.colorMode.set(this.colorMode() === 'leiden' ? 'type' : 'leiden');
    this.renderOption({ keepForce: true });
  }

  toggleLabels(): void {
    this.showLabels.set(!this.showLabels());
    this.renderOption({ keepForce: true });
  }

  clearSelectionPublic(): void {
    this.clearSelection();
  }

  fitView(): void {
    if (!this.chart) {
      return;
    }
    try {
      this.chart.dispatchAction({ type: 'restore' });
      this.renderOption({ keepForce: true });
    } catch {
      this.chart.resize();
    }
  }

  zoomBy(factor: number): void {
    if (!this.chart) {
      return;
    }
    const opt = this.chart.getOption() as {
      series?: Array<{ zoom?: number }>;
    };
    const current = Number(opt.series?.[0]?.zoom ?? 1);
    const next = Math.min(3.5, Math.max(0.35, current * (factor < 1 ? 1.25 : 0.8)));
    this.chart.setOption({
      series: [{ zoom: next }],
    });
  }

  toggleType(kind: NodeKind): void {
    const current = this.typeVisible();
    const next = { ...current, [kind]: !current[kind] };
    if (!NODE_KINDS.some((k) => next[k])) {
      return;
    }
    this.typeVisible.set(next);
    this.renderOption({ keepForce: true });
  }

  typePressed(kind: NodeKind): boolean {
    return this.typeVisible()[kind];
  }

  onQueryInput(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
  }

  clearQuery(): void {
    this.query.set('');
  }

  focusNode(id: string): void {
    const node = this.nodes.find((n) => n.id === id);
    if (node && this.openProjectIfPossible(node)) {
      return;
    }
    this.selectNode(id);
    if (!this.chart || !node) {
      return;
    }
    this.chart.dispatchAction({
      type: 'focusNodeAdjacency',
      seriesIndex: 0,
      dataIndex: this.visibleNodeIndex(id),
    });
  }

  focusProject(id: string): void {
    this.focusNode(id);
  }

  typeLabelKey(kind: NodeKind): string {
    switch (kind) {
      case 'Person':
        return 'graph.person';
      case 'Skill':
        return 'graph.skill';
      case 'Project':
        return 'graph.project';
      case 'Technology':
        return 'graph.technology';
    }
  }

  formatDegree(value: number): string {
    return value.toFixed(2);
  }

  typeSwatch(kind: NodeKind): string {
    return TYPE_COLORS[kind];
  }

  private visibleNodeIndex(id: string): number {
    const visible = this.nodes.filter((n) => this.isTypeVisible(String(n.type)));
    return Math.max(0, visible.findIndex((n) => n.id === id));
  }

  private async mountChart(): Promise<void> {
    this.disposeChart();
    const container = this.canvasHost.nativeElement;
    if (!this.nodes.length) {
      return;
    }

    this.echartsApi = await loadEcharts();
    this.chart = this.echartsApi.init(container, undefined, { renderer: 'canvas' });

    this.chart.on('click', (params) => {
      if (params.dataType === 'node' && params.data && typeof params.data === 'object') {
        const data = params.data as { id?: string };
        if (data.id) {
          const node = this.nodes.find((n) => n.id === data.id);
          if (node && this.openProjectIfPossible(node)) {
            return;
          }
          this.selectNode(data.id);
          return;
        }
      }
      this.clearSelection();
    });
    this.chart.on('graphRoam', () => this.scheduleOverlay());

    this.renderOption({ force: false, animate: false });
    this.chart.resize();

    this.resizeObserver = new ResizeObserver(() => {
      if (this.resizeTimer) {
        clearTimeout(this.resizeTimer);
      }
      this.resizeTimer = setTimeout(() => {
        this.resizeTimer = null;
        this.chart?.resize();
      }, 120);
    });
    this.resizeObserver.observe(container);
  }

  private buildModel(payload: GraphWorkspaceDto): void {
    const rawNodes = payload.nodes ?? [];
    const rawEdges = payload.edges ?? [];

    const seeded = rawNodes.map((node, index) => {
      const hasLayout =
        typeof node.x === 'number' &&
        Number.isFinite(node.x) &&
        typeof node.y === 'number' &&
        Number.isFinite(node.y);
      const angle = (index / Math.max(rawNodes.length, 1)) * Math.PI * 2;
      return {
        id: node.id,
        x: hasLayout ? (node.x as number) : Math.cos(angle) * (80 + index * 3),
        y: hasLayout ? (node.y as number) : Math.sin(angle) * (80 + index * 3),
        source: node,
      };
    });
    const xy = normalizeXY(seeded);

    this.nodes = seeded.map(({ id, source }) => {
      const community = source.leidenCommunity ?? null;
      const pos = xy.get(id) ?? { x: 0, y: 0 };
      return {
        id,
        label: source.label,
        type: source.type,
        community,
        degree: source.degreeCentrality ?? null,
        slug: source.slug ?? null,
        size: source.size,
        colorLeiden: communityColor(community),
        colorType: typeColor(source.type),
        x: pos.x,
        y: pos.y,
        originX: pos.x,
        originY: pos.y,
      };
    });

    const idSet = new Set(this.nodes.map((n) => n.id));
    this.edges = [];
    for (const edge of rawEdges) {
      if (!idSet.has(edge.source) || !idSet.has(edge.target)) {
        continue;
      }
      this.edges.push({
        id: edge.id,
        source: edge.source,
        target: edge.target,
        type: edge.type,
      });
    }

    this.stats.set({ nodes: this.nodes.length, edges: this.edges.length });
    this.colorMode.set('type');
    this.showLabels.set(true);
    this.projectNodes.set(
      this.nodes
        .filter((n) => n.type === 'Project')
        .map((n) => ({ id: n.id, label: n.label }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    );
    this.searchable.set(
      this.nodes
        .map((n) => ({ id: n.id, label: n.label, type: String(n.type) }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    );
  }

  private selectNode(id: string): void {
    const node = this.nodes.find((n) => n.id === id);
    if (!node) {
      return;
    }
    this.focusNodeId = id;
    this.neighborIds = this.collectNeighbors(id);
    const linked = [...this.neighborIds]
      .map((neighborId) => this.nodes.find((node) => node.id === neighborId))
      .filter((node): node is GraphNodeState => !!node);
    this.neighbors.set(linked.slice(0, 8).map((node) => ({ id: node.id, label: node.label })));
    this.neighborExtra.set(Math.max(0, linked.length - 8));
    this.selected.set({
      id: node.id,
      label: node.label,
      type: String(node.type),
      community: node.community,
      degree: node.degree,
      slug: node.slug,
    });
    this.renderOption({ keepForce: true });
  }

  /** Project nodes with a case-study slug open `/work/{slug}` on click. */
  private openProjectIfPossible(node: GraphNodeState): boolean {
    if (node.type !== 'Project' || !node.slug) {
      return false;
    }
    void this.router.navigate(['/work', node.slug]);
    return true;
  }

  private clearSelection(): void {
    this.focusNodeId = null;
    this.neighborIds = new Set();
    this.neighbors.set([]);
    this.neighborExtra.set(0);
    this.selected.set(null);
    if (this.chart) {
      try {
        this.chart.dispatchAction({ type: 'unfocusNodeAdjacency', seriesIndex: 0 });
      } catch {
        /* ignore */
      }
    }
    this.renderOption({ keepForce: true });
  }

  private collectNeighbors(id: string): Set<string> {
    const set = new Set<string>();
    for (const edge of this.edges) {
      if (edge.source === id) {
        set.add(edge.target);
      } else if (edge.target === id) {
        set.add(edge.source);
      }
    }
    return set;
  }

  private nodeColor(node: GraphNodeState): string {
    return this.colorMode() === 'leiden' ? node.colorLeiden : node.colorType;
  }

  private isTypeVisible(type: string): boolean {
    return this.typeVisible()[type as NodeKind] !== false;
  }

  private startForce(ms: number): void {
    this.clearSettleTimer();
    this.physicsOn.set(true);
    this.renderOption({ force: true });
    this.settleTimer = setTimeout(() => this.stopForce(), ms);
  }

  private stopForce(): void {
    this.clearSettleTimer();
    this.physicsOn.set(false);
    this.persistPositionsFromChart();
    this.renderOption({ force: false });
  }

  private clearSettleTimer(): void {
    if (this.settleTimer) {
      clearTimeout(this.settleTimer);
      this.settleTimer = null;
    }
  }

  private persistPositionsFromChart(): void {
    if (!this.chart) {
      return;
    }
    try {
      const model = (
        this.chart as unknown as {
          getModel: () => {
            getSeriesByIndex: (i: number) => {
              getData: () => {
                getId: (i: number) => string;
                getItemLayout: (i: number) => number[] | null;
                count: () => number;
              };
            };
          };
        }
      ).getModel();
      const data = model.getSeriesByIndex(0).getData();
      for (let i = 0; i < data.count(); i += 1) {
        const id = String(data.getId(i));
        const layout = data.getItemLayout(i);
        const node = this.nodes.find((n) => n.id === id);
        if (node && layout && layout.length >= 2) {
          node.x = layout[0];
          node.y = layout[1];
        }
      }
    } catch {
      /* keep previous coords */
    }
  }

  private renderOption(opts?: { force?: boolean; keepForce?: boolean; animate?: boolean }): void {
    if (!this.chart) {
      return;
    }
    const dark = this.theme.theme() === 'dark';
    const brand = getComputedStyle(document.documentElement).getPropertyValue('--brand').trim();
    const labelColor = brand || (dark ? '#eaf2ff' : '#0b1a4a');
    const edgeColor = dark ? 'rgba(157, 179, 230, 0.45)' : 'rgba(62, 79, 122, 0.4)';
    const edgeActive = dark ? 'rgba(168, 216, 255, 0.9)' : 'rgba(26, 60, 255, 0.75)';
    const dimNode = dark ? 'rgba(120, 136, 152, 0.28)' : 'rgba(180, 188, 198, 0.4)';
    const focus = this.focusNodeId;
    const neighbors = this.neighborIds;
    const labelsOn = this.showLabels();
    const useForce =
      opts?.force === true || (opts?.keepForce === true && this.physicsOn()) || this.physicsOn();
    const animate = opts?.animate !== false && !prefersReducedMotion();

    const visibleNodes = this.filteredByDensity();
    const visibleIds = new Set(visibleNodes.map((n) => n.id));

    const data = visibleNodes.map((n) => {
      const isFocus = n.id === focus;
      const isNeighbor = neighbors.has(n.id);
      const active = !focus || isFocus || isNeighbor;
      return {
        id: n.id,
        name: n.label,
        x: n.x,
        y: n.y,
        value: n.degree ?? 0,
        category: String(n.type),
        symbolSize: Math.max(18, n.size * (isFocus ? 1.55 : 1.15)),
        cursor: n.type === 'Project' && n.slug ? 'pointer' : 'default',
        itemStyle: {
          color: active ? this.nodeColor(n) : dimNode,
          opacity: active ? 1 : 0.3,
          borderColor: isFocus ? (dark ? '#f0f4f8' : '#fff') : 'transparent',
          borderWidth: isFocus ? 2 : 0,
        },
        label: {
          show: labelsOn || isFocus,
          position: 'right',
          distance: 10,
          color: labelColor,
          fontSize: isFocus ? 13 : 11,
          fontFamily: 'Sora, sans-serif',
          fontWeight: isFocus || n.type === 'Project' || n.type === 'Person' ? 650 : 500,
          backgroundColor: dark ? 'rgba(12, 18, 24, 0.78)' : 'rgba(247, 244, 239, 0.9)',
          padding: [3, 6],
          borderRadius: 0,
        },
        emphasis: {
          focus: 'adjacency',
          label: { show: true },
        },
      };
    });

    const links = this.edges
      .filter((e) => visibleIds.has(e.source) && visibleIds.has(e.target))
      .map((e) => {
        const incident = !focus || e.source === focus || e.target === focus;
        return {
          source: e.source,
          target: e.target,
          lineStyle: {
            color: incident && focus ? edgeActive : edgeColor,
            width: incident && focus ? 2.2 : 1.4,
            opacity: focus && !incident ? 0.08 : 0.55,
            curveness: 0.08,
          },
        };
      });

    try {
      this.chart.setOption(
        {
          backgroundColor: 'transparent',
          animation: animate,
          tooltip: {
            backgroundColor: 'color-mix(in srgb, var(--panel) 75%, transparent)',
            borderColor: 'var(--accent)',
            borderWidth: 1,
            padding: 12,
            textStyle: { color: 'var(--brand)', fontSize: 13, fontFamily: 'system-ui, sans-serif' },
            extraCssText: 'backdrop-filter: blur(12px); border-radius: 0; clip-path: polygon(0 0, calc(100% - 10px) 0, 100% 10px, 100% 100%, 10px 100%, 0 calc(100% - 10px)); box-shadow: 0 4px 16px color-mix(in srgb, var(--accent) 25%, transparent);',
            formatter: (p: unknown) => {
              const params = p as { dataType?: string; data?: { id?: string; name?: string } };
              if (params.dataType !== 'node' || !params.data?.id) {
                return '';
              }
              const node = this.nodes.find((n) => n.id === params.data!.id);
              if (!node) {
                return params.data.name ?? '';
              }
              const community =
                node.community != null
                  ? `<br/><span style="color:var(--ink-muted);font-size:0.8em;text-transform:uppercase;letter-spacing:0.05em;margin-top:4px;display:block;">${this.locale.t('graph.community', { id: node.community })}</span>`
                  : '';
              return `<strong style="color:var(--accent);font-size:1.1em;letter-spacing:0.02em;">${node.label}</strong><br/><span style="color:var(--ink);">${node.type}</span>${community}`;
            },
          },
          series: [
            {
              type: 'graph',
              layout: useForce ? 'force' : 'none',
              coordinateSystem: undefined,
              roam: true,
              draggable: true,
              zoom: 1,
              scaleLimit: { min: 0.35, max: 3.5 },
              focusNodeAdjacency: true,
              data,
              links,
              categories: NODE_KINDS.map((name) => ({ name })),
              labelLayout: {
                hideOverlap: true,
                moveOverlap: 'shiftY',
              },
              lineStyle: {
                color: edgeColor,
                width: 1.4,
                curveness: 0.08,
                opacity: 0.5,
              },
              emphasis: {
                focus: 'adjacency',
                lineStyle: { width: 2.4, opacity: 0.9 },
                label: { show: true },
              },
              force: useForce
                ? {
                    // Long target edge length = more room for labels between nodes.
                    repulsion: 420,
                    gravity: 0.06,
                    edgeLength: [140, 280],
                    friction: 0.35,
                    layoutAnimation: animate,
                  }
                : undefined,
            },
          ],
        },
        { replaceMerge: ['series'] },
      );
    } catch (err) {
      console.error('[graph] setOption failed', err);
      throw err;
    }
    this.scheduleOverlay();
  }

  focusNeighbor(id: string): void {
    this.focusNode(id);
  }

  onMinimapClick(event: MouseEvent): void {
    if (!this.chart) {
      return;
    }
    const svg = event.currentTarget as SVGSVGElement;
    const rect = svg.getBoundingClientRect();
    if (!rect.width || !rect.height) {
      return;
    }
    const nx = (event.clientX - rect.left) / rect.width;
    const ny = (event.clientY - rect.top) / rect.height;
    const x = this.bounds.minX + nx * this.bounds.spanX;
    const y = this.bounds.minY + ny * this.bounds.spanY;
    this.chart.setOption({ series: [{ center: [x, y] }] });
    this.scheduleOverlay();
  }

  private scheduleOverlay(): void {
    if (this.overlayFrame) {
      this.overlayDirty = true;
      return;
    }
    this.overlayFrame = requestAnimationFrame(() => {
      this.overlayFrame = 0;
      this.syncOverlay();
      if (this.overlayDirty) {
        this.overlayDirty = false;
        this.scheduleOverlay();
      }
    });
  }

  private syncOverlay(): void {
    if (!this.chart || !this.nodes.length) {
      this.minimap.set({ dots: [], view: { x: 0, y: 0, w: 100, h: 100 } });
      this.pulse.set(null);
      return;
    }
    const xs = this.nodes.map((node) => node.x);
    const ys = this.nodes.map((node) => node.y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const spanX = maxX - minX || 1;
    const spanY = maxY - minY || 1;
    this.bounds = { minX, minY, spanX, spanY };
    const dots = this.nodes.map((node) => ({
      cx: ((node.x - minX) / spanX) * 100,
      cy: ((node.y - minY) / spanY) * 100,
      color: this.nodeColor(node),
    }));
    let view = { x: 0, y: 0, w: 100, h: 100 };
    try {
      const host = this.canvasHost.nativeElement;
      const origin = this.chart.convertFromPixel({ seriesIndex: 0 }, [0, 0]) as number[] | null;
      const far = this.chart.convertFromPixel({ seriesIndex: 0 }, [host.clientWidth, host.clientHeight]) as
        | number[]
        | null;
      if (origin && far && origin.length >= 2 && far.length >= 2) {
        view = {
          x: ((Math.min(origin[0], far[0]) - minX) / spanX) * 100,
          y: ((Math.min(origin[1], far[1]) - minY) / spanY) * 100,
          w: (Math.abs(far[0] - origin[0]) / spanX) * 100,
          h: (Math.abs(far[1] - origin[1]) / spanY) * 100,
        };
      }
    } catch {
      /* graph coordinate system may not be ready */
    }
    this.minimap.set({ dots, view });
    const current = this.selected();
    const node = current ? this.nodes.find((item) => item.id === current.id) : null;
    if (!node) {
      this.pulse.set(null);
      return;
    }
    try {
      const pixel = this.chart.convertToPixel({ seriesIndex: 0 }, [node.x, node.y]) as number[] | null;
      this.pulse.set(pixel && pixel.length >= 2 ? { x: pixel[0], y: pixel[1] } : null);
    } catch {
      this.pulse.set(null);
    }
  }

  setViewMode(mode: 'graph' | 'list'): void {
    this.viewMode.set(mode);
    if (mode === 'graph') {
      requestAnimationFrame(() => this.fitView());
    }
  }

  setDensity(level: 'all' | 'top10' | 'top20' | 'core'): void {
    this.densityLevel.set(level);
    this.renderOption({ keepForce: true });
  }

  onListNodeClick(node: GraphNodeState): void {
    if (node.slug) {
      void this.router.navigate(['/work', node.slug]);
    } else {
      this.setViewMode('graph');
      setTimeout(() => this.focusNode(node.id), 50);
    }
  }

  private disposeChart(): void {
    this.clearSettleTimer();
    if (this.resizeTimer) {
      clearTimeout(this.resizeTimer);
      this.resizeTimer = null;
    }
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    if (this.chart) {
      try {
        this.chart.off('click');
        this.chart.off('graphRoam');
        this.chart.dispose();
      } catch {
        /* already torn down */
      }
    }
    this.chart = null;
    this.echartsApi = null;
  }

  private teardown(): void {
    this.disposeChart();
    this.focusNodeId = null;
    this.neighborIds = new Set();
    this.selected.set(null);
    this.nodes = [];
    this.edges = [];
  }
}

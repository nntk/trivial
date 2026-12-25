import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  forceCollide,
  forceLink,
  forceManyBody,
  forceSimulation,
  forceX,
  forceY,
  type Simulation,
  type SimulationLinkDatum,
  type SimulationNodeDatum
} from 'd3-force';
import {
  Compass,
  FlaskConical,
  GitBranch,
  Lock,
  Maximize2,
  Search,
  SlidersHorizontal,
  Sparkles,
  Star,
  X,
  ZoomIn,
  ZoomOut
} from 'lucide-react';
import type { CourseData, ExerciseMasteryRecord, Locale, MathCard } from '../types';
import { getCardText, getLocalizedText } from '../utils/helpers';
import { computeNodeLineage, getCourseIndex } from '../utils/courseIndex';
import { getTheoremNodeStatus, type TheoremNodeStatus } from '../utils/mastery';
import { MathText } from '../utils/math';
import { playSlotClick } from '../utils/sfx';
import { getThemeRuntimePalette, type ThemeRuntimePalette } from '../utils/theme';

export interface TheoremGraphProps {
  course: CourseData;
  cardMap: Record<string, MathCard>;
  unlockedSet: Set<string>;
  solvedSet: Set<string>;
  masteryMap: Record<string, ExerciseMasteryRecord>;
  sandboxMode?: boolean;
  highestUnlockedStageIndex?: number;
  locale: Locale;
  t: Record<string, string>;
  onInspectCard: (cardId: string) => void;
  onPracticeStage: (stageId: string) => void;
  onLoadIntoAtelier?: (inputA: string, inputB?: string) => void;
  recentlyUnlockedId?: string | null;
  heightClass?: string;
}

interface GraphNodeMeta {
  id: string;
  card: MathCard;
  stageIndex: number;
  stageId: string;
  depth: number;
  status: TheoremNodeStatus;
  linkedExerciseCount: number;
  flowX: number;
  flowY: number;
  clusterX: number;
  clusterY: number;
}

interface SimNode extends SimulationNodeDatum {
  id: string;
  targetX: number;
  targetY: number;
  x: number;
  y: number;
}

interface SimLink extends SimulationLinkDatum<SimNode> {
  source: string | SimNode;
  target: string | SimNode;
}

interface GraphEdge {
  from: string;
  to: string;
}

interface ClusterInfo {
  stageId: string;
  label: string;
  x: number;
  y: number;
  radius: number;
  color: string;
}

const NODE_W = 148;
const NODE_H = 44;
const FLOW_COL_GAP = 210;
const FLOW_ROW_GAP = 66;
const PAD_X = 64;
const PAD_Y = 64;

const CLUSTER_COLORS = [
  '#38bdf8',
  '#34d399',
  '#fbbf24',
  '#a78bfa',
  '#f472b6',
  '#2dd4bf',
  '#fb923c',
  '#818cf8'
];

// Deterministic ambient starfield for deep-space celestial feel
const BG_STARS = Array.from({ length: 44 }, (_, i) => {
  const s1 = Math.sin(i * 12.9898) * 43758.5453;
  const s2 = Math.sin(i * 78.233 + 1.5) * 43758.5453;
  const rx = s1 - Math.floor(s1);
  const ry = s2 - Math.floor(s2);
  return {
    id: i,
    xPct: (rx * 100).toFixed(2),
    yPct: (ry * 100).toFixed(2),
    r: i % 5 === 0 ? 1.6 : i % 3 === 0 ? 1.15 : 0.8,
    delay: `${((i * 0.37) % 4.5).toFixed(2)}s`
  };
});

function truncateTitle(raw: string, maxLen = 20): string {
  const clean = raw.replace(/\$/g, '').replace(/\\[a-zA-Z]+/g, '').trim();
  return clean.length > maxLen ? `${clean.slice(0, maxLen - 1)}…` : clean;
}

function hashAngle(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 360) * (Math.PI / 180);
}

export function TheoremGraph({
  course,
  cardMap,
  unlockedSet,
  solvedSet,
  masteryMap,
  sandboxMode = true,
  highestUnlockedStageIndex,
  locale,
  t,
  onInspectCard,
  onPracticeStage,
  onLoadIntoAtelier,
  recentlyUnlockedId,
  heightClass = 'h-[560px]'
}: TheoremGraphProps) {
  const [layoutMode, setLayoutMode] = useState<'constellation' | 'flow'>('constellation');
  const [stageFilter, setStageFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | TheoremNodeStatus>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [pinnedId, setPinnedId] = useState<string | null>(null);
  const [showFilters, setShowFilters] = useState<boolean>(false);

  useEffect(() => {
    if (!showFilters) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopImmediatePropagation();
        setShowFilters(false);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [showFilters]);

  const activeGraphFilterCount =
    (statusFilter !== 'ALL' ? 1 : 0) + (stageFilter !== 'ALL' ? 1 : 0);

  const [zoom, setZoom] = useState<number>(0.72);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 40, y: 30 });
  const [positions, setPositions] = useState<Record<string, { x: number; y: number }>>({});
  const [svgSize, setSvgSize] = useState<{ w: number; h: number }>({ w: 920, h: 540 });

  const svgRef = useRef<SVGSVGElement | null>(null);
  const viewportRef = useRef<SVGGElement | null>(null);
  const simRef = useRef<Simulation<SimNode, SimLink> | null>(null);
  const simNodesMapRef = useRef<Map<string, SimNode>>(new Map());
  const draggingNodeRef = useRef<string | null>(null);
  const didDragRef = useRef<boolean>(false);
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<{
    active: boolean;
    startDist: number;
    startZoom: number;
    startPanX: number;
    startPanY: number;
    midX: number;
    midY: number;
  }>({ active: false, startDist: 0, startZoom: 1, startPanX: 0, startPanY: 0, midX: 0, midY: 0 });
  const panDragRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    curX: number;
    curY: number;
  }>({ active: false, pointerId: null, startX: 0, startY: 0, origX: 0, origY: 0, curX: 40, curY: 30 });

  // Track SVG container size via ResizeObserver so minimap viewport & click-to-pan stay accurate
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const measure = () => {
      const w = svg.clientWidth || 920;
      const h = svg.clientHeight || 540;
      setSvgSize((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }
    const ro = new ResizeObserver(measure);
    ro.observe(svg);
    return () => ro.disconnect();
  }, []);

  // Track active theme runtime palette for crisp SVG contrast in both Dark & Light modes
  const [svgPalette, setSvgPalette] = useState<ThemeRuntimePalette>(() => getThemeRuntimePalette());
  const [isLightMode, setIsLightMode] = useState<boolean>(
    () => typeof document !== 'undefined' && document.documentElement.dataset.theme === 'light'
  );

  useEffect(() => {
    if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
    const sync = () => {
      const light = document.documentElement.dataset.theme === 'light';
      setIsLightMode(light);
      setSvgPalette(getThemeRuntimePalette(light ? 'light' : 'dark'));
    };
    sync();
    const mo = new MutationObserver(sync);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => mo.disconnect();
  }, []);

  // Build structural graph topology (independent of locale/mastery so solving exercises or
  // switching languages does not re-run 85 d3-force ticks or reset pan/zoom).
  const { structuralNodes, edges, clustersRaw, flowHeadersRaw, worldBounds } = useMemo(() => {
    const stagesToShow =
      stageFilter === 'ALL'
        ? course.chapterStages
        : course.chapterStages.filter((s) => s.id === stageFilter);

    const depthCache: Record<string, number> = {};
    const recipeByOut = new Map(course.recipes.map((r) => [r.outputCardId, r]));
    const getDepth = (id: string, visited = new Set<string>()): number => {
      if (depthCache[id] !== undefined) return depthCache[id];
      if (visited.has(id)) return 0;
      visited.add(id);
      const r = recipeByOut.get(id);
      if (!r) {
        depthCache[id] = 0;
        return 0;
      }
      const d = 1 + Math.max(getDepth(r.inputs[0], visited), getDepth(r.inputs[1], visited));
      depthCache[id] = d;
      return d;
    };

    const linkedCounts = getCourseIndex(course).linkedExerciseCountByCardId;

    const nodes: Array<Omit<GraphNodeMeta, 'status'>> = [];
    const clusterList: Array<Omit<ClusterInfo, 'label'> & { stage: CourseData['chapterStages'][number] }> = [];
    const colHeaders: Array<{ x: number; stage: CourseData['chapterStages'][number]; stageId: string }> = [];

    let colCursor = 0;
    const colsPerRow = stagesToShow.length <= 2 ? stagesToShow.length : Math.min(4, Math.ceil(stagesToShow.length / 2));
    const CLUSTER_GAP_X = 520;
    const CLUSTER_GAP_Y = 440;

    stagesToShow.forEach((stage, visibleIdx) => {
      const stageIdx = course.chapterStages.findIndex((s) => s.id === stage.id);
      const starters = stage.starterCardIds
        .map((id) => cardMap[id])
        .filter((c): c is MathCard => Boolean(c));
      const theorems = stage.theoremIds
        .map((id) => cardMap[id])
        .filter((c): c is MathCard => Boolean(c))
        .sort((a, b) => getDepth(a.id) - getDepth(b.id));

      const gridCol = visibleIdx % Math.max(1, colsPerRow);
      const gridRow = Math.floor(visibleIdx / Math.max(1, colsPerRow));
      // Slight celestial wave offset so clusters feel organic rather than rigid
      const waveOffsetY = gridCol % 2 === 1 ? 52 : -24;
      const cx = 320 + gridCol * CLUSTER_GAP_X;
      const cy = 270 + gridRow * CLUSTER_GAP_Y + waveOffsetY;

      clusterList.push({
        stageId: stage.id,
        stage,
        x: cx,
        y: cy,
        radius: Math.max(155, Math.min(220, 115 + (starters.length + theorems.length) * 6)),
        color: CLUSTER_COLORS[stageIdx % CLUSTER_COLORS.length]
      });

      const stageStartCol = colCursor;
      const pushCol = (items: MathCard[]) => {
        if (items.length === 0) return;
        const fx = PAD_X + colCursor * FLOW_COL_GAP;
        items.forEach((card, rowIdx) => {
          const depth = getDepth(card.id);
          const angle = hashAngle(card.id);
          const ringR = depth === 0 ? 55 + (rowIdx % 3) * 26 : 115 + Math.min(depth, 4) * 28;
          nodes.push({
            id: card.id,
            card,
            stageIndex: stageIdx,
            stageId: stage.id,
            depth,
            linkedExerciseCount: linkedCounts[card.id] || 0,
            flowX: fx + NODE_W / 2,
            flowY: PAD_Y + rowIdx * FLOW_ROW_GAP + NODE_H / 2,
            clusterX: cx + Math.cos(angle) * ringR,
            clusterY: cy + Math.sin(angle) * ringR
          });
        });
        colCursor += 1;
      };

      const MAX_PER_COL = 10;
      for (let i = 0; i < starters.length; i += MAX_PER_COL) {
        pushCol(starters.slice(i, i + MAX_PER_COL));
      }
      for (let i = 0; i < theorems.length; i += MAX_PER_COL) {
        pushCol(theorems.slice(i, i + MAX_PER_COL));
      }

      if (colCursor > stageStartCol) {
        colHeaders.push({
          x: PAD_X + stageStartCol * FLOW_COL_GAP,
          stage,
          stageId: stage.id
        });
      }
    });

    const nodeIdSet = new Set(nodes.map((m) => m.id));
    const edgeList: GraphEdge[] = [];
    course.recipes.forEach((r) => {
      if (!nodeIdSet.has(r.outputCardId)) return;
      if (nodeIdSet.has(r.inputs[0])) edgeList.push({ from: r.inputs[0], to: r.outputCardId });
      if (nodeIdSet.has(r.inputs[1])) edgeList.push({ from: r.inputs[1], to: r.outputCardId });
    });

    const maxClusterX = Math.max(960, ...clusterList.map((c) => c.x + c.radius + 140));
    const maxClusterY = Math.max(620, ...clusterList.map((c) => c.y + c.radius + 140));
    const maxFlowX = Math.max(900, PAD_X * 2 + Math.max(1, colCursor) * FLOW_COL_GAP);
    const maxFlowY = Math.max(540, PAD_Y * 2 + 10 * FLOW_ROW_GAP);

    return {
      structuralNodes: nodes,
      edges: edgeList,
      clustersRaw: clusterList,
      flowHeadersRaw: colHeaders,
      worldBounds: {
        constellationW: maxClusterX,
        constellationH: maxClusterY,
        flowW: maxFlowX,
        flowH: maxFlowY
      }
    };
  }, [course, cardMap, stageFilter]);

  const clusters: ClusterInfo[] = useMemo(
    () =>
      clustersRaw.map((c) => ({
        stageId: c.stageId,
        label: getLocalizedText(c.stage.shortTitle, locale),
        x: c.x,
        y: c.y,
        radius: c.radius,
        color: c.color
      })),
    [clustersRaw, locale]
  );

  const flowHeaders = useMemo(
    () =>
      flowHeadersRaw.map((h) => ({
        x: h.x,
        label: getLocalizedText(h.stage.shortTitle, locale),
        stageId: h.stageId
      })),
    [flowHeadersRaw, locale]
  );

  const nodeMetas: GraphNodeMeta[] = useMemo(
    () =>
      structuralNodes.map((n) => ({
        ...n,
        status: getTheoremNodeStatus(
          n.id,
          course,
          unlockedSet,
          masteryMap,
          solvedSet,
          sandboxMode,
          highestUnlockedStageIndex
        )
      })),
    [structuralNodes, course, unlockedSet, masteryMap, solvedSet, sandboxMode, highestUnlockedStageIndex]
  );

  // Run live d3-force physics when topology or layoutMode changes
  useEffect(() => {
    if (simRef.current) {
      simRef.current.stop();
      simRef.current = null;
    }

    if (layoutMode === 'flow') {
      const next: Record<string, { x: number; y: number }> = {};
      structuralNodes.forEach((m) => {
        next[m.id] = { x: m.flowX, y: m.flowY };
      });
      setPositions(next);
      return;
    }

    const simNodes: SimNode[] = structuralNodes.map((m) => ({
      id: m.id,
      targetX: m.clusterX,
      targetY: m.clusterY,
      x: m.clusterX,
      y: m.clusterY
    }));
    const nodeLookup = new Map<string, SimNode>();
    simNodes.forEach((n) => nodeLookup.set(n.id, n));
    simNodesMapRef.current = nodeLookup;

    const simLinks: SimLink[] = edges
      .filter((e) => nodeLookup.has(e.from) && nodeLookup.has(e.to))
      .map((e) => ({ source: e.from, target: e.to }));

    const sim = forceSimulation<SimNode>(simNodes)
      .force(
        'link',
        forceLink<SimNode, SimLink>(simLinks)
          .id((d) => d.id)
          .distance(108)
          .strength(0.24)
      )
      .force('charge', forceManyBody<SimNode>().strength(-230).distanceMax(340))
      .force('collide', forceCollide<SimNode>(58).iterations(2))
      .force('x', forceX<SimNode>((d) => d.targetX).strength(0.18))
      .force('y', forceY<SimNode>((d) => d.targetY).strength(0.18))
      .alphaDecay(0.045)
      .velocityDecay(0.42);

    // Pre-settle synchronously so the constellation opens immediately crisp
    sim.stop();
    for (let i = 0; i < 85; i++) {
      sim.tick();
    }

    const snapshot = () => {
      const next: Record<string, { x: number; y: number }> = {};
      simNodes.forEach((n) => {
        next[n.id] = { x: n.x, y: n.y };
      });
      setPositions(next);
    };
    snapshot();

    let rafId = 0;
    sim.on('tick', () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        snapshot();
      });
    });

    simRef.current = sim;

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      sim.stop();
      simRef.current = null;
    };
  }, [structuralNodes, edges, layoutMode]);

  // Fit viewport cleanly when course, stage filter, or layout mode changes
  const resetCamera = useCallback(
    (targetMode: 'constellation' | 'flow' = layoutMode) => {
      const svg = svgRef.current;
      const vw = svg ? svg.clientWidth : 960;
      const vh = svg ? svg.clientHeight : 540;
      const w = targetMode === 'constellation' ? worldBounds.constellationW : worldBounds.flowW;
      const h = targetMode === 'constellation' ? worldBounds.constellationH : worldBounds.flowH;
      const fitZoom = Math.min(1.05, Math.max(0.42, Math.min((vw - 40) / w, (vh - 40) / h)));
      setZoom(+fitZoom.toFixed(2));
      setPan({
        x: Math.round((vw - w * fitZoom) / 2),
        y: Math.round((vh - h * fitZoom) / 2)
      });
    },
    [layoutMode, worldBounds]
  );

  // Reset filters & selection when switching courses so stale stageFilter never renders a blank graph
  useEffect(() => {
    setStageFilter('ALL');
    setStatusFilter('ALL');
    setSearchQuery('');
    setHoveredId(null);
    setPinnedId(null);
  }, [course.courseId]);

  useEffect(() => {
    resetCamera(layoutMode);
  }, [course.courseId, stageFilter, layoutMode, resetCamera]);

  const metaById = useMemo(() => {
    const map = new Map<string, GraphNodeMeta>();
    nodeMetas.forEach((m) => map.set(m.id, m));
    return map;
  }, [nodeMetas]);

  const craftableCount = useMemo(
    () => nodeMetas.filter((m) => m.status === 'craftable').length,
    [nodeMetas]
  );

  // Compute full transitive ancestor & descendant lineage for active star
  const focusId = hoveredId || pinnedId;
  const lineage = useMemo(() => computeNodeLineage(focusId, edges), [focusId, edges]);

  // Search matches for fly-to
  const searchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return nodeMetas
      .filter((m) => {
        const txt = getCardText(m.card, locale);
        return (
          txt.title.toLowerCase().includes(q) ||
          m.card.chapterRef.toLowerCase().includes(q)
        );
      })
      .slice(0, 6);
  }, [searchQuery, nodeMetas, locale]);

  const flyToNode = useCallback(
    (nodeId: string) => {
      const pos = positions[nodeId];
      const svg = svgRef.current;
      if (!pos || !svg) return;
      const vw = svg.clientWidth || 900;
      const vh = svg.clientHeight || 540;
      const targetZoom = 1.05;
      setZoom(targetZoom);
      setPan({
        x: Math.round(vw / 2 - pos.x * targetZoom),
        y: Math.round(vh / 2 - pos.y * targetZoom)
      });
      setPinnedId(nodeId);
      setSearchQuery('');
      playSlotClick('A');
    },
    [positions]
  );

  // Convert screen client coordinates to SVG world coordinates
  const clientToWorld = useCallback(
    (clientX: number, clientY: number) => {
      const svg = svgRef.current;
      if (!svg) return { x: 0, y: 0 };
      const rect = svg.getBoundingClientRect();
      return {
        x: (clientX - rect.left - pan.x) / zoom,
        y: (clientY - rect.top - pan.y) / zoom
      };
    },
    [pan, zoom]
  );

  // Smooth cursor-centered wheel zoom via native non-passive listener (avoids passive preventDefault warnings)
  const zoomPanRef = useRef({ zoom, pan });
  zoomPanRef.current = { zoom, pan };

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onNativeWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = svg.getBoundingClientRect();
      const cursorX = e.clientX - rect.left;
      const cursorY = e.clientY - rect.top;
      const { zoom: curZoom, pan: curPan } = zoomPanRef.current;
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      const nextZoom = Math.min(2.0, Math.max(0.35, +(curZoom * factor).toFixed(3)));
      const scaleRatio = nextZoom / curZoom;
      setZoom(nextZoom);
      setPan({
        x: cursorX - (cursorX - curPan.x) * scaleRatio,
        y: cursorY - (cursorY - curPan.y) * scaleRatio
      });
    };
    svg.addEventListener('wheel', onNativeWheel, { passive: false });
    return () => svg.removeEventListener('wheel', onNativeWheel);
  }, []);

  const handleCanvasPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (draggingNodeRef.current) return;
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events without active pointerId
    }

    if (activePointersRef.current.size === 2) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.max(10, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
      const rect = e.currentTarget.getBoundingClientRect();
      pinchRef.current = {
        active: true,
        startDist: dist,
        startZoom: zoomPanRef.current.zoom,
        startPanX: zoomPanRef.current.pan.x,
        startPanY: zoomPanRef.current.pan.y,
        midX: (pts[0].x + pts[1].x) / 2 - rect.left,
        midY: (pts[0].y + pts[1].y) / 2 - rect.top
      };
      panDragRef.current.active = false;
      didDragRef.current = true;
      return;
    }

    if (activePointersRef.current.size > 1) return;
    didDragRef.current = false;
    panDragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origX: zoomPanRef.current.pan.x,
      origY: zoomPanRef.current.pan.y,
      curX: zoomPanRef.current.pan.x,
      curY: zoomPanRef.current.pan.y
    };
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }
    const dragId = draggingNodeRef.current;
    if (dragId && layoutMode === 'constellation') {
      didDragRef.current = true;
      const world = clientToWorld(e.clientX, e.clientY);
      const sn = simNodesMapRef.current.get(dragId);
      if (sn) {
        sn.fx = world.x;
        sn.fy = world.y;
      }
      return;
    }

    if (pinchRef.current.active && activePointersRef.current.size >= 2) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.max(10, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
      const nextZoom = Math.min(
        2.0,
        Math.max(0.35, +(pinchRef.current.startZoom * (dist / pinchRef.current.startDist)).toFixed(3))
      );
      const scaleRatio = nextZoom / pinchRef.current.startZoom;
      const nextPan = {
        x: pinchRef.current.midX - (pinchRef.current.midX - pinchRef.current.startPanX) * scaleRatio,
        y: pinchRef.current.midY - (pinchRef.current.midY - pinchRef.current.startPanY) * scaleRatio
      };
      zoomPanRef.current = { zoom: nextZoom, pan: nextPan };
      if (viewportRef.current) {
        viewportRef.current.setAttribute(
          'transform',
          `translate(${nextPan.x}, ${nextPan.y}) scale(${nextZoom})`
        );
      }
      return;
    }

    if (!panDragRef.current.active || panDragRef.current.pointerId !== e.pointerId) return;
    const dx = e.clientX - panDragRef.current.startX;
    const dy = e.clientY - panDragRef.current.startY;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) didDragRef.current = true;
    const nextX = panDragRef.current.origX + dx;
    const nextY = panDragRef.current.origY + dy;
    panDragRef.current.curX = nextX;
    panDragRef.current.curY = nextY;
    // Update SVG transform directly during drag to avoid 60fps 100-node React reconciliation
    if (viewportRef.current) {
      viewportRef.current.setAttribute(
        'transform',
        `translate(${nextX}, ${nextY}) scale(${zoomPanRef.current.zoom})`
      );
    }
  };

  const handleCanvasPointerUp = useCallback((e?: PointerEvent | React.PointerEvent<SVGSVGElement>) => {
    if (e && 'pointerId' in e) {
      activePointersRef.current.delete(e.pointerId);
    } else {
      activePointersRef.current.clear();
    }
    if (pinchRef.current.active && activePointersRef.current.size < 2) {
      pinchRef.current.active = false;
      setZoom(zoomPanRef.current.zoom);
      setPan(zoomPanRef.current.pan);
    }
    const dragId = draggingNodeRef.current;
    if (dragId) {
      const sn = simNodesMapRef.current.get(dragId);
      if (sn) {
        sn.fx = null;
        sn.fy = null;
      }
      if (simRef.current) {
        simRef.current.alphaTarget(0);
      }
      draggingNodeRef.current = null;
    }
    if (panDragRef.current.active) {
      const committed = { x: panDragRef.current.curX, y: panDragRef.current.curY };
      panDragRef.current.active = false;
      panDragRef.current.pointerId = null;
      setPan(committed);
    }
  }, []);

  // Ensure releasing a drag outside the SVG never leaves d3-force spinning forever
  useEffect(() => {
    const onBlur = () => handleCanvasPointerUp();
    window.addEventListener('pointerup', handleCanvasPointerUp);
    window.addEventListener('pointercancel', handleCanvasPointerUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('pointerup', handleCanvasPointerUp);
      window.removeEventListener('pointercancel', handleCanvasPointerUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [handleCanvasPointerUp]);

  const handleNodePointerDown = (e: React.PointerEvent, nodeId: string) => {
    if (layoutMode !== 'constellation') return;
    e.stopPropagation();
    didDragRef.current = false;
    draggingNodeRef.current = nodeId;
    try {
      svgRef.current?.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events
    }
    const sn = simNodesMapRef.current.get(nodeId);
    if (sn) {
      sn.fx = sn.x;
      sn.fy = sn.y;
    }
    if (simRef.current) {
      simRef.current.alphaTarget(0.24).restart();
    }
  };

  const pinnedNode = pinnedId ? metaById.get(pinnedId) || null : null;
  const pinnedRecipe = pinnedNode
    ? course.recipes.find((r) => r.outputCardId === pinnedNode.id) || null
    : null;

  const worldW =
    layoutMode === 'constellation' ? worldBounds.constellationW : worldBounds.flowW;
  const worldH =
    layoutMode === 'constellation' ? worldBounds.constellationH : worldBounds.flowH;

  // Minimap metrics
  const miniW = 148;
  const miniH = 92;
  const miniScale = Math.min((miniW - 10) / worldW, (miniH - 10) / worldH);
  const svgW = svgSize.w;
  const svgH = svgSize.h;
  const viewRectX = (-pan.x / zoom) * miniScale + 5;
  const viewRectY = (-pan.y / zoom) * miniScale + 5;
  const viewRectW = (svgW / zoom) * miniScale;
  const viewRectH = (svgH / zoom) * miniScale;

  const handleMinimapClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const mx = (e.clientX - rect.left - 5) / miniScale;
    const my = (e.clientY - rect.top - 5) / miniScale;
    setPan({
      x: Math.round(svgW / 2 - mx * zoom),
      y: Math.round(svgH / 2 - my * zoom)
    });
  };

  return (
    <div className="space-y-2.5">
      {/* Single Slim Observatory Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 relative">
        {/* Left: Layout Mode Toggle + Search */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-subtle p-0.5 border border-line-subtle">
            <button
              type="button"
              onClick={() => setLayoutMode('constellation')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition ${
                layoutMode === 'constellation'
                  ? 'bg-elevated text-ink font-semibold border border-line shadow-sm'
                  : 'border border-transparent text-ink-muted hover:text-ink'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{t.constellationMode}</span>
            </button>
            <button
              type="button"
              onClick={() => setLayoutMode('flow')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition ${
                layoutMode === 'flow'
                  ? 'bg-elevated text-ink font-semibold border border-line shadow-sm'
                  : 'border border-transparent text-ink-muted hover:text-ink'
              }`}
            >
              <GitBranch className="w-3.5 h-3.5" />
              <span>{t.chapterFlowMode}</span>
            </button>
          </div>

          {/* Search & Fly-To */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-ink-muted absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.constellationSearchPlaceholder}
              className="w-44 sm:w-56 pl-8 pr-6 py-1.5 rounded-xl bg-surface border border-line-subtle text-base sm:text-xs text-ink placeholder-slate-400 focus:outline-none focus:border-line-strong"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label={t.close}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink"
              >
                <X className="w-3 h-3" />
              </button>
            )}
            {searchMatches.length > 0 && (
              <div className="absolute left-0 top-9 z-30 w-64 rounded-xl bg-surface border border-line shadow-xl p-1 space-y-0.5">
                {searchMatches.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => flyToNode(m.id)}
                    className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-subtle flex items-center justify-between gap-2 text-xs transition"
                  >
                    <span className="truncate text-ink font-medium">
                      {truncateTitle(getCardText(m.card, locale).title, 28)}
                    </span>
                    <span className="text-[10px] font-mono text-ink-muted shrink-0">
                      {m.card.chapterRef}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: Quick Craftable Toggle + Unified Filters Popover */}
        <div className="flex items-center gap-1.5">
          {craftableCount > 0 && (
            <button
              type="button"
              aria-pressed={statusFilter === 'craftable'}
              onClick={() =>
                setStatusFilter((cur) => (cur === 'craftable' ? 'ALL' : 'craftable'))
              }
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium border transition ${
                statusFilter === 'craftable'
                  ? 'bg-brand/15 text-brand-text border-brand/40 font-semibold'
                  : 'bg-surface text-ink-secondary border-line-subtle hover:border-line hover:text-ink'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-brand" />
              <span>
                {t.graphCraftable} ({craftableCount})
              </span>
            </button>
          )}

          <button
            type="button"
            aria-expanded={showFilters}
            aria-haspopup="dialog"
            onClick={() => setShowFilters((o) => !o)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium border transition ${
              showFilters || activeGraphFilterCount > 0
                ? 'bg-elevated text-ink border-line shadow-sm font-semibold'
                : 'bg-surface text-ink-secondary border-line-subtle hover:border-line hover:text-ink'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>{t.filtersBtn || 'Filters'}</span>
            {activeGraphFilterCount > 0 && (
              <span className="text-[10px] font-mono font-semibold px-1.5 rounded-full bg-brand/20 text-brand-text">
                {activeGraphFilterCount}
              </span>
            )}
          </button>
        </div>

        {/* Consolidated Status & Chapter Filter Popover */}
        {showFilters && (
          <>
            <div
              className="fixed inset-0 z-30"
              onClick={() => setShowFilters(false)}
              aria-hidden="true"
            />
            <div
              role="dialog"
              aria-label={t.filtersBtn || 'Filters'}
              className="absolute right-0 top-10 z-40 w-[min(22rem,calc(100vw-1.5rem))] rounded-2xl bg-surface border border-line shadow-xl p-4 space-y-3.5 animate-pop"
            >
              <div className="flex items-center justify-between pb-2 border-b border-line-subtle">
                <span className="text-xs font-semibold text-ink inline-flex items-center gap-1.5">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-ink-muted" />
                  <span>{t.filtersBtn || 'Filters'}</span>
                </span>
                <div className="flex items-center gap-2">
                  {activeGraphFilterCount > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setStatusFilter('ALL');
                        setStageFilter('ALL');
                        setPinnedId(null);
                      }}
                      className="text-[11px] font-medium text-ink-muted hover:text-ink underline"
                    >
                      {t.clearFiltersBtn || 'Clear filters'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowFilters(false)}
                    aria-label={t.close}
                    className="p-1 rounded-md text-ink-muted hover:text-ink hover:bg-subtle transition"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-[11px] font-medium text-ink-muted">
                  {t.filterStatusLabel || 'Status'}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'ALL', label: t.constellationAll, Icon: null },
                      { id: 'craftable', label: t.graphCraftable, Icon: Sparkles, count: craftableCount },
                      { id: 'mastered', label: t.masteryMastered, Icon: Star },
                      { id: 'locked', label: t.bossLocked, Icon: Lock }
                    ] as const
                  ).map((f) => {
                    const Icon = f.Icon;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setStatusFilter(f.id)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition inline-flex items-center gap-1.5 ${
                          statusFilter === f.id
                            ? 'bg-elevated text-ink font-semibold border-line shadow-sm'
                            : 'bg-subtle text-ink-muted border-line-subtle hover:text-ink'
                        }`}
                      >
                        {Icon && <Icon className="w-3 h-3" />}
                        <span>
                          {f.label}
                          {'count' in f && f.count > 0 ? ` (${f.count})` : ''}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5 pt-1 border-t border-line-subtle">
                <div className="text-[11px] font-medium text-ink-muted">
                  {t.filterChapterLabel || 'Chapter'}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setStageFilter('ALL');
                      setPinnedId(null);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition ${
                      stageFilter === 'ALL'
                        ? 'bg-elevated text-ink font-semibold border-line shadow-sm'
                        : 'bg-subtle text-ink-muted border-line-subtle hover:text-ink'
                    }`}
                  >
                    {t.allChapters}
                  </button>
                  {course.chapterStages.map((st, idx) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => {
                        setStageFilter(st.id);
                        setPinnedId(null);
                      }}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border transition ${
                        stageFilter === st.id
                          ? 'bg-elevated text-ink font-semibold border-line shadow-sm'
                          : 'bg-subtle text-ink-muted border-line-subtle hover:text-ink'
                      }`}
                    >
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: CLUSTER_COLORS[idx % CLUSTER_COLORS.length] }}
                      />
                      <span>{getLocalizedText(st.shortTitle, locale)}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Interactive Celestial SVG Observatory */}
      <div
        className={`relative rounded-2xl border border-line bg-[var(--graph-bg)] overflow-hidden ${heightClass} select-none shadow-sm`}
        style={{
          backgroundImage:
            'radial-gradient(circle at 30% 20%, rgba(56, 189, 248, 0.05), transparent 45%), radial-gradient(circle at 75% 75%, rgba(245, 158, 11, 0.045), transparent 45%)'
        }}
      >
        {/* Floating Legend Pill (Top-Left inside canvas) */}
        <div className="absolute top-3 left-3 z-20 flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-1.5 rounded-xl bg-surface/85 border border-line-subtle backdrop-blur-md text-[11px] text-ink-secondary pointer-events-none">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-amber-400" />
            <span>{t.masteryMastered}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            <span>{t.graphDiscovered}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full border border-dashed border-amber-400 bg-amber-500/30" />
            <span>{t.graphCraftable}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-line-strong" />
            <span>{t.bossLocked}</span>
          </span>
          <span className="hidden xl:inline-flex items-center gap-1 text-ink-muted pl-2 border-l border-line-subtle">
            <Compass className="w-3 h-3" />
            <span>{t.constellationDragHint}</span>
          </span>
        </div>

        {/* Floating Zoom Controls (Top-Right inside canvas — never collides with Star Inspector) */}
        <div className="absolute top-3 right-3 z-20 flex items-center gap-1 p-1 rounded-xl bg-surface/85 border border-line-subtle backdrop-blur-md shadow-sm">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.35, +(z - 0.14).toFixed(2)))}
            className="w-7 h-7 rounded-lg hover:bg-elevated text-ink-secondary hover:text-ink flex items-center justify-center transition"
            title="Zoom out"
            aria-label="Zoom out"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="text-[11px] font-mono text-ink-muted w-9 text-center tabular-nums">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.0, +(z + 0.14).toFixed(2)))}
            className="w-7 h-7 rounded-lg hover:bg-elevated text-ink-secondary hover:text-ink flex items-center justify-center transition"
            title="Zoom in"
            aria-label="Zoom in"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setPinnedId(null);
              resetCamera(layoutMode);
            }}
            className="h-7 px-2 rounded-lg hover:bg-elevated text-ink-secondary hover:text-ink text-[11px] font-medium flex items-center gap-1 border-l border-line-subtle transition"
            title={t.graphResetView}
          >
            <Maximize2 className="w-3 h-3" />
            <span className="hidden sm:inline">{t.graphResetView}</span>
          </button>
        </div>
        {/* Ambient Twinkling Deep-Space Starfield */}
        <svg className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true">
          {BG_STARS.map((st) => (
            <circle
              key={st.id}
              cx={`${st.xPct}%`}
              cy={`${st.yPct}%`}
              r={st.r}
              fill="#cbd5e1"
              className="constellation-twinkle"
              style={{ animationDelay: st.delay }}
            />
          ))}
        </svg>

        <svg
          ref={svgRef}
          tabIndex={0}
          aria-label={t.constellationTab}
          className="relative w-full h-full cursor-grab active:cursor-grabbing touch-none focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand/60"
          onPointerDown={handleCanvasPointerDown}
          onPointerMove={handleCanvasPointerMove}
          onPointerUp={handleCanvasPointerUp}
          onPointerCancel={handleCanvasPointerUp}
          onKeyDown={(e) => {
            if (e.target !== e.currentTarget) return;
            const step = 48;
            if (e.key === 'ArrowLeft') { e.preventDefault(); setPan((p) => ({ ...p, x: p.x + step })); }
            else if (e.key === 'ArrowRight') { e.preventDefault(); setPan((p) => ({ ...p, x: p.x - step })); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setPan((p) => ({ ...p, y: p.y + step })); }
            else if (e.key === 'ArrowDown') { e.preventDefault(); setPan((p) => ({ ...p, y: p.y - step })); }
            else if (e.key === '+' || e.key === '=') { e.preventDefault(); setZoom((z) => Math.min(2.0, +(z * 1.15).toFixed(2))); }
            else if (e.key === '-') { e.preventDefault(); setZoom((z) => Math.max(0.35, +(z * 0.87).toFixed(2))); }
            else if (e.key === '0') { e.preventDefault(); resetCamera(layoutMode); }
          }}
          onClick={() => {
            if (!didDragRef.current) setPinnedId(null);
          }}
        >
          <defs>
            {clusters.map((cl) => (
              <radialGradient key={`neb-${cl.stageId}`} id={`neb-${cl.stageId}`}>
                <stop offset="0%" stopColor={cl.color} stopOpacity="0.14" />
                <stop offset="55%" stopColor={cl.color} stopOpacity="0.045" />
                <stop offset="100%" stopColor={cl.color} stopOpacity="0" />
              </radialGradient>
            ))}
          </defs>

          <g ref={viewportRef} transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
            {/* Chapter Nebula Halos (Constellation Mode) */}
            {layoutMode === 'constellation' &&
              clusters.map((cl) => (
                <g key={`cluster-${cl.stageId}`} className="pointer-events-none">
                  <circle cx={cl.x} cy={cl.y} r={cl.radius} fill={`url(#neb-${cl.stageId})`} />
                  <circle
                    cx={cl.x}
                    cy={cl.y}
                    r={cl.radius * 0.72}
                    fill="none"
                    stroke={cl.color}
                    strokeOpacity={0.12}
                    strokeDasharray="4 8"
                  />
                  <text
                    x={cl.x}
                    y={cl.y - cl.radius + 18}
                    textAnchor="middle"
                    fill={cl.color}
                    fillOpacity={0.78}
                    fontSize={12}
                    fontWeight={800}
                    className="uppercase tracking-widest"
                  >
                    {cl.label}
                  </text>
                </g>
              ))}

            {/* Stage Column Headers (Chapter Flow Mode) */}
            {layoutMode === 'flow' &&
              flowHeaders.map((col) => (
                <text
                  key={`${col.stageId}-${col.x}`}
                  x={col.x}
                  y={32}
                  fill={svgPalette.graphLabelMuted}
                  fontSize={12}
                  fontWeight={700}
                  className="uppercase tracking-wider pointer-events-none"
                >
                  {col.label}
                </text>
              ))}

            {/* Dependency Arcs + Animated Energy Streams */}
            {edges.map((e, idx) => {
              const p1 = positions[e.from];
              const p2 = positions[e.to];
              const dstMeta = metaById.get(e.to);
              if (!p1 || !p2 || !dstMeta) return null;

              const key = `${e.from}->${e.to}`;
              const isUp = lineage.upstreamEdges.has(key);
              const isDown = lineage.downstreamEdges.has(key);
              const isHighlighted = isUp || isDown;
              const dimmed = focusId !== null && !isHighlighted;

              let d: string;
              if (layoutMode === 'flow') {
                const x1 = p1.x + NODE_W / 2;
                const y1 = p1.y;
                const x2 = p2.x - NODE_W / 2;
                const y2 = p2.y;
                const midX = (x1 + x2) / 2;
                d = `M ${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${x2} ${y2}`;
              } else {
                const dx = p2.x - p1.x;
                const dy = p2.y - p1.y;
                const cx = (p1.x + p2.x) / 2 - dy * 0.14;
                const cy = (p1.y + p2.y) / 2 + dx * 0.14;
                d = `M ${p1.x} ${p1.y} Q ${cx} ${cy} ${p2.x} ${p2.y}`;
              }

              const baseStroke = isUp
                ? '#fbbf24'
                : isDown
                ? '#34d399'
                : dstMeta.status === 'mastered'
                ? 'rgba(251, 191, 36, 0.36)'
                : dstMeta.status === 'discovered'
                ? 'rgba(52, 211, 153, 0.28)'
                : dstMeta.status === 'craftable'
                ? 'rgba(245, 158, 11, 0.32)'
                : 'rgba(100, 116, 139, 0.17)';

              // Only animate edge-flow strokes on actively focused/highlighted lineage edges
              // to eliminate 50-150 simultaneous idle CPU stroke-dashoffset repaints.
              const showFlow = isHighlighted;

              return (
                <g key={`${key}-${idx}`} opacity={dimmed ? 0.12 : 1}>
                  <path
                    d={d}
                    fill="none"
                    stroke={baseStroke}
                    strokeWidth={isHighlighted ? 2.5 : 1.25}
                  />
                  {showFlow && (
                    <path
                      d={d}
                      fill="none"
                      stroke={isUp ? '#fde68a' : isDown ? '#6ee7b7' : dstMeta.status === 'mastered' ? '#fbbf24' : '#34d399'}
                      strokeWidth={isHighlighted ? 2.4 : 1.35}
                      strokeLinecap="round"
                      opacity={isHighlighted ? 0.95 : 0.45}
                      className={isHighlighted ? 'constellation-edge-flow-fast' : 'constellation-edge-flow'}
                    />
                  )}
                </g>
              );
            })}

            {/* Star Nodes + Crisp Pill Labels */}
            {nodeMetas.map((node) => {
              const pos = positions[node.id];
              if (!pos) return null;

              const title = truncateTitle(getCardText(node.card, locale).title, 20);
              const isFocus = focusId === node.id;
              const isAncestor = lineage.ancestors.has(node.id);
              const isDescendant = lineage.descendants.has(node.id);
              const isRecent = recentlyUnlockedId === node.id;
              const matchesStatus = statusFilter === 'ALL' || node.status === statusFilter;
              const dimmed =
                !matchesStatus || (focusId !== null && !isFocus && !isAncestor && !isDescendant);

              let starColor = isLightMode ? '#64748b' : '#475569';
              let pillFill = isLightMode ? 'rgba(255, 255, 255, 0.94)' : 'rgba(15, 23, 42, 0.88)';
              let pillStroke = svgPalette.graphNodeStroke;
              let textFill = svgPalette.graphLabelMuted;
              let strokeDasharray: string | undefined;

              if (node.status === 'mastered') {
                starColor = isLightMode ? '#d97706' : '#fbbf24';
                pillFill = isLightMode ? 'rgba(254, 243, 199, 0.96)' : 'rgba(120, 53, 15, 0.52)';
                pillStroke = starColor;
                textFill = isLightMode ? '#92400e' : '#fef3c7';
              } else if (node.status === 'discovered') {
                starColor =
                  node.card.category === 'axiom'
                    ? isLightMode ? '#0284c7' : '#38bdf8'
                    : node.card.category === 'catalyst'
                    ? isLightMode ? '#d97706' : '#f59e0b'
                    : isLightMode ? '#059669' : '#34d399';
                pillFill =
                  node.card.category === 'axiom'
                    ? isLightMode ? 'rgba(224, 242, 254, 0.96)' : 'rgba(12, 74, 110, 0.52)'
                    : node.card.category === 'catalyst'
                    ? isLightMode ? 'rgba(254, 243, 199, 0.96)' : 'rgba(120, 53, 15, 0.45)'
                    : isLightMode ? 'rgba(209, 250, 229, 0.96)' : 'rgba(6, 78, 59, 0.56)';
                pillStroke = starColor;
                textFill = svgPalette.graphLabel;
              } else if (node.status === 'craftable') {
                starColor = isLightMode ? '#d97706' : '#f59e0b';
                pillFill = isLightMode ? 'rgba(255, 251, 235, 0.96)' : 'rgba(120, 53, 15, 0.28)';
                pillStroke = starColor;
                textFill = isLightMode ? '#b45309' : '#fde68a';
                strokeDasharray = '4 3';
              }

              const isGlowing =
                isFocus || isRecent || node.status === 'mastered' || node.status === 'craftable';

              return (
                <g
                  key={node.id}
                  role="button"
                  tabIndex={0}
                  aria-label={getCardText(node.card, locale).title}
                  transform={`translate(${pos.x}, ${pos.y})`}
                  opacity={dimmed ? 0.18 : 1}
                  className="cursor-pointer transition-opacity duration-150 focus:outline-none"
                  onMouseEnter={() => setHoveredId(node.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  onPointerDown={(e) => handleNodePointerDown(e, node.id)}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    flyToNode(node.id);
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (didDragRef.current) return;
                    playSlotClick('A');
                    setPinnedId(node.id);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      playSlotClick('A');
                      setPinnedId(node.id);
                    }
                  }}
                >
                  {/* Craftable or Recently Unlocked Pulsing Beacon Ring */}
                  {(node.status === 'craftable' || isRecent) && (
                    <circle
                      cx={0}
                      cy={layoutMode === 'constellation' ? -14 : 0}
                      r={layoutMode === 'constellation' ? 16 : 26}
                      fill="none"
                      stroke={isRecent ? '#34d399' : '#fbbf24'}
                      strokeWidth={1.8}
                      className="constellation-pulse pointer-events-none"
                    />
                  )}

                  {/* Celestial Star Glyph (Constellation Mode) */}
                  {layoutMode === 'constellation' && (
                    <g transform="translate(0, -14)">
                      {isGlowing && (
                        <circle
                          r={11.5}
                          fill={node.status === 'discovered' && node.card.category === 'theorem' ? '#34d399' : '#fbbf24'}
                          fillOpacity={isLightMode ? 0.14 : 0.2}
                          className="pointer-events-none"
                        />
                      )}
                      {node.card.category === 'axiom' ? (
                        <polygon
                          points="0,-8 7,0 0,8 -7,0"
                          fill={starColor}
                          stroke={isFocus ? (isLightMode ? '#0f172a' : '#ffffff') : '#0f172a'}
                          strokeWidth={1.2}
                        />
                      ) : node.card.category === 'catalyst' ? (
                        <polygon
                          points="0,-9 2.6,-2.6 9,0 2.6,2.6 0,9 -2.6,2.6 -9,0 -2.6,-2.6"
                          fill={starColor}
                          stroke={isFocus ? (isLightMode ? '#0f172a' : '#ffffff') : '#0f172a'}
                          strokeWidth={1}
                        />
                      ) : (
                        <>
                          {node.status === 'mastered' && (
                            <circle
                              r={10.5}
                              fill="none"
                              stroke="#fbbf24"
                              strokeWidth={1.2}
                              strokeOpacity={0.75}
                            />
                          )}
                          <circle
                            r={isFocus ? 7.5 : 6.2}
                            fill={starColor}
                            stroke={isFocus ? (isLightMode ? '#0f172a' : '#ffffff') : '#0f172a'}
                            strokeWidth={1.4}
                          />
                        </>
                      )}
                    </g>
                  )}

                  {/* Compact Readable Label Pill (preserves svg g rect structure) */}
                  <rect
                    x={-NODE_W / 2}
                    y={layoutMode === 'constellation' ? -2 : -NODE_H / 2}
                    width={NODE_W}
                    height={layoutMode === 'constellation' ? 32 : NODE_H}
                    rx={9}
                    fill={pillFill}
                    stroke={
                      isFocus
                        ? isLightMode ? '#0f172a' : '#ffffff'
                        : isAncestor
                        ? '#fbbf24'
                        : isDescendant
                        ? '#34d399'
                        : pillStroke
                    }
                    strokeWidth={isFocus || isAncestor || isDescendant || isRecent ? 2 : 1.15}
                    strokeDasharray={strokeDasharray}
                  />

                  {layoutMode === 'constellation' ? (
                    <>
                      <text
                        x={0}
                        y={11}
                        textAnchor="middle"
                        fill={svgPalette.graphLabelMuted}
                        fontSize={8.5}
                        fontWeight={700}
                      >
                        {node.card.chapterRef}
                        {node.status === 'mastered'
                          ? ' ★'
                          : node.status === 'craftable'
                          ? ' ✦'
                          : ''}
                      </text>
                      <text
                        x={0}
                        y={24}
                        textAnchor="middle"
                        fill={textFill}
                        fontSize={10.5}
                        fontWeight={700}
                      >
                        {node.status === 'locked' ? `🔒 ${title}` : title}
                      </text>
                    </>
                  ) : (
                    <>
                      <text
                        x={-NODE_W / 2 + 9}
                        y={-NODE_H / 2 + 15}
                        fill={svgPalette.graphLabelMuted}
                        fontSize={9}
                        fontWeight={600}
                      >
                        {node.card.chapterRef}
                        {node.status === 'mastered'
                          ? ' ★'
                          : node.status === 'craftable'
                          ? ' ✦'
                          : ''}
                      </text>
                      <text
                        x={-NODE_W / 2 + 9}
                        y={-NODE_H / 2 + 31}
                        fill={textFill}
                        fontSize={10.8}
                        fontWeight={700}
                      >
                        {node.status === 'locked' ? `🔒 ${title}` : title}
                      </text>
                    </>
                  )}
                </g>
              );
            })}
          </g>
        </svg>

        {/* Interactive Minimap (Bottom-Left) */}
        <div className="hidden sm:block absolute bottom-3 left-3 rounded-xl bg-slate-950/85 border border-slate-800/90 p-1 shadow-xl backdrop-blur-md">
          <svg
            width={miniW}
            height={miniH}
            className="cursor-crosshair block"
            onClick={handleMinimapClick}
          >
            {nodeMetas.map((m) => {
              const p = positions[m.id];
              if (!p) return null;
              const fill =
                m.status === 'mastered'
                  ? '#fbbf24'
                  : m.status === 'discovered'
                  ? '#34d399'
                  : m.status === 'craftable'
                  ? '#f59e0b'
                  : '#475569';
              return (
                <circle
                  key={`mini-${m.id}`}
                  cx={p.x * miniScale + 5}
                  cy={p.y * miniScale + 5}
                  r={m.status === 'craftable' ? 2.4 : 1.7}
                  fill={fill}
                />
              );
            })}
            <rect
              x={Math.max(1, viewRectX)}
              y={Math.max(1, viewRectY)}
              width={Math.min(miniW - 2, Math.max(14, viewRectW))}
              height={Math.min(miniH - 2, Math.max(10, viewRectH))}
              rx={3}
              fill="rgba(56, 189, 248, 0.12)"
              stroke="#38bdf8"
              strokeWidth={1}
            />
          </svg>
        </div>

        {/* Floating Star Inspector Panel (Bottom-Right) */}
        {pinnedNode && (
          <div className="animate-pop absolute bottom-3 left-3 right-3 sm:left-auto sm:right-3 sm:w-80 max-w-sm rounded-2xl bg-surface/95 border border-line p-3.5 shadow-xl backdrop-blur-md text-xs space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span
                className={`font-semibold px-2 py-0.5 rounded-full text-[11px] border ${
                  pinnedNode.status === 'mastered'
                    ? 'bg-brand/15 text-brand-text border-brand/35'
                    : pinnedNode.status === 'discovered'
                    ? 'bg-success/15 text-success border-success/35'
                    : pinnedNode.status === 'craftable'
                    ? 'bg-brand/15 text-brand-text border-brand/35'
                    : 'bg-subtle text-ink-muted border-line-subtle'
                }`}
              >
                {pinnedNode.status === 'mastered'
                  ? t.masteryMastered
                  : pinnedNode.status === 'discovered'
                  ? t.graphDiscovered
                  : pinnedNode.status === 'craftable'
                  ? t.graphCraftable
                  : t.bossLocked}
              </span>
              <button
                type="button"
                onClick={() => setPinnedId(null)}
                className="text-ink-muted hover:text-ink p-0.5 rounded"
                aria-label={t.close}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <div className="text-[10px] font-mono text-ink-muted">
                {pinnedNode.card.chapterRef}
              </div>
              <div className="text-sm font-semibold text-ink leading-snug">
                <MathText content={getCardText(pinnedNode.card, locale).title} />
              </div>
            </div>

            {/* Lineage Summary Counters */}
            <div className="flex items-center gap-2 text-[11px]">
              <span className="px-2 py-0.5 rounded-md bg-subtle border border-line-subtle text-ink-secondary">
                ↑ {t.constellationUpstream}: <b className="text-ink">{lineage.ancestors.size}</b>
              </span>
              <span className="px-2 py-0.5 rounded-md bg-subtle border border-line-subtle text-ink-secondary">
                ↓ {t.constellationDownstream}: <b className="text-ink">{lineage.descendants.size}</b>
              </span>
            </div>

            {/* Recipe Ingredients */}
            {pinnedRecipe && (
              <div className="rounded-xl bg-subtle/80 border border-line-subtle p-2.5 space-y-1.5">
                <div className="text-[10px] uppercase tracking-wider font-medium text-ink-muted">
                  {t.craftedFrom}
                </div>
                <div className="flex flex-wrap items-center gap-1 text-[11px]">
                  {pinnedRecipe.inputs.map((inpId, idx) => {
                    const has = unlockedSet.has(inpId);
                    const c = cardMap[inpId];
                    return (
                      <React.Fragment key={`${inpId}-${idx}`}>
                        {idx === 1 && <span className="text-ink-muted font-bold">+</span>}
                        <span
                          className={`px-1.5 py-0.5 rounded border ${
                            has
                              ? 'bg-success/12 border-success/35 text-success'
                              : 'bg-surface border-line-subtle text-ink-muted'
                          }`}
                        >
                          {c ? truncateTitle(getCardText(c, locale).title, 22) : inpId}
                        </span>
                      </React.Fragment>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex items-center gap-2">
              {pinnedNode.status === 'craftable' && pinnedRecipe && onLoadIntoAtelier && (
                <button
                  type="button"
                  onClick={() =>
                    onLoadIntoAtelier(pinnedRecipe.inputs[0], pinnedRecipe.inputs[1])
                  }
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg bg-brand text-ink-inverse font-semibold hover:opacity-95 transition"
                >
                  <FlaskConical className="w-3.5 h-3.5" />
                  <span>{t.constellationLoadAtelier}</span>
                </button>
              )}
              {(pinnedNode.status === 'discovered' || pinnedNode.status === 'mastered') && (
                <button
                  type="button"
                  onClick={() => onInspectCard(pinnedNode.id)}
                  className="flex-1 py-1.5 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold transition"
                >
                  {t.inspectBtn}
                </button>
              )}
              <button
                type="button"
                onClick={() => onPracticeStage(pinnedNode.stageId)}
                className="py-1.5 px-3 rounded-lg bg-subtle hover:bg-elevated text-ink-secondary hover:text-ink font-medium border border-line-subtle transition"
              >
                {t.practiceChapterBtn} →
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

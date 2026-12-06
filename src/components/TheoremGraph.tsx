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
  Maximize2,
  Search,
  Sparkles,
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

  const [zoom, setZoom] = useState<number>(0.72);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 40, y: 30 });
  const [positions, setPositions] = useState<Record<string, { x: number; y: number }>>({});

  const svgRef = useRef<SVGSVGElement | null>(null);
  const simRef = useRef<Simulation<SimNode, SimLink> | null>(null);
  const simNodesMapRef = useRef<Map<string, SimNode>>(new Map());
  const draggingNodeRef = useRef<string | null>(null);
  const didDragRef = useRef<boolean>(false);
  const panDragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  }>({ active: false, startX: 0, startY: 0, origX: 0, origY: 0 });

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
    didDragRef.current = false;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events without active pointerId
    }
    panDragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: pan.x,
      origY: pan.y
    };
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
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
    if (!panDragRef.current.active) return;
    const dx = e.clientX - panDragRef.current.startX;
    const dy = e.clientY - panDragRef.current.startY;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) didDragRef.current = true;
    setPan({
      x: panDragRef.current.origX + dx,
      y: panDragRef.current.origY + dy
    });
  };

  const handleCanvasPointerUp = useCallback(() => {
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
    panDragRef.current.active = false;
  }, []);

  // Ensure releasing a drag outside the SVG never leaves d3-force spinning forever
  useEffect(() => {
    window.addEventListener('pointerup', handleCanvasPointerUp);
    window.addEventListener('pointercancel', handleCanvasPointerUp);
    window.addEventListener('blur', handleCanvasPointerUp);
    return () => {
      window.removeEventListener('pointerup', handleCanvasPointerUp);
      window.removeEventListener('pointercancel', handleCanvasPointerUp);
      window.removeEventListener('blur', handleCanvasPointerUp);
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
  const svgW = svgRef.current?.clientWidth || 920;
  const svgH = svgRef.current?.clientHeight || 540;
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
      {/* Top Observatory Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-900/85 border border-slate-800/90 p-2.5">
        {/* Layout Mode Toggle + Search */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg bg-slate-950 p-0.5 border border-slate-800">
            <button
              onClick={() => setLayoutMode('constellation')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition ${
                layoutMode === 'constellation'
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/45'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{t.constellationMode}</span>
            </button>
            <button
              onClick={() => setLayoutMode('flow')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition ${
                layoutMode === 'flow'
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-400/45'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <GitBranch className="w-3.5 h-3.5" />
              <span>{t.chapterFlowMode}</span>
            </button>
          </div>

          {/* Search & Fly-To */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.constellationSearchPlaceholder}
              className="w-44 sm:w-52 pl-8 pr-6 py-1 rounded-lg bg-slate-950/90 border border-slate-800 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-400/70"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-200"
              >
                <X className="w-3 h-3" />
              </button>
            )}
            {searchMatches.length > 0 && (
              <div className="absolute left-0 top-8 z-30 w-64 rounded-xl bg-slate-900/95 border border-slate-700 shadow-2xl p-1 space-y-0.5 backdrop-blur-md">
                {searchMatches.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => flyToNode(m.id)}
                    className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-800 flex items-center justify-between gap-2 text-xs transition"
                  >
                    <span className="truncate text-slate-200 font-medium">
                      {truncateTitle(getCardText(m.card, locale).title, 28)}
                    </span>
                    <span className="text-[10px] font-mono text-slate-400 shrink-0">
                      {m.card.chapterRef}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Status Filter Pills + Zoom */}
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="inline-flex items-center gap-1">
            {(
              [
                { id: 'ALL', label: t.constellationAll },
                { id: 'craftable', label: `✦ ${t.graphCraftable}`, count: craftableCount },
                { id: 'mastered', label: `★ ${t.masteryMastered}` },
                { id: 'locked', label: `🔒 ${t.bossLocked}` }
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                onClick={() => setStatusFilter(f.id)}
                className={`px-2 py-1 rounded-lg text-[11px] font-semibold border transition ${
                  statusFilter === f.id
                    ? 'bg-amber-500/20 text-amber-200 border-amber-400/50'
                    : 'bg-slate-950/70 text-slate-400 border-slate-800 hover:text-slate-200'
                }`}
              >
                {f.label}
                {'count' in f && f.count > 0 ? ` (${f.count})` : ''}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 pl-1 border-l border-slate-800">
            <button
              onClick={() => setZoom((z) => Math.max(0.35, +(z - 0.14).toFixed(2)))}
              className="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center border border-slate-700 transition"
              title="Zoom out"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="text-[11px] font-mono text-slate-400 w-9 text-center">
              {Math.round(zoom * 100)}%
            </span>
            <button
              onClick={() => setZoom((z) => Math.min(2.0, +(z + 0.14).toFixed(2)))}
              className="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center border border-slate-700 transition"
              title="Zoom in"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => {
                setPinnedId(null);
                resetCamera(layoutMode);
              }}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-semibold border border-slate-700 transition"
            >
              <Maximize2 className="w-3 h-3" />
              <span>{t.graphResetView}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Chapter Filter Rail */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 px-0.5">
        <button
          onClick={() => {
            setStageFilter('ALL');
            setPinnedId(null);
          }}
          className={`shrink-0 px-2.5 py-1 rounded-lg text-xs font-semibold border transition ${
            stageFilter === 'ALL'
              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/50'
              : 'bg-slate-900/75 text-slate-400 border-slate-800 hover:text-slate-200'
          }`}
        >
          {t.allChapters}
        </button>
        {course.chapterStages.map((st, idx) => (
          <button
            key={st.id}
            onClick={() => {
              setStageFilter(st.id);
              setPinnedId(null);
            }}
            className={`shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border transition ${
              stageFilter === st.id
                ? 'bg-amber-500/20 text-amber-200 border-amber-400/50'
                : 'bg-slate-900/75 text-slate-400 border-slate-800 hover:text-slate-200'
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

      {/* Legend Bar */}
      <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400 px-1">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-amber-400 shadow-[0_0_8px_#fbbf24]" />
          <span>{t.masteryMastered}</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
          <span>{t.graphDiscovered}</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full border border-dashed border-amber-400 bg-amber-500/30" />
          <span>{t.graphCraftable}</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-slate-700 border border-slate-500" />
          <span>{t.bossLocked}</span>
        </span>
        <span className="ml-auto text-slate-500 hidden md:inline-flex items-center gap-1">
          <Compass className="w-3 h-3" />
          {t.constellationDragHint}
        </span>
      </div>

      {/* Interactive Celestial SVG Observatory */}
      <div
        className={`relative rounded-2xl border border-line bg-[var(--graph-bg)] overflow-hidden ${heightClass} select-none shadow-2xl`}
        style={{
          backgroundImage:
            'radial-gradient(circle at 30% 20%, rgba(56, 189, 248, 0.08), transparent 45%), radial-gradient(circle at 75% 75%, rgba(245, 158, 11, 0.07), transparent 45%)'
        }}
      >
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
          className="relative w-full h-full cursor-grab active:cursor-grabbing touch-none"
          onPointerDown={handleCanvasPointerDown}
          onPointerMove={handleCanvasPointerMove}
          onPointerUp={handleCanvasPointerUp}
          onPointerCancel={handleCanvasPointerUp}
          onClick={() => {
            if (!didDragRef.current) setPinnedId(null);
          }}
        >
          <defs>
            <filter id="glow-gold" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="4" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <filter id="glow-emerald" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="3.2" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            {clusters.map((cl) => (
              <radialGradient key={`neb-${cl.stageId}`} id={`neb-${cl.stageId}`}>
                <stop offset="0%" stopColor={cl.color} stopOpacity="0.14" />
                <stop offset="55%" stopColor={cl.color} stopOpacity="0.045" />
                <stop offset="100%" stopColor={cl.color} stopOpacity="0" />
              </radialGradient>
            ))}
          </defs>

          <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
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
                  fill="#94a3b8"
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

              const showFlow =
                isHighlighted ||
                (!dimmed && (dstMeta.status === 'mastered' || dstMeta.status === 'discovered'));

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
                    <g
                      transform="translate(0, -14)"
                      filter={
                        isGlowing
                          ? node.status === 'discovered' && node.card.category === 'theorem'
                            ? 'url(#glow-emerald)'
                            : 'url(#glow-gold)'
                          : undefined
                      }
                    >
                      {node.card.category === 'axiom' ? (
                        <polygon
                          points="0,-8 7,0 0,8 -7,0"
                          fill={starColor}
                          stroke={isFocus ? '#ffffff' : '#0f172a'}
                          strokeWidth={1.2}
                        />
                      ) : node.card.category === 'catalyst' ? (
                        <polygon
                          points="0,-9 2.6,-2.6 9,0 2.6,2.6 0,9 -2.6,2.6 -9,0 -2.6,-2.6"
                          fill={starColor}
                          stroke={isFocus ? '#ffffff' : '#0f172a'}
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
                            stroke={isFocus ? '#ffffff' : '#0f172a'}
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
                        ? '#ffffff'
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
                        fill="#94a3b8"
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
                        fill="#94a3b8"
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
          <div className="animate-pop absolute bottom-3 left-3 right-3 sm:left-auto sm:right-3 sm:w-80 max-w-sm rounded-2xl bg-slate-900/95 border border-slate-700/90 p-3.5 shadow-2xl backdrop-blur-md text-xs space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span
                className={`font-bold px-2 py-0.5 rounded-full text-[11px] border ${
                  pinnedNode.status === 'mastered'
                    ? 'bg-amber-500/20 text-amber-300 border-amber-400/50'
                    : pinnedNode.status === 'discovered'
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/50'
                    : pinnedNode.status === 'craftable'
                    ? 'bg-amber-500/15 text-amber-200 border-amber-400/50'
                    : 'bg-slate-800 text-slate-400 border-slate-700'
                }`}
              >
                {pinnedNode.status === 'mastered'
                  ? `★ ${t.masteryMastered}`
                  : pinnedNode.status === 'discovered'
                  ? `✓ ${t.graphDiscovered}`
                  : pinnedNode.status === 'craftable'
                  ? `✦ ${t.graphCraftable}`
                  : `🔒 ${t.bossLocked}`}
              </span>
              <button
                onClick={() => setPinnedId(null)}
                className="text-slate-400 hover:text-white p-0.5 rounded"
                aria-label={t.close}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <div className="text-[10px] font-mono text-slate-400">
                {pinnedNode.card.chapterRef}
              </div>
              <div className="text-sm font-bold text-slate-100 leading-snug">
                <MathText content={getCardText(pinnedNode.card, locale).title} />
              </div>
            </div>

            {/* Lineage Summary Counters */}
            <div className="flex items-center gap-2 text-[11px]">
              <span className="px-2 py-0.5 rounded-md bg-amber-500/10 border border-amber-400/30 text-amber-300">
                ↑ {t.constellationUpstream}: <b>{lineage.ancestors.size}</b>
              </span>
              <span className="px-2 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-400/30 text-emerald-300">
                ↓ {t.constellationDownstream}: <b>{lineage.descendants.size}</b>
              </span>
            </div>

            {/* Recipe Ingredients */}
            {pinnedRecipe && (
              <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-2 space-y-1">
                <div className="text-[10px] uppercase tracking-wider font-semibold text-slate-400">
                  {t.craftedFrom}
                </div>
                <div className="flex flex-wrap items-center gap-1 text-[11px]">
                  {pinnedRecipe.inputs.map((inpId, idx) => {
                    const has = unlockedSet.has(inpId);
                    const c = cardMap[inpId];
                    return (
                      <React.Fragment key={`${inpId}-${idx}`}>
                        {idx === 1 && <span className="text-amber-400 font-bold">+</span>}
                        <span
                          className={`px-1.5 py-0.5 rounded border ${
                            has
                              ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-200'
                              : 'bg-slate-900 border-slate-800 text-slate-500'
                          }`}
                        >
                          {has ? '✓ ' : '🔒 '}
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
                  onClick={() =>
                    onLoadIntoAtelier(pinnedRecipe.inputs[0], pinnedRecipe.inputs[1])
                  }
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg bg-gradient-to-r from-amber-500 to-emerald-500 hover:from-amber-400 hover:to-emerald-400 text-slate-950 font-bold transition shadow-md shadow-amber-500/20"
                >
                  <FlaskConical className="w-3.5 h-3.5" />
                  <span>{t.constellationLoadAtelier}</span>
                </button>
              )}
              {(pinnedNode.status === 'discovered' || pinnedNode.status === 'mastered') && (
                <button
                  onClick={() => onInspectCard(pinnedNode.id)}
                  className="flex-1 py-1.5 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold transition"
                >
                  {t.inspectBtn}
                </button>
              )}
              <button
                onClick={() => onPracticeStage(pinnedNode.stageId)}
                className="py-1.5 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 font-semibold border border-slate-700 transition"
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

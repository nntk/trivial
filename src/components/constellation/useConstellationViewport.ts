import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  forceCollide,
  forceLink,
  forceManyBody,
  forceSimulation,
  forceX,
  forceY,
  type Simulation
} from 'd3-force';
import { playSlotClick } from '../../utils/sfx';
import type { GraphEdge, GraphNodeMeta, SimLink, SimNode } from './constellationTypes';

interface UseConstellationViewportParams {
  courseId: string;
  stageFilter: string;
  layoutMode: 'constellation' | 'flow';
  structuralNodes: Array<Omit<GraphNodeMeta, 'status'>>;
  edges: GraphEdge[];
  worldBounds: {
    constellationW: number;
    constellationH: number;
    flowW: number;
    flowH: number;
  };
  onPinNode: (id: string | null) => void;
  onClearSearch: () => void;
}

export function useConstellationViewport(params: UseConstellationViewportParams) {
  const {
    courseId,
    stageFilter,
    layoutMode,
    structuralNodes,
    edges,
    worldBounds,
    onPinNode,
    onClearSearch
  } = params;

  const [zoom, setZoom] = useState<number>(0.72);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 40, y: 30 });
  const [positions, setPositions] = useState<Record<string, { x: number; y: number }>>({});
  const [svgSize, setSvgSize] = useState<{ w: number; h: number }>({ w: 920, h: 540 });

  const svgRef = useRef<SVGSVGElement | null>(null);
  const viewportRef = useRef<SVGGElement | null>(null);
  const simRef = useRef<Simulation<SimNode, SimLink> | null>(null);
  const simNodesMapRef = useRef<Map<string, SimNode>>(new Map());
  const draggingNodeRef = useRef<string | null>(null);
  const dragStartClientRef = useRef<{ x: number; y: number } | null>(null);
  const dragSimWokenRef = useRef<boolean>(false);
  const didDragRef = useRef<boolean>(false);
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef({
    active: false,
    startDist: 0,
    startZoom: 1,
    startPanX: 0,
    startPanY: 0,
    midX: 0,
    midY: 0
  });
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

    sim.stop();
    for (let i = 0; i < 85; i++) sim.tick();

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

  useEffect(() => {
    resetCamera(layoutMode);
  }, [courseId, stageFilter, layoutMode, resetCamera]);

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
      onPinNode(nodeId);
      onClearSearch();
      playSlotClick('A');
    },
    [positions, onPinNode, onClearSearch]
  );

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

  const zoomPanRef = useRef({ zoom, pan });
  if (!panDragRef.current.active && !pinchRef.current.active) {
    zoomPanRef.current = { zoom, pan };
  }

  useEffect(() => {
    if (viewportRef.current && !panDragRef.current.active && !pinchRef.current.active) {
      viewportRef.current.setAttribute(
        'transform',
        `translate(${pan.x}, ${pan.y}) scale(${zoom})`
      );
    }
  }, [pan, zoom]);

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
    } catch {}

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
      const startPt = dragStartClientRef.current;
      if (
        !dragSimWokenRef.current &&
        startPt &&
        Math.hypot(e.clientX - startPt.x, e.clientY - startPt.y) <= 3
      ) {
        return;
      }
      if (!dragSimWokenRef.current) {
        dragSimWokenRef.current = true;
        if (simRef.current) simRef.current.alphaTarget(0.24).restart();
      }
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
    if (viewportRef.current) {
      viewportRef.current.setAttribute(
        'transform',
        `translate(${nextX}, ${nextY}) scale(${zoomPanRef.current.zoom})`
      );
    }
  };

  const handleCanvasPointerUp = useCallback(
    (e?: PointerEvent | React.PointerEvent<SVGSVGElement>) => {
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
        if (dragSimWokenRef.current && simRef.current) simRef.current.alphaTarget(0);
        draggingNodeRef.current = null;
        dragStartClientRef.current = null;
        dragSimWokenRef.current = false;
      }
      if (panDragRef.current.active) {
        const committed = { x: panDragRef.current.curX, y: panDragRef.current.curY };
        panDragRef.current.active = false;
        panDragRef.current.pointerId = null;
        setPan(committed);
      }
      if (didDragRef.current) {
        // Clear drag flag after the pointerup/click microtask so keyboard Enter/Space activation never stays blocked
        window.setTimeout(() => {
          didDragRef.current = false;
        }, 0);
      }
    },
    []
  );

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
    dragStartClientRef.current = { x: e.clientX, y: e.clientY };
    dragSimWokenRef.current = false;
    try {
      svgRef.current?.setPointerCapture(e.pointerId);
    } catch {}
    const sn = simNodesMapRef.current.get(nodeId);
    if (sn) {
      sn.fx = sn.x;
      sn.fy = sn.y;
    }
  };

  return {
    zoom,
    setZoom,
    pan,
    setPan,
    positions,
    svgSize,
    svgRef,
    viewportRef,
    didDragRef,
    resetCamera,
    flyToNode,
    handleCanvasPointerDown,
    handleCanvasPointerMove,
    handleCanvasPointerUp,
    handleNodePointerDown
  };
}

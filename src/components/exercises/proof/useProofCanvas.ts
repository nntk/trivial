import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useWakeLock } from '../../../utils/pwa';
import { getThemeRuntimePalette } from '../../../utils/theme';
import {
  drawSegmentOnContext,
  drawStrokesOnContext,
  PEN_COLORS,
  type CanvasStroke,
  type StrokePoint
} from './canvasHelpers';

export function useProofCanvas(options: {
  isOpen: boolean;
  activeTab: 'draw' | 'photo' | 'text';
  compact: boolean;
  defaultOpen: boolean;
}) {
  const { isOpen, activeTab, compact, defaultOpen } = options;
  const [strokes, setStrokes] = useState<CanvasStroke[]>([]);
  useWakeLock(isOpen && activeTab === 'draw' && strokes.length > 0);
  const [penColor, setPenColor] = useState<string>(PEN_COLORS[0].hex);
  const [penSize, setPenSize] = useState<number>(2.6);
  const [eraserOn, setEraserOn] = useState<boolean>(false);
  const [stylusOnly, setStylusOnly] = useState<boolean>(false);
  const [canvasVisible, setCanvasVisible] = useState<boolean>(compact || defaultOpen);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const strokesRef = useRef<CanvasStroke[]>([]);
  const activeStrokeRef = useRef<CanvasStroke | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const paletteRef = useRef(getThemeRuntimePalette());

  strokesRef.current = strokes;

  useEffect(() => {
    if (!canvasVisible || activeTab !== 'draw') {
      activePointerIdRef.current = null;
      activeStrokeRef.current = null;
    }
  }, [canvasVisible, activeTab]);

  useEffect(() => {
    if (!isOpen || activeTab !== 'draw') {
      setCanvasVisible(false);
      return;
    }
    if (compact || typeof IntersectionObserver === 'undefined') {
      setCanvasVisible(true);
      return;
    }
    const node = containerRef.current;
    if (!node) return;
    setCanvasVisible(true);
    const io = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) {
          setCanvasVisible(entry.isIntersecting);
        }
      },
      { rootMargin: '240px 0px' }
    );
    io.observe(node);
    return () => io.disconnect();
  }, [compact, isOpen, activeTab]);

  const redrawCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.round(rect.width * dpr);
    const targetH = Math.round(rect.height * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const allStrokes = activeStrokeRef.current
      ? [...strokesRef.current, activeStrokeRef.current]
      : strokesRef.current;
    drawStrokesOnContext(ctx, allStrokes, rect.width, rect.height, true, paletteRef.current);
  }, []);

  useEffect(() => {
    if (activeTab !== 'draw' || !canvasVisible) return;
    paletteRef.current = getThemeRuntimePalette();
    redrawCanvas();
    const onResize = () => redrawCanvas();
    window.addEventListener('resize', onResize);
    const mo =
      typeof MutationObserver !== 'undefined'
        ? new MutationObserver(() => {
            paletteRef.current = getThemeRuntimePalette();
            redrawCanvas();
          })
        : null;
    mo?.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme']
    });
    return () => {
      window.removeEventListener('resize', onResize);
      mo?.disconnect();
    };
  }, [activeTab, canvasVisible, strokes, redrawCanvas]);

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>): StrokePoint => {
    const rect = e.currentTarget.getBoundingClientRect();
    const pressure =
      e.pointerType === 'pen' && e.pressure > 0 ? Math.min(1, e.pressure) : 0.5;
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      p: pressure
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (stylusOnly && e.pointerType === 'touch') return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (activePointerIdRef.current !== null && activePointerIdRef.current !== e.pointerId) return;
    activePointerIdRef.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getCanvasPoint(e);
    const stroke: CanvasStroke = {
      points: [pt],
      color: penColor,
      size: eraserOn ? 18 : penSize,
      isEraser: eraserOn
    };
    activeStrokeRef.current = stroke;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawSegmentOnContext(ctx, stroke, 0, paletteRef.current.canvasInkDefault);
    } else {
      redrawCanvas();
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    const active = activeStrokeRef.current;
    if (!active) return;
    if (stylusOnly && e.pointerType === 'touch') return;
    const pt = getCanvasPoint(e);
    const last = active.points[active.points.length - 1];
    if (last && Math.hypot(pt.x - last.x, pt.y - last.y) < 1.2) return;
    active.points.push(pt);
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawSegmentOnContext(
        ctx,
        active,
        active.points.length - 1,
        paletteRef.current.canvasInkDefault
      );
    }
  };

  const finishStroke = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointerIdRef.current !== null && e.pointerId !== activePointerIdRef.current) return;
    activePointerIdRef.current = null;
    const finished = activeStrokeRef.current;
    if (!finished) return;
    activeStrokeRef.current = null;
    setStrokes((prev) => [...prev, finished]);
  };

  const exportCanvasPng = useCallback((): string | undefined => {
    if (strokes.length === 0) return undefined;
    const canvas = canvasRef.current;
    const rect = canvas?.getBoundingClientRect();
    let maxX = 0;
    let maxY = 0;
    for (const s of strokes) {
      for (const p of s.points) {
        if (p.x > maxX) maxX = p.x;
        if (p.y > maxY) maxY = p.y;
      }
    }
    const width = Math.max(240, Math.round(rect?.width || 0), Math.ceil(maxX + 24));
    const height = Math.max(
      160,
      Math.round(rect?.height || (compact ? 200 : 260)),
      Math.ceil(maxY + 24)
    );
    const off = document.createElement('canvas');
    const scale = 2;
    off.width = width * scale;
    off.height = height * scale;
    const inkCanvas = document.createElement('canvas');
    try {
      const ctx = off.getContext('2d');
      if (!ctx) return undefined;
      inkCanvas.width = off.width;
      inkCanvas.height = off.height;
      const inkCtx = inkCanvas.getContext('2d');
      if (!inkCtx) return undefined;
      const freshPalette = getThemeRuntimePalette();
      paletteRef.current = freshPalette;
      inkCtx.setTransform(scale, 0, 0, scale, 0, 0);
      drawStrokesOnContext(inkCtx, strokes, width, height, true, freshPalette);
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.fillStyle = freshPalette.canvasBg;
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(inkCanvas, 0, 0, width, height);
      return off.toDataURL('image/png');
    } finally {
      off.width = 0;
      off.height = 0;
      inkCanvas.width = 0;
      inkCanvas.height = 0;
    }
  }, [strokes, compact]);

  return {
    strokes,
    setStrokes,
    penColor,
    setPenColor,
    penSize,
    setPenSize,
    eraserOn,
    setEraserOn,
    stylusOnly,
    setStylusOnly,
    canvasVisible,
    containerRef,
    canvasRef,
    handlePointerDown,
    handlePointerMove,
    finishStroke,
    exportCanvasPng
  };
}

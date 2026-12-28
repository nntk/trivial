import { useEffect, useMemo, useState } from 'react';
import {
  Compass,
  GitBranch,
  Maximize2,
  Search,
  SlidersHorizontal,
  Sparkles,
  X,
  ZoomIn,
  ZoomOut
} from 'lucide-react';
import type { CourseData, ExerciseMasteryRecord, Locale, MathCard } from '../types';
import { getCardText } from '../utils/helpers';
import { computeNodeLineage } from '../utils/courseIndex';
import type { TheoremNodeStatus } from '../utils/mastery';
import { playSlotClick } from '../utils/sfx';
import { getThemeRuntimePalette, type ThemeRuntimePalette } from '../utils/theme';
import { BG_STARS, truncateTitle } from './constellation/constellationTypes';
import { ConstellationMinimap } from './constellation/ConstellationMinimap';
import { StarInspector } from './constellation/StarInspector';
import { ConstellationFilterPopover } from './constellation/ConstellationFilterPopover';
import { useConstellationTopology } from './constellation/useConstellationTopology';
import { useConstellationViewport } from './constellation/useConstellationViewport';
import { ConstellationEdges, ConstellationNode } from './constellation/ConstellationElements';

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

  useEffect(() => {
    setStageFilter('ALL');
    setStatusFilter('ALL');
    setSearchQuery('');
    setHoveredId(null);
    setPinnedId(null);
  }, [course.courseId]);

  const {
    structuralNodes,
    edges,
    clusters,
    flowHeaders,
    worldBounds,
    nodeMetas,
    metaById,
    craftableCount
  } = useConstellationTopology({
    course,
    cardMap,
    stageFilter,
    locale,
    unlockedSet,
    masteryMap,
    solvedSet,
    sandboxMode,
    highestUnlockedStageIndex
  });

  const {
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
  } = useConstellationViewport({
    courseId: course.courseId,
    stageFilter,
    layoutMode,
    structuralNodes,
    edges,
    worldBounds,
    onPinNode: setPinnedId,
    onClearSearch: () => setSearchQuery('')
  });

  const focusId = hoveredId || pinnedId;
  const lineage = useMemo(() => computeNodeLineage(focusId, edges), [focusId, edges]);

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

  const pinnedNode = pinnedId ? metaById.get(pinnedId) || null : null;
  const pinnedRecipe = pinnedNode
    ? course.recipes.find((r) => r.outputCardId === pinnedNode.id) || null
    : null;

  const worldW =
    layoutMode === 'constellation' ? worldBounds.constellationW : worldBounds.flowW;
  const worldH =
    layoutMode === 'constellation' ? worldBounds.constellationH : worldBounds.flowH;

  return (
    <div className="space-y-2.5">
      {/* Slim Observatory Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 relative">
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

        {showFilters && (
          <ConstellationFilterPopover
            stages={course.chapterStages}
            statusFilter={statusFilter}
            stageFilter={stageFilter}
            craftableCount={craftableCount}
            activeFilterCount={activeGraphFilterCount}
            locale={locale}
            t={t}
            onSelectStatus={setStatusFilter}
            onSelectStage={(id) => {
              setStageFilter(id);
              setPinnedId(null);
            }}
            onClearFilters={() => {
              setStatusFilter('ALL');
              setStageFilter('ALL');
              setPinnedId(null);
            }}
            onClose={() => setShowFilters(false)}
          />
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

            <ConstellationEdges
              edges={edges}
              positions={positions}
              metaById={metaById}
              layoutMode={layoutMode}
              focusId={focusId}
              upstreamEdges={lineage.upstreamEdges}
              downstreamEdges={lineage.downstreamEdges}
            />

            {nodeMetas.map((node) => {
              const pos = positions[node.id];
              if (!pos) return null;
              const isFocus = focusId === node.id;
              const isAncestor = lineage.ancestors.has(node.id);
              const isDescendant = lineage.descendants.has(node.id);
              const matchesStatus = statusFilter === 'ALL' || node.status === statusFilter;
              const dimmed =
                !matchesStatus || (focusId !== null && !isFocus && !isAncestor && !isDescendant);

              return (
                <ConstellationNode
                  key={node.id}
                  node={node}
                  pos={pos}
                  fullTitle={getCardText(node.card, locale).title}
                  layoutMode={layoutMode}
                  isFocus={isFocus}
                  isAncestor={isAncestor}
                  isDescendant={isDescendant}
                  isRecent={recentlyUnlockedId === node.id}
                  dimmed={dimmed}
                  isLightMode={isLightMode}
                  svgPalette={svgPalette}
                  onHover={setHoveredId}
                  onPointerDown={handleNodePointerDown}
                  onDoubleClick={flyToNode}
                  onSelect={(id) => {
                    if (didDragRef.current) return;
                    playSlotClick('A');
                    setPinnedId(id);
                  }}
                />
              );
            })}
          </g>
        </svg>

        <ConstellationMinimap
          nodeMetas={nodeMetas}
          positions={positions}
          worldW={worldW}
          worldH={worldH}
          svgW={svgSize.w}
          svgH={svgSize.h}
          pan={pan}
          zoom={zoom}
          onPanTo={setPan}
        />

        {pinnedNode && (
          <StarInspector
            pinnedNode={pinnedNode}
            pinnedRecipe={pinnedRecipe}
            lineage={lineage}
            cardMap={cardMap}
            unlockedSet={unlockedSet}
            locale={locale}
            t={t}
            onClose={() => setPinnedId(null)}
            onInspectCard={onInspectCard}
            onPracticeStage={onPracticeStage}
            onLoadIntoAtelier={onLoadIntoAtelier}
          />
        )}
      </div>
    </div>
  );
}

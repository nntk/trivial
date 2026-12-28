import { useMemo } from 'react';
import type { CourseData, ExerciseMasteryRecord, Locale, MathCard } from '../../types';
import { getLocalizedText } from '../../utils/helpers';
import { getCourseIndex } from '../../utils/courseIndex';
import { getTheoremNodeStatus } from '../../utils/mastery';
import {
  CLUSTER_COLORS,
  type ClusterInfo,
  FLOW_COL_GAP,
  FLOW_ROW_GAP,
  type GraphEdge,
  type GraphNodeMeta,
  NODE_H,
  NODE_W,
  PAD_X,
  PAD_Y,
  hashAngle
} from './constellationTypes';

export interface UseConstellationTopologyParams {
  course: CourseData;
  cardMap: Record<string, MathCard>;
  stageFilter: string;
  locale: Locale;
  unlockedSet: Set<string>;
  masteryMap: Record<string, ExerciseMasteryRecord>;
  solvedSet: Set<string>;
  sandboxMode: boolean;
  highestUnlockedStageIndex?: number;
}

export function useConstellationTopology(params: UseConstellationTopologyParams) {
  const {
    course,
    cardMap,
    stageFilter,
    locale,
    unlockedSet,
    masteryMap,
    solvedSet,
    sandboxMode,
    highestUnlockedStageIndex
  } = params;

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
    const clusterList: Array<
      Omit<ClusterInfo, 'label'> & { stage: CourseData['chapterStages'][number] }
    > = [];
    const colHeaders: Array<{
      x: number;
      stage: CourseData['chapterStages'][number];
      stageId: string;
    }> = [];

    let colCursor = 0;
    const colsPerRow =
      stagesToShow.length <= 2
        ? stagesToShow.length
        : Math.min(4, Math.ceil(stagesToShow.length / 2));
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

  const metaById = useMemo(() => {
    const map = new Map<string, GraphNodeMeta>();
    nodeMetas.forEach((m) => map.set(m.id, m));
    return map;
  }, [nodeMetas]);

  const craftableCount = useMemo(
    () => nodeMetas.filter((m) => m.status === 'craftable').length,
    [nodeMetas]
  );

  return {
    structuralNodes,
    edges,
    clusters,
    flowHeaders,
    worldBounds,
    nodeMetas,
    metaById,
    craftableCount
  };
}

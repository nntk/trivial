import type {
  AiTutorContext,
  CourseData,
  CourseProgressState,
  Locale,
  MathCard,
  ParsedRubricCritique,
  ProofRubric,
  SelfCheckConfidence,
  SubscriptionHandoffPrefs,
  SubscriptionTarget
} from '../../types';
import { getCourseIndex } from '../courseIndex';
import { getCardText, getLocalizedText } from '../helpers';
import { getHighestUnlockedStageIndex } from '../../data/progressionRules';
import { buildTutorSystemPrompt, selectProgressiveUnlockedToolkit } from './aiPrompts';

export const SUBSCRIPTION_PREFS_STORAGE_KEY = 'trivial_subscription_prefs_v1';
export const SUBSCRIPTION_PREFS_EVENT = 'trivial:sub-prefs-changed';

export const SUBSCRIPTION_TARGET_URLS: Record<Exclude<SubscriptionTarget, 'copy_only'>, string> = {
  gemini: 'https://gemini.google.com/app',
  claude: 'https://claude.ai/new',
  chatgpt: 'https://chatgpt.com/'
};

export const SUBSCRIPTION_TARGET_LABELS: Record<SubscriptionTarget, string> = {
  gemini: 'Gemini',
  claude: 'Claude',
  chatgpt: 'ChatGPT',
  copy_only: 'Copy Only'
};

export function loadSubscriptionPrefs(): SubscriptionHandoffPrefs {
  try {
    const raw = localStorage.getItem(SUBSCRIPTION_PREFS_STORAGE_KEY);
    if (!raw) return { target: 'gemini', gemCompactMode: false };
    const parsed = JSON.parse(raw) as Partial<SubscriptionHandoffPrefs>;
    const target: SubscriptionTarget =
      parsed.target === 'gemini' ||
      parsed.target === 'claude' ||
      parsed.target === 'chatgpt' ||
      parsed.target === 'copy_only'
        ? parsed.target
        : 'gemini';
    return {
      target,
      gemCompactMode: Boolean(parsed.gemCompactMode)
    };
  } catch {
    return { target: 'gemini', gemCompactMode: false };
  }
}

export function saveSubscriptionPrefs(prefs: SubscriptionHandoffPrefs): void {
  try {
    localStorage.setItem(SUBSCRIPTION_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota / privacy errors
  }
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new CustomEvent(SUBSCRIPTION_PREFS_EVENT, { detail: prefs }));
  }
}

/**
 * Formats seeded chat messages (e.g. from ProofWorkspace or GuidedStepFreeform
 * "Discuss feedback with AI") into a single readable prompt for Subscription Mode.
 */
export function formatHandoffSeedAsPrompt(
  seedMessages?: Array<{ role: 'user' | 'assistant'; content: string }>,
  fallbackPrompt?: string
): string {
  if (!seedMessages || seedMessages.length === 0) {
    return fallbackPrompt?.trim() || '';
  }
  const lines = ['Follow-up on my previous attempt and feedback:'];
  for (const msg of seedMessages) {
    const body = msg.content.trim();
    if (!body) continue;
    lines.push(msg.role === 'user' ? `\nMy attempt:\n${body}` : `\nPrevious feedback:\n${body}`);
  }
  if (fallbackPrompt?.trim()) {
    lines.push(`\nQuestion:\n${fallbackPrompt.trim()}`);
  } else {
    lines.push('\nPlease help me understand the feedback and guide my next step.');
  }
  return lines.join('\n');
}

export function buildRubricContractInstructions(rubric?: ProofRubric): string {
  const lines = [
    '',
    'REQUIRED MACHINE-READABLE OUTPUT (for Trivial paste-back):',
    'After your concise mathematical feedback (using $...$ / $$...$$ LaTeX), append ONE fenced code block tagged `trivial-rubric` containing valid JSON:'
  ];
  if (rubric) {
    const validCr = rubric.criteria.map((c) => `"${c.id}"`).join(', ');
    const validMk = (rubric.commonMistakes || []).map((m) => `"${m.id}"`).join(', ');
    lines.push(
      `Allowed criteriaIds: ${validCr || '(none)'}. Allowed mistakeIds: ${validMk || '(none)'}.`,
      '```trivial-rubric',
      '{',
      '  "criteriaIds": [],',
      '  "mistakeIds": [],',
      '  "suggestedRating": "again | good | easy"',
      '}',
      '```',
      'Only include criterion IDs in `criteriaIds` that the student clearly satisfied. Only include mistake IDs in `mistakeIds` that actually occurred.'
    );
  } else {
    lines.push(
      '```trivial-rubric',
      '{',
      '  "criteriaIds": [],',
      '  "mistakeIds": [],',
      '  "suggestedRating": "again | good | easy"',
      '}',
      '```'
    );
  }
  return lines.join('\n');
}

export function buildSubscriptionPrompt(params: {
  ctx: AiTutorContext;
  socraticMode: boolean;
  userTask: string;
  compactGemMode?: boolean;
  includeRubricContract?: boolean;
  studentDraft?: string;
  hasProofImage?: boolean;
}): string {
  const {
    ctx,
    socraticMode,
    userTask,
    compactGemMode = false,
    includeRubricContract = false,
    studentDraft,
    hasProofImage = false
  } = params;

  const sections: string[] = [];

  if (compactGemMode) {
    const toolkit = selectProgressiveUnlockedToolkit(ctx, 55);
    const compact: string[] = [
      `[Trivial Live Context — ${getLocalizedText(ctx.course.title, ctx.locale)} | View: ${
        ctx.view
      } | Mode: ${socraticMode ? 'SOCRATIC' : 'DIRECT'} | ${
        ctx.sandboxMode ? 'Free Mode' : 'Chapter Mode'
      } | Mastery: ${ctx.masteryPct}%${ctx.semesterWeek ? ` | Week ${ctx.semesterWeek}` : ''}]`
    ];
    if (ctx.activeChapterSummary) {
      compact.push(`Active chapter: ${ctx.activeChapterSummary}`);
    }
    if (!ctx.sandboxMode && toolkit.lockedChapterLabels.length > 0) {
      compact.push(`Locked future chapters (do not spoil): ${toolkit.lockedChapterLabels.join(', ')}`);
    }
    if (ctx.weakChapterLabels.length > 0) {
      compact.push(`Weak chapters: ${ctx.weakChapterLabels.join(', ')}`);
    }
    if (ctx.misconceptionSummary && ctx.misconceptionSummary.length > 0) {
      compact.push(
        `Top misconceptions: ${ctx.misconceptionSummary
          .slice(0, 5)
          .map((m) => `${m.tag}(${m.count})`)
          .join(', ')}`
      );
    }
    if (ctx.prerequisites && ctx.prerequisites.length > 0) {
      compact.push(
        `Prerequisites: ${ctx.prerequisites
          .map((p) => `[${p.status.toUpperCase()}] ${p.title} (${p.chapterRef})`)
          .join('; ')}`
      );
    }
    if (ctx.activeExercise) {
      const ex = ctx.activeExercise;
      compact.push(
        `Exercise ${ex.id} (${ex.difficulty}, ${ex.kind}): ${getLocalizedText(ex.title, ctx.locale)}`,
        `Prompt: ${getLocalizedText(ex.prompt, ctx.locale)}`
      );
      if (!socraticMode || includeRubricContract) {
        compact.push(`Official Reference Solution: ${getLocalizedText(ex.solution, ctx.locale)}`);
      }
      if (ex.rubric) {
        compact.push(
          `Rubric (${ex.rubric.maxPoints} pts): ${ex.rubric.criteria
            .map((c) => `${c.id}(+${c.points}): ${getLocalizedText(c.label, ctx.locale)}`)
            .join(' | ')}`
        );
        if (ex.rubric.commonMistakes && ex.rubric.commonMistakes.length > 0) {
          compact.push(
            `Mistake IDs: ${ex.rubric.commonMistakes
              .map((m) => `${m.id}${m.fatal ? '[FATAL]' : ''}: ${getLocalizedText(m.label, ctx.locale)}`)
              .join(' | ')}`
          );
        }
      }
    } else if (ctx.activeCard) {
      const ct = getCardText(ctx.activeCard, ctx.locale);
      compact.push(
        `Card (${ctx.activeCard.chapterRef}): ${ct.title} — ${ct.shortDesc}`,
        ctx.activeCard.formulaLatex ? `Formula: $${ctx.activeCard.formulaLatex}$` : ''
      );
    } else if (ctx.activeBoss) {
      compact.push(
        `Proof Boss (Tier ${ctx.activeBoss.tier}): ${getLocalizedText(ctx.activeBoss.title, ctx.locale)}`,
        `Problem: ${getLocalizedText(ctx.activeBoss.problemStatement, ctx.locale)}`
      );
    }
    if (ctx.view === 'atelier' && ctx.activeAtelierTarget) {
      const tgt = ctx.activeAtelierTarget;
      compact.push(
        `Atelier Target (${tgt.chapterRef}, hint tier ${tgt.hintTier}/3): ${tgt.title} — ${tgt.shortDesc}`
      );
    }
    if (ctx.workspaceSnapshot) {
      compact.push(`Workspace: ${ctx.workspaceSnapshot}`);
    }
    sections.push(compact.filter(Boolean).join('\n'));
  } else {
    sections.push(buildTutorSystemPrompt(ctx, socraticMode));
  }

  if (hasProofImage) {
    sections.push(
      'NOTE: I am also attaching a screenshot/PNG image of my handwritten proof. Please inspect every mathematical step carefully.'
    );
  }

  const trimmedDraft = studentDraft?.trim() || ctx.activeDraftText?.trim();
  if (trimmedDraft) {
    const safeDraft = trimmedDraft.replace(/"""/g, '\\"\\"\\"');
    sections.push(`Student's current proof draft / notes:\n"""\n${safeDraft}\n"""`);
  }

  if (userTask.trim()) {
    sections.push(`STUDENT REQUEST:\n${userTask.trim()}`);
  }

  if (includeRubricContract) {
    sections.push(buildRubricContractInstructions(ctx.activeExercise?.rubric));
  }

  return sections.join('\n\n');
}

export function buildTutorSkillMarkdown(params: {
  course: CourseData;
  progress: CourseProgressState;
  locale: Locale;
  masteryPct: number;
  weakChapterLabels: string[];
}): string {
  const { course, progress, locale, masteryPct, weakChapterLabels } = params;
  const index = getCourseIndex(course);
  const unlockedSet = new Set(progress.unlockedIds);
  const unlockedCards = course.cards.filter(
    (c): c is MathCard => c.category !== 'auxiliary' && unlockedSet.has(c.id)
  );
  const courseTitle = getLocalizedText(course.title, locale);
  const skillSlug = `trivial-${course.courseId
    .replace(/^trivial_/, '')
    .replace(/_v\d+$/, '')
    .replace(/[^a-z0-9]+/gi, '-')
    .toLowerCase()}-tutor`;
  const langName =
    locale === 'de'
      ? 'German (Swiss German orthography: always use ss, never ß)'
      : locale === 'fr'
      ? 'French'
      : locale === 'it'
      ? 'Italian'
      : 'English';

  const miscEntries = Object.entries(progress.misconceptionLog || {})
    .filter(([, rec]) => rec && rec.count > 0)
    .sort((a, b) => (b[1]?.count ?? 0) - (a[1]?.count ?? 0))
    .map(([tag, rec]) => `- \`${tag}\`: ${rec?.count ?? 0} occurrences`);

  const lines: string[] = [
    '---',
    `name: ${skillSlug}`,
    `description: >-`,
    `  Socratic mathematics tutor and proof-rubric evaluator for ${courseTitle} (Trivial).`,
    `  Use when studying exercises, proofs, counterexamples, or theorems from ${courseTitle}.`,
    '---',
    '',
    `# Trivial Tutor Skill — ${courseTitle}`,
    `Generated: ${new Date().toISOString().slice(0, 10)} | Mastery: ${masteryPct}% | XP: ${progress.xp}${
      progress.semesterWeek ? ` | Semester Week: ${progress.semesterWeek}/14` : ''
    }`,
    '',
    '## 1. Tutor Role & Course Notation',
    `- Respond in **${langName}**.`,
    '- Format all math using KaTeX-compatible LaTeX (`$...$` inline, `$$...$$` display).',
    `- Course notation: ${course.notationHint || 'Match canonical definitions strictly.'}`,
    '- In **SOCRATIC** mode: diagnose before hinting, flag `[LOCKED]`/`[WEAK]` prerequisites, give one micro-step at a time, never spoil the whole proof unless explicitly asked.',
    '- In **DIRECT** mode: give clear, rigorous, step-by-step proofs staying inside the unlocked toolkit whenever possible.',
    '',
    '## 2. Current Progress Snapshot',
    `- Unlocked concepts: ${unlockedCards.length}`,
    `- Defeated Proof Bosses: ${progress.defeatedBossIds.length}/${course.bosses.length}`,
    `- Solved exercises: ${progress.solvedExerciseIds.length}/${course.exercises.length}`,
    weakChapterLabels.length > 0
      ? `- Chapters needing practice: ${weakChapterLabels.join(', ')}`
      : '- Chapters needing practice: none flagged currently',
    '',
    '## 3. Misconception Ledger',
    ...(miscEntries.length > 0 ? miscEntries : ['- No recurring misconceptions logged yet.']),
    '',
    '## 4. Unlocked Toolkit (Grouped by Chapter)',
    ...(() => {
      const out: string[] = [];
      const placedIds = new Set<string>();
      const lockedStages: string[] = [];
      const highestIdx = getHighestUnlockedStageIndex(
        course,
        unlockedSet,
        Boolean(progress.sandboxMode)
      );
      course.chapterStages.forEach((st, idx) => {
        const done = st.theoremIds.filter((tid) => unlockedSet.has(tid)).length;
        const stUnlocked = Boolean(progress.sandboxMode) || idx <= highestIdx || done > 0;
        const stageCards = unlockedCards.filter(
          (c) => st.starterCardIds.includes(c.id) || st.theoremIds.includes(c.id)
        );
        if (!stUnlocked) {
          lockedStages.push(getLocalizedText(st.shortTitle, locale));
        }
        if (stageCards.length === 0) return;
        out.push(`### ${getLocalizedText(st.shortTitle, locale)} (${done}/${st.theoremIds.length} theorems)`);
        for (const c of stageCards) {
          placedIds.add(c.id);
          const ct = getCardText(c, locale);
          const formula = c.formulaLatex ? ` — $${c.formulaLatex}$` : '';
          out.push(`- **[${c.chapterRef}] ${ct.title}** (${c.id})${formula}`);
        }
      });
      const ungrouped = unlockedCards.filter((c) => !placedIds.has(c.id));
      for (const c of ungrouped) {
        const ct = getCardText(c, locale);
        const formula = c.formulaLatex ? ` — $${c.formulaLatex}$` : '';
        out.push(`- **[${c.chapterRef}] ${ct.title}** (${c.id})${formula}`);
      }
      if (!progress.sandboxMode && lockedStages.length > 0) {
        out.push('', `### Locked Future Chapters (Do Not Spoiler)`, `- ${lockedStages.join(', ')}`);
      }
      return out;
    })(),
    '',
    '## 5. Structured Rubric Output Format (When Asked to Check a Proof)',
    'Always end proof evaluations with a fenced `trivial-rubric` JSON block so Trivial can pre-fill the rubric checkboxes:',
    '```trivial-rubric',
    '{',
    '  "criteriaIds": ["c1", "c2"],',
    '  "mistakeIds": [],',
    '  "suggestedRating": "good"',
    '}',
    '```',
    '',
    `_(Total indexed cards in course: ${Object.keys(index.cardById).length})_`
  ];

  return lines.join('\n');
}

/** Back-compatible alias for `buildTutorSkillMarkdown`. */
export const buildGeminiGemKnowledgePack = buildTutorSkillMarkdown;

function normalizeRating(raw: unknown): SelfCheckConfidence | undefined {
  if (typeof raw !== 'string') return undefined;
  const low = raw.trim().toLowerCase();
  if (low === 'again' || low === 'good' || low === 'easy') return low;
  return undefined;
}

function extractRatingFromProse(text: string): SelfCheckConfidence | undefined {
  const nonEmptyLines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const standaloneRe = /^\[RATING:\s*(EASY|GOOD|AGAIN)\]$/i;
  const inlineTailRe = /\[RATING:\s*(EASY|GOOD|AGAIN)\][\s*_.,!;:?]*$/i;
  for (let i = nonEmptyLines.length - 1; i >= 0; i--) {
    const m = nonEmptyLines[i].match(standaloneRe);
    if (m?.[1]) return normalizeRating(m[1]);
  }
  const tailStart = Math.max(0, nonEmptyLines.length - 2);
  for (let i = nonEmptyLines.length - 1; i >= tailStart; i--) {
    const m = nonEmptyLines[i].match(inlineTailRe);
    if (m?.[1]) return normalizeRating(m[1]);
  }
  return undefined;
}

/**
 * Tolerantly parses a pasted Gemini/Claude/ChatGPT reply (full prose + trailing
 * fenced `trivial-rubric` / `json` block, or raw JSON) and validates every ID
 * strictly against the active exercise's ProofRubric.
 */
export function parseAiRubricCritique(
  rawReply: string,
  rubric?: ProofRubric
): ParsedRubricCritique {
  const trimmed = rawReply.trim();
  if (!trimmed) {
    return {
      feedbackMarkdown: '',
      criteriaIds: [],
      mistakeIds: [],
      invalidCriteriaCount: 0,
      hasStructuredBlock: false
    };
  }

  let jsonCandidate: string | null = null;
  let prose = trimmed;

  const isValidRubricPayload = (val: unknown): val is Record<string, unknown> => {
    if (!val || typeof val !== 'object' || Array.isArray(val)) return false;
    const rec = val as Record<string, unknown>;
    return (
      Array.isArray(rec.criteriaIds) ||
      Array.isArray(rec.mistakeIds) ||
      normalizeRating(rec.suggestedRating) !== undefined
    );
  };

  // Prefer explicit ```trivial-rubric block anywhere (last valid match wins)
  const rubricBlocks = Array.from(
    trimmed.matchAll(/```(?:trivial-rubric)\s*([\s\S]*?)```/gi)
  );
  for (let i = rubricBlocks.length - 1; i >= 0; i--) {
    const blk = rubricBlocks[i];
    try {
      const probe = JSON.parse(blk[1].trim());
      if (isValidRubricPayload(probe)) {
        jsonCandidate = blk[1].trim();
        const startIdx = blk.index ?? -1;
        prose =
          startIdx >= 0
            ? (trimmed.slice(0, startIdx) + trimmed.slice(startIdx + blk[0].length)).trim()
            : trimmed.replace(blk[0], '').trim();
        break;
      }
    } catch {
      // Malformed trivial-rubric block; fall through to earlier/json blocks
    }
  }

  if (!jsonCandidate) {
    // Fallback: last ```json block that parses with valid rubric fields
    const jsonBlocks = Array.from(trimmed.matchAll(/```json\s*([\s\S]*?)```/gi));
    for (let i = jsonBlocks.length - 1; i >= 0; i--) {
      const blk = jsonBlocks[i];
      try {
        const probe = JSON.parse(blk[1].trim());
        if (isValidRubricPayload(probe)) {
          jsonCandidate = blk[1].trim();
          const startIdx = blk.index ?? -1;
          prose =
            startIdx >= 0
              ? (trimmed.slice(0, startIdx) + trimmed.slice(startIdx + blk[0].length)).trim()
              : trimmed.replace(blk[0], '').trim();
          break;
        }
      } catch {
        // Not valid JSON; keep checking earlier blocks
      }
    }
    if (!jsonCandidate && trimmed.startsWith('{') && trimmed.endsWith('}')) {
      try {
        const probe = JSON.parse(trimmed);
        if (isValidRubricPayload(probe)) {
          jsonCandidate = trimmed;
          prose = '';
        }
      } catch {
        // Fall back to prose
      }
    }
  }

  const validCriteriaSet = new Set((rubric?.criteria || []).map((c) => c.id));
  const validMistakeSet = new Set((rubric?.commonMistakes || []).map((m) => m.id));

  let criteriaIds: string[] = [];
  let mistakeIds: string[] = [];
  let suggestedRating: SelfCheckConfidence | undefined;
  let invalidCriteriaCount = 0;
  let hasStructuredBlock = false;

  if (jsonCandidate) {
    try {
      const parsed = JSON.parse(jsonCandidate) as Record<string, unknown>;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        hasStructuredBlock = true;
        if (Array.isArray(parsed.criteriaIds)) {
          for (const rawId of parsed.criteriaIds) {
            if (typeof rawId !== 'string') continue;
            if (!rubric || validCriteriaSet.has(rawId)) {
              if (!criteriaIds.includes(rawId)) criteriaIds.push(rawId);
            } else {
              invalidCriteriaCount += 1;
            }
          }
        }
        if (Array.isArray(parsed.mistakeIds)) {
          for (const rawId of parsed.mistakeIds) {
            if (typeof rawId !== 'string') continue;
            if (!rubric || validMistakeSet.has(rawId)) {
              if (!mistakeIds.includes(rawId)) mistakeIds.push(rawId);
            } else {
              invalidCriteriaCount += 1;
            }
          }
        }
        suggestedRating = normalizeRating(parsed.suggestedRating);
        if (!prose && typeof parsed.summary === 'string' && parsed.summary.trim()) {
          prose = parsed.summary.trim();
        }
      }
    } catch {
      // Malformed JSON: fall back gracefully to prose display without throwing
      hasStructuredBlock = false;
      criteriaIds = [];
      mistakeIds = [];
    }
  }

  if (!suggestedRating) {
    suggestedRating = extractRatingFromProse(trimmed);
  }
  const cleanedProse = prose.replace(/\[RATING:\s*(EASY|GOOD|AGAIN)\]/gi, '').trim();

  return {
    feedbackMarkdown: cleanedProse || (hasStructuredBlock ? '' : trimmed),
    criteriaIds,
    mistakeIds,
    suggestedRating,
    invalidCriteriaCount,
    hasStructuredBlock
  };
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback
    }
  }
  if (typeof document === 'undefined') return false;
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

function decodeImageDataUrlToBlob(dataUrl: string): Blob | null {
  const m = /^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,([A-Za-z0-9+/=]+)$/i.exec(
    dataUrl.trim()
  );
  if (!m) return null;
  const mime = m[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : m[1].toLowerCase();
  const binary = atob(m[2]);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

async function convertBlobToPng(blob: Blob): Promise<Blob | null> {
  if (blob.type === 'image/png') return blob;
  if (typeof document === 'undefined' || typeof Image === 'undefined') return null;
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image decode failed'));
      el.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || img.width;
    canvas.height = img.naturalHeight || img.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0);
    return await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function copyOrDownloadPng(
  dataUrl: string,
  filename: string
): Promise<'copied' | 'downloaded' | 'failed'> {
  try {
    const blob = decodeImageDataUrlToBlob(dataUrl);
    if (!blob) return 'failed';
    if (
      typeof navigator !== 'undefined' &&
      navigator.clipboard?.write &&
      typeof ClipboardItem !== 'undefined'
    ) {
      const pngBlob = blob.type === 'image/png' ? blob : await convertBlobToPng(blob);
      if (pngBlob) {
        try {
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
          return 'copied';
        } catch {
          // Fallback to download on browsers restricting image clipboard writes
        }
      }
    }
    const ext =
      blob.type === 'image/jpeg' ? '.jpg' : blob.type === 'image/webp' ? '.webp' : '.png';
    const safeFilename = filename.replace(/\.(png|jpe?g|webp)$/i, '') + ext;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = safeFilename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return 'downloaded';
  } catch {
    return 'failed';
  }
}

export function downloadMarkdownFile(content: string, filename: string): void {
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

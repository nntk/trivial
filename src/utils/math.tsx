/* eslint-disable no-control-regex */
import { memo, useMemo } from 'react';
import katex from 'katex';

const MAX_CACHE_ENTRIES = 2000;
const MAX_RICH_CACHE_ENTRIES = 250;
const MAX_CACHED_CONTENT_LENGTH = 8000;
const mathHtmlCache = new Map<string, string>();
const richMathHtmlCache = new Map<string, string>();

export function clearMathHtmlCache(): void {
  mathHtmlCache.clear();
  richMathHtmlCache.clear();
}

export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function countPrecedingBackslashes(str: string, idx: number): number {
  let count = 0;
  for (let i = idx - 1; i >= 0 && str[i] === '\\'; i--) {
    count++;
  }
  return count;
}

/**
 * Normalizes alternative LaTeX delimiters (\[...\] and \(...\)) commonly emitted by LLMs
 * into KaTeX-friendly $$...$$ and $...$ delimiters, without misparsing LaTeX spacing
 * linebreaks such as `\\[4pt]`.
 */
export function normalizeLatexDelimiters(content: string): string {
  if (!content) return '';
  let out = '';
  let i = 0;
  const len = content.length;
  let noMoreCloseParen = false;
  let noMoreCloseBracket = false;

  while (i < len) {
    // Preserve inline backtick code spans verbatim so `\(x\)` stays literal code
    if (content[i] === '`' && countPrecedingBackslashes(content, i) % 2 === 0) {
      let j = i + 1;
      let found = -1;
      while (j < len && content[j] !== '\n') {
        if (content[j] === '`') {
          found = j;
          break;
        }
        j++;
      }
      if (found > i + 1) {
        out += content.slice(i, found + 1);
        i = found + 1;
        continue;
      }
    }
    if (content[i] === '\\' && countPrecedingBackslashes(content, i) % 2 === 0) {
      const next = content[i + 1];
      if ((next === '[' && !noMoreCloseBracket) || (next === '(' && !noMoreCloseParen)) {
        const closeChar = next === '[' ? ']' : ')';
        const isInline = next === '(';
        let j = i + 2;
        let found = -1;
        let stoppedAtParagraphBreak = false;
        while (j < len - 1) {
          if (isInline && content[j] === '\n' && content[j + 1] === '\n') {
            stoppedAtParagraphBreak = true;
            break;
          }
          if (
            content[j] === '\\' &&
            content[j + 1] === closeChar &&
            countPrecedingBackslashes(content, j) % 2 === 0
          ) {
            found = j;
            break;
          }
          j++;
        }
        if (found !== -1) {
          const inner = content.slice(i + 2, found);
          if (inner.trim().length > 0) {
            out += next === '[' ? `$$${inner}$$` : `$${inner}$`;
          } else {
            out += content.slice(i, found + 2);
          }
          i = found + 2;
          continue;
        }
        if (!stoppedAtParagraphBreak) {
          if (next === '[') noMoreCloseBracket = true;
          else noMoreCloseParen = true;
        }
      }
    }
    out += content[i];
    i++;
  }
  return out;
}

function renderKatexToken(latex: string, isDisplay: boolean): string {
  try {
    return katex.renderToString(latex, {
      displayMode: isDisplay,
      throwOnError: false,
      strict: false,
      trust: false,
      maxExpand: 1000,
      maxSize: 50
    });
  } catch (_err) {
    return '<code class="font-mono text-brand-text">' + escapeHtml(latex) + '</code>';
  }
}

/**
 * Scans `text` for display (`$$...$$`) and inline (`$...$`) math spans, ignoring escaped `\$`
 * and refusing to match unclosed single `$` across blank-line paragraph breaks.
 */
function scanMathTokens(
  text: string,
  onPlain: (plain: string) => void,
  onMath: (latex: string, isDisplay: boolean) => void,
  onCode?: (code: string) => void
): void {
  const len = text.length;
  let plainStart = 0;
  let i = 0;

  while (i < len) {
    if (onCode && text[i] === '`' && countPrecedingBackslashes(text, i) % 2 === 0) {
      let j = i + 1;
      let found = -1;
      while (j < len && text[j] !== '\n') {
        if (text[j] === '`') {
          found = j;
          break;
        }
        j++;
      }
      if (found > i + 1) {
        if (i > plainStart) onPlain(text.slice(plainStart, i));
        onCode(text.slice(i + 1, found));
        i = found + 1;
        plainStart = i;
        continue;
      }
    }
    if (text[i] === '$' && countPrecedingBackslashes(text, i) % 2 === 0) {
      if (text[i + 1] === '$') {
        let j = i + 2;
        let found = -1;
        while (j < len - 1) {
          if (
            text[j] === '$' &&
            text[j + 1] === '$' &&
            countPrecedingBackslashes(text, j) % 2 === 0
          ) {
            found = j;
            break;
          }
          j++;
        }
        if (found > i + 2) {
          if (i > plainStart) onPlain(text.slice(plainStart, i));
          onMath(text.slice(i + 2, found).trim(), true);
          i = found + 2;
          plainStart = i;
          continue;
        }
        // Unclosed `$$` (e.g. mid-stream AI output): advance past both `$` chars so the
        // second `$` is not mistakenly parsed as an inline `$...$` opener.
        i += 2;
        continue;
      } else {
        let j = i + 1;
        let found = -1;
        while (j < len) {
          // Never allow an unclosed single `$` to swallow across a paragraph break (LF or CRLF)
          if (
            (text[j] === '\n' && text[j + 1] === '\n') ||
            (text[j] === '\r' && text[j + 1] === '\n' && text[j + 2] === '\r' && text[j + 3] === '\n')
          ) {
            break;
          }
          if (text[j] === '$' && countPrecedingBackslashes(text, j) % 2 === 0) {
            // Do not let an unclosed inline `$` collide with a `$$` display-math opener
            if (text[j + 1] === '$') break;
            found = j;
            break;
          }
          j++;
        }
        if (found > i + 1) {
          const inner = text.slice(i + 1, found).trim();
          if (inner.length > 0) {
            if (i > plainStart) onPlain(text.slice(plainStart, i));
            onMath(inner, false);
            i = found + 1;
            plainStart = i;
            continue;
          }
        }
      }
    }
    i++;
  }

  if (plainStart < len) {
    onPlain(text.slice(plainStart));
  }
}

export function formatPlainSegment(segment: string): string {
  const escaped = escapeHtml(segment);
  // Support **bold** and newlines cleanly
  return escaped
    .replace(/\*\*([^*]+)\*\*/g, '<strong class="font-semibold text-brand-text">$1</strong>')
    .replace(/\n/g, '<br />');
}

export function formatRichPlainSegment(segment: string): string {
  const escaped = escapeHtml(segment);
  const inlineFormat = (line: string): string => {
    return line
      .replace(/\*\*([^*]+)\*\*/g, '<strong class="font-semibold text-brand-text">$1</strong>')
      .replace(/(^|[^*])\*([^\s*](?:[^*\n]*[^\s*])?)\*(?!\*)/g, '$1<em class="italic text-ink">$2</em>');
  };

  const lines = escaped.split('\n');
  const out: string[] = [];
  let listType: 'ul' | 'ol' | null = null;
  let olCounter = 0;
  let lastClosedWasBlock = false;

  const closeList = (fromBlock = false) => {
    if (listType) {
      out.push(`</${listType}>`);
      if (!fromBlock) olCounter = 0;
      listType = null;
    }
    lastClosedWasBlock = fromBlock;
  };

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (/^\u0000BLOCK\d+\u0000$/.test(trimmed)) {
      closeList(true);
      out.push(trimmed);
      continue;
    }

    const headingMatch = /^(#{1,3})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      closeList();
      out.push(
        `<div class="font-bold text-brand-text mt-1.5 mb-0.5">${inlineFormat(headingMatch[2])}</div>`
      );
      continue;
    }

    const ulMatch = /^[-*•]\s+(.+)$/.exec(trimmed);
    if (ulMatch) {
      if (listType !== 'ul') {
        closeList();
        listType = 'ul';
        out.push('<ul class="list-disc pl-4 my-1 space-y-0.5">');
      }
      out.push(`<li>${inlineFormat(ulMatch[1])}</li>`);
      continue;
    }

    const olMatch = /^(\d+)\.\s+(.+)$/.exec(trimmed);
    if (olMatch) {
      const explicitNum = Number(olMatch[1]);
      if (listType !== 'ol') {
        closeList(lastClosedWasBlock);
        listType = 'ol';
        const startNum =
          lastClosedWasBlock && olCounter > 0
            ? Math.max(olCounter + 1, Number.isFinite(explicitNum) ? explicitNum : olCounter + 1)
            : Number.isFinite(explicitNum) && explicitNum > 1
            ? explicitNum
            : 1;
        olCounter = startNum - 1;
        out.push(
          startNum > 1
            ? `<ol start="${startNum}" class="list-decimal pl-4 my-1 space-y-0.5">`
            : '<ol class="list-decimal pl-4 my-1 space-y-0.5">'
        );
      }
      olCounter += 1;
      lastClosedWasBlock = false;
      out.push(`<li>${inlineFormat(olMatch[2])}</li>`);
      continue;
    }

    closeList();
    const formatted = inlineFormat(rawLine);
    const nextIsBlock = i + 1 < lines.length && /^\u0000BLOCK\d+\u0000$/.test(lines[i + 1].trim());
    if (i < lines.length - 1 && !nextIsBlock) {
      out.push(formatted + '<br />');
    } else {
      out.push(formatted);
    }
  }

  closeList();
  return out.join('');
}

function getCached(cache: Map<string, string>, content: string): string | undefined {
  const cached = cache.get(content);
  if (cached !== undefined) {
    cache.delete(content);
    cache.set(content, cached);
  }
  return cached;
}

function setCached(cache: Map<string, string>, maxEntries: number, content: string, html: string): void {
  if (cache.size >= maxEntries) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) cache.delete(oldestKey);
  }
  cache.set(content, html);
}

export function renderMathHtml(content: string, useCache: boolean = true): string {
  if (!content) return '';
  const canCache = useCache && content.length <= MAX_CACHED_CONTENT_LENGTH;
  if (canCache) {
    const cached = getCached(mathHtmlCache, content);
    if (cached !== undefined) return cached;
  }

  // Strip null/SOH control chars so internal sentinel placeholders can never collide with input
  const safeInput = content.replace(/[\u0000\u0001]/g, '');
  const tokens: string[] = [];
  let skeleton = '';
  scanMathTokens(
    safeInput,
    (plain) => {
      skeleton += plain;
    },
    (latex, isDisplay) => {
      const idx = tokens.length;
      tokens.push(renderKatexToken(latex, isDisplay));
      skeleton += `\u0000TOK${idx}\u0000`;
    }
  );

  const html = formatPlainSegment(skeleton).replace(
    /\u0000TOK(\d+)\u0000/g,
    (_m, idx: string) => tokens[Number(idx)] ?? ''
  );

  if (canCache) setCached(mathHtmlCache, MAX_CACHE_ENTRIES, content, html);
  return html;
}

export function renderRichMathHtml(content: string, useCache: boolean = true): string {
  if (!content) return '';
  const canCache = useCache && content.length <= MAX_CACHED_CONTENT_LENGTH;
  if (canCache) {
    const cached = getCached(richMathHtmlCache, content);
    if (cached !== undefined) return cached;
  }

  const safeInput = content.replace(/[\u0000\u0001]/g, '');
  const tokens: string[] = [];
  const blocks: string[] = [];

  // 1. Protect fenced code blocks first before math or inline-code tokenization
  const withFencedProtected = safeInput.replace(
    /```[^\r\n]*\r?\n([\s\S]*?)```/g,
    (_m, code: string) => {
      const idx = blocks.length;
      blocks.push(
        `<pre class="my-1.5 p-2.5 rounded-lg bg-elevated border border-line text-ink font-mono text-xs overflow-x-auto whitespace-pre"><code>${escapeHtml(
          code.replace(/\n$/, '')
        )}</code></pre>`
      );
      return `\n\u0000BLOCK${idx}\u0000\n`;
    }
  );

  // 2. Normalize \[...\] and \(...\) delimiters, then scan math & inline-code tokens together
  //    left-to-right so backticks inside $$...$$ / $...$ stay math AND `$x$` stays inline code.
  const normalized = normalizeLatexDelimiters(withFencedProtected);
  let mdSkeleton = '';
  let trimNextLeadingNewline = false;
  scanMathTokens(
    normalized,
    (plain) => {
      if (trimNextLeadingNewline) {
        trimNextLeadingNewline = false;
        mdSkeleton += plain.replace(/^\r?\n/, '');
      } else {
        mdSkeleton += plain;
      }
    },
    (latex, isDisplay) => {
      trimNextLeadingNewline = false;
      if (isDisplay) {
        const idx = blocks.length;
        blocks.push(renderKatexToken(latex, true));
        if (mdSkeleton.length > 0 && !mdSkeleton.endsWith('\n')) {
          mdSkeleton += '\n';
        }
        mdSkeleton += `\u0000BLOCK${idx}\u0000\n`;
        trimNextLeadingNewline = true;
      } else {
        const idx = tokens.length;
        tokens.push(renderKatexToken(latex, false));
        mdSkeleton += `\u0000TOK${idx}\u0000`;
      }
    },
    (code) => {
      trimNextLeadingNewline = false;
      const idx = tokens.length;
      tokens.push(
        `<code class="px-1 py-0.5 rounded bg-elevated text-brand-text font-mono text-[0.9em]">${escapeHtml(
          code
        )}</code>`
      );
      mdSkeleton += `\u0000TOK${idx}\u0000`;
    }
  );
  if (trimNextLeadingNewline && mdSkeleton.endsWith('\n')) {
    mdSkeleton = mdSkeleton.slice(0, -1);
  }

  // 3. Parse Markdown lists, headings, bold/italic across intact lines, then restore BLOCK & TOK in one pass
  const formatted = formatRichPlainSegment(mdSkeleton);
  const html = formatted.replace(/\u0000(BLOCK|TOK)(\d+)\u0000/g, (_m, kind: string, idx: string) =>
    kind === 'BLOCK' ? blocks[Number(idx)] ?? '' : tokens[Number(idx)] ?? ''
  );

  if (canCache) setCached(richMathHtmlCache, MAX_RICH_CACHE_ENTRIES, content, html);
  return html;
}

export interface MathTextProps {
  content: string;
  className?: string;
  rich?: boolean;
  cache?: boolean;
}

export const MathText = memo(function MathText({ content, className, rich = false, cache = true }: MathTextProps) {
  const html = useMemo(
    () => (rich ? renderRichMathHtml(content, cache) : renderMathHtml(content, cache)),
    [content, rich, cache]
  );
  if (rich) {
    return <div className={className || ''} dangerouslySetInnerHTML={{ __html: html }} />;
  }
  return <span className={className || ''} dangerouslySetInnerHTML={{ __html: html }} />;
});

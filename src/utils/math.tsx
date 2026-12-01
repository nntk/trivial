import { useMemo } from 'react';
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

/**
 * Normalizes alternative LaTeX delimiters (\[...\] and \(...\)) commonly emitted by LLMs
 * into KaTeX-friendly $$...$$ and $...$ delimiters.
 */
export function normalizeLatexDelimiters(content: string): string {
  if (!content) return '';
  return content
    .replace(/\\\[([\s\S]+?)\\\]/g, (_m, inner: string) => `$$${inner}$$`)
    .replace(/\\\(([\s\S]+?)\\\)/g, (_m, inner: string) => `$${inner}$`);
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
    // Protect inline code spans before applying bold/italic emphasis so `*` inside code is untouched.
    const codeSpans: string[] = [];
    const withPlaceholders = line.replace(/`([^`]+)`/g, (_m, inner: string) => {
      const idx = codeSpans.length;
      codeSpans.push(
        `<code class="px-1 py-0.5 rounded bg-elevated text-brand-text font-mono text-[0.9em]">${inner}</code>`
      );
      return `\u0000CODE${idx}\u0000`;
    });
    const emphasized = withPlaceholders
      .replace(/\*\*([^*]+)\*\*/g, '<strong class="font-semibold text-brand-text">$1</strong>')
      .replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, '$1<em class="italic text-ink">$2</em>');
    return emphasized.replace(/\u0000CODE(\d+)\u0000/g, (_m, idx: string) => codeSpans[Number(idx)] ?? '');
  };

  const lines = escaped.split('\n');
  const out: string[] = [];
  let listType: 'ul' | 'ol' | null = null;

  const closeList = () => {
    if (listType) {
      out.push(`</${listType}>`);
      listType = null;
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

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

    const olMatch = /^\d+\.\s+(.+)$/.exec(trimmed);
    if (olMatch) {
      if (listType !== 'ol') {
        closeList();
        listType = 'ol';
        out.push('<ol class="list-decimal pl-4 my-1 space-y-0.5">');
      }
      out.push(`<li>${inlineFormat(olMatch[1])}</li>`);
      continue;
    }

    closeList();
    const formatted = inlineFormat(rawLine);
    if (i < lines.length - 1) {
      out.push(formatted + '<br />');
    } else {
      out.push(formatted);
    }
  }

  closeList();
  return out.join('');
}

function renderTokenizedMath(
  content: string,
  cache: Map<string, string>,
  maxCacheEntries: number,
  plainFormatter: (seg: string) => string,
  normalizeDelimiters: boolean,
  useCache: boolean
): string {
  if (!content) return '';
  const canCache = useCache && content.length <= MAX_CACHED_CONTENT_LENGTH;
  if (canCache) {
    const cached = cache.get(content);
    if (cached !== undefined) {
      // Refresh insertion order for simple LRU eviction
      cache.delete(content);
      cache.set(content, cached);
      return cached;
    }
  }

  const normalized = normalizeDelimiters ? normalizeLatexDelimiters(content) : content;
  // Split by display math $$...$$ first, then inline math $...$
  const tokenRegex = /(\$\$[\s\S]+?\$\$|\$(?:\\.|[^$\\])+\$)/g;
  let result = '';
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(normalized)) !== null) {
    if (match.index > lastIndex) {
      result += plainFormatter(normalized.slice(lastIndex, match.index));
    }
    const token = match[0];
    const isDisplay = token.startsWith('$$') && token.endsWith('$$');
    const latex = isDisplay ? token.slice(2, -2).trim() : token.slice(1, -1).trim();

    try {
      result += katex.renderToString(latex, {
        displayMode: isDisplay,
        throwOnError: false,
        strict: false,
        trust: false,
        maxExpand: 1000,
        maxSize: 50
      });
    } catch (_err) {
      result += '<code class="font-mono text-brand-text">' + escapeHtml(latex) + '</code>';
    }
    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < normalized.length) {
    result += plainFormatter(normalized.slice(lastIndex));
  }

  if (canCache) {
    if (cache.size >= maxCacheEntries) {
      const oldestKey = cache.keys().next().value;
      if (oldestKey !== undefined) cache.delete(oldestKey);
    }
    cache.set(content, result);
  }
  return result;
}

export function renderMathHtml(content: string, useCache: boolean = true): string {
  return renderTokenizedMath(content, mathHtmlCache, MAX_CACHE_ENTRIES, formatPlainSegment, false, useCache);
}

export function renderRichMathHtml(content: string, useCache: boolean = true): string {
  return renderTokenizedMath(
    content,
    richMathHtmlCache,
    MAX_RICH_CACHE_ENTRIES,
    formatRichPlainSegment,
    true,
    useCache
  );
}

export interface MathTextProps {
  content: string;
  className?: string;
  rich?: boolean;
  cache?: boolean;
}

export function MathText({ content, className, rich = false, cache = true }: MathTextProps) {
  const html = useMemo(
    () => (rich ? renderRichMathHtml(content, cache) : renderMathHtml(content, cache)),
    [content, rich, cache]
  );
  return <span className={className || ''} dangerouslySetInnerHTML={{ __html: html }} />;
}

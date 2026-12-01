import { beforeEach, describe, expect, it } from 'vitest';
import {
  clearMathHtmlCache,
  escapeHtml,
  formatRichPlainSegment,
  renderMathHtml,
  renderRichMathHtml
} from '../math';

describe('math rendering & XSS hardening', () => {
  beforeEach(() => {
    clearMathHtmlCache();
  });

  it('escapes HTML metacharacters safely', () => {
    expect(escapeHtml(`<img src="x" onerror='alert(1)'> &`)).toBe(
      '&lt;img src=&quot;x&quot; onerror=&#39;alert(1)&#39;&gt; &amp;'
    );
  });

  it('protects asterisks inside inline code spans from emphasis regexes', () => {
    const html = formatRichPlainSegment('Use `a * b * c` and *italic* text');
    expect(html).toContain('>a * b * c</code>');
    expect(html).toContain('<em class="italic text-ink">italic</em>');
  });

  it('renders valid LaTeX via KaTeX and handles uncached streaming mode', () => {
    const cached = renderMathHtml('Let $x^2 + 1 > 0$.');
    expect(cached).toContain('katex');
    const uncached = renderRichMathHtml('Step: $a_n \\to 0$', false);
    expect(uncached).toContain('katex');
  });

  it('survives malformed LaTeX without throwing', () => {
    expect(() => renderMathHtml('$\\frac{1$')).not.toThrow();
    expect(() => renderRichMathHtml('$$\\begin{invalid}$$', false)).not.toThrow();
  });
});

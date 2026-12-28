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
    const html = renderRichMathHtml('Use `a * b * c` and *italic* text', false);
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

  it('keeps Markdown lists, headings, and bold intact when containing inline LaTeX', () => {
    const ulHtml = renderRichMathHtml('- First $x > 0$ tail\n- Second $y < 1$', false);
    expect(ulHtml.match(/<ul\b/g)).toHaveLength(1);
    expect(ulHtml.match(/<li>/g)).toHaveLength(2);
    expect(ulHtml).toMatch(/<li>First .*katex.* tail<\/li>/);

    const olHtml = renderRichMathHtml('1. Let $a_n$\n2. Then $b_n$', false);
    expect(olHtml.match(/<ol\b/g)).toHaveLength(1);
    expect(olHtml.match(/<li>/g)).toHaveLength(2);

    const headingHtml = renderRichMathHtml('### Satz $A$', false);
    expect(headingHtml).toMatch(/<div class="font-bold[^>]*>Satz .*katex.*<\/div>/);

    const boldHtml = renderRichMathHtml('**let $x > 0$ hold**', false);
    expect(boldHtml).toMatch(/<strong[^>]*>let .*katex.* hold<\/strong>/);
  });

  it('protects LaTeX spacing linebreaks, escaped dollars, code blocks, and KaTeX trust:false', () => {
    const aligned = renderRichMathHtml('$$a \\\\[4pt] b$$ and \\(x\\)', false);
    expect(aligned).toContain('katex');

    const code = renderRichMathHtml('Inline `$x$` and\n```\n$y$\n```', false);
    expect(code).toContain('>$x$</code>');
    expect(code).toContain('<code>$y$</code>');

    const escaped = renderMathHtml('Price is \\$5 and \\$10', false);
    expect(escaped).not.toContain('katex');

    const xss = renderMathHtml('$\\href{javascript:alert(1)}{click}$', false);
    expect(xss).not.toMatch(/<a\b/i);
    expect(xss).not.toContain('href="javascript:');
  });

  it('does not corrupt prose on unclosed $$ during streaming, avoids display-math <br/>, and spares arithmetic *', () => {
    const streaming = renderRichMathHtml('Wait $$x^2 + 1 and then $y > 0$ done', false);
    expect(streaming).toContain('Wait $$x^2 + 1 and then ');
    expect(streaming).toContain('katex');

    const disp = renderRichMathHtml('Intro\n$$a_n \\to 0$$\nOutro', false);
    expect(disp).not.toContain('<br /><span class="katex-display">');
    expect(disp).not.toContain('</span><br />Outro');

    const arith = formatRichPlainSegment('Compute 2 * 3 = 6 and 4 * 5 = 20 with *real* italics');
    expect(arith).toContain('2 * 3 = 6 and 4 * 5 = 20');
    expect(arith).toContain('<em class="italic text-ink">real</em>');
  });

  it('preserves backticks inside display/inline math without breaking KaTeX while keeping `$x$` as inline code', () => {
    const mathWithBacktick = renderRichMathHtml('$$\\text{`a` and `b`} + x^2$$ and `$y$`', false);
    expect(mathWithBacktick).toContain('katex-display');
    expect(mathWithBacktick).toContain('>$y$</code>');
    expect(mathWithBacktick).not.toContain('TOK0');
  });
});

import { sleep, waitFor, type CdpClient, type E2eResult } from './harness.ts';

export async function runCoreFlows(
  cdp: CdpClient,
  baseUrl: string,
  results: E2eResult[]
): Promise<void> {
  // 1. Clean mount & zero KaTeX errors
  await cdp.send('Page.navigate', { url: `${baseUrl}/index.html` });
  await waitFor(cdp, "document.querySelectorAll('.math-card').length > 0");
  await cdp.evalJs('localStorage.clear(); location.reload();');
  await sleep(500);
  await waitFor(cdp, "document.querySelectorAll('.math-card').length > 0");

  const mountInfo = await cdp.evalJs<{ cards: number; katex: number; katexErr: number }>(`
    return {
      cards: document.querySelectorAll('.math-card').length,
      katex: document.querySelectorAll('.katex').length,
      katexErr: document.querySelectorAll('.katex-error').length
    };
  `);
  if (mountInfo.cards <= 0 || mountInfo.katex <= 0 || mountInfo.katexErr !== 0) {
    throw new Error(`Invalid mount state: ${JSON.stringify(mountInfo)}`);
  }
  results.push([
    '1_mount_and_katex',
    true,
    `${mountInfo.cards} starter cards, ${mountInfo.katex} KaTeX nodes, 0 KaTeX errors`
  ]);

  // 2. Service Worker precache registration (verifies multi-chunk offline PWA setup)
  const swState = await cdp.evalJs<string>(`
    if (!('serviceWorker' in navigator)) return 'unsupported';
    const reg = await navigator.serviceWorker.ready;
    return reg.active ? reg.active.state : (reg.installing ? reg.installing.state : 'none');
  `);
  if (swState !== 'activated' && swState !== 'activating') {
    throw new Error(`Service worker failed to activate: ${swState}`);
  }
  results.push(['2_service_worker_precache', true, `Service worker state=${swState}`]);

  // 3. Verify zero default search bar -> top-nav Search & Filter toggle -> Free Mode via Settings -> ExerciseLab
  const defaultAtelierInputs = await cdp.evalJs<number>(
    "return document.querySelectorAll('[data-panel=\"atelier-search\"], main input[type=\"text\"]').length;"
  );
  if (defaultAtelierInputs !== 0) {
    throw new Error(`Expected 0 inline Atelier search bars by default, got ${defaultAtelierInputs}`);
  }
  await cdp.evalJs(`
    const sBtn = document.querySelector('[data-tour="header-search"]');
    if (!sBtn) throw new Error('Top-nav search toggle missing in Atelier');
    sBtn.click();
  `);
  await waitFor(cdp, "document.querySelector('[data-panel=\"atelier-search\"]') !== null");
  await cdp.evalJs(`
    const input = document.querySelector('[data-panel="atelier-search"] input');
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    setter.call(input, 'Potenz');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  `);
  await sleep(150);
  await cdp.evalJs("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));");
  await waitFor(cdp, "document.querySelector('[data-panel=\"atelier-search\"]') === null");
  const chipKept = await cdp.evalJs<boolean>(
    "return document.body.innerText.includes('Potenz') && document.querySelectorAll('.math-card').length === 1;"
  );
  if (!chipKept) throw new Error('Expected Atelier filter to persist as chip when search panel closes');
  await cdp.evalJs(`
    const clr = Array.from(document.querySelectorAll('button')).find(b => b.textContent?.includes('Filter zurücksetzen'));
    if (clr) clr.click();
  `);
  await sleep(150);

  await cdp.evalJs(`
    const settingsBtn = document.querySelector('[data-tour="header-settings"]');
    if (!settingsBtn) throw new Error('Settings button not found');
    settingsBtn.click();
  `);
  await waitFor(cdp, "document.body.innerText.includes('Freier Modus')");
  await cdp.evalJs(`
    const btn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Freier Modus'));
    if (!btn) throw new Error('Free Mode button not found inside Settings');
    btn.click();
  `);
  await sleep(150);
  await cdp.evalJs("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));");
  await sleep(200);
  await cdp.evalJs(`
    const btn = document.querySelector('[data-tour="nav-exercises"]') ||
      Array.from(document.querySelectorAll('header button')).find(b => b.textContent.includes('Übungen'));
    if (!btn) throw new Error('Exercises tab not found');
    btn.click();
  `);
  await waitFor(cdp, "document.body.innerText.includes('Mastery-Challenge')");

  await cdp.evalJs(`
    const tfBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.replace('✕', '').trim() === 'Falsch');
    if (!tfBtn) throw new Error('True/False button not found');
    tfBtn.click();
  `);
  await sleep(300);
  await cdp.evalJs(`
    const scratchToggle = Array.from(document.querySelectorAll('button')).find(
      b => b.textContent.includes('Beweis-Skizze') || b.textContent.includes('Beweis-Werkstatt')
    );
    if (scratchToggle) scratchToggle.click();
  `);
  await sleep(150);
  const xpAfter = await cdp.evalJs<{ xpText: string; hasProofBtn: boolean }>(`
    const xpText = Array.from(document.querySelectorAll('header button')).map(b => b.textContent).find(t => t.includes('XP')) || '';
    const hasProofBtn = Array.from(document.querySelectorAll('button')).some(
      b => b.textContent.includes('Beweis prüfen (KI)') || b.textContent.includes('Beweis für Gemini kopieren')
    );
    return { xpText, hasProofBtn };
  `);
  if (!xpAfter.xpText.includes('XP') || xpAfter.xpText.trim().startsWith('0 XP') || !xpAfter.hasProofBtn) {
    throw new Error(`Exercise check failed: ${JSON.stringify(xpAfter)}`);
  }
  results.push([
    '3_exercises_mastery_and_proof_btn',
    true,
    `XP updated (${xpAfter.xpText.trim()}), AI Proof Checker present`
  ]);

  // 4. Mastery Challenge
  await cdp.evalJs(`
    const tab = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Mastery-Challenge'));
    if (!tab) throw new Error('Mastery Challenge tab not found');
    tab.click();
  `);
  await sleep(200);
  await cdp.evalJs(`
    const start = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Mastery-Challenge starten'));
    if (!start) throw new Error('Start Mastery Challenge button not found');
    start.click();
  `);
  await sleep(300);
  const mcCount = await cdp.evalJs<number>(`
    return Array.from(document.querySelectorAll('span')).filter(s => /^#[1-6]$/.test(s.textContent.trim())).length;
  `);
  if (mcCount < 4) throw new Error(`Expected >=4 Mastery Challenge questions, got ${mcCount}`);
  results.push(['4_mastery_challenge', true, `Launched Mastery Challenge with ${mcCount} questions`]);

  // 5. Lazy Progress Dashboard & lazy Knowledge Constellation (d3-force SVG)
  await cdp.evalJs(`
    const btn = document.querySelector('[data-tour="nav-progress"]') ||
      Array.from(document.querySelectorAll('header button')).find(b => b.textContent.includes('Fortschritt'));
    if (!btn) throw new Error('Progress tab not found');
    btn.click();
  `);
  await waitFor(cdp, "document.body.innerText.includes('/ 6.00')");
  const dashInfo = await cdp.evalJs<{ hasGrade: boolean; hasDist: boolean }>(`
    const txt = document.body.innerText.toLowerCase();
    return {
      hasGrade: /\\d\\.\\d{2}\\s*\\/\\s*6\\.00/.test(txt),
      hasDist: txt.includes('meisterschaft pro kapitel') || txt.includes('meisterschafts-verteilung')
    };
  `);
  if (!dashInfo.hasGrade || !dashInfo.hasDist) {
    throw new Error(`Dashboard missing sections: ${JSON.stringify(dashInfo)}`);
  }

  await cdp.evalJs(`
    const btn = document.querySelector('[data-tour="nav-constellation"]') ||
      Array.from(document.querySelectorAll('header button')).find(b => b.textContent.includes('Konstellation'));
    if (!btn) throw new Error('Constellation tab not found');
    btn.click();
  `);
  await waitFor(cdp, "document.querySelectorAll('svg g rect').length >= 50");
  const graphInfo = await cdp.evalJs<{ rects: number; paths: number }>(`
    return {
      rects: document.querySelectorAll('svg g rect').length,
      paths: document.querySelectorAll('svg g path').length
    };
  `);
  if (graphInfo.rects < 50 || graphInfo.paths < 50) {
    throw new Error(`Graph too sparse: ${JSON.stringify(graphInfo)}`);
  }
  results.push([
    '5_dashboard_and_constellation',
    true,
    `Grade & mastery bars rendered; SVG DAG has ${graphInfo.rects} nodes & ${graphInfo.paths} edges`
  ]);

  // 6. Lazy AI Tutor Drawer (Subscription Mode default + BYOK API Settings tab) + Settings Sync modal
  await cdp.evalJs(`
    const btn = Array.from(document.querySelectorAll('header button')).find(b => b.textContent.includes('AI'));
    if (!btn) throw new Error('AI Tutor button not found');
    btn.click();
  `);
  await waitFor(cdp, "document.body.innerText.includes('Gemini') && document.body.innerText.includes('Abo-Modus')");
  await cdp.evalJs(`
    const apiTab = Array.from(document.querySelectorAll('button')).find(b => b.textContent && b.textContent.trim() === 'API-Einstellungen');
    if (!apiTab) throw new Error('API Settings tab not found');
    apiTab.click();
  `);
  await waitFor(cdp, "document.body.innerText.includes('Google Gemini')");
  const aiInfo = await cdp.evalJs<Record<string, boolean>>(`
    const txt = document.body.innerText;
    return {
      hasGemini: txt.includes('Google Gemini'),
      hasOpenAI: txt.includes('OpenAI'),
      hasAnthropic: txt.includes('Anthropic Claude'),
      hasCustom: txt.includes('Custom (OpenAI-compatible)'),
      hasCurrentGemini:
        txt.includes('Gemini Helium') &&
        txt.includes('Gemini 4 Hydrogen') &&
        txt.includes('Gemini 4 Neon') &&
        !txt.includes('Gemini 3.6 Flash'),
      hasSocratic: txt.includes('Sokratisch')
    };
  `);
  if (!Object.values(aiInfo).every(Boolean)) {
    throw new Error(`AI Tutor missing controls: ${JSON.stringify(aiInfo)}`);
  }
  await cdp.evalJs("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));");
  await sleep(200);
  results.push(['6_ai_tutor_drawer', true, 'Subscription Mode default + current 2026 BYOK models + Socratic toggle verified']);

  // 7. Settings Popover + Lazy EN Locale Overlay Chunk + Reload Persistence
  await cdp.evalJs(`
    const btn = document.querySelector('header button[aria-label*="Einstellungen"]');
    if (!btn) throw new Error('Settings button not found');
    btn.click();
  `);
  await sleep(200);
  await cdp.evalJs(`
    const enBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.trim().toLowerCase() === 'en');
    if (!enBtn) throw new Error('EN locale button not found');
    enBtn.click();
  `);
  await waitFor(
    cdp,
    "document.body.innerText.includes('Constellation') && document.body.innerText.includes('Exercises')"
  );
  await cdp.evalJs(`
    const btn = document.querySelector('[data-tour="nav-atelier"]');
    if (btn) btn.click();
  `);
  await waitFor(cdp, "document.body.innerText.includes('Power Set')");

  await cdp.send('Page.reload');
  await sleep(600);
  await waitFor(cdp, "document.querySelectorAll('header button').length > 0");
  await waitFor(cdp, "document.body.innerText.includes('Power Set')");
  const persisted = await cdp.evalJs<{ xp: number; locale: string | null; masteryKeys: number }>(`
    const raw = localStorage.getItem('trivial_analysis1_v1');
    const parsed = raw ? JSON.parse(raw) : null;
    return {
      xp: parsed ? parsed.xp : 0,
      locale: parsed ? parsed.locale : null,
      masteryKeys: parsed && parsed.exerciseMastery ? Object.keys(parsed.exerciseMastery).length : 0
    };
  `);
  if (persisted.xp <= 0 || persisted.masteryKeys < 1 || persisted.locale !== 'en') {
    throw new Error(`Persistence check failed: ${JSON.stringify(persisted)}`);
  }
  results.push([
    '7_lazy_en_locale_and_persistence',
    true,
    `Locale=en (lazy overlay merged), XP=${persisted.xp}, masteryRecords=${persisted.masteryKeys} persisted`
  ]);

  // 8. Switch to Linear Algebra I and verify Light Mode theme toggle
  await cdp.evalJs(`
    const switcher = document.querySelector('[data-tour="course-switcher"]');
    if (!switcher) throw new Error('Course switcher not found');
    switcher.click();
  `);
  await waitFor(cdp, "document.querySelectorAll('[role=\"option\"]').length >= 2");
  await cdp.evalJs(`
    const opts = Array.from(document.querySelectorAll('[role="option"]'));
    const la = opts.find(o => o.textContent && o.textContent.includes('Linear Algebra'));
    if (!la) throw new Error('Linear Algebra I option not found');
    la.click();
  `);
  await waitFor(cdp, "document.querySelectorAll('.math-card').length > 0 && localStorage.getItem('trivial_active_course') === 'trivial_linalg1_v1'");
  await cdp.evalJs(`
    const settings = document.querySelector('[data-tour="header-settings"]');
    if (settings) settings.click();
  `);
  await sleep(150);
  await cdp.evalJs(`
    const lightBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent && b.textContent.trim() === 'Light');
    if (lightBtn) lightBtn.click();
  `);
  await waitFor(cdp, "document.documentElement.dataset.theme === 'light'");
  results.push(['8_linalg1_and_light_theme', true, 'Switched to Linear Algebra I & activated Light Mode']);

  // 9. Verify offline reload serves app shell from Service Worker cache
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', {
    offline: true,
    latency: 0,
    downloadThroughput: 0,
    uploadThroughput: 0
  });
  await cdp.send('Page.reload');
  await sleep(500);
  await waitFor(cdp, "document.querySelectorAll('.math-card').length > 0");
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 0,
    downloadThroughput: -1,
    uploadThroughput: -1
  });
  results.push(['9_offline_reload_via_sw', true, 'Reloaded cleanly while offline via SW cache']);

  // 10. Boss Roster & lazy bosses.json Lean badge check (in Linear Algebra I, Free Mode)
  await cdp.evalJs(`
    const btn = document.querySelector('[data-tour="nav-bosses"]');
    if (!btn) throw new Error('Bosses tab not found');
    btn.click();
  `);
  await waitFor(cdp, "document.body.innerText.includes('0/4') || document.body.innerText.includes('Lean 4')");
  const bossInfo = await cdp.evalJs<{ leanBadges: number; cards: number }>(`
    const leanBadges = Array.from(document.querySelectorAll('span,button')).filter(
      el => el.textContent && el.textContent.includes('Lean 4')
    ).length;
    const cards = document.querySelectorAll('main h2').length;
    return { leanBadges, cards };
  `);
  if (bossInfo.cards < 4 || bossInfo.leanBadges < 4) {
    throw new Error(`Boss roster missing verified bosses: ${JSON.stringify(bossInfo)}`);
  }
  results.push([
    '10_boss_roster_and_lean_badges',
    true,
    `Rendered ${bossInfo.cards} bosses with ${bossInfo.leanBadges} Lean 4 verified badges`
  ]);
}

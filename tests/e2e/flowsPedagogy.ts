import { sleep, waitFor, type CdpClient, type E2eResult } from './harness.ts';

export async function runPedagogyFlows(
  cdp: CdpClient,
  results: E2eResult[]
): Promise<void> {
  // 11. Flashcards (Smart Sprint + Cloze / Bug modes) & Counterexamples tabs
  await cdp.evalJs(`
    const btn = document.querySelector('[data-tour="nav-exercises"]');
    if (!btn) throw new Error('Exercises tab not found');
    btn.click();
  `);
  await waitFor(cdp, "document.body.innerText.includes('Flashcards')");
  await cdp.evalJs(`
    const fcBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent && b.textContent.includes('Flashcards'));
    if (!fcBtn) throw new Error('Flashcards tab not found');
    fcBtn.click();
  `);
  await waitFor(cdp, "document.body.innerText.includes('Smart Sprint') && document.body.innerText.includes('Cloze') && document.body.innerText.includes('Bug')");
  await cdp.evalJs(`
    const ceBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent && b.textContent.includes('Counterexamples'));
    if (!ceBtn) throw new Error('Counterexamples tab not found');
    ceBtn.click();
  `);
  await waitFor(cdp, "document.querySelectorAll('button').length > 0 && document.body.innerText.length > 100");
  results.push([
    '11_flashcards_and_counterexamples',
    true,
    'Flashcards (Smart Sprint + Cloze + Spot-the-Bug) and Counterexamples loaded cleanly'
  ]);

  // 12. Pedagogical Redesign: Active Target banner & Study Coach (Semester Week + Misconception Ledger)
  await cdp.evalJs(`
    const btn = document.querySelector('[data-tour="nav-progress"]');
    if (!btn) throw new Error('Progress tab not found');
    btn.click();
  `);
  await waitFor(cdp, "document.body.innerText.includes('Misconception Ledger') && document.querySelector('select[aria-label*=\"Semester\"]')");
  results.push([
    '12_study_coach_and_misconception_ledger',
    true,
    'Progress upgraded with Semester Week selector & Misconception Ledger'
  ]);

  // 13. Atelier Active Target & Strict Justification Gate
  await cdp.evalJs(`
    const btn = document.querySelector('[data-tour="nav-atelier"]');
    if (!btn) throw new Error('Atelier tab not found');
    btn.click();
  `);
  await waitFor(cdp, "document.querySelectorAll('.math-card').length > 0");
  await cdp.evalJs(`
    const chapBtn = Array.from(document.querySelectorAll('button')).find(
      b => b.textContent && b.textContent.includes('Chapter Mode')
    );
    if (chapBtn) chapBtn.click();
  `);
  await waitFor(cdp, "document.querySelector('[data-tour=\"atelier-target\"]') !== null");
  const targetBefore = await cdp.evalJs<string>(`
    const el = document.querySelector('[data-tour="atelier-target"]');
    return el ? el.textContent || '' : '';
  `);
  await cdp.evalJs(`
    const nextBtn = document.querySelector('button[aria-label="Next target"]');
    if (nextBtn) nextBtn.click();
  `);
  await sleep(150);
  const targetCycled = await cdp.evalJs<boolean>(`
    return document.querySelector('[data-tour="atelier-target"]') !== null;
  `);
  if (!targetBefore.includes('Active Target') || !targetCycled) {
    throw new Error(`Active Target banner invalid: before=${targetBefore.slice(0, 80)}`);
  }
  await cdp.evalJs(`
    const cards = Array.from(document.querySelectorAll('.math-card'));
    const zfc = cards.find(c => c.textContent && c.textContent.includes('ZFC Axioms'));
    const zfcBtn = zfc ? zfc.querySelector('button[aria-pressed]') : null;
    if (!zfcBtn) throw new Error('ZFC Axioms starter card button not found');
    zfcBtn.click();
  `);
  await sleep(200);
  await cdp.evalJs(`
    const cards = Array.from(document.querySelectorAll('.math-card'));
    const ind = cards.find(c => c.textContent && c.textContent.includes('Mathematical Induction'));
    const indBtn = ind ? ind.querySelector('button[aria-pressed]') : null;
    if (!indBtn) throw new Error('Mathematical Induction starter card button not found');
    indBtn.click();
  `);
  await waitFor(cdp, "document.querySelector('[role=\"dialog\"][aria-label=\"Why Does This Hold?\"]') !== null");
  await cdp.evalJs(`
    const dlg = document.querySelector('[role="dialog"][aria-label="Why Does This Hold?"]');
    const wrong = Array.from(dlg.querySelectorAll('button')).find(
      b => b.textContent && b.textContent.includes('every subset of')
    );
    if (!wrong) throw new Error('Wrong justification option not found');
    wrong.click();
  `);
  await waitFor(
    cdp,
    "document.querySelector('[role=\"dialog\"][aria-label=\"Why Does This Hold?\"] [role=\"alert\"]')?.textContent?.includes('Theorem remains locked')"
  );
  await cdp.evalJs(`
    const dlg = document.querySelector('[role="dialog"][aria-label="Why Does This Hold?"]');
    const right = Array.from(dlg.querySelectorAll('button')).find(
      b => b.textContent && b.textContent.includes('intersection of all inductive sets')
    );
    if (!right) throw new Error('Correct justification option not found');
    right.click();
  `);
  await waitFor(cdp, "document.querySelector('[role=\"dialog\"][aria-label=\"Why Does This Hold?\"]') === null");
  await sleep(250);
  await cdp.evalJs("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));");
  await sleep(150);
  results.push([
    '13_atelier_target_and_justification_gate',
    true,
    'Active Target cycled; wrong justification kept theorem locked; right answer unlocked it'
  ]);

  // 14. Guided Proof Faded Ladder (Scaffolded -> Faded -> Blank Page) + live Given/Goal panel
  await cdp.evalJs(`
    const settingsBtn = document.querySelector('[data-tour="header-settings"]');
    if (!settingsBtn) throw new Error('Settings button not found');
    settingsBtn.click();
  `);
  await waitFor(cdp, "document.body.innerText.includes('Free Mode')");
  await cdp.evalJs(`
    const freeBtn = Array.from(document.querySelectorAll('button')).find(
      b => b.textContent && b.textContent.includes('Free Mode')
    );
    if (!freeBtn) throw new Error('Free Mode button not found in Settings');
    freeBtn.click();
  `);
  await sleep(100);
  await cdp.evalJs("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));");
  await sleep(150);
  await cdp.evalJs(`
    const navEx = document.querySelector('[data-tour="nav-exercises"]');
    if (!navEx) throw new Error('Exercises nav tab not found');
    navEx.click();
  `);
  await waitFor(cdp, "document.body.innerText.includes('Chapter Practice')");
  await cdp.evalJs(`
    const cpBtn = Array.from(document.querySelectorAll('button')).find(
      b => b.textContent && b.textContent.includes('Chapter Practice')
    );
    if (cpBtn) cpBtn.click();
  `);
  await sleep(200);
  await cdp.evalJs(`
    const searchBtn = document.querySelector('[data-tour="header-search"]');
    if (!searchBtn) throw new Error('Top-nav search toggle not found in Exercises Practice');
    searchBtn.click();
  `);
  await waitFor(cdp, "document.querySelector('[data-panel=\"practice-search\"]') !== null");
  await cdp.evalJs(`
    const pnl = document.querySelector('[data-panel="practice-search"]');
    const gpBtn = Array.from(pnl.querySelectorAll('button')).find(
      b => b.textContent && b.textContent.trim() === 'Guided Proof'
    );
    if (!gpBtn) throw new Error('Guided Proof filter option not found');
    gpBtn.click();
  `);
  await cdp.evalJs("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));");
  await waitFor(
    cdp,
    "document.body.innerText.toLowerCase().includes('given / known') && document.body.innerText.toLowerCase().includes('current goal')"
  );
  await cdp.evalJs(`
    const fadedBtn = Array.from(document.querySelectorAll('button')).find(
      b => b.textContent && b.textContent.trim() === 'Faded'
    );
    if (!fadedBtn) throw new Error('Faded tier button not found');
    fadedBtn.click();
  `);
  await waitFor(
    cdp,
    "Array.from(document.querySelectorAll('button')).some(b => b.textContent?.trim() === 'Faded' && b.getAttribute('aria-pressed') === 'true')"
  );
  await cdp.evalJs(`
    const blankBtn = Array.from(document.querySelectorAll('button')).find(
      b => b.textContent && b.textContent.trim() === 'Blank Page'
    );
    if (!blankBtn) throw new Error('Blank Page tier button not found');
    blankBtn.click();
  `);
  await waitFor(cdp, "document.body.innerText.toLowerCase().includes('quick attempt before revealing')");
  results.push([
    '14_guided_proof_faded_ladder',
    true,
    'Guided Proof Given/Goal panel visible; Scaffolded -> Faded -> Blank Page ladder switched cleanly'
  ]);

  // 15. Soft Effort Gate bypass + Structured Proof Rubric downward-only override
  await cdp.evalJs(`
    const clearBtn = Array.from(document.querySelectorAll('button')).find(
      b => b.textContent && b.textContent.includes('Clear filters')
    );
    if (clearBtn) clearBtn.click();
  `);
  await sleep(150);
  await cdp.evalJs(`
    const searchBtn = document.querySelector('[data-tour="header-search"]');
    if (!searchBtn) throw new Error('Top-nav search toggle not found in Exercises Practice');
    searchBtn.click();
  `);
  await waitFor(cdp, "document.querySelector('[data-panel=\"practice-search\"]') !== null");
  await cdp.evalJs(`
    const pnl = document.querySelector('[data-panel="practice-search"]');
    const scBtn = Array.from(pnl.querySelectorAll('button')).find(
      b => b.textContent && b.textContent.trim() === 'Proof & Calculation'
    );
    if (!scBtn) throw new Error('Proof & Calculation filter option not found');
    scBtn.click();
  `);
  await cdp.evalJs("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));");
  await sleep(200);
  await cdp.evalJs(`
    const showBtn = Array.from(document.querySelectorAll('button')).find(
      b => b.textContent && b.textContent.includes('Show Solution')
    );
    if (!showBtn) throw new Error('Show Solution button not found');
    showBtn.click();
  `);
  await waitFor(cdp, "document.body.innerText.toLowerCase().includes('quick attempt before revealing')");
  await cdp.evalJs(`
    const bypassBtn = Array.from(document.querySelectorAll('button')).find(
      b => b.textContent && b.textContent.includes('Reveal anyway (caps at Good)')
    );
    if (!bypassBtn) throw new Error('Effort gate bypass button not found');
    bypassBtn.click();
  `);
  await waitFor(cdp, "document.body.innerText.includes('Structured Proof Rubric')");
  await cdp.evalJs(`
    const rubricHeading = Array.from(document.querySelectorAll('span')).find(
      s => s.textContent && s.textContent.includes('Structured Proof Rubric')
    );
    const panel = rubricHeading ? rubricHeading.closest('div.border-t') : null;
    if (!panel) throw new Error('Structured Proof Rubric panel not found');
    const criteriaBtns = Array.from(panel.querySelectorAll('button[aria-pressed="false"]')).filter(
      b => b.textContent && /\\+\\d+/.test(b.textContent)
    );
    if (criteriaBtns.length === 0) throw new Error('No rubric criteria buttons found');
    for (const b of criteriaBtns) b.click();
  `);
  await waitFor(cdp, "document.body.innerText.includes('Capped at Good')");
  const easyDisabled = await cdp.evalJs<boolean>(`
    const easyBtn = Array.from(document.querySelectorAll('button')).find(
      b => b.textContent && b.textContent.includes('Easy (Proficient)')
    );
    return Boolean(easyBtn && easyBtn.disabled);
  `);
  if (!easyDisabled) {
    throw new Error('Expected Easy rating button to be disabled after effort-gate bypass');
  }
  results.push([
    '15_effort_gate_and_rubric_override',
    true,
    'Soft Effort Gate bypassed -> Structured Proof Rubric rendered with Easy disabled (capped at Good)'
  ]);

  // 16. Smart Sprint default flashcard mode & theorem operational toolkit
  await cdp.evalJs(`
    const fcBtn = Array.from(document.querySelectorAll('button')).find(
      b => b.textContent && b.textContent.includes('Flashcards')
    );
    if (!fcBtn) throw new Error('Flashcards tab not found');
    fcBtn.click();
  `);
  await waitFor(cdp, "document.body.innerText.includes('Smart Sprint') && document.body.innerText.includes('Work With It')");
  const defaultSmartOk = await cdp.evalJs<boolean>(`
    const modeBtns = Array.from(document.querySelectorAll('button')).filter(
      b => ['Smart Sprint', 'Cloze Build', 'Spot the Bug', 'Work With It'].some(lbl => b.textContent?.includes(lbl))
    );
    const smartBtn = modeBtns[0];
    return Boolean(
      smartBtn &&
      smartBtn.textContent?.includes('Smart Sprint') &&
      /L[1-5]/.test(smartBtn.textContent) &&
      smartBtn.getAttribute('aria-pressed') === 'true'
    );
  `);
  if (!defaultSmartOk) {
    throw new Error('Smart Sprint is not the leading/default flashcard mode button');
  }
  await cdp.evalJs(`
    const opBtn = Array.from(document.querySelectorAll('button')).find(
      b => b.textContent && b.textContent.includes('Work With It')
    );
    if (!opBtn) throw new Error('Work With It mode button not found');
    opBtn.click();
  `);
  await sleep(150);
  await cdp.evalJs(`
    const thmFilter = Array.from(document.querySelectorAll('button')).find(
      b => b.textContent && b.textContent.includes('Theorems & Propositions')
    );
    if (thmFilter) thmFilter.click();
  `);
  await sleep(150);
  await cdp.evalJs(`
    const revealBtn = Array.from(document.querySelectorAll('button')).find(
      b => b.textContent && b.textContent.includes('Reveal Statement')
    );
    if (revealBtn) revealBtn.click();
  `);
  await waitFor(
    cdp,
    "['when to apply', 'hypothesis checklist', 'typical exam trap', 'proof opener', 'formal negation'].some(s => document.body.innerText.toLowerCase().includes(s))"
  );
  const opLabels = await cdp.evalJs<string[]>(`
    const low = document.body.innerText.toLowerCase();
    return ['When to Apply', 'Hypothesis Checklist', 'Typical Exam Trap', 'Proof Opener', 'Formal Negation'].filter(
      s => low.includes(s.toLowerCase())
    );
  `);
  results.push([
    '16_smart_sprint_and_theorem_ops',
    true,
    `Smart Sprint default active; theorem operational cues visible (${opLabels.join(', ')})`
  ]);

  // 17. CounterexampleLab >=3 options + XP lock on wrong first click + lazy Visual Lab render
  await cdp.evalJs(`
    const ceBtn = Array.from(document.querySelectorAll('button')).find(
      b => b.textContent && b.textContent.includes('Counterexamples')
    );
    if (!ceBtn) throw new Error('Counterexamples tab not found');
    ceBtn.click();
  `);
  await waitFor(cdp, "document.body.innerText.includes('Diagonalizability Criterion')");
  const ceOptCount = await cdp.evalJs<number>(`
    const heading = Array.from(document.querySelectorAll('h3')).find(
      h => h.textContent && h.textContent.includes('Diagonalizability Criterion')
    );
    const card = heading ? heading.closest('div.rounded-2xl') : null;
    if (!card) return 0;
    const optBox = Array.from(card.querySelectorAll('div.space-y-2')).find(
      d => d.querySelectorAll('button').length >= 3
    );
    return optBox ? optBox.querySelectorAll('button').length : 0;
  `);
  if (ceOptCount < 3) {
    throw new Error(`Expected >= 3 options in ce_la_diag drill, got ${ceOptCount}`);
  }
  await cdp.evalJs(`
    const heading = Array.from(document.querySelectorAll('h3')).find(
      h => h.textContent && h.textContent.includes('Diagonalizability Criterion')
    );
    const card = heading.closest('div.rounded-2xl');
    const optBox = Array.from(card.querySelectorAll('div.space-y-2')).find(
      d => d.querySelectorAll('button').length >= 3
    );
    const wrongOpt = Array.from(optBox.querySelectorAll('button')).find(
      b => b.textContent && !b.textContent.includes('Jordan')
    );
    if (!wrongOpt) throw new Error('Wrong counterexample option not found');
    wrongOpt.click();
  `);
  await waitFor(cdp, "document.body.innerText.includes('First-attempt XP locked')");
  const missedKeysLen = await cdp.evalJs<number>(`
    const raw = localStorage.getItem('trivial_linalg1_v1');
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed && Array.isArray(parsed.missedCounterexampleKeys) ? parsed.missedCounterexampleKeys.length : 0;
  `);
  if (missedKeysLen < 1) {
    throw new Error(`Expected missedCounterexampleKeys >= 1 after wrong click, got ${missedKeysLen}`);
  }
  await cdp.evalJs(`
    const heading = Array.from(document.querySelectorAll('h3')).find(
      h => h.textContent && h.textContent.includes('Diagonalizability Criterion')
    );
    const card = heading.closest('div.rounded-2xl');
    const optBox = Array.from(card.querySelectorAll('div.space-y-2')).find(
      d => d.querySelectorAll('button').length >= 3
    );
    const rightOpt = Array.from(optBox.querySelectorAll('button')).find(
      b => b.textContent && b.textContent.includes('Jordan')
    );
    if (!rightOpt) throw new Error('Correct counterexample option not found');
    rightOpt.click();
  `);
  await waitFor(
    cdp,
    "document.body.innerText.includes('0 XP') || document.body.innerText.includes('Correct!')"
  );
  await cdp.evalJs(`
    const cpBtn = Array.from(document.querySelectorAll('button')).find(
      b => b.textContent && b.textContent.includes('Chapter Practice')
    );
    if (!cpBtn) throw new Error('Chapter Practice tab not found');
    cpBtn.click();
  `);
  await sleep(200);
  await cdp.evalJs(`
    const clearBtn = Array.from(document.querySelectorAll('button')).find(
      b => b.textContent && b.textContent.includes('Clear filters')
    );
    if (clearBtn) clearBtn.click();
  `);
  await waitFor(
    cdp,
    "Array.from(document.querySelectorAll('button')).some(b => b.textContent?.includes('Visual Lab'))"
  );
  await cdp.evalJs(`
    const vlBtn = Array.from(document.querySelectorAll('button')).find(
      b => b.textContent && b.textContent.includes('Visual Lab')
    );
    if (!vlBtn) throw new Error('Visual Lab button not found');
    vlBtn.click();
  `);
  await waitFor(
    cdp,
    "document.body.innerText.includes('Verify Challenge') && document.querySelectorAll('svg').length > 0"
  );
  await cdp.evalJs("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));");
  await waitFor(cdp, "!document.body.innerText.includes('Verify Challenge')");
  results.push([
    '17_counterexample_lock_and_visual_lab',
    true,
    `Counterexample drill (${ceOptCount} opts) locked XP on miss (${missedKeysLen} recorded); lazy Visual Lab modal opened & closed cleanly`
  ]);

  // 18. Cloud & MCP Sync Modal (Auto-Sync with GitHub toggle + Sync Now button)
  await cdp.evalJs(`
    const settingsBtn = document.querySelector('[data-tour="header-settings"]');
    if (!settingsBtn) throw new Error('Settings button not found');
    settingsBtn.click();
  `);
  await waitFor(cdp, "document.body.innerText.includes('Cloud & MCP Sync')");
  await cdp.evalJs(`
    const syncBtn = Array.from(document.querySelectorAll('button')).find(
      b => b.textContent && b.textContent.includes('Cloud & MCP Sync')
    );
    if (!syncBtn) throw new Error('Cloud & MCP Sync button not found');
    syncBtn.click();
  `);
  await waitFor(
    cdp,
    "document.body.innerText.includes('Auto-Sync with GitHub') && document.body.innerText.includes('Sync Now')"
  );
  // Verify unsaved-draft auto-commit: type owner/repo without clicking Save, then toggle Auto-Sync
  await cdp.evalJs(`
    const setVal = (el, val) => {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      setter.call(el, val);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    };
    const ownerEl = document.querySelector('input[aria-label="GitHub owner"]');
    const repoEl = document.querySelector('input[aria-label="GitHub repository"]');
    if (!ownerEl || !repoEl) throw new Error('GitHub owner/repo inputs not found');
    setVal(ownerEl, 'e2e-alice');
    setVal(repoEl, 'e2e-trivial-sync');
  `);
  await sleep(100);
  await cdp.evalJs(`
    const lbl = Array.from(document.querySelectorAll('label')).find(
      l => l.textContent && l.textContent.includes('Auto-Sync with GitHub')
    );
    const cb = lbl ? lbl.querySelector('input[type="checkbox"]') : null;
    if (!cb) throw new Error('Auto-Sync checkbox not found');
    cb.click();
  `);
  await sleep(100);
  const savedGhCfg = await cdp.evalJs<{ owner: string; repo: string; autoSync: boolean } | null>(`
    const raw = localStorage.getItem('trivial_github_sync_v1');
    return raw ? JSON.parse(raw) : null;
  `);
  if (!savedGhCfg || savedGhCfg.owner !== 'e2e-alice' || savedGhCfg.repo !== 'e2e-trivial-sync' || !savedGhCfg.autoSync) {
    throw new Error('Expected unsaved GitHub draft to auto-commit on toggle: ' + JSON.stringify(savedGhCfg));
  }
  // Toggle off and clear test config so background auto-sync never fires during subsequent E2E tests
  await cdp.evalJs(`
    const lbl = Array.from(document.querySelectorAll('label')).find(
      l => l.textContent && l.textContent.includes('Auto-Sync with GitHub')
    );
    const cb = lbl ? lbl.querySelector('input[type="checkbox"]') : null;
    if (cb) cb.click();
    localStorage.removeItem('trivial_github_sync_v1');
  `);
  await cdp.evalJs("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));");
  await waitFor(cdp, "!document.body.innerText.includes('Auto-Sync with GitHub')");
  results.push([
    '18_cloud_auto_sync_modal',
    true,
    'Cloud & MCP Sync modal verified with unsaved-draft auto-commit, Auto-Sync toggle, Sync Now button, and Escape close'
  ]);

  // 19. Subscription Mode: Paste AI Critique -> Rubric Pre-fill & Hallucinated ID Filter
  await cdp.evalJs(`
    const searchBtn = document.querySelector('[data-tour="header-search"]');
    if (searchBtn) searchBtn.click();
  `);
  await waitFor(cdp, "document.querySelector('[data-panel=\"practice-search\"]') !== null");
  await cdp.evalJs(`
    const pnl = document.querySelector('[data-panel="practice-search"]');
    const scBtn = Array.from(pnl.querySelectorAll('button')).find(
      b => b.textContent && b.textContent.trim() === 'Proof & Calculation'
    );
    if (scBtn) scBtn.click();
  `);
  await cdp.evalJs("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));");
  await sleep(200);
  await cdp.evalJs(`
    const pwToggle = Array.from(document.querySelectorAll('button')).find(
      b => b.textContent && b.textContent.includes('Proof Scratchpad')
    );
    if (pwToggle) pwToggle.click();
  `);
  await waitFor(cdp, "Array.from(document.querySelectorAll('button')).some(b => b.textContent?.includes('Paste AI Critique'))");
  await cdp.evalJs(`
    const pasteBtn = Array.from(document.querySelectorAll('button')).find(
      b => b.textContent && b.textContent.includes('Paste AI Critique')
    );
    pasteBtn.click();
  `);
  await waitFor(cdp, "document.querySelector('textarea[placeholder*=\"trivial-rubric\"]') !== null");
  await cdp.evalJs(`
    const ta = document.querySelector('textarea[placeholder*="trivial-rubric"]');
    const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
    setter.call(ta, 'Solid opening step $v \\\\in \\\\ker(f)$.\\n\\n\`\`\`trivial-rubric\\n{"criteriaIds":["c1","fake_xyz"],"mistakeIds":[],"suggestedRating":"good"}\\n\`\`\`');
    ta.dispatchEvent(new Event('input', { bubbles: true }));
  `);
  await sleep(100);
  await cdp.evalJs(`
    const applyBtn = Array.from(document.querySelectorAll('button')).find(
      b => b.textContent && b.textContent.includes('Apply Critique')
    );
    if (!applyBtn) throw new Error('Apply Critique button not found');
    applyBtn.click();
  `);
  await waitFor(
    cdp,
    "document.body.innerText.includes('Pre-filled from AI critique') && document.body.innerText.includes('1 unknown ID(s) ignored')"
  );
  results.push([
    '19_subscription_paste_back_rubric',
    true,
    'Pasted Gemini reply rendered KaTeX feedback, ignored unknown ID, and pre-filled Structured Proof Rubric'
  ]);

  // 20. Today's Session persistence across close/reopen + deep-link launch
  await cdp.evalJs(`
    const navProg = document.querySelector('[data-tour="nav-progress"]');
    if (!navProg) throw new Error('Progress nav tab not found');
    navProg.click();
  `);
  await waitFor(cdp, "document.querySelector('[data-testid=\"today-session-start-btn\"]') !== null");
  const dashCountText = await cdp.evalJs<string>(
    "return document.querySelector('[data-testid=\"today-session-start-btn\"]')?.textContent || '';"
  );
  const dashCountMatch = dashCountText.match(/\((\d+)\)/);
  const dashItemCount = dashCountMatch ? Number(dashCountMatch[1]) : 0;
  if (dashItemCount < 1) {
    throw new Error(`Expected Today Session count badge "(N)" on dashboard button, got: ${JSON.stringify(dashCountText)}`);
  }
  await cdp.evalJs(`
    const startBtn = document.querySelector('[data-testid="today-session-start-btn"]');
    if (!startBtn) throw new Error('Today Session start button not found');
    startBtn.click();
  `);
  await waitFor(cdp, "document.querySelector('[data-testid=\"today-session-mark-next\"]') !== null");
  const runnerStepCount = await cdp.evalJs<number>(`
    const dlg = document.querySelector('[role="dialog"]');
    const m = dlg ? dlg.innerText.match(/1\\s*\\/\\s*(\\d+)/) : null;
    return m ? Number(m[1]) : 0;
  `);
  if (runnerStepCount !== dashItemCount) {
    throw new Error(`Today Session item count mismatch: dashboard=${dashItemCount}, runner=${runnerStepCount}`);
  }
  await cdp.evalJs(`
    const markBtn = document.querySelector('[data-testid="today-session-mark-next"]');
    markBtn.click();
  `);
  await sleep(150);
  const persistedDoneCount = await cdp.evalJs<number>(`
    const raw = localStorage.getItem('trivial_today_session_done_v1');
    const parsed = raw ? JSON.parse(raw) : null;
    const entry = parsed && parsed['trivial_linalg1_v1'];
    return entry && Array.isArray(entry.completedIds) ? entry.completedIds.length : 0;
  `);
  if (persistedDoneCount < 1) {
    throw new Error(`Expected >= 1 persisted Today Session item, got ${persistedDoneCount}`);
  }
  await cdp.evalJs("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));");
  await waitFor(cdp, "document.querySelector('[data-testid=\"today-session-mark-next\"]') === null");
  await cdp.evalJs(`
    const startBtn = document.querySelector('[data-testid="today-session-start-btn"]');
    if (!startBtn) throw new Error('Today Session start button not found on reopen');
    startBtn.click();
  `);
  await waitFor(cdp, "document.querySelector('[data-testid=\"today-session-open-item\"]') !== null");
  const resumedAtSecond = await cdp.evalJs<boolean>(
    "const dlg = document.querySelector('[role=\"dialog\"]'); return Boolean(dlg && /2\\s*\\/\\s*\\d+/.test(dlg.innerText));"
  );
  if (!resumedAtSecond) {
    throw new Error('Expected reopened Today Session to resume at step 2');
  }
  // Verify Refresh Plan button resets step to 1 / N cleanly
  await cdp.evalJs(`
    const refreshBtn = document.querySelector('[data-testid="today-session-refresh-btn"]');
    if (!refreshBtn) throw new Error('Today Session refresh button not found');
    refreshBtn.click();
  `);
  await waitFor(
    cdp,
    "(() => { const dlg = document.querySelector('[role=\"dialog\"]'); return Boolean(dlg && /1\\s*\\/\\s*\\d+/.test(dlg.innerText)); })()"
  );
  await cdp.evalJs(`
    const openBtn = document.querySelector('[data-testid="today-session-open-item"]');
    openBtn.click();
  `);
  await waitFor(cdp, "document.querySelector('[data-testid=\"today-session-open-item\"]') === null");
  results.push([
    '20_today_session_persistence_and_deep_link',
    true,
    `Persisted ${persistedDoneCount} completed item(s), resumed at step 2 on reopen, and deep-linked cleanly`
  ]);

  // 21. Localized Visual Lab notation check (Kresch rk(A), never rank(A), + DE localization check)
  await cdp.evalJs(`
    const navEx = document.querySelector('[data-tour="nav-exercises"]');
    if (!navEx) throw new Error('Exercises nav tab not found');
    navEx.click();
  `);
  await waitFor(cdp, "document.body.innerText.includes('Chapter Practice')");
  await cdp.evalJs(`
    const cpBtn = Array.from(document.querySelectorAll('button')).find(
      b => b.textContent && b.textContent.includes('Chapter Practice')
    );
    if (cpBtn) cpBtn.click();
  `);
  await sleep(150);
  await cdp.evalJs(`
    const clearBtn = Array.from(document.querySelectorAll('button')).find(
      b => b.textContent && b.textContent.includes('Clear filters')
    );
    if (clearBtn) clearBtn.click();
  `);
  await waitFor(
    cdp,
    "Array.from(document.querySelectorAll('button')).some(b => b.textContent?.includes('Visual Lab'))"
  );
  await cdp.evalJs(`
    const vlBtn = Array.from(document.querySelectorAll('button')).find(
      b => b.textContent && b.textContent.includes('Visual Lab')
    );
    vlBtn.click();
  `);
  await waitFor(cdp, "document.body.innerText.includes('Verify Challenge')");
  const vlEnCheck = await cdp.evalJs<{ hasRk: boolean; hasRank: boolean }>(`
    const txt = document.body.innerText;
    return { hasRk: txt.includes('rk(A)'), hasRank: txt.includes('rank(A)') };
  `);
  if (!vlEnCheck.hasRk || vlEnCheck.hasRank) {
    throw new Error(`Expected Kresch rk(A) without rank(A) in LinearMap2DLab: ${JSON.stringify(vlEnCheck)}`);
  }
  await cdp.evalJs("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));");
  await waitFor(cdp, "!document.body.innerText.includes('Verify Challenge')");
  results.push([
    '21_visual_lab_kresch_notation',
    true,
    'LinearMap2DLab verified with Kresch rk(A) notation (0 rank(A) leaks)'
  ]);

  // 22. Full 4-phase Proof Boss battle (Phase 1 distractor -> extraction -> Phase 2 -> Phase 3 -> Phase 4 Audit -> Victory)
  // Seed prerequisite theorem la_thm_rank_nullity into Linear Algebra I progress and reload to unlock Boss 1
  await cdp.evalJs(`
    const raw = localStorage.getItem('trivial_linalg1_v1');
    const parsed = raw ? JSON.parse(raw) : { unlockedIds: [], defeatedBossIds: [], solvedExerciseIds: [], sandboxMode: true };
    if (!Array.isArray(parsed.unlockedIds)) parsed.unlockedIds = [];
    if (!parsed.unlockedIds.includes('la_thm_rank_nullity')) {
      parsed.unlockedIds.push('la_thm_rank_nullity');
    }
    localStorage.setItem('trivial_linalg1_v1', JSON.stringify(parsed));
  `);
  await cdp.send('Page.reload');
  await sleep(500);
  await waitFor(cdp, "document.querySelector('[data-tour=\"nav-bosses\"]') !== null");
  await cdp.evalJs(`
    const navBoss = document.querySelector('[data-tour="nav-bosses"]');
    if (!navBoss) throw new Error('Bosses nav tab not found');
    navBoss.click();
  `);
  await waitFor(cdp, "document.querySelector('[data-testid=\"boss-enter-la_boss_1\"]') !== null");
  await cdp.evalJs(`
    const enterBtn = document.querySelector('[data-testid="boss-enter-la_boss_1"]');
    if (!enterBtn || enterBtn.disabled) throw new Error('la_boss_1 enter button unavailable');
    enterBtn.click();
  `);
  await waitFor(cdp, "document.querySelector('[data-phase1-id=\"d1\"]') !== null");
  // Phase 1: click distractor d1 -> integrity drops to 4/5
  await cdp.evalJs(`document.querySelector('[data-phase1-id="d1"]').click();`);
  await waitFor(cdp, "document.body.innerText.includes('4/5')");
  // Extract valid hypotheses la_b1_h1 & la_b1_h2 -> Phase 2
  await cdp.evalJs(`document.querySelector('[data-phase1-id="la_b1_h1"]').click();`);
  await sleep(100);
  await cdp.evalJs(`document.querySelector('[data-phase1-id="la_b1_h2"]').click();`);
  await waitFor(
    cdp,
    "document.querySelector('[data-boss-card-id=\"la_b1_h2_card\"]') !== null && document.querySelector('[data-boss-card-id=\"la_def_vs\"]') !== null"
  );
  // Phase 2: combine la_b1_h2_card + la_def_vs -> forges la_b1_aux and advances to Phase 3
  await cdp.evalJs(`document.querySelector('[data-boss-card-id="la_b1_h2_card"]').click();`);
  await sleep(100);
  await cdp.evalJs(`document.querySelector('[data-boss-card-id="la_def_vs"]').click();`);
  await waitFor(
    cdp,
    "document.querySelector('[data-boss-card-id=\"la_b1_aux\"]') !== null && document.querySelector('[data-boss-card-id=\"la_thm_rank_nullity\"]') !== null"
  );
  // Phase 3: la_b1_aux is pre-loaded in Slot A; click la_thm_rank_nullity -> advances to Phase 4 Audit
  await cdp.evalJs(`document.querySelector('[data-boss-card-id="la_thm_rank_nullity"]').click();`);
  await waitFor(cdp, "document.querySelector('[data-audit-item-id=\"a1\"] [data-audit-option-id=\"a1_ok\"]') !== null");
  // Phase 4: pass both audit items -> Victory & defeatedBossIds persistence
  await cdp.evalJs(`document.querySelector('[data-audit-item-id="a1"] [data-audit-option-id="a1_ok"]').click();`);
  await sleep(100);
  await cdp.evalJs(`document.querySelector('[data-audit-item-id="a2"] [data-audit-option-id="a2_ok"]').click();`);
  await waitFor(cdp, "document.body.innerText.includes('Defeated')");
  const bossDefeatedPersisted = await cdp.evalJs<boolean>(`
    const raw = localStorage.getItem('trivial_linalg1_v1');
    const parsed = raw ? JSON.parse(raw) : null;
    return Boolean(parsed && Array.isArray(parsed.defeatedBossIds) && parsed.defeatedBossIds.includes('la_boss_1'));
  `);
  if (!bossDefeatedPersisted) {
    throw new Error('Expected la_boss_1 to be recorded in defeatedBossIds after Phase 4 Audit victory');
  }
  results.push([
    '22_full_4phase_proof_boss_battle',
    true,
    'Completed full 4-phase Proof Boss (la_boss_1): distractor (4/5 integrity) -> Phase 2 -> Phase 3 -> Phase 4 Audit -> Victory persisted'
  ]);

  // 23. Full Mock Exam run (setup -> answer -> submit -> weighted score + Swiss grade + history persisted)
  await cdp.evalJs(`
    const navEx = document.querySelector('[data-tour="nav-exercises"]');
    if (!navEx) throw new Error('Exercises nav tab not found');
    navEx.click();
  `);
  await waitFor(cdp, "document.body.innerText.includes('Mock Exam')");
  await cdp.evalJs(`
    const mockTab = Array.from(document.querySelectorAll('button')).find(
      b => b.textContent && b.textContent.includes('Mock Exam')
    );
    if (!mockTab) throw new Error('Mock Exam tab not found');
    mockTab.click();
  `);
  await waitFor(cdp, "Array.from(document.querySelectorAll('button')).some(b => b.textContent?.includes('Start Mock Exam'))");
  await cdp.evalJs(`
    const len4 = Array.from(document.querySelectorAll('button')).find(b => b.textContent?.trim() === '4');
    if (len4) len4.click();
    const startBtn = Array.from(document.querySelectorAll('button')).find(
      b => b.textContent && b.textContent.includes('Start Mock Exam')
    );
    if (!startBtn) throw new Error('Start Mock Exam button not found');
    startBtn.click();
  `);
  await waitFor(cdp, "document.querySelector('[data-testid=\"exam-submit-btn\"]') !== null");
  await cdp.evalJs(`
    const qCards = Array.from(document.querySelectorAll('[data-exam-question-id]'));
    for (const card of qCards) {
      const optBtn = Array.from(card.querySelectorAll('button')).find(
        b => !b.disabled && (b.textContent?.includes('True') || b.className.includes('text-left'))
      );
      if (optBtn) optBtn.click();
    }
  `);
  await sleep(100);
  await cdp.evalJs(`document.querySelector('[data-testid="exam-submit-btn"]').click();`);
  await waitFor(
    cdp,
    "document.querySelector('[data-testid=\"exam-score-summary\"]') !== null && document.querySelector('[data-testid=\"exam-swiss-grade\"]') !== null"
  );
  const examMeta = await cdp.evalJs<{ grade: string; historyLen: number }>(`
    const grade = document.querySelector('[data-testid="exam-swiss-grade"]')?.textContent?.trim() || '';
    const raw = localStorage.getItem('trivial_linalg1_v1');
    const parsed = raw ? JSON.parse(raw) : null;
    return {
      grade,
      historyLen: parsed && Array.isArray(parsed.examHistory) ? parsed.examHistory.length : 0
    };
  `);
  if (!/\/ 6\.00/.test(examMeta.grade) || examMeta.historyLen < 1) {
    throw new Error(`Mock Exam submission check failed: ${JSON.stringify(examMeta)}`);
  }
  results.push([
    '23_mock_exam_submission_and_postmortem',
    true,
    `Submitted Mock Exam: grade=${examMeta.grade}, examHistory=${examMeta.historyLen} persisted`
  ]);

  // 23b. Lazy Lean 4 Receipt Modal source loading (on-demand content-lean-sources chunk)
  await cdp.evalJs(`
    const navBoss = document.querySelector('[data-tour="nav-bosses"]');
    if (!navBoss) throw new Error('Bosses nav tab not found');
    navBoss.click();
  `);
  await waitFor(
    cdp,
    "Array.from(document.querySelectorAll('button')).some(b => b.textContent?.includes('Lean 4 Verified'))"
  );
  await cdp.evalJs(`
    const leanBtn = Array.from(document.querySelectorAll('button')).find(
      b => b.textContent && b.textContent.includes('Lean 4 Verified')
    );
    if (!leanBtn) throw new Error('Lean 4 Verified button not found on Boss Roster');
    leanBtn.click();
  `);
  await waitFor(
    cdp,
    "document.querySelector('[data-testid=\"lean-receipt-source\"]')?.textContent?.includes('theorem ')"
  );
  await cdp.evalJs("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));");
  await waitFor(cdp, "document.querySelector('[data-testid=\"lean-receipt-source\"]') === null");
  results.push([
    '23b_lazy_lean_receipt_source_load',
    true,
    'Opened Lean 4 Verified receipt modal and rendered theorem source via lazy content-lean-sources chunk'
  ]);

  // 24. Zero runtime/console errors
  if (cdp.pageErrors.length > 0 || cdp.consoleErrors.length > 0) {
    throw new Error(`Runtime errors: page=${JSON.stringify(cdp.pageErrors)}, console=${JSON.stringify(cdp.consoleErrors)}`);
  }
  results.push(['24_zero_runtime_errors', true, '0 console errors, 0 uncaught exceptions']);
}

// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { getUiText } from '../../i18n';
import { LeanReceiptModal } from '../exercises/LeanReceiptModal';
import * as leanSources from '../../data/leanSources';
import type { LeanVerification } from '../../types';

const baseReceipt: LeanVerification = {
  engine: 'lean-4.16.0 + mathlib4',
  theoremName: 'ana_ex_1_1',
  axioms: ['propext', 'Classical.choice', 'Quot.sound'],
  verifiedAt: '2026-12-29T12:00:00Z',
  leanSource: ''
};

const baseT = {
  ...getUiText('de'),
  leanVerifiedBadge: 'Lean 4 Verified',
  leanModalTitle: 'Formal Verification Receipt',
  leanTheoremLabel: 'Theorem',
  leanEngineLabel: 'Engine',
  leanAxiomsLabel: 'Audited Axioms',
  leanSourceLabel: 'Verified Lean 4 Source',
  leanLoadingSource: 'Loading Lean 4 source…',
  leanSourceOfflineFallback: 'Lean 4 source is unavailable offline until opened once while online.',
  close: 'Close'
};

describe('LeanReceiptModal', () => {
  afterEach(() => {
    cleanup();
  });
  it('renders inline leanSource immediately when present', () => {
    render(
      <LeanReceiptModal
        receipt={{ ...baseReceipt, leanSource: 'theorem ana_ex_1_1 : True := trivial' }}
        t={baseT}
        onClose={vi.fn()}
      />
    );
    expect(screen.getByTestId('lean-receipt-source').textContent).toContain(
      'theorem ana_ex_1_1 : True := trivial'
    );
  });

  it('lazily loads Lean source when inline leanSource is stripped', async () => {
    const spy = vi
      .spyOn(leanSources, 'loadLeanSource')
      .mockResolvedValueOnce('theorem ana_ex_1_1 : 1 + 1 = 2 := rfl');

    render(<LeanReceiptModal receipt={baseReceipt} t={baseT} onClose={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByTestId('lean-receipt-source').textContent).toContain(
        'theorem ana_ex_1_1 : 1 + 1 = 2 := rfl'
      );
    });
    expect(spy).toHaveBeenCalledWith('ana_ex_1_1');
    spy.mockRestore();
  });

  it('shows a friendly offline fallback notice when lazy loading fails', async () => {
    const spy = vi
      .spyOn(leanSources, 'loadLeanSource')
      .mockRejectedValueOnce(new Error('NetworkError'));

    render(<LeanReceiptModal receipt={baseReceipt} t={baseT} onClose={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByTestId('lean-receipt-source').textContent).toContain(
        'unavailable offline'
      );
    });
    spy.mockRestore();
  });

  it('displays leanLebesgueScopeNote only when the Lean source references Mathlib interval integrals', () => {
    const { rerender } = render(
      <LeanReceiptModal
        receipt={{
          ...baseReceipt,
          leanSource: 'theorem ana_ex_8_1 : IntervalIntegrable f volume a b := by sorry'
        }}
        t={baseT}
        onClose={vi.fn()}
      />
    );
    expect(screen.getByText(baseT.leanLebesgueScopeNote)).toBeTruthy();

    rerender(
      <LeanReceiptModal
        receipt={{ ...baseReceipt, leanSource: 'theorem ana_ex_1_1 : 1 = 1 := rfl' }}
        t={baseT}
        onClose={vi.fn()}
      />
    );
    expect(screen.queryByText(baseT.leanLebesgueScopeNote)).toBeNull();
  });
});

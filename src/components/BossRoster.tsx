import { lazy, Suspense, useState } from 'react';
import { Check, Lock, ShieldCheck, Swords } from 'lucide-react';
import type { CourseData, LeanVerification, Locale, MathCard } from '../types';
import { MathText } from '../utils/math';
import { getCardText, getLocalizedText } from '../utils/helpers';
import type { UiTextMap } from '../i18n';

const LeanReceiptModal = lazy(() =>
  import('./exercises/LeanReceiptModal').then((m) => ({ default: m.LeanReceiptModal }))
);

export interface BossRosterProps {
  course: CourseData;
  cardMap: Record<string, MathCard>;
  unlockedSet: Set<string>;
  defeatedSet: Set<string>;
  locale: Locale;
  t: UiTextMap;
  onSelectBoss: (bossId: string) => void;
}

export function BossRoster({
  course,
  cardMap,
  unlockedSet,
  defeatedSet,
  locale,
  t,
  onSelectBoss
}: BossRosterProps) {
  const [activeLeanReceipt, setActiveLeanReceipt] = useState<LeanVerification | null>(null);

  return (
    <main className="flex-1 overflow-y-auto max-w-5xl w-full mx-auto px-3 sm:px-5 py-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-baseline gap-2.5 min-w-0">
          <h1 className="text-lg sm:text-xl font-display font-bold text-ink inline-flex items-center gap-2">
            <Swords className="w-4 h-4 text-auxiliary shrink-0" />
            <span>{t.bossesTab}</span>
          </h1>
          <span className="text-xs sm:text-sm text-ink-muted truncate hidden sm:inline">
            · {getLocalizedText(course.title, locale)}
          </span>
        </div>
        <div className="px-2.5 py-1 rounded-lg bg-surface border border-line-subtle text-xs font-mono text-ink-secondary">
          {t.bossesDefeated}: <b className="text-ink">{defeatedSet.size}/{course.bosses.length}</b>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pb-10">
        {[...course.bosses].sort((a, b) => a.tier - b.tier).map((boss) => {
          const isUnlocked = boss.requiredTheoremIds.every((reqId) => unlockedSet.has(reqId));
          const isDefeated = defeatedSet.has(boss.id);
          const tierLabel =
            boss.tier === 1
              ? t.tier1
              : boss.tier === 2
              ? t.tier2
              : boss.tier === 3
              ? t.tier3
              : t.tier4;

          return (
            <div
              key={boss.id}
              data-boss-id={boss.id}
              className={`rounded-2xl border p-5 flex flex-col justify-between gap-4 transition ${
                isDefeated
                  ? 'bg-surface border-success/40'
                  : isUnlocked
                  ? 'bg-surface border-line hover:border-line-strong shadow-sm'
                  : 'bg-surface/70 border-line-subtle opacity-80'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-medium text-ink-muted">
                      {tierLabel}
                    </span>
                    {boss.verification && (
                      isDefeated ? (
                        <button
                          type="button"
                          onClick={() => setActiveLeanReceipt(boss.verification!)}
                          title={boss.verification.theoremName}
                          className="inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full bg-emerald-500/12 hover:bg-emerald-500/20 text-emerald-300 border border-emerald-500/35 transition"
                        >
                          <ShieldCheck className="w-3 h-3" />
                          <span>{t.leanVerifiedBadge}</span>
                        </button>
                      ) : (
                        <span
                          className="inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full bg-theorem/10 text-theorem border border-theorem/25"
                          title={t.leanVerifiedBadge}
                        >
                          <ShieldCheck className="w-3 h-3" />
                          <span>{t.leanVerifiedBadge}</span>
                        </span>
                      )
                    )}
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
                      isDefeated
                        ? 'bg-success/12 text-success border-success/35'
                        : isUnlocked
                        ? 'bg-brand/12 text-brand-text border-brand/35'
                        : 'bg-subtle text-ink-muted border-line-subtle'
                    }`}
                  >
                    {isDefeated ? (
                      <Check className="w-3 h-3" />
                    ) : isUnlocked ? (
                      <Swords className="w-3 h-3" />
                    ) : (
                      <Lock className="w-3 h-3" />
                    )}
                    <span>
                      {isDefeated
                        ? t.bossDefeated
                        : isUnlocked
                        ? t.bossUnlocked
                        : t.bossLocked}
                    </span>
                  </span>
                </div>

                <h2 className="text-base sm:text-lg font-semibold text-ink leading-snug">
                  <MathText content={getLocalizedText(boss.title, locale)} />
                </h2>

                <p className="text-xs sm:text-sm text-ink-secondary leading-relaxed">
                  <MathText content={getLocalizedText(boss.problemStatement, locale)} />
                </p>

                <div className="space-y-1.5 pt-2 border-t border-line-subtle">
                  <div className="text-[11px] font-medium text-ink-muted">
                    {t.bossRequires}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {boss.requiredTheoremIds.map((reqId) => {
                      const hasIt = unlockedSet.has(reqId);
                      const reqCard = cardMap[reqId];
                      return (
                        <span
                          key={reqId}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs border ${
                            hasIt
                              ? 'bg-success/10 border-success/30 text-success'
                              : 'bg-subtle border-line-subtle text-ink-muted'
                          }`}
                        >
                          {hasIt ? (
                            <Check className="w-3 h-3 shrink-0" />
                          ) : (
                            <Lock className="w-2.5 h-2.5 shrink-0" />
                          )}
                          <span>
                            <MathText content={reqCard ? getCardText(reqCard, locale).title : reqId} />
                          </span>
                        </span>
                      );
                    })}
                  </div>
                </div>
              </div>

              <button
                type="button"
                data-testid={`boss-enter-${boss.id}`}
                disabled={!isUnlocked}
                onClick={() => onSelectBoss(boss.id)}
                className={`w-full py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition ${
                  isDefeated
                    ? 'bg-success/15 hover:bg-success/25 text-success border border-success/35'
                    : isUnlocked
                    ? 'bg-brand text-ink-inverse hover:opacity-95'
                    : 'bg-subtle text-ink-muted border border-line-subtle cursor-not-allowed'
                }`}
              >
                {isDefeated ? t.reviewVictory : isUnlocked ? t.enterArena : t.bossLocked}
              </button>
            </div>
          );
        })}
      </div>

      {activeLeanReceipt && (
        <Suspense fallback={null}>
          <LeanReceiptModal
            receipt={activeLeanReceipt}
            t={t}
            onClose={() => setActiveLeanReceipt(null)}
          />
        </Suspense>
      )}
    </main>
  );
}

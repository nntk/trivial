import React from 'react';
import type { CourseData, Locale, MathCard } from '../types';
import { MathText } from '../utils/math';
import { getCardText, getLocalizedText } from '../utils/helpers';

export interface BossRosterProps {
  course: CourseData;
  cardMap: Record<string, MathCard>;
  unlockedSet: Set<string>;
  defeatedSet: Set<string>;
  locale: Locale;
  t: Record<string, string>;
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
  return (
    <main className="flex-1 overflow-y-auto max-w-5xl w-full mx-auto px-3 sm:px-6 py-5 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-xl sm:text-2xl font-display font-bold text-slate-100">
            ⚔ {t.bossesTab} — {getLocalizedText(course.title, locale)}
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
            {getLocalizedText(course.subtitle, locale)}
          </p>
        </div>
        <div className="px-3 py-1 rounded-lg bg-slate-900 border border-slate-800 text-xs font-semibold text-fuchsia-300">
          {t.bossesDefeated}: {defeatedSet.size} / {course.bosses.length}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pb-10">
        {course.bosses.map((boss) => {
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
              className={`rounded-2xl border p-5 flex flex-col justify-between gap-4 transition ${
                isDefeated
                  ? 'bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950/40 border-emerald-500/50'
                  : isUnlocked
                  ? 'bg-gradient-to-br from-slate-900 via-slate-900 to-fuchsia-950/35 border-fuchsia-500/45 shadow-lg shadow-fuchsia-950/30'
                  : 'bg-slate-900/60 border-slate-800 opacity-80'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] uppercase tracking-wider font-bold px-2.5 py-0.5 rounded-full bg-slate-800 text-fuchsia-300 border border-fuchsia-500/30">
                    {tierLabel}
                  </span>
                  <span
                    className={`text-xs font-bold px-2.5 py-0.5 rounded-full border ${
                      isDefeated
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
                        : isUnlocked
                        ? 'bg-amber-500/15 text-amber-300 border-amber-400/40'
                        : 'bg-slate-800 text-slate-400 border-slate-700'
                    }`}
                  >
                    {isDefeated
                      ? `✓ ${t.bossDefeated}`
                      : isUnlocked
                      ? `⚔ ${t.bossUnlocked}`
                      : `🔒 ${t.bossLocked}`}
                  </span>
                </div>

                <h2 className="text-lg font-bold text-slate-100">
                  <MathText content={getLocalizedText(boss.title, locale)} />
                </h2>

                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  <MathText content={getLocalizedText(boss.problemStatement, locale)} />
                </p>

                <div className="space-y-1.5 pt-1">
                  <div className="text-[11px] uppercase tracking-wider font-semibold text-slate-400">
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
                              ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-300'
                              : 'bg-slate-950/70 border-slate-800 text-slate-500'
                          }`}
                        >
                          <span>{hasIt ? '✓' : '🔒'}</span>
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
                disabled={!isUnlocked}
                onClick={() => onSelectBoss(boss.id)}
                className={`w-full py-2.5 rounded-xl text-sm font-bold transition ${
                  isDefeated
                    ? 'bg-emerald-600/80 hover:bg-emerald-500 text-white'
                    : isUnlocked
                    ? 'bg-gradient-to-r from-fuchsia-600 to-amber-600 hover:from-fuchsia-500 hover:to-amber-500 text-white shadow-md'
                    : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                }`}
              >
                {isDefeated ? t.reviewVictory : isUnlocked ? t.enterArena : t.bossLocked}
              </button>
            </div>
          );
        })}
      </div>
    </main>
  );
}

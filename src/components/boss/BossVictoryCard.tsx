import { Trophy } from 'lucide-react';
import type { Locale, MisconceptionTag, ProofBoss } from '../../types';
import { MathText } from '../../utils/math';
import { getLocalizedText } from '../../utils/helpers';
import { BossPhase4Audit } from './BossPhase4Audit';
import type { UiTextMap } from '../../i18n';

export interface BossVictoryCardProps {
  boss: ProofBoss;
  integrity: number;
  auditCompleted: boolean;
  locale: Locale;
  t: UiTextMap;
  onAuditMistake: (tag?: MisconceptionTag) => void;
  onAuditAllPassed: () => void;
}

export function BossVictoryCard({
  boss,
  integrity,
  auditCompleted,
  locale,
  t,
  onAuditMistake,
  onAuditAllPassed
}: BossVictoryCardProps) {
  return (
    <div className="space-y-3">
      <div className="animate-pop rounded-xl bg-success/10 border border-success/35 p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Trophy className="w-5 h-5 text-success shrink-0" />
            <div>
              <div className="text-base sm:text-lg font-semibold text-ink">{t.bossVictoryTitle}</div>
              <div className="text-xs text-ink-secondary">{t.bossVictorySubtitle}</div>
            </div>
          </div>
          {auditCompleted && (
            <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-brand/15 text-brand-text border border-brand/35">
              {integrity === 5
                ? t.bossSealFlawless || 'Flawless Proof'
                : integrity >= 3
                ? t.bossSealSolid || 'Solid Proof'
                : t.bossSealHardFought || 'Hard-Fought Proof'}
            </span>
          )}
        </div>
        <div className="rounded-xl bg-surface border border-line-subtle p-4 text-sm sm:text-[15px] text-ink leading-relaxed space-y-2">
          <MathText content={getLocalizedText(boss.phase3Strike.victoryProofSkeleton, locale)} />
        </div>
      </div>

      {boss.phase4Audit && boss.phase4Audit.length > 0 && !auditCompleted && (
        <BossPhase4Audit
          bossId={boss.id}
          items={boss.phase4Audit}
          locale={locale}
          t={t}
          onMistake={onAuditMistake}
          onAllPassed={onAuditAllPassed}
        />
      )}
    </div>
  );
}

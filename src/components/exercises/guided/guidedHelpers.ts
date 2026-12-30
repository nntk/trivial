import type { GuidedStepRole } from '../../../types';
import type { UiTextMap } from '../../../i18n';

export function getRoleMeta(role: GuidedStepRole, t: UiTextMap) {
  switch (role) {
    case 'select_block':
      return {
        label: t.guidedRoleSelect,
        cls: 'bg-sky-500/15 text-sky-300 border-sky-400/40'
      };
    case 'unfold_def':
      return {
        label: t.guidedRoleUnfold,
        cls: 'bg-amber-500/15 text-amber-300 border-amber-400/40'
      };
    case 'adapt_step':
      return {
        label: t.guidedRoleAdapt,
        cls: 'bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-400/40'
      };
    default:
      return {
        label: t.guidedRoleConclude,
        cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/40'
      };
  }
}

'use client';
// Human wording for confirmed facts and people. Values are shown as the family confirmed them.
import { useI18n } from '@/lib/i18n';
import { formatAmount, formatDate } from '@/lib/format';

export function personLabel(facts, pid, t) {
  if (!pid) return '';
  if (pid.startsWith('asset:')) return t('claims.person.account');
  const p = facts?.people?.find((x) => x.id === pid);
  if (!p) return t('claims.person.unknown');
  if (p.is_app_user) return t('claims.rel.self');
  const rel = t(`claims.rel.${p.relation_to_user}`);
  const relText = rel === `claims.rel.${p.relation_to_user}` ? t('claims.rel.other') : rel;
  return p.label ? `${p.label} (${relText})` : relText;
}

/** Plain-language text for one fact {state, value}. */
export function factText(name, f, facts, t, locale) {
  if (!f || f.state === 'unknown') return t('factstate.unknown');
  if (f.state === 'absent') return name === 'nomination' ? t('claims.fv.no_nominee') : t('factstate.absent');
  if (f.state === 'conflicting') return t('factstate.conflicting');
  const v = f.value;
  switch (name) {
    case 'holding':
      return t(`claims.fv.holding.${v}`);
    case 'operating_mandate':
      return t(`claims.opt.mandate.${v}`);
    case 'joint_holders':
    case 'surviving_holders':
      return (v || []).map((pid) => personLabel(facts, pid, t)).join(', ');
    case 'nomination':
      return (v?.nominees || []).map((n) => personLabel(facts, n.person_id, t) + (n.share_percent ? ` (${n.share_percent}%)` : '')).join(', ');
    case 'primary_claimant':
      return personLabel(facts, v?.person_id, t) + (v?.role ? ` · ${t(`claims.opt.role.${v.role}`)}` : '');
    case 'representation':
      return t(`claims.opt.repr.${v}`);
    case 'amount':
      return formatAmount(v, locale);
    case 'maturity_date':
      return formatDate(v, locale);
    default:
      return f.estimate ? `${t('factstate.present')} (${t('claims.fv.estimate')})` : t('factstate.present');
  }
}

export default function FactValue({ name, fact, facts }) {
  const { t, locale } = useI18n();
  return <span>{factText(name, fact, facts, t, locale)}</span>;
}

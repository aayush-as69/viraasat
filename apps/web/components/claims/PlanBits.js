'use client';
// Small shared pieces: the sample watermark from the engine plan, and the plan's live status line.
import { useI18n } from '@/lib/i18n';
import { useCase } from '@/lib/store';
import { formatDate } from '@/lib/format';
import { ErrorNotice } from '@/components/ui/Shell';

export function SampleWatermark({ plan }) {
  const { pick } = useI18n();
  if (!plan?.policy?.sample || !plan.policy.watermark) return null;
  return (
    <p className="notice sample" role="note">
      {pick(plan.policy.watermark)}
    </p>
  );
}

export function PlanStatusLine() {
  const { t, locale } = useI18n();
  const { state, evaluating, evalError, online } = useCase();
  const plan = state.plan;
  return (
    <div aria-live="polite" role="status">
      {evaluating || state.planStale ? <p className="small muted" style={{ margin: 0 }}>{t('claims.plan.updating')}</p> : null}
      {evalError ? <ErrorNotice error={evalError} /> : null}
      {plan && plan.policy && plan.policy.usable === false ? (
        <p className="notice warn" style={{ marginTop: 8 }}>
          {t('claims.plan.unusable', { reason: t(`claims.plan.unusable_reason.${plan.policy.unusable_reason}`) })}
        </p>
      ) : null}
      {plan && !online ? <p className="notice warn small" style={{ marginTop: 8 }}>{t('claims.plan.offline', { date: formatDate(plan.evaluated_on, locale) })}</p> : null}
      {plan && !evaluating && !state.planStale ? (
        <p className="small muted" style={{ margin: '4px 0 0' }}>
          {t('claims.plan.meta', { date: formatDate(plan.evaluated_on, locale), version: plan.policy?.version || '', revision: plan.facts_revision })}
        </p>
      ) : null}
    </div>
  );
}

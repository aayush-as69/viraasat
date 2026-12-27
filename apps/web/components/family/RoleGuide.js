'use client';
import { useI18n } from '@/lib/i18n';
import { ROLES } from '@/lib/workspace';

export default function RoleGuide({ current }) {
  const { t } = useI18n();
  return (
    <div className="v-role-list">
      {ROLES.map((r) => (
        <div key={r} aria-current={current === r ? 'true' : undefined} style={current === r ? { borderColor: 'var(--ink)', borderWidth: 2 } : undefined}>
          <h3>
            {t(`family.role.${r}`)} {current === r ? <span className="badge ok">{t('family.roles.you')}</span> : null}
          </h3>
          <p className="small" style={{ margin: 0 }}>{t(`family.role.${r}_desc`)}</p>
        </div>
      ))}
    </div>
  );
}

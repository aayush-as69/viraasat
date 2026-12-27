'use client';
import { useI18n } from '@/lib/i18n';

const TERMS = ['nominee', 'legal_heir', 'survivorship', 'succession_certificate', 'probate', 'indemnity', 'affidavit', 'transmission', 'kyc', 'udgam'];

export default function GlossaryPage() {
  const { t } = useI18n();
  return (
    <article className="narrow stack info-page">
      <h1>{t('pages.glossary.title')}</h1>
      <p className="muted">{t('pages.glossary.lead')}</p>
      <dl className="glossary">
        {TERMS.map((id) => (
          <div key={id} id={id}>
            <dt>{t(`pages.glossary.${id}.term`)}</dt>
            <dd>{t(`pages.glossary.${id}.def`)}</dd>
          </div>
        ))}
      </dl>
    </article>
  );
}

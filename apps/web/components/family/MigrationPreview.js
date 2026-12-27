'use client';
// Shows exactly what will move into a workspace, before anything is sent.
import { useI18n } from '@/lib/i18n';
import { useDocNames } from './useDocNames';

export default function MigrationPreview({ preview }) {
  const { t } = useI18n();
  const nameOf = useDocNames();
  if (!preview) return null;
  const relation = (r) => t(`family.rel.${r}`) === `family.rel.${r}` ? r : t(`family.rel.${r}`);
  const docName = (key) => {
    const [doc, who] = key.split('|');
    const person = preview.people.find((p) => p.id === who);
    const name = nameOf(doc);
    return person ? `${name} · ${relation(person.relation)}` : name;
  };
  return (
    <div className="v-preview stack">
      {preview.sample ? <p className="notice sample">{t('family.save.sample_note')}</p> : null}
      <section aria-labelledby="mv-people">
        <h3 id="mv-people">{t('family.save.people_h', { n: preview.people.length })}</h3>
        <p className="small muted" style={{ margin: 0 }}>{t('family.save.people_note')}</p>
        <ul>
          {preview.people.map((p) => (
            <li key={p.id}>
              {relation(p.relation)}
              {p.deceased ? ` · ${t('family.save.deceased')}` : ''}
              {p.minor ? ` · ${t('family.save.minor')}` : ''}
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="mv-assets">
        <h3 id="mv-assets">{t('family.save.assets_h', { n: preview.assets.length })}</h3>
        <ul>
          {preview.assets.map((a) => (
            <li key={a.id}>
              {t(`cat.${a.category}`)}
              {a.institution ? ` · ${a.institution}` : ''}
              {a.lead ? ` · ${t('family.save.lead')}` : ''}
              {a.amountKnown ? ` · ${t('family.save.amount_moves')}` : ''}
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="mv-docs">
        <h3 id="mv-docs">{t('family.save.docs_h', { n: preview.documents.length })}</h3>
        {preview.documents.length ? (
          <ul>
            {preview.documents.map((d) => (
              <li key={d.key}>
                {docName(d.key)} · {t(`family.docstate.${d.state}`)}
                {d.onDevice ? ` · ${t('family.save.file_stays')}` : ''}
              </li>
            ))}
          </ul>
        ) : (
          <p className="small muted" style={{ margin: 0 }}>{t('family.save.docs_none')}</p>
        )}
      </section>
      <section className="notice" aria-labelledby="mv-stays">
        <h3 id="mv-stays" style={{ fontSize: '1rem' }}>{t('family.save.stays_h')}</h3>
        <ul style={{ marginBottom: 0 }}>
          <li>{t('family.save.stays_files', { n: preview.filesStay.length })}</li>
          <li>{t('family.save.stays_names')}</li>
          <li>{t('family.save.stays_history')}</li>
        </ul>
      </section>
    </div>
  );
}

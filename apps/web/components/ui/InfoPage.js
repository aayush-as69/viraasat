'use client';
// Plain text pages built from translation keys: a title, an optional draft notice and sections of paragraphs.
import Link from 'next/link';
import { useI18n } from '@/lib/i18n';

export default function InfoPage({ title, draft, lead, sections = [], links = [], children }) {
  const { t } = useI18n();
  return (
    <article className="narrow stack info-page">
      <h1>{t(title)}</h1>
      {draft ? <p className="notice warn" role="note">{t(draft)}</p> : null}
      {lead ? <p className="muted">{t(lead)}</p> : null}
      {sections.map((s) => (
        <section key={s.h || s.p[0]} className="stack" aria-labelledby={s.h ? s.h.replace(/\./g, '-') : undefined}>
          {s.h ? <h2 id={s.h.replace(/\./g, '-')}>{t(s.h)}</h2> : null}
          {s.p.map((p) => (
            <p key={p}>{t(p)}</p>
          ))}
        </section>
      ))}
      {children}
      {links.length ? (
        <ul className="link-list">
          {links.map(([href, key]) => (
            <li key={href}>
              <Link href={href}>{t(key)}</Link>
            </li>
          ))}
        </ul>
      ) : null}
    </article>
  );
}

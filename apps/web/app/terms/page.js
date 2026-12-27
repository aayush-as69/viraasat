import InfoPage from '@/components/ui/InfoPage';

export const metadata = { title: 'Terms · Viraasat' };

export default function TermsPage() {
  return (
    <InfoPage
      title="pages.terms.title"
      draft="pages.terms.draft"
      sections={[{ p: ['pages.terms.p1', 'pages.terms.p2', 'pages.terms.p3', 'pages.terms.p4'] }]}
      links={[['/privacy', 'pages.help.link.privacy'], ['/help', 'pages.help.title']]}
    />
  );
}

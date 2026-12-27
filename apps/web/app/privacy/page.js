import InfoPage from '@/components/ui/InfoPage';

export const metadata = { title: 'Privacy · Viraasat' };

export default function PrivacyPage() {
  return (
    <InfoPage
      title="pages.privacy.title"
      draft="pages.privacy.draft"
      sections={[
        { h: 'pages.privacy.where_h', p: ['pages.privacy.where1', 'pages.privacy.where2', 'pages.privacy.where3'] },
        { h: 'pages.privacy.never_h', p: ['pages.privacy.never'] },
        { h: 'pages.privacy.services_h', p: ['pages.privacy.services'] },
        { h: 'pages.privacy.control_h', p: ['pages.privacy.control'] },
      ]}
      links={[['/terms', 'pages.help.link.terms'], ['/help', 'pages.help.title']]}
    />
  );
}

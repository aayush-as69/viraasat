import InfoPage from '@/components/ui/InfoPage';

export const metadata = { title: 'Help · Viraasat' };

export default function HelpPage() {
  return (
    <InfoPage
      title="pages.help.title"
      lead="pages.help.lead"
      sections={[
        { h: 'pages.help.how_h', p: ['pages.help.how1', 'pages.help.how2', 'pages.help.how3', 'pages.help.how4'] },
        { h: 'pages.help.safety_h', p: ['pages.help.safety'] },
        { h: 'pages.help.more_h', p: ['pages.help.prototype'] },
      ]}
      links={[
        ['/coverage', 'pages.help.link.coverage'],
        ['/sources', 'pages.help.link.sources'],
        ['/glossary', 'pages.help.link.glossary'],
        ['/privacy', 'pages.help.link.privacy'],
        ['/terms', 'pages.help.link.terms'],
      ]}
    />
  );
}

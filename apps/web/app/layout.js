import './globals.css';
import Providers from './providers';
import Chrome from './chrome';

export const metadata = {
  title: 'Viraasat · विरासत',
  description: 'Prepare and track financial claims after a death in the family. Procedural guidance only.',
  robots: { index: false, follow: false },
};

export const viewport = { width: 'device-width', initialScale: 1, themeColor: '#1d3328' };

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <Providers>
          <Chrome>{children}</Chrome>
        </Providers>
      </body>
    </html>
  );
}

import './globals.css';
import Providers from './providers';

export const metadata = {
  title: 'Shunno HRM',
  description: 'Shunno HRM — HRM SaaS for Bangladeshi companies: attendance, leave, payroll, daily report rating, bonus and more.',
  icons: { icon: '/favicon.svg' },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}

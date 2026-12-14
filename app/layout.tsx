import type { Metadata } from 'next';
import { Inter, Nunito } from 'next/font/google';
import { Providers } from '@/lib/providers';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-sans',
  weight: ['400', '500', '600'],
});

/** Rounded display substitute for Clay's Plain Black (weight 500). */
const nunito = Nunito({
  subsets: ['latin'],
  variable: '--font-display',
  weight: ['500', '600'],
});

export const metadata: Metadata = {
  title: 'GST Billing Software',
  description: 'GST invoicing, quotations, GSTR-1, customers & products — offline-first.',
  icons: { icon: '/favicon.svg' },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" suppressHydrationWarning>
      <body className={`${inter.variable} ${nunito.variable} font-sans antialiased`} suppressHydrationWarning>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}

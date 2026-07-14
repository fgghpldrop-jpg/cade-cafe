import type { Metadata } from 'next';
import { Geologica, Manrope } from 'next/font/google';
import './globals.css';
import { Providers } from './providers';

const display = Geologica({
  subsets: ['latin', 'cyrillic'],
  variable: '--font-display',
  display: 'swap',
});

const body = Manrope({
  subsets: ['latin', 'cyrillic'],
  variable: '--font-body',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Cade Admin',
  description: 'Панель управления заведением',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru">
      <body className={`${display.variable} ${body.variable} font-sans`}>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}

import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import './globals.css';
import { AlertProvider } from '@/components/AlertProvider';
import { I18nProvider } from '@/components/I18nProvider';
import { SimulatedBanner } from '@/components/SimulatedBanner';
import { messagesFor } from '@/lib/i18n/catalog';
import { getLocale, getT, getTheme } from '@/lib/i18n/server';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    title: t('meta.siteTitle'),
    description: t('meta.siteDescription'),
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [locale, theme] = await Promise.all([getLocale(), getTheme()]);
  return (
    <html
      lang={locale}
      data-theme={theme}
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <I18nProvider locale={locale} messages={messagesFor(locale)}>
          <AlertProvider>
            <SimulatedBanner />
            {children}
          </AlertProvider>
        </I18nProvider>
      </body>
    </html>
  );
}

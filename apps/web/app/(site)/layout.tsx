import { SiteHeader } from '@/components/SiteHeader';
import { getTheme } from '@/lib/i18n/server';

/**
 * The pages that belong to no store: Orbit's home, sign in and out, the seller panel and the owner's area.
 * The theme sits on this wrapper (not on <html>) (dark unless the visitor chose otherwise), and `orbit-app` gives the
 * pages inside Orbit's own look. A store's pages live outside it and keep their own.
 */
export default async function SiteLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const theme = await getTheme('site');
  return (
    <div
      data-theme={theme}
      className="orbit-app orbit-font flex flex-1 flex-col bg-background text-foreground"
    >
      <SiteHeader />
      {children}
    </div>
  );
}

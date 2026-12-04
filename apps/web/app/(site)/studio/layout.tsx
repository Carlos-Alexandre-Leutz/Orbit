import Link from 'next/link';
import { notFound } from 'next/navigation';
import { adminPath } from '@/lib/admin';
import { requireAdmin } from '@/lib/guard';
import { getT } from '@/lib/i18n/server';

export async function generateMetadata() {
  return { title: (await getT())('meta.orbit-admin') };
}

/** The Orbit owner's area. Anyone who is not an admin gets "not found", as if it did not exist. */
export default async function AdminLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const base = adminPath();
  if (!base) notFound();
  await requireAdmin();
  const t = await getT();
  return (
    <div className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-8">
      <nav className="flex gap-4 border-b border-gray-700 pb-3 text-sm">
        <Link href={`/${base}`} className="font-semibold hover:underline">
          {t('admin.nav.admin')}
        </Link>
        <Link href={`/${base}`} className="hover:underline">
          {t('admin.nav.clients')}
        </Link>
        <Link href={`/${base}/audit`} className="hover:underline">
          {t('admin.nav.audit')}
        </Link>
        <Link href={`/${base}/logs`} className="hover:underline">
          {t('admin.nav.logs')}
        </Link>
      </nav>
      {children}
    </div>
  );
}

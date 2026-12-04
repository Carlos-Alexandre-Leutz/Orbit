import { notFound, redirect } from 'next/navigation';
import { LoginForm } from '@/components/AuthForms';
import { getCurrentUser } from '@/lib/auth';
import { safeNext } from '@/lib/session';
import { getStore } from '@/lib/stores';
import { getT } from '@/lib/i18n/server';

export async function generateMetadata() {
  return { title: (await getT())('meta.sign-in-orbit') };
}

export default async function StoreLoginPage({
  params,
  searchParams,
}: {
  params: Promise<{ store: string }>;
  searchParams: Promise<{ next?: string }>;
}) {
  const store = await getStore((await params).store);
  if (!store) notFound();
  const next = safeNext((await searchParams).next, `/${store.slug}`);
  if (await getCurrentUser()) redirect(next);
  return <LoginForm next={next} store={store} />;
}

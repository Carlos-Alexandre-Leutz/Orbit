import Link from 'next/link';
import { redirect } from 'next/navigation';
import { SellerSignUpForm } from '@/components/AuthForms';
import { LogoutButton } from '@/components/LogoutButton';
import { StoreOnboarding } from '@/components/StoreOnboarding';
import { getCurrentUser } from '@/lib/auth';
import { getT } from '@/lib/i18n/server';

export async function generateMetadata() {
  return { title: (await getT())('meta.create-your-orbit-account-orbit') };
}

export default async function SellPage() {
  const [user, t] = await Promise.all([getCurrentUser(), getT()]);
  if (!user) return <SellerSignUpForm />;
  if (user.role === 'SELLER') redirect('/panel');

  const origin = (process.env.APP_URL ?? 'http://localhost:3000').replace(
    /\/$/,
    '',
  );
  return (
    <main className="flex flex-1 flex-col items-center justify-center p-8">
      <div className="w-full max-w-3xl space-y-6 rounded bg-black p-8 shadow-md">
        <h1 className="text-center text-2xl font-bold">{t('sell.title')}</h1>
        {user.role === 'ADMIN' ? (
          <p className="text-sm text-gray-300">
            {t('sell.adminNotice', { email: user.email })}
          </p>
        ) : (
          <>
            <p className="text-sm text-gray-300">
              {t('sell.signedInAs', { email: user.email })}
            </p>
            <StoreOnboarding origin={origin} />
          </>
        )}
        <div className="flex items-center justify-between">
          <LogoutButton to="/sell" />
          <Link href="/" className="text-sm text-blue-400 hover:underline">
            {t('notFound.back')}
          </Link>
        </div>
      </div>
    </main>
  );
}

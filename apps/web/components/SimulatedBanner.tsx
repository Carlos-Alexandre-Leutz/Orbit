import { getT } from '@/lib/i18n/server';

/** Always visible: the store is a demonstration, so nobody mistakes it for a real shop. */
export async function SimulatedBanner() {
  const t = await getT();
  return (
    <div
      role="note"
      className="bg-amber-400 px-4 py-1 text-center text-sm font-medium text-black"
    >
      {t('banner.simulated')}
    </div>
  );
}

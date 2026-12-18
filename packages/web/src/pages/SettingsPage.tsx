import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { SpamSettings } from '../components/SpamSettings';
import { SecuritySettings } from '../components/SecuritySettings';
import { SubscriptionSettings } from '../components/SubscriptionSettings';
import { ReferralCard } from '../components/ReferralCard';
import { DeleteAccount } from '../components/DeleteAccount';
import { DomainSettings } from '../components/DomainSettings';
import { SettingsSubNav, type SettingsSubNavSection } from '../components/SettingsSubNav';
import { SettingsIcon } from '../components/Icons';
import { api } from '../api';
import { useT } from '../i18n';

// Tiers that can associate a custom domain (mirrors shared TIERS).
const DOMAIN_TIERS = new Set(['hobby', 'pro', 'custom']);

const SECTION_IDS = {
  subscription: 's-subscription',
  referral: 's-referral',
  domain: 's-domain',
  security: 's-security',
  spam: 's-spam',
  danger: 's-danger',
} as const;

export function SettingsPage() {
  const t = useT();
  const [searchParams, setSearchParams] = useSearchParams();
  const billing = searchParams.get('billing');
  const [tier, setTier] = useState<string>('free');

  useEffect(() => {
    api
      .getSubscription()
      .then((s) => setTier(s.tier))
      .catch(() => setTier('free'));
  }, []);

  const sections = useMemo<SettingsSubNavSection[]>(
    () => [
      { id: SECTION_IDS.subscription, labelKey: 'subscription' },
      { id: SECTION_IDS.referral, labelKey: 'referral' },
      { id: SECTION_IDS.domain, labelKey: 'domain' },
      { id: SECTION_IDS.security, labelKey: 'security' },
      { id: SECTION_IDS.spam, labelKey: 'spam' },
      { id: SECTION_IDS.danger, labelKey: 'danger' },
    ],
    [],
  );

  return (
    <div className="p-4 md:p-6 max-w-2xl mx-auto space-y-6">
      <h1 className="text-xl font-bold text-gray-100 flex items-center gap-2">
        <SettingsIcon size={22} className="text-blue-400" />
        {t('settings.title')}
      </h1>

      {billing === 'cancelled' && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-gray-600/50 bg-gray-800/50 px-4 py-3">
          <p className="text-sm text-gray-300">
            {t('settings.checkoutCancelled')}
          </p>
          <button
            onClick={() => setSearchParams({}, { replace: true })}
            className="text-xs text-gray-400 hover:text-gray-200 underline whitespace-nowrap"
          >
            {t('common.dismiss')}
          </button>
        </div>
      )}

      <SettingsSubNav sections={sections} />

      <section id={SECTION_IDS.subscription} className="scroll-mt-20">
        <SubscriptionSettings />
      </section>
      <section id={SECTION_IDS.referral} className="scroll-mt-20">
        <ReferralCard />
      </section>
      <section id={SECTION_IDS.domain} className="scroll-mt-20">
        <DomainSettings tier={tier} allowsDomain={DOMAIN_TIERS.has(tier)} />
      </section>
      <section id={SECTION_IDS.security} className="scroll-mt-20">
        <SecuritySettings />
      </section>
      <section id={SECTION_IDS.spam} className="scroll-mt-20">
        <SpamSettings />
      </section>
      <section id={SECTION_IDS.danger} className="scroll-mt-20">
        <DeleteAccount />
      </section>
    </div>
  );
}
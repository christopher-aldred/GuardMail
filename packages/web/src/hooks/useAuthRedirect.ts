import { useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api';
import { TIER_CARDS } from '../components/SubscriptionSettings';

export function useAuthRedirect(userId?: string) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const tier = params.get('tier');
  const tierCard = TIER_CARDS.find(t => t.id === tier && t.available && t.id !== 'free');
  const checkout = useRef<{ key: string; result: ReturnType<typeof api.startCheckout> }>();

  // A successful form submission and a restored session take the same path.
  // Share the request when StrictMode replays the effect.
  useEffect(() => {
    if (!userId) return;
    if (!tierCard) {
      navigate('/app/inbox', { replace: true });
      return;
    }

    const key = JSON.stringify([userId, tierCard.id]);
    if (checkout.current?.key !== key) {
      checkout.current = { key, result: api.startCheckout(tierCard.id) };
    }
    let active = true;
    checkout.current.result
      .then(({ url }) => { if (active) window.location.replace(url); })
      .catch(() => { if (active) navigate('/app/settings', { replace: true }); });
    return () => { active = false; };
  }, [userId, tierCard, navigate]);

  return { tier, tierCard };
}

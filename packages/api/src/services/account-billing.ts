import { eq } from 'drizzle-orm';
import { HTTPException } from 'hono/http-exception';
import type Stripe from 'stripe';
import { db, users } from '../db';
import { getStripe, isStripeConfigured } from './stripe';

type Account = Pick<typeof users.$inferSelect, 'id' | 'tier' | 'email'>;

// Both checkout creation and deletion take the same lock. A concurrent
// checkout must finish before we inspect Stripe or find the user deleted.
export async function withBillingAccount<T>(
  id: string,
  run: (user: Account, tx: Parameters<Parameters<typeof db.transaction>[0]>[0]) => Promise<T>,
): Promise<T> {
  return db.transaction(async tx => {
    const [user] = await tx.select({ id: users.id, tier: users.tier, email: users.email })
      .from(users).where(eq(users.id, id)).for('update');
    if (!user) throw new HTTPException(404, { message: 'User not found' });
    return run(user, tx);
  });
}

async function cancelSubscription(stripe: Stripe, userId: string, id: string) {
  // Search results and webhook payloads can be stale, especially after
  // a response timeout. Always check ownership and current state directly.
  const sub = await stripe.subscriptions.retrieve(id);
  if (sub.metadata.userId !== userId) throw new Error('Subscription ownership mismatch');
  if (sub.status === 'canceled' || sub.status === 'incomplete_expired') return;
  const result = await stripe.subscriptions.cancel(id);
  if (result.status !== 'canceled') throw new Error('Cancellation unconfirmed');
}

async function stopBilling(user: Account) {
  const paid = user.tier === 'hobby' || user.tier === 'pro';
  if (!isStripeConfigured()) {
    if (paid) throw new Error('Stripe unavailable');
    return;
  }

  const stripe = getStripe();
  const ids = new Set<string>();
  // Checkout links live at most 24 hours. A fresh checkout can be missing
  // from Stripe Search and open sessions may have no customer details yet.
  // Read the recent window directly, including when the local tier is free.
  const open: string[] = [];
  const since = Math.floor(Date.now() / 1000) - 25 * 3600;
  for await (const session of stripe.checkout.sessions.list({ created: { gte: since }, limit: 100 })) {
    if (session.mode !== 'subscription' || session.metadata?.userId !== user.id) continue;
    if (session.status === 'open') open.push(session.id);
    if (session.status === 'complete') {
      if (!session.subscription) throw new Error('Checkout awaiting subscription');
      ids.add(typeof session.subscription === 'string' ? session.subscription : session.subscription.id);
    }
  }
  for (const id of open) {
    // A session completed during this request will fail expiration. Retry
    // the entire operation so we discover its new subscription.
    const expired = await stripe.checkout.sessions.expire(id);
    if (expired.status !== 'expired') throw new Error('Checkout expiration unconfirmed');
  }

  // Older checkouts created separate Stripe customers. The local user UUID
  // on each subscription is the ownership key, even if billing email changed.
  for await (const sub of stripe.subscriptions.search({
    query: `metadata["userId"]:"${user.id}"`, limit: 100,
  })) {
    ids.add(sub.id);
  }
  if (paid && !ids.size) throw new Error('Could not locate subscription');
  for (const id of ids) await cancelSubscription(stripe, user.id, id);
}

export async function deleteBillingAccount(id: string) {
  await withBillingAccount(id, async (user, tx) => {
    try {
      await stopBilling(user);
    } catch {
      throw new HTTPException(503, {
        message: 'Could not confirm billing cancellation. Your account remains open. Retry or contact support.',
      });
    }
    await tx.delete(users).where(eq(users.id, id));
  });
}

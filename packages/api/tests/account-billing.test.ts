import { db, userRepository } from '../src/db';
import { getStripe, isStripeConfigured } from '../src/services/stripe';
import { deleteBillingAccount } from '../src/services/account-billing';
import { stripeWebhookRoutes } from '../src/webhooks/stripe';

jest.mock('../src/services/stripe', () => ({
  isStripeConfigured: jest.fn(),
  getStripe: jest.fn(),
}));

const account = { id: 'account-1', email: 'test@example.org', tier: 'pro' };
const subscription = { id: 'sub_1', metadata: { userId: account.id }, status: 'active' };
const checkout = { mode: 'subscription', metadata: subscription.metadata, id: 'cs_1', status: 'open' };
const list = jest.fn();
const expire = jest.fn();
const search = jest.fn();
const retrieve = jest.fn();
const cancel = jest.fn();
const constructEvent = jest.fn();
const remove = jest.fn();
const lock = jest.fn();

beforeEach(() => {
  jest.resetAllMocks();
  lock.mockResolvedValue([account]);
  const tx = {
    select: () => ({ from: () => ({ where: () => ({ for: lock }) }) }),
    delete: () => ({ where: remove }),
  };
  jest.spyOn(db, 'transaction').mockImplementation(async fn => fn(tx as never));
  jest.mocked(isStripeConfigured).mockReturnValue(true);
  jest.mocked(getStripe).mockReturnValue({
    checkout: { sessions: { list, expire } },
    subscriptions: { search, retrieve, cancel },
    webhooks: { constructEvent },
  } as unknown as ReturnType<typeof getStripe>);
  list.mockReturnValue([]);
  search.mockReturnValue([subscription]);
  retrieve.mockResolvedValue(subscription);
  cancel.mockResolvedValue({ status: 'canceled' });
  expire.mockResolvedValue({ status: 'expired' });
});

afterEach(() => jest.restoreAllMocks());

it('deletes a free account without requiring Stripe when billing is disabled', async () => {
  lock.mockResolvedValue([{ ...account, tier: 'free' }]);
  jest.mocked(isStripeConfigured).mockReturnValue(false);
  await deleteBillingAccount(account.id);
  expect(getStripe).not.toHaveBeenCalled();
  expect(remove).toHaveBeenCalledTimes(1);
});

it('locks checkout, expires owned links and confirms all cancellations before deletion', async () => {
  list.mockReturnValue([checkout, { ...checkout, id: 'other', metadata: { userId: 'other' } }]);
  search.mockReturnValue([subscription, { ...subscription, id: 'sub_2' }]);
  await deleteBillingAccount(account.id);
  expect(lock).toHaveBeenCalledWith('update');
  expect(expire).toHaveBeenCalledTimes(1);
  expect(expire).toHaveBeenCalledWith('cs_1');
  expect(cancel.mock.calls).toEqual([['sub_1'], ['sub_2']]);
  expect(remove.mock.invocationCallOrder[0]).toBeGreaterThan(cancel.mock.invocationCallOrder[1]);
});

it('handles an unindexed checkout before the paid-tier webhook arrives', async () => {
  lock.mockResolvedValue([{ ...account, tier: 'free' }]);
  list.mockReturnValue([{ ...checkout, status: 'complete', subscription: subscription.id }]);
  search.mockReturnValue([]);
  await deleteBillingAccount(account.id);
  expect(cancel).toHaveBeenCalledWith(subscription.id);
  expect(remove).toHaveBeenCalledTimes(1);
});

it('keeps the account on a timeout and retries without canceling twice', async () => {
  cancel.mockRejectedValueOnce(new Error('timeout'));
  await expect(deleteBillingAccount(account.id)).rejects.toMatchObject({ status: 503 });
  expect(remove).not.toHaveBeenCalled();
  retrieve.mockResolvedValue({ ...subscription, status: 'canceled' });
  await deleteBillingAccount(account.id);
  expect(cancel).toHaveBeenCalledTimes(1);
  expect(remove).toHaveBeenCalledTimes(1);
});

it.each([
  ['missing key', () => jest.mocked(isStripeConfigured).mockReturnValue(false)],
  ['missing subscription', () => search.mockReturnValue([])],
  ['unconfirmed cancellation', () => cancel.mockResolvedValue({ status: 'active' })],
  ['ownership mismatch', () => retrieve.mockResolvedValue({ metadata: { userId: 'other' } })],
  ['checkout race', () => { list.mockReturnValue([checkout]); expire.mockRejectedValue(new Error('completed')); }],
] as const)('preserves the account on %s', async (_, setup) => {
  setup();
  await expect(deleteBillingAccount(account.id)).rejects.toMatchObject({ status: 503 });
  expect(remove).not.toHaveBeenCalled();
});

it('ignores delayed Stripe cancellation events after deletion', async () => {
  const oldSecret = process.env.STRIPE_WEBHOOK_SECRET;
  process.env.STRIPE_WEBHOOK_SECRET = 'test';
  try {
    constructEvent.mockReturnValue({ type: 'customer.subscription.deleted', data: { object: subscription } });
    jest.spyOn(userRepository, 'findById').mockResolvedValue(null);
    const update = jest.spyOn(userRepository, 'updateTier');
    const res = await stripeWebhookRoutes.request('/', {
      method: 'POST', headers: { 'stripe-signature': 'test' }, body: '{}',
    });
    expect(res.status).toBe(200);
    expect(update).not.toHaveBeenCalled();
  } finally {
    if (oldSecret === undefined) delete process.env.STRIPE_WEBHOOK_SECRET;
    else process.env.STRIPE_WEBHOOK_SECRET = oldSecret;
  }
});

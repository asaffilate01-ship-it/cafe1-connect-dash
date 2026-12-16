/**
 * Points rewards. Customers earn 1 point per £1 spent; points are redeemed in
 * fixed tiers at checkout so the value of a point is always predictable.
 */
export type RewardTier = {
  points: number;
  value_cents: number;
  label: string;
};

export const REWARD_TIERS: RewardTier[] = [
  { points: 50, value_cents: 250, label: "£2.50 off" },
  { points: 100, value_cents: 600, label: "£6.00 off" },
  { points: 200, value_cents: 1300, label: "£13.00 off" },
];

export function tierForPoints(points: number): RewardTier | null {
  return REWARD_TIERS.find((t) => t.points === points) ?? null;
}

/** Tiers the customer can afford with their balance and this order value. */
export function affordableTiers(balance: number, payableCents: number): RewardTier[] {
  return REWARD_TIERS.filter((t) => balance >= t.points && payableCents >= t.value_cents);
}

/** Rewards require the full tier value; never spend points for a clipped reward. */
export function rewardDiscountCents(points: number, payableCents: number): number {
  const tier = tierForPoints(points);
  if (!tier) return 0;
  return payableCents >= tier.value_cents ? tier.value_cents : 0;
}

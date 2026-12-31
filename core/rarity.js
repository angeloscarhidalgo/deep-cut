// Rarity comes only from real player answers. Below MIN_PLAYERS nothing is estimated:
// every correct answer gets the same middle tier, labelled provisional.
export const MIN_PLAYERS = 30;
export const TIERS = { plankton: 10, schooler: 30, rare: 60, deepcut: 85, abyss: 100 };
const PROVISIONAL = 'schooler';
// Highest share of players an answer may have and still reach the tier.
const LIMITS = [['abyss', .02], ['deepcut', .05], ['rare', .10], ['schooler', .20]];
const Z = 1.2816; // one-sided 90%

/** Upper bound of the Wilson interval: small samples cannot claim extreme rarity. */
export function shareUpperBound(count, total) {
  const p = count / total, z2 = Z * Z;
  return Math.min(1, (p + z2 / (2 * total) + Z * Math.sqrt(p * (1 - p) / total + z2 / (4 * total * total))) / (1 + z2 / total));
}

/** count/total: distinct players in the pool, including the one being scored. */
export function rarity(count, total) {
  const provisional = total < MIN_PLAYERS;
  const tier = provisional ? PROVISIONAL : (LIMITS.find(([, max]) => shareUpperBound(count, total) <= max)?.[0] || 'plankton');
  return { tier, score: TIERS[tier], provisional, sample: total, share: provisional ? null : count / total };
}

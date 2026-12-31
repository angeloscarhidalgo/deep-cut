// Real player answers decide rarity once MIN_PLAYERS have played a question. Before that the tier is an
// estimate from data/familiarity.json (how often an answer is written and looked up), always labelled as one.
// Answers with no data get the same middle tier, labelled provisional.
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

/** count/total: distinct players in the pool, including the one being scored. estimate: tier from familiarity data, if any. */
export function rarity(count, total, estimate) {
  const provisional = total < MIN_PLAYERS;
  const tier = provisional ? estimate || PROVISIONAL : (LIMITS.find(([, max]) => shareUpperBound(count, total) <= max)?.[0] || 'plankton');
  return { tier, score: TIERS[tier], provisional, estimated: provisional && !!estimate, sample: total, share: provisional ? null : count / total };
}

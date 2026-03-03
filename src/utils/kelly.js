// Kelly Criterion staking calculator
// kellyFraction: 0.25 = quarter-Kelly (conservative, recommended)
function kelly({ prob, odds, bankroll, fraction = 0.25, maxBet = 10 }) {
  // odds = decimal odds (e.g. 2.0 = evens)
  const b = odds - 1;       // net profit per unit staked
  const q = 1 - prob;       // probability of losing
  const k = (b * prob - q) / b;  // full Kelly fraction
  const stake = Math.max(0, k * fraction * bankroll);
  return parseFloat(Math.min(stake, maxBet).toFixed(2));
}

// Edge = expected value
function edge(prob, odds) {
  return parseFloat(((prob * odds - 1) * 100).toFixed(2));
}

module.exports = { kelly, edge };

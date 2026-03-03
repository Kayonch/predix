require('dotenv').config();

module.exports = {
  anthropic:  { key: process.env.ANTHROPIC_API_KEY || '' },
  kalshi: {
    key:     process.env.KALSHI_API_KEY    || '',
    secret:  process.env.KALSHI_API_SECRET || '',
    baseUrl: process.env.KALSHI_BASE_URL   || 'https://trading-api.kalshi.com/trade-api/v2',
  },
  polymarket: { url: process.env.POLYMARKET_API_URL || 'https://clob.polymarket.com' },
  oddsApi:    { key: process.env.ODDS_API_KEY || '', url: process.env.ODDS_API_URL || 'https://api.the-odds-api.com/v4' },
  coingecko:  { url: process.env.COINGECKO_API_URL || 'https://api.coingecko.com/api/v3' },
  manifold:   { key: process.env.MANIFOLD_API_KEY || '', url: process.env.MANIFOLD_API_URL || 'https://api.manifold.markets/v0' },
  autobet: {
    enabled:      process.env.AUTO_BET_ENABLED === 'true',
    maxBet:       parseFloat(process.env.MAX_BET_USD    || '10'),
    minConf:      parseInt(process.env.MIN_CONFIDENCE   || '70'),
    dailyLimit:   parseFloat(process.env.DAILY_LIMIT_USD || '50'),
    startBankroll:parseFloat(process.env.STARTING_BANKROLL || '1000'),
  },
};

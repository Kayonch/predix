const axios  = require('axios');
const config = require('../config');

// ── Sports Odds API ───────────────────────────────────────────────────────────
const ODDS_BASE = config.oddsApi.url;
const ODDS_KEY  = config.oddsApi.key;

const SPORTS = [
  'basketball_nba','americanfootball_nfl','baseball_mlb',
  'soccer_epl','soccer_uefa_champs_league','soccer_spain_la_liga','icehockey_nhl',
];

async function getOdds(sport = 'basketball_nba') {
  try {
    const res = await axios.get(`${ODDS_BASE}/sports/${sport}/odds`, {
      params: { apiKey: ODDS_KEY, regions: 'us', markets: 'h2h', oddsFormat: 'decimal' },
      timeout: 10000,
    });
    return res.data;
  } catch (e) { return null; }
}

async function getAllSportsMarkets() {
  const results = [];
  for (const sport of SPORTS) {
    const odds = await getOdds(sport);
    if (!odds) continue;
    for (const game of odds) {
      const bm = game.bookmakers?.[0];
      const mkt = bm?.markets?.find(m => m.key === 'h2h');
      if (!mkt || mkt.outcomes.length < 2) continue;
      const inv = mkt.outcomes.reduce((s, o) => s + 1 / o.price, 0);
      results.push({
        id:    `${sport}_${game.id}`,
        sport,
        title: `${game.away_team} vs ${game.home_team}`,
        commenceTime: game.commence_time,
        outcomes: mkt.outcomes.map(o => ({
          name: o.name,
          price: o.price,
          prob: Math.round((1 / o.price / inv) * 100),
        })),
        bookmaker: bm.title,
        source: 'odds_api',
      });
    }
  }
  return results;
}

// ── CoinGecko ─────────────────────────────────────────────────────────────────
const CG_BASE = config.coingecko.url;

async function getCryptoPrices(ids = ['bitcoin','ethereum','solana','chainlink']) {
  try {
    const res = await axios.get(`${CG_BASE}/simple/price`, {
      params: { ids: ids.join(','), vs_currencies: 'usd', include_24hr_change: true },
      timeout: 8000,
    });
    return res.data;
  } catch (e) { console.error('[CG:prices]', e.message); return null; }
}

async function getCryptoHistory(id = 'bitcoin', days = 1) {
  try {
    const res = await axios.get(`${CG_BASE}/coins/${id}/market_chart`, {
      params: { vs_currency: 'usd', days, interval: days <= 1 ? 'minutely' : 'hourly' },
      timeout: 10000,
    });
    return res.data;
  } catch (e) { return null; }
}

// Fear & Greed index
async function getFearGreed() {
  try {
    const res = await axios.get('https://api.alternative.me/fng/?limit=1', { timeout: 6000 });
    return res.data?.data?.[0] || null;
  } catch (e) { return null; }
}

// ── Manifold Markets ──────────────────────────────────────────────────────────
const MF_BASE = config.manifold.url;
const MF_KEY  = config.manifold.key;

async function getManifoldMarkets({ limit = 50, sort = 'liquidity' } = {}) {
  try {
    const res = await axios.get(`${MF_BASE}/markets`, {
      params: { limit, sort, isResolved: false },
      timeout: 10000,
    });
    return res.data;
  } catch (e) { return []; }
}

async function placeManifoldBet({ contractId, outcome, amount }) {
  try {
    const res = await axios.post(`${MF_BASE}/bet`, { contractId, outcome, amount }, {
      headers: { Authorization: `Key ${MF_KEY}` },
      timeout: 10000,
    });
    return res.data;
  } catch (e) {
    console.error('[Manifold:bet]', e.response?.data || e.message);
    throw e;
  }
}

// ── News scraper (Google News RSS — no key needed) ────────────────────────────
async function getNews(query = 'prediction markets', limit = 10) {
  try {
    const encoded = encodeURIComponent(query);
    const url     = `https://news.google.com/rss/search?q=${encoded}&hl=en-US&gl=US&ceid=US:en`;
    const res     = await axios.get(url, { timeout: 10000, headers: { 'User-Agent': 'Mozilla/5.0' } });
    const items   = [];
    const re      = /<item>([\s\S]*?)<\/item>/g;
    let m;
    while ((m = re.exec(res.data)) !== null && items.length < limit) {
      const block   = m[1];
      const title   = (block.match(/<title>([\s\S]*?)<\/title>/)  || [])[1]?.replace(/<!\[CDATA\[|\]\]>/g, '')?.trim() || '';
      const link    = (block.match(/<link>([\s\S]*?)<\/link>/)    || [])[1]?.trim() || '';
      const pubDate = (block.match(/<pubDate>([\s\S]*?)<\/pubDate>/) || [])[1]?.trim() || '';
      const source  = (block.match(/<source[^>]*>([\s\S]*?)<\/source>/) || [])[1]?.trim() || '';
      if (title) items.push({ title, link, pubDate, source, ts: pubDate ? new Date(pubDate).getTime() : Date.now() });
    }
    return items;
  } catch (e) { console.error('[News]', e.message); return []; }
}

module.exports = { getOdds, getAllSportsMarkets, getCryptoPrices, getCryptoHistory, getFearGreed, getManifoldMarkets, placeManifoldBet, getNews };

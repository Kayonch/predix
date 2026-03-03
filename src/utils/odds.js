const axios = require('axios');
const BASE  = process.env.ODDS_API_BASE || 'https://api.the-odds-api.com/v4';
const KEY   = () => process.env.ODDS_API_KEY || '';

async function getSports() {
  if (!KEY()) return [];
  const { data } = await axios.get(`${BASE}/sports`, { params:{ apiKey:KEY() }, timeout:8000 });
  return data;
}

async function getOdds({ sport='upcoming', markets='h2h', regions='us' }={}) {
  if (!KEY()) return [];
  try {
    const { data } = await axios.get(`${BASE}/sports/${sport}/odds`, {
      params:{ apiKey:KEY(), markets, regions, oddsFormat:'decimal' },
      timeout:8000,
    });
    return data;
  } catch { return []; }
}

async function getScores(sport) {
  if (!KEY()) return [];
  const { data } = await axios.get(`${BASE}/sports/${sport}/scores`, {
    params:{ apiKey:KEY(), daysFrom:1 },
    timeout:8000,
  });
  return data;
}

module.exports = { getSports, getOdds, getScores };

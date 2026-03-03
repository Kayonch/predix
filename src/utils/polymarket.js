const axios = require('axios');
const GAMMA = 'https://gamma-api.polymarket.com';
const BASE  = 'https://clob.polymarket.com';

async function getMarkets({ limit=100 }={}) {
  try {
    const { data } = await axios.get(`${GAMMA}/markets`, { params:{ limit, active:true, closed:false }, timeout:8000 });
    return Array.isArray(data) ? data : (data.data||[]);
  } catch { return []; }
}

async function getOrderbook(tokenId) {
  const { data } = await axios.get(`${BASE}/book`, { params:{ token_id:tokenId }, timeout:5000 });
  return data;
}

async function findMarket(keyword) {
  const markets = await getMarkets();
  const kw = keyword.toLowerCase();
  return markets.filter(m => m.question?.toLowerCase().includes(kw));
}

module.exports = { getMarkets, getOrderbook, findMarket };

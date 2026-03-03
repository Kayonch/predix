const axios = require('axios');
const crypto = require('crypto');

const BASE = process.env.KALSHI_BASE_URL || 'https://trading-api.kalshi.com/trade-api/v2';

// Generate Kalshi HMAC-SHA256 auth headers
function getHeaders(method, path) {
  const apiKey    = process.env.KALSHI_API_KEY || '';
  const apiSecret = process.env.KALSHI_API_SECRET || '';
  if (!apiKey || !apiSecret) return { 'Content-Type': 'application/json' };

  const ts  = Date.now().toString();
  const msg = ts + method.toUpperCase() + path;
  const sig = crypto.createHmac('sha256', apiSecret).update(msg).digest('base64');
  return {
    'Content-Type':     'application/json',
    'KALSHI-ACCESS-KEY': apiKey,
    'KALSHI-ACCESS-SIGNATURE': sig,
    'KALSHI-ACCESS-TIMESTAMP': ts,
  };
}

// GET /markets — list markets
async function getMarkets({ limit = 100, cursor, status = 'open', category } = {}) {
  const params = { limit, status };
  if (cursor)   params.cursor   = cursor;
  if (category) params.category = category;
  const { data } = await axios.get(`${BASE}/markets`, {
    params,
    headers: getHeaders('GET', '/trade-api/v2/markets'),
  });
  return data;
}

// GET /markets/:ticker — single market
async function getMarket(ticker) {
  const { data } = await axios.get(`${BASE}/markets/${ticker}`, {
    headers: getHeaders('GET', `/trade-api/v2/markets/${ticker}`),
  });
  return data.market;
}

// GET /portfolio/balance
async function getBalance() {
  const { data } = await axios.get(`${BASE}/portfolio/balance`, {
    headers: getHeaders('GET', '/trade-api/v2/portfolio/balance'),
  });
  return data;
}

// POST /portfolio/orders — place order
async function placeOrder({ ticker, side, count, price, type = 'limit' }) {
  const body = { ticker, action: 'buy', side, count, type };
  if (type === 'limit') body.yes_price = side === 'yes' ? price : 100 - price;
  const { data } = await axios.post(`${BASE}/portfolio/orders`, body, {
    headers: getHeaders('POST', '/trade-api/v2/portfolio/orders'),
  });
  return data;
}

// GET /portfolio/orders
async function getOrders({ status, limit = 50 } = {}) {
  const params = { limit };
  if (status) params.status = status;
  const { data } = await axios.get(`${BASE}/portfolio/orders`, {
    params,
    headers: getHeaders('GET', '/trade-api/v2/portfolio/orders'),
  });
  return data;
}

module.exports = { getMarkets, getMarket, getBalance, placeOrder, getOrders };

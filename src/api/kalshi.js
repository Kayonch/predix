const axios  = require("axios");
const crypto = require("crypto");
const cfg    = require("../config");
const BASE   = cfg.kalshi.baseUrl;

function authHeaders(method, path, body) {
  const ts  = Date.now().toString();
  const msg = ts + method.toUpperCase() + path + (body||"");
  const sig = crypto.createHmac("sha256", cfg.kalshi.secret).update(msg).digest("base64");
  return {
    "KALSHI-ACCESS-KEY": cfg.kalshi.key,
    "KALSHI-ACCESS-TIMESTAMP": ts,
    "KALSHI-ACCESS-SIGNATURE": sig,
    "Content-Type": "application/json",
  };
}
function client(method, path, data) {
  const body = data ? JSON.stringify(data) : "";
  return axios({ method, url: BASE+path, headers: authHeaders(method, path, body), data: data||undefined, timeout: 10000 });
}

async function getBalance() {
  const r = await client("GET", "/portfolio/balance");
  return r.data.balance / 100;
}
async function getMarkets({ limit=50, cursor, status="open" } = {}) {
  const p = new URLSearchParams({ limit, status });
  if (cursor) p.append("cursor", cursor);
  const r = await client("GET", "/markets?"+p);
  return r.data;
}
async function getMarket(ticker) {
  const r = await client("GET", "/markets/"+ticker);
  return r.data.market;
}
async function getOrderbook(ticker) {
  const r = await client("GET", "/markets/"+ticker+"/orderbook");
  return r.data;
}
async function getPositions() {
  const r = await client("GET", "/portfolio/positions");
  return r.data.market_positions || [];
}
async function placeOrder({ ticker, side, count, price, type="limit" }) {
  const body = {
    ticker, action: side, type, count,
    buy_max_cost: type==="market" ? count*100 : undefined,
    yes_price: side==="buy" ? price : undefined,
    no_price:  side==="sell" ? price : undefined,
    client_order_id: "predix_"+Date.now(),
  };
  const r = await client("POST", "/portfolio/orders", body);
  return r.data.order;
}
async function cancelOrder(id) {
  const r = await client("DELETE", "/portfolio/orders/"+id);
  return r.data;
}
async function getPortfolioSummary() {
  const r = await client("GET", "/portfolio/summary");
  return r.data;
}

module.exports = { getBalance, getMarkets, getMarket, getOrderbook, getPositions, placeOrder, cancelOrder, getPortfolioSummary };

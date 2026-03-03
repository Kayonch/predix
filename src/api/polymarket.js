const axios = require("axios");
const cfg   = require("../config");
const BASE  = cfg.polymarket.url;

async function getMarkets({ limit=50, active=true, closed=false } = {}) {
  try {
    const r = await axios.get(BASE+"/markets", {
      params: { limit, active, closed },
      timeout: 10000,
    });
    return (r.data.data || r.data || []).map(m => ({
      id:          m.condition_id || m.id,
      title:       m.question || m.title,
      yesPrice:    m.tokens ? m.tokens.find(t=>t.outcome==="Yes")?.price || 0.5 : m.outcomePrices?.[0] || 0.5,
      noPrice:     m.tokens ? m.tokens.find(t=>t.outcome==="No")?.price  || 0.5 : m.outcomePrices?.[1] || 0.5,
      volume:      m.volume || 0,
      endDate:     m.end_date_iso || m.endDate,
      category:    m.category || "general",
    }));
  } catch (e) {
    console.error("[Polymarket]", e.message);
    return [];
  }
}

async function getMarket(conditionId) {
  try {
    const r = await axios.get(BASE+"/markets/"+conditionId, { timeout: 8000 });
    return r.data;
  } catch (e) {
    console.error("[Polymarket:getMarket]", e.message);
    return null;
  }
}

async function searchMarkets(query) {
  try {
    const r = await axios.get(BASE+"/markets", {
      params: { limit: 20, active: true, _q: query },
      timeout: 8000,
    });
    return r.data.data || r.data || [];
  } catch (e) {
    console.error("[Polymarket:search]", e.message);
    return [];
  }
}

module.exports = { getMarkets, getMarket, searchMarkets };

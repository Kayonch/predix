const router = require('express').Router();
const { getMarkets:K, getMarket } = require('../utils/kalshi');
const { getMarkets:P }  = require('../utils/polymarket');
const { getOdds }       = require('../utils/odds');
const { getPrices, getFearGreed } = require('../utils/crypto');
const { getManifoldMarkets } = require('../api/external');

router.get('/', async (req, res) => {
  const { platform, limit=40 } = req.query;
  const results = [];
  try {
    const [kd,pd,md,cd,fg] = await Promise.allSettled([
      K({ limit:parseInt(limit) }), P({ limit:parseInt(limit) }),
      getManifoldMarkets({ limit:20 }), getPrices(), getFearGreed(),
    ]);
    if (!platform || platform==='kalshi') {
      (kd.status==='fulfilled' ? kd.value.markets||[] : []).forEach(m => results.push({
        id:m.ticker, ticker:m.ticker, title:m.title, platform:'kalshi',
        probability:m.last_price?m.last_price/100:0.5,
        volume:m.volume||0, closeTime:m.close_time,
        category:m.series_ticker||'general', status:m.status||'open',
        yesPrice:(m.yes_ask||50)/100, noPrice:(m.no_ask||50)/100,
      }));
    }
    if (!platform || platform==='polymarket') {
      (pd.status==='fulfilled' ? pd.value : []).forEach(m => results.push({
        id:m.condition_id||m.id, title:m.question||m.title, platform:'polymarket',
        probability:parseFloat(m.outcomePrices?.[0]||m.tokens?.find(t=>t.outcome==='Yes')?.price||0.5),
        volume:m.volume||0, closeTime:m.end_date_iso||m.endDate, category:m.category||'general',
      }));
    }
    if (!platform || platform==='manifold') {
      (md.status==='fulfilled' ? md.value : []).forEach(m => results.push({
        id:m.id, title:m.title, platform:'manifold',
        probability:m.probability, volume:m.volume,
        closeTime:m.closeTime, url:m.url, category:'general',
      }));
    }
    res.json({ markets:results, total:results.length,
      fearGreed:fg.status==='fulfilled'?fg.value:null,
      crypto:cd.status==='fulfilled'?cd.value:{}, ts:Date.now() });
  } catch(e) { res.status(500).json({ error:e.message }); }
});

router.get('/:ticker', async (req,res) => {
  try { const m = await getMarket(req.params.ticker); res.json(m||{error:'Not found'}); }
  catch(e) { res.status(500).json({ error:e.message }); }
});

module.exports = router;

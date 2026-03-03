const router = require('express').Router();
const { analyseAndBet, buildContext } = require('../agents/autobet');
const { runDebate } = require('../agents/claude');
const { getNews }   = require('../api/external');

// POST /api/analysis — run 4-agent debate on a market
router.post('/', async (req, res) => {
  const { market, autobet=false } = req.body;
  if (!market?.title) return res.status(400).json({ error:'market.title required' });
  try {
    const [ctx, news] = await Promise.allSettled([
      buildContext(market),
      getNews(market.title.slice(0,60)),
    ]);
    const context = ctx.status==='fulfilled' ? ctx.value : {};
    context.news  = news.status==='fulfilled' ? news.value.slice(0,5) : [];
    const debate  = await analyseAndBet(market, autobet);
    if (global.broadcast) global.broadcast('analysis_complete', {
      market: market.title,
      verdict: debate.arbitrator.verdict,
      confidence: debate.arbitrator.confidence,
      edge: debate.arbitrator.edge_percent,
    });
    res.json(debate);
  } catch(e) { res.status(500).json({ error:e.message }); }
});

// POST /api/analysis/quick — debate only, no bet
router.post('/quick', async (req, res) => {
  const { market } = req.body;
  if (!market?.title) return res.status(400).json({ error:'market.title required' });
  try {
    const ctx = await buildContext(market).catch(()=>({}));
    const debate = await runDebate(market, ctx);
    res.json(debate);
  } catch(e) { res.status(500).json({ error:e.message }); }
});

module.exports = router;

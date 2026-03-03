const router = require('express').Router();
const { read, write } = require('../utils/store');
const { kelly, edge } = require('../utils/kelly');

router.get('/', async (req,res) => {
  try {
    const b    = read('bankroll.json');
    const bets = read('bets.json');
    const won  = bets.filter(x=>x.status==='won').length;
    const lost = bets.filter(x=>x.status==='lost').length;
    const start= parseFloat(process.env.STARTING_BANKROLL||1000);
    res.json({ balance:b.balance||start, start,
      pnl: parseFloat(((b.balance||start)-start).toFixed(2)),
      roi: parseFloat((((b.balance||start)/start-1)*100).toFixed(2)),
      wins:won, losses:lost, winRate:won+lost>0?Math.round(won/(won+lost)*100):0,
      history:(b.history||[]).slice(-200),
      limits:{ maxBet:parseFloat(process.env.MAX_BET_USD||10), dailyLimit:parseFloat(process.env.DAILY_LIMIT_USD||50), minConf:parseInt(process.env.MIN_CONFIDENCE||70), kelly:parseFloat(process.env.KELLY_FRACTION||0.25) } });
  } catch(e){ res.status(500).json({error:e.message}); }
});

router.post('/deposit', async (req,res) => {
  try {
    const { amount } = req.body;
    if(!amount||amount<=0) return res.status(400).json({error:'Invalid amount'});
    const b = read('bankroll.json');
    b.balance = parseFloat(((b.balance||0)+amount).toFixed(2));
    b.history.push({ts:Date.now(), balance:b.balance, event:'Deposit +$'+amount});
    write('bankroll.json', b);
    res.json({ok:true, balance:b.balance});
  } catch(e){ res.status(500).json({error:e.message}); }
});

router.post('/kelly', (req,res) => {
  try {
    const { prob, odds, bankroll:bal } = req.body;
    if(!prob||!odds) return res.status(400).json({error:'prob and odds required'});
    const b = read('bankroll.json');
    const stake = kelly({ prob:parseFloat(prob), odds:parseFloat(odds), bankroll:bal||b.balance||1000, fraction:parseFloat(process.env.KELLY_FRACTION||0.25), maxBet:parseFloat(process.env.MAX_BET_USD||10) });
    res.json({ stake, edge:edge(parseFloat(prob),parseFloat(odds)), prob, odds });
  } catch(e){ res.status(500).json({error:e.message}); }
});

router.post('/reset', async (req,res) => {
  try {
    const start = parseFloat(process.env.STARTING_BANKROLL||1000);
    write('bankroll.json', { balance:start, history:[{ts:Date.now(),balance:start,event:'Reset'}] });
    res.json({ok:true, balance:start});
  } catch(e){ res.status(500).json({error:e.message}); }
});

module.exports = router;
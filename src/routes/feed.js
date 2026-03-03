const router = require('express').Router();
const { read } = require('../utils/store');
const { getPrices, getFearGreed } = require('../utils/crypto');
const { getNews } = require('../api/external');
router.get('/', async (req,res) => {
  try {
    const [p,fg,n] = await Promise.allSettled([getPrices(),getFearGreed(),getNews('prediction markets crypto')]);
    const bets = read('bets.json');
    res.json({
      prices:   p.status==='fulfilled'  ? p.value  : {},
      fearGreed:fg.status==='fulfilled' ? fg.value : {value:50,label:'Neutral'},
      news:     n.status==='fulfilled'  ? n.value  : [],
      recentBets:(Array.isArray(bets)?bets:[]).filter(b=>b.ts&&Date.now()-b.ts<86400000).slice(0,20),
      ts:Date.now(),
    });
  } catch(e){res.status(500).json({error:e.message});}
});
module.exports=router;

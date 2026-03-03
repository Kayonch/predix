const router = require('express').Router();
const { scanArbitrage, findMomentumArb } = require('../agents/arbitrage');
const { getMarkets } = require('../utils/kalshi');
const { getPrices }  = require('../utils/crypto');
let cache=null, cacheTime=0;
router.get('/', async (req,res) => {
  try {
    if(cache && Date.now()-cacheTime < 600000) return res.json(cache);
    const [scan,prices,km] = await Promise.allSettled([scanArbitrage(), getPrices(), getMarkets({limit:100})]);
    const r = scan.status==='fulfilled' ? scan.value : {yesno:[],cross:[],momentum:[],total:0};
    if(prices.status==='fulfilled' && km.status==='fulfilled'){
      r.momentum = await findMomentumArb(km.value.markets||[], prices.value).catch(()=>[]);
      r.total    = r.yesno.length+r.cross.length+r.momentum.length;
    }
    r.ts=Date.now(); cache=r; cacheTime=Date.now();
    res.json(r);
  } catch(e){res.status(500).json({error:e.message});}
});
router.post('/scan', async (req,res) => {
  try {
    cache=null;
    const r = await scanArbitrage();
    cache=r; cacheTime=Date.now();
    if(global.broadcast) global.broadcast('arb_refresh',{count:r.total});
    res.json(r);
  } catch(e){res.status(500).json({error:e.message});}
});
module.exports=router;

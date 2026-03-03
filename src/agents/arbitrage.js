const { getMarkets: getKalshi } = require('../utils/kalshi');
const { getMarkets: getPoly }   = require('../utils/polymarket');

async function findYesNoArb(markets) {
  const opps = [];
  for (const m of markets) {
    const yes = m.last_price || (m.probability * 100) || 50;
    const no  = 100 - yes;
    const combined = yes + no;
    if (combined < 98) {
      opps.push({ type:'yes_no', market:m.title, ticker:m.ticker, platform:'kalshi',
        yes_price:yes, no_price:no, combined, edge_pct:parseFloat((100-combined).toFixed(2)) });
    }
  }
  return opps;
}

async function findCrossPlatformArb(km, pm) {
  const opps=[], kw=['bitcoin','btc','ethereum','fed','rate'];
  for (const k of km) {
    const title=(k.title||'').toLowerCase(), kp=k.last_price?k.last_price/100:null;
    if(!kp) continue;
    for (const w of kw) {
      if(!title.includes(w)) continue;
      const poly=pm.find(p=>p.question?.toLowerCase().includes(w));
      if(poly) {
        const pp=parseFloat(poly.outcomePrices?.[0]||0.5), spread=Math.abs(pp-kp);
        if(spread>0.03) opps.push({ type:'cross_platform', market:k.title,
          kalshi_price:kp, poly_price:pp, spread_pct:parseFloat((spread*100).toFixed(2)),
          buy_on:kp<pp?'kalshi':'polymarket', sell_on:kp<pp?'polymarket':'kalshi',
          edge_pct:parseFloat(((spread-0.02)*100).toFixed(2)) });
      }
    }
  }
  return opps;
}

async function findMomentumArb(markets, prices) {
  const opps=[]; if(!prices?.bitcoin?.usd) return opps;
  const btcC=prices?.bitcoin?.usd_24h_change||0, ethC=prices?.ethereum?.usd_24h_change||0;
  for (const m of markets) {
    const t=(m.title||'').toLowerCase(), p=m.last_price?m.last_price/100:0.5;
    if((t.includes('btc')||t.includes('bitcoin'))&&btcC>8&&p<0.70)
      opps.push({type:'momentum_lag',market:m.title,ticker:m.ticker,platform:'kalshi',
        market_prob:p,implied_prob:0.82,signal:`BTC +${btcC.toFixed(1)}% but market ${(p*100).toFixed(0)}%`,
        edge_pct:parseFloat(((0.82-p)*100).toFixed(2)),action:'bet_yes'});
    if((t.includes('eth')||t.includes('ethereum'))&&ethC<-8&&p>0.40)
      opps.push({type:'momentum_lag',market:m.title,ticker:m.ticker,platform:'kalshi',
        market_prob:p,implied_prob:0.18,signal:`ETH ${ethC.toFixed(1)}% market still ${(p*100).toFixed(0)}%`,
        edge_pct:parseFloat(((p-0.18)*100).toFixed(2)),action:'bet_no'});
  }
  return opps;
}

async function scanArbitrage() {
  const r={yesno:[],cross:[],momentum:[],total:0,ts:Date.now()};
  try {
    const [kd,pd]=await Promise.allSettled([getKalshi({limit:100}),getPoly({limit:100})]);
    const km=kd.status==='fulfilled'?(kd.value.markets||[]):[];
    const pm=pd.status==='fulfilled'?pd.value:[];
    const [yn,xp]=await Promise.all([findYesNoArb(km),findCrossPlatformArb(km,pm)]);
    r.yesno=yn; r.cross=xp; r.total=yn.length+xp.length;
    if(global.broadcast) global.broadcast('arb_scan',{count:r.total});
  } catch(e){console.error('[Arb]',e.message);}
  return r;
}

module.exports={scanArbitrage,findYesNoArb,findCrossPlatformArb,findMomentumArb};

"use strict";
const { runDebate } = require("./claude");
const { kelly } = require("../utils/kelly");
const { getMarkets: getKalshi, placeOrder } = require("../utils/kalshi");
const { getPrices, getFearGreed, detectMomentum } = require("../utils/crypto");
const { getMarkets: getPolymarkets } = require("../utils/polymarket");
const { getManifoldMarkets, placeManifoldBet, getNews } = require("../api/external");
const { read, write } = require("../utils/store");
const sleep = ms => new Promise(r => setTimeout(r, ms));

function getBankroll() { return read("bankroll.json") || { balance: parseFloat(process.env.STARTING_BANKROLL||1000), history: [] }; }
function saveBankroll(b) { write("bankroll.json", b); }
function getSettings() {
  return {
    autoBetEnabled: process.env.AUTO_BET_ENABLED === "true",
    maxBet:         parseFloat(process.env.MAX_BET_USD    || 10),
    minConf:        parseInt(process.env.MIN_CONFIDENCE   || 75),
    dailyLimit:     parseFloat(process.env.DAILY_LIMIT_USD || 50),
    kellyFraction:  parseFloat(process.env.KELLY_FRACTION  || 0.25),
    minEdge:        parseFloat(process.env.MIN_EDGE_PCT    || 5),
  };
}
function todayKey() { return new Date().toISOString().slice(0, 10); }
function getDailySpent() { const b=getBankroll(); return b.dailyDate===todayKey()?(b.dailySpent||0):0; }
function addDailySpent(a) { const b=getBankroll(); if(b.dailyDate!==todayKey()){b.dailyDate=todayKey();b.dailySpent=0;} b.dailySpent=parseFloat(((b.dailySpent||0)+a).toFixed(2)); saveBankroll(b); }

// Strategy 10: Calibration
function getCalibratedConf(raw) {
  const mem=read("memory.json"); const list=Array.isArray(mem)?mem:(mem?.predictions||[]);
  const resolved=list.filter(p=>p.resolved); if(resolved.length<10) return raw;
  const band=Math.floor(raw/10)*10;
  const inBand=resolved.filter(p=>Math.floor((p.confidence||70)/10)*10===band);
  if(inBand.length<3) return raw;
  const actual=inBand.filter(p=>p.outcome==="correct").length/inBand.length;
  return Math.max(0,Math.min(100,raw+(actual-band/100)*100));
}

// Strategy 8: Macro regime
async function detectRegime(prices, fg) {
  const val=fg?.value||50, btc=prices?.BTC?.change24h||0, eth=prices?.ETH?.change24h||0;
  if(val<25&&btc<-5) return {regime:"extreme_fear",mult:0.5};
  if(val>75&&btc>5)  return {regime:"extreme_greed",mult:0.7};
  if(btc>3&&eth>3)   return {regime:"risk_on",mult:1.0};
  if(btc<-3&&eth<-3) return {regime:"risk_off",mult:0.6};
  return {regime:"neutral",mult:0.85};
}

// Strategy 9: RSI
function calcRSI(c,p=14){
  if(c.length<p+1)return null;let g=0,l=0;
  for(let i=c.length-p;i<c.length;i++){const d=c[i]-c[i-1];if(d>=0)g+=d;else l-=d;}
  const ag=g/p,al=l/p; if(al===0)return 100;
  return parseFloat((100-100/(1+ag/al)).toFixed(2));
}
async function getTechSignal(market) {
  try {
    const t=(market.title||"").toLowerCase();
    let sym=null;
    if(t.includes("btc")||t.includes("bitcoin")) sym="BTCUSDT";
    if(t.includes("eth")||t.includes("ethereum")) sym="ETHUSDT";
    if(t.includes("sol")||t.includes("solana")) sym="SOLUSDT";
    if(!sym) return null;
    const {getBinanceKlines}=require("../utils/crypto");
    const klines=await getBinanceKlines(sym,"1h",20);
    const closes=klines.map(k=>k.close); const rsi=calcRSI(closes);
    if(rsi===null) return null;
    const last=closes[closes.length-1],prev=closes[closes.length-2];
    return {symbol:sym,rsi,momentum:parseFloat(((last-prev)/prev*100).toFixed(3)),bias:rsi>60?"bullish":rsi<40?"bearish":"neutral"};
  } catch { return null; }
}

// Strategy 6: Bayesian news
async function getNewsUpdate(market) {
  try {
    const news=await getNews(market.title?.slice(0,50)||"prediction markets",5);
    const recent=news.filter(n=>Date.now()-n.ts<7200000);
    if(!recent.length) return null;
    const bull=["win","beat","surge","rise","approve","pass","confirm","above","exceeds"];
    const bear=["lose","fail","drop","crash","reject","below","miss","decline"];
    let b=0,br=0;
    for(const n of recent){const tx=n.title.toLowerCase();bull.forEach(k=>{if(tx.includes(k))b++;});bear.forEach(k=>{if(tx.includes(k))br++;});}
    if(!b&&!br) return null;
    const adj=(b/(b+br)-0.5)*20;
    return {articles:recent.length,bullSignals:b,bearSignals:br,adjustment:parseFloat(adj.toFixed(1)),headlines:recent.slice(0,3).map(n=>n.title)};
  } catch { return null; }
}

// Strategy 5: Ensemble
function ensemble(debateProb, newsAdj, tech, mktOdds) {
  let w={d:0.6,n:0.2,t:0.2};
  const pn=newsAdj?Math.max(0.05,Math.min(0.95,debateProb+newsAdj.adjustment/100)):debateProb;
  const tb=tech?(tech.bias==="bullish"?0.65:tech.bias==="bearish"?0.35:0.5):0.5;
  const pt=tech?(debateProb*0.6+tb*0.4):debateProb;
  const e=parseFloat((debateProb*w.d+pn*w.n+pt*w.t).toFixed(4));
  const consensus=Math.abs(debateProb-pn)<0.15&&Math.abs(debateProb-pt)<0.15;
  return {ensemble:e,consensus,edge:parseFloat(((e-(mktOdds||0.5))*100).toFixed(2))};
}

// Strategy 2: Momentum lag
function checkMomentumLag(market, ctx) {
  if(!ctx.momentum) return null;
  const m=ctx.momentum,t=(market.title||"").toLowerCase(),p=market.probability||0.5;
  if(!t.includes("btc")&&!t.includes("bitcoin")&&!t.includes("eth")&&!t.includes("sol")) return null;
  const pct=parseFloat(m.changePct),isUp=m.direction==="UP";
  if(Math.abs(pct)>=1.5){
    const ip=isUp?Math.min(0.9,p+0.2):Math.max(0.1,p-0.2);
    const edge=Math.abs(ip-p)*100;
    if(edge>=5) return {type:"momentum_lag",direction:m.direction,changePct:pct,marketProb:p,impliedProb:parseFloat(ip.toFixed(3)),edge:parseFloat(edge.toFixed(2)),action:isUp?"bet_yes":"bet_no",signal:m.symbol+" "+m.direction+" "+Math.abs(pct).toFixed(2)+"% market at "+(p*100).toFixed(0)+"%"};
  }
  return null;
}

// Build context
async function buildContext(market) {
  const [pr,fg,mo,ne,te]=await Promise.allSettled([getPrices(),getFearGreed(),detectMomentum("BTCUSDT",1.5),getNews(market.title?.slice(0,50)||"markets",5),getTechSignal(market)]);
  return {
    marketOdds:market.probability||0.5,
    prices:pr.status==="fulfilled"?pr.value:{},
    fearGreed:fg.status==="fulfilled"?fg.value:{value:50,label:"Neutral"},
    btcPrice:pr.status==="fulfilled"?pr.value?.BTC?.price:null,
    btcChange:pr.status==="fulfilled"?pr.value?.BTC?.change24h:null,
    momentum:mo.status==="fulfilled"?mo.value:null,
    news:ne.status==="fulfilled"?ne.value.slice(0,5):[],
    tech:te.status==="fulfilled"?te.value:null,
    ts:Date.now(),
  };
}

// Main analyseAndBet
async function analyseAndBet(market, autoBet=false) {
  const settings=getSettings(), bankroll=getBankroll();
  const context=await buildContext(market);
  const regime=await detectRegime(context.prices,context.fearGreed);
  const newsUpd=await getNewsUpdate(market).catch(()=>null);
  const debate=await runDebate(market,{...context,newsUpd,regime});
  const arb=debate.arbitrator;
  const momentumLag=checkMomentumLag(market,context);
  const calibConf=getCalibratedConf(arb.confidence);
  const ens=ensemble(arb.final_probability,newsUpd,context.tech,market.probability);
  
  const bets=read("bets.json")||[];
  const losingStreak=bets.slice(0,5).every(b=>b.status==="lost")&&bets.length>=3;
  const stMult=losingStreak?0.5:1.0;
  const effEdge=ens.consensus?ens.edge:arb.edge_percent;
  const effProb=ens.consensus?ens.ensemble:arb.final_probability;

  let stake=0;
  if(arb.verdict!=="skip"&&effEdge>0){
    const odds=arb.verdict==="bet_yes"?1/Math.max(market.probability||0.5,0.01):1/Math.max(1-(market.probability||0.5),0.01);
    stake=kelly({prob:effProb,odds,bankroll:bankroll.balance,fraction:settings.kellyFraction*regime.mult*stMult,maxBet:settings.maxBet});
    if(momentumLag&&Math.abs(momentumLag.edge)>10) stake=Math.min(stake*1.3,settings.maxBet);
  }
  arb.kelly_stake=parseFloat((stake||0).toFixed(2));
  arb.calibrated_confidence=calibConf;
  arb.regime=regime;
  arb.momentumLag=momentumLag;
  arb.newsUpdate=newsUpd;
  arb.techSignal=context.tech;
  arb.losingStreak=losingStreak;
  arb.effectiveEdge=parseFloat(effEdge.toFixed(2));
  arb.ensemble=ens;

  const mem=read("memory.json")||[];
  const list=Array.isArray(mem)?mem:(mem.predictions||[]);
  list.unshift({id:Date.now().toString(),market:market.title||market.question,ticker:market.ticker,platform:market.platform||"kalshi",confidence:calibConf,edge:effEdge,verdict:arb.verdict,stake:arb.kelly_stake,resolved:false,outcome:null,ts:Date.now()});
  write("memory.json",list.slice(0,500));

  if(autoBet&&settings.autoBetEnabled&&arb.verdict!=="skip"&&calibConf>=settings.minConf&&effEdge>=settings.minEdge&&ens.consensus&&arb.kelly_stake>0&&getDailySpent()+arb.kelly_stake<=settings.dailyLimit){
    if(market.platform==="kalshi") await executeBet(market,arb);
    else if(market.platform==="manifold"&&market.id) await executeManifoldBet(market,arb);
  }

  if(global.broadcast) global.broadcast("analysis",{market:market.title,verdict:arb.verdict,confidence:calibConf,edge:effEdge,kelly:arb.kelly_stake,ensemble:ens.consensus,momentum:!!momentumLag,regime:regime.regime,ts:Date.now()});
  return {...debate,regime,momentumLag,newsUpd,ens};
}

async function executeBet(market,arb){
  try{
    const side=arb.verdict==="bet_yes"?"yes":"no";
    const price=side==="yes"?Math.round((market.probability||0.5)*100):Math.round((1-(market.probability||0.5))*100);
    const count=Math.max(1,Math.round(arb.kelly_stake/(price/100)));
    const order=await placeOrder({ticker:market.ticker,side,count,price});
    const bet={id:order?.order?.order_id||Date.now().toString(),market:market.title,ticker:market.ticker,platform:"kalshi",side,stake:arb.kelly_stake,price,count,odds:parseFloat((1/(price/100)).toFixed(3)),confidence:arb.calibrated_confidence,edge:arb.effectiveEdge,verdict:arb.verdict,status:"pending",ts:Date.now()};
    const b=read("bets.json")||[];b.unshift(bet);write("bets.json",b.slice(0,500));
    const bk=getBankroll();bk.balance=parseFloat((bk.balance-arb.kelly_stake).toFixed(2));bk.history.push({ts:Date.now(),balance:bk.balance,event:"Bet: "+market.title,pnl:-arb.kelly_stake});saveBankroll(bk);
    addDailySpent(arb.kelly_stake);
    if(global.broadcast) global.broadcast("bet_placed",bet);
    return bet;
  } catch(e){console.error("[AutoBet:kalshi]",e.message);return null;}
}

async function executeManifoldBet(market,arb){
  try{
    const outcome=arb.verdict==="bet_yes"?"YES":"NO";
    const amount=Math.round(arb.kelly_stake*100);
    const result=await placeManifoldBet({contractId:market.id,outcome,amount});
    const bet={id:result?.betId||Date.now().toString(),market:market.title,platform:"manifold",side:outcome.toLowerCase(),stake:arb.kelly_stake,confidence:arb.calibrated_confidence,edge:arb.effectiveEdge,verdict:arb.verdict,status:"pending",ts:Date.now()};
    const b=read("bets.json")||[];b.unshift(bet);write("bets.json",b.slice(0,500));
    if(global.broadcast) global.broadcast("bet_placed",bet);
    return bet;
  } catch(e){console.error("[AutoBet:manifold]",e.message);return null;}
}

async function autoScan(){
  console.log("[AutoScan] Starting...");
  const settings=getSettings(),results=[];
  const [kd,pd,md]=await Promise.allSettled([getKalshi({limit:30}),getPolymarkets({limit:30}),getManifoldMarkets({limit:20})]);
  const all=[
    ...(kd.status==="fulfilled"?kd.value.markets||[]:[]).slice(0,8).map(m=>({title:m.title,ticker:m.ticker,probability:m.last_price?m.last_price/100:0.5,platform:"kalshi",volume:m.volume||0})),
    ...(pd.status==="fulfilled"?pd.value||[]:[]).slice(0,5).map(m=>({title:m.question||m.title,id:m.condition_id||m.id,probability:parseFloat(m.outcomePrices?.[0]||0.5),platform:"polymarket",volume:m.volume||0})),
    ...(md.status==="fulfilled"?md.value||[]:[]).slice(0,5).map(m=>({title:m.title,id:m.id,probability:m.probability||0.5,platform:"manifold",volume:m.volume||0})),
  ];
  for(const market of all){
    try{
      const debate=await analyseAndBet(market,settings.autoBetEnabled);
      results.push({market:market.title,platform:market.platform,verdict:debate?.arbitrator?.verdict||"skip"});
      await sleep(2500);
    }catch(e){console.error("[AutoScan]",e.message);}
  }
  if(global.broadcast) global.broadcast("scan_complete",{count:results.length,bets:results.filter(r=>r.verdict!=="skip").length,ts:Date.now()});
  console.log("[AutoScan] Done",results.length,"markets");
  return results;
}

module.exports={analyseAndBet,executeBet,executeManifoldBet,autoScan,buildContext,checkMomentumLag,ensemble,getCalibratedConf,detectRegime};

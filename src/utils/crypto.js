const axios = require("axios");

async function getPrices() {
  const res = await axios.get("https://api.coingecko.com/api/v3/simple/price", {
    params:{ids:"bitcoin,ethereum,solana,chainlink",vs_currencies:"usd",include_24hr_change:true},
    timeout:8000,
  });
  const d=res.data;
  return {
    BTC:{price:d.bitcoin?.usd,change24h:d.bitcoin?.usd_24h_change},
    ETH:{price:d.ethereum?.usd,change24h:d.ethereum?.usd_24h_change},
    SOL:{price:d.solana?.usd,change24h:d.solana?.usd_24h_change},
    LINK:{price:d.chainlink?.usd,change24h:d.chainlink?.usd_24h_change},
  };
}

async function getFearGreed() {
  const res=await axios.get("https://api.alternative.me/fng/?limit=1",{timeout:6000});
  const d=res.data?.data?.[0];
  return {value:parseInt(d?.value||50),label:d?.value_classification||"Neutral"};
}

async function getBinanceKlines(symbol="BTCUSDT",interval="1m",limit=10) {
  const res=await axios.get("https://api.binance.com/api/v3/klines",{
    params:{symbol,interval,limit},timeout:6000,
  });
  return res.data.map(k=>({ts:k[0],open:parseFloat(k[1]),high:parseFloat(k[2]),low:parseFloat(k[3]),close:parseFloat(k[4]),vol:parseFloat(k[5])}));
}

async function detectMomentum(symbol="BTCUSDT",thresholdPct=1.5) {
  try {
    const klines=await getBinanceKlines(symbol,"1m",5);
    if(!klines.length) return null;
    const oldest=klines[0].open,newest=klines[klines.length-1].close;
    const pct=((newest-oldest)/oldest)*100;
    if(Math.abs(pct)>=thresholdPct) return {symbol,direction:pct>0?"UP":"DOWN",changePct:pct.toFixed(3),price:newest,minutes:klines.length};
    return null;
  } catch { return null; }
}

module.exports={getPrices,getFearGreed,getBinanceKlines,detectMomentum};

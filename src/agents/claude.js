const axios = require('axios');
const ANTHROPIC_URL = 'https://api.anthropic.com/v1/messages';
const MODEL = 'claude-opus-4-6';

async function callClaude(system, user, maxTokens=600) {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw new Error('ANTHROPIC_API_KEY not set');
  const { data } = await axios.post(ANTHROPIC_URL, {
    model: MODEL, max_tokens: maxTokens,
    system, messages: [{ role: 'user', content: user }],
  }, {
    headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    timeout: 30000,
  });
  return data.content?.[0]?.text || '';
}

function parseJSON(text, fallback) {
  try { const m = text.match(/\{[\s\S]*\}/); if (m) return JSON.parse(m[0]); } catch {}
  return fallback;
}

async function bullAgent(market, ctx) {
  const sys = `You are the Bull Agent. Find the strongest YES case for this prediction market.
Respond ONLY in JSON: {"probability":0.XX,"confidence":0-100,"arguments":["..."],"key_factors":["..."]}`;
  const msg = `Market: "${market.title}"\nOdds: ${market.probability||'?'}\nContext: ${JSON.stringify(ctx)}\nBull case JSON only.`;
  const raw = await callClaude(sys, msg, 400);
  return parseJSON(raw, {probability:0.6,confidence:60,arguments:['Bullish fundamentals'],key_factors:[]});
}

async function bearAgent(market, ctx) {
  const sys = `You are the Bear Agent. Find the strongest NO case for this prediction market.
Respond ONLY in JSON: {"probability":0.XX,"confidence":0-100,"arguments":["..."],"key_factors":["..."]}`;
  const msg = `Market: "${market.title}"\nOdds: ${market.probability||'?'}\nContext: ${JSON.stringify(ctx)}\nBear case JSON only.`;
  const raw = await callClaude(sys, msg, 400);
  return parseJSON(raw, {probability:0.4,confidence:60,arguments:['Bearish concerns'],key_factors:[]});
}

async function contrarianAgent(market, bull, bear, ctx) {
  const sys = `You are the Contrarian Agent. Find overlooked risks and non-consensus angles.
Respond ONLY in JSON: {"probability":0.XX,"confidence":0-100,"insight":"...","hidden_risk":"...","recommendation":"bet|skip|monitor"}`;
  const msg = `Market: "${market.title}"\nBull: ${(bull.probability*100).toFixed(0)}%\nBear: ${(bear.probability*100).toFixed(0)}%\nBull args: ${bull.arguments?.join('; ')}\nBear args: ${bear.arguments?.join('; ')}\nWhat is everyone missing? JSON only.`;
  const raw = await callClaude(sys, msg, 350);
  return parseJSON(raw, {probability:0.5,confidence:50,insight:'No contrarian edge found',hidden_risk:'None',recommendation:'skip'});
}

async function arbitratorAgent(market, bull, bear, contrarian, marketOdds) {
  const sys = `You are the Arbitrator. Synthesize all agent analyses into a final betting verdict.
Edge = your probability minus market probability. Only recommend betting if edge > 5%.
Respond ONLY in JSON: {"final_probability":0.XX,"market_probability":0.XX,"edge_percent":X.X,"confidence":0-100,"verdict":"bet_yes|bet_no|skip","reasoning":"...","risk_level":"low|medium|high"}`;
  const msg = `Market: "${market.title}"\nMarket price: ${marketOdds||market.probability||0.5}\nBull: ${(bull.probability*100).toFixed(0)}% (conf ${bull.confidence})\nBear: ${(bear.probability*100).toFixed(0)}% (conf ${bear.confidence})\nContrarian: ${(contrarian.probability*100).toFixed(0)}% — ${contrarian.insight}\nRecommend: ${contrarian.recommendation}\nFinal verdict JSON only.`;
  const raw = await callClaude(sys, msg, 500);
  return parseJSON(raw, {final_probability:0.5,market_probability:0.5,edge_percent:0,confidence:50,verdict:'skip',reasoning:'Insufficient data',risk_level:'medium'});
}

async function runDebate(market, context={}) {
  const [bull, bear] = await Promise.all([bullAgent(market, context), bearAgent(market, context)]);
  const contrarian = await contrarianAgent(market, bull, bear, context);
  const arbitrator = await arbitratorAgent(market, bull, bear, contrarian, context.marketOdds);
  return { bull, bear, contrarian, arbitrator, market, context, ts: Date.now() };
}

module.exports = { runDebate, callClaude };

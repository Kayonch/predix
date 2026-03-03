const router  = require("express").Router();
const fs      = require("fs");
const path    = require("path");
const { read, write } = require("../utils/store");
const ENV_PATH = path.join(__dirname, "../../../.env");

function readEnv() {
  const env = {};
  try {
    fs.readFileSync(ENV_PATH, "utf8").split("\n").forEach(line => {
      const idx = line.indexOf("=");
      if (idx > 0 && !line.startsWith("#")) env[line.slice(0,idx).trim()] = line.slice(idx+1).trim();
    });
  } catch {}
  return env;
}

function patchEnv(updates) {
  let content = "";
  try { content = fs.readFileSync(ENV_PATH, "utf8"); } catch {}
  for (const [k, v] of Object.entries(updates)) {
    const re = new RegExp("^" + k + "=.*$", "m");
    content = re.test(content) ? content.replace(re, k + "=" + v) : content + "\n" + k + "=" + v;
  }
  try { fs.writeFileSync(ENV_PATH, content); } catch(e) { console.error("[Settings] writeEnv:", e.message); }
}

router.get("/", (req, res) => {
  try {
    const env = readEnv();
    const cfg = read("settings.json");
    res.json({
      keySet: {
        anthropic:    !!env.ANTHROPIC_API_KEY,
        kalshi:       !!env.KALSHI_API_KEY,
        kalshiSecret: !!env.KALSHI_API_SECRET,
        oddsApi:      !!env.ODDS_API_KEY,
        manifold:     !!env.MANIFOLD_API_KEY,
        coingecko:    !!env.COINGECKO_API_KEY,
      },
      autobet: {
        enabled:       env.AUTO_BET_ENABLED === "true",
        maxBet:        parseFloat(env.MAX_BET_USD      || 10),
        minConf:       parseInt(env.MIN_CONFIDENCE     || 70),
        dailyLimit:    parseFloat(env.DAILY_LIMIT_USD  || 50),
        startBalance:  parseFloat(env.STARTING_BANKROLL|| 1000),
        kellyFraction: parseFloat(env.KELLY_FRACTION   || 0.25),
      },
      markets: cfg.markets || { sports:true, crypto:true, polymarket:true, manifold:true, kalshi:true },
    });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.post("/keys", (req, res) => {
  try {
    const map = {
      anthropic:"ANTHROPIC_API_KEY", kalshi:"KALSHI_API_KEY",
      kalshiSecret:"KALSHI_API_SECRET", oddsApi:"ODDS_API_KEY",
      manifold:"MANIFOLD_API_KEY", coingecko:"COINGECKO_API_KEY"
    };
    const updates = {};
    for (const [field, envKey] of Object.entries(map)) {
      if (req.body[field]) { updates[envKey] = req.body[field]; process.env[envKey] = req.body[field]; }
    }
    patchEnv(updates);
    res.json({ ok: true, updated: Object.keys(updates) });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.post("/autobet", (req, res) => {
  try {
    const map = { enabled:"AUTO_BET_ENABLED", maxBet:"MAX_BET_USD", minConf:"MIN_CONFIDENCE", dailyLimit:"DAILY_LIMIT_USD", kellyFraction:"KELLY_FRACTION" };
    const updates = {};
    for (const [f, k] of Object.entries(map)) {
      if (req.body[f] !== undefined) { updates[k] = String(req.body[f]); process.env[k] = String(req.body[f]); }
    }
    patchEnv(updates);
    if (global.broadcast) global.broadcast("settings_updated", req.body);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.post("/markets", (req, res) => {
  try {
    const cfg = read("settings.json");
    cfg.markets = Object.assign({}, cfg.markets || {}, req.body);
    write("settings.json", cfg);
    res.json({ ok: true, markets: cfg.markets });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

module.exports = router;

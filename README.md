# Predix — AI Prediction Market Bot

A full-stack AI-powered prediction market trading bot with a live trading terminal.

## 10 Strategies Built In

1. **4-Agent AI Debate** — Bull / Bear / Contrarian / Arbitrator agents using Claude
2. **Momentum Arbitrage** — Detects Binance price moves before markets catch up
3. **YES+NO Arbitrage** — Buys both sides when combined price < $1.00
4. **Cross-Platform Arbitrage** — Kalshi vs Polymarket price gaps
5. **Ensemble Probability** — 3 independent models must agree before betting
6. **Breaking News Bayesian Update** — Google News RSS, 2-hour edge window
7. **Kelly Criterion Staking** — Quarter-Kelly with losing-streak guard
8. **Macro Regime Detection** — Scales stakes based on Fear & Greed + BTC trend
9. **RSI Technical Confirmation** — Secondary signal via Binance 1h klines
10. **Continuous Calibration** — Win-rate per confidence band, auto-adjusts

## Setup

1. Copy `.env.example` to `.env` and fill in your API keys
2. `npm install`
3. `npm start` → open http://localhost:3000

## Required API Keys

| Key | Where to get | Cost |
|-----|-------------|------|
| `ANTHROPIC_API_KEY` | console.anthropic.com | ~$0.003/analysis |
| `KALSHI_API_KEY` + `KALSHI_API_SECRET` | kalshi.com → Settings → API | Free |

## Recommended Keys

| Key | Where | Cost |
|-----|-------|------|
| `ODDS_API_KEY` | the-odds-api.com | Free 500 req/month |
| `MANIFOLD_API_KEY` | manifold.markets/profile | Free |

## Deploy to Render (Free)

1. Push to GitHub
2. render.com → New Web Service → Connect repo
3. Add all env vars from `.env`
4. Deploy — auto-scales, free tier keeps alive with UptimeRobot

## Safety

- `AUTO_BET_ENABLED=false` by default — test manually first
- `DAILY_LIMIT_USD=50` — hard daily cap
- `MIN_CONFIDENCE=75` + `MIN_EDGE_PCT=5` — both must pass
- All 3 ensemble models must agree before auto-bet fires

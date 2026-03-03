require('dotenv').config();
const express   = require('express');
const cors      = require('cors');
const http      = require('http');
const WebSocket = require('ws');
const path      = require('path');
const cron      = require('node-cron');

const app    = express();
const server = http.createServer(app);
const wss    = new WebSocket.Server({ server });

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ── WebSocket broadcast ───────────────────────────────────────────────────────
global.broadcast = (type, data) => {
  const msg = JSON.stringify({ type, data, ts: Date.now() });
  wss.clients.forEach(c => { if (c.readyState === WebSocket.OPEN) c.send(msg); });
};

wss.on('connection', ws => {
  console.log('[WS] Client connected');
  ws.send(JSON.stringify({ type: 'connected', data: { msg: 'Predix live', ts: Date.now() } }));
  ws.on('error', e => console.error('[WS] Error:', e.message));
});

// ── Routes ────────────────────────────────────────────────────────────────────
app.use('/api/settings',  require('./src/routes/settings'));
app.use('/api/markets',   require('./src/routes/markets'));
app.use('/api/analysis',  require('./src/routes/analysis'));
app.use('/api/bets',      require('./src/routes/bets'));
app.use('/api/bankroll',  require('./src/routes/bankroll'));
app.use('/api/memory',    require('./src/routes/memory'));
app.use('/api/arbitrage', require('./src/routes/arbitrage'));
app.use('/api/feed',      require('./src/routes/feed'));

// ── Health check (keeps Render free tier alive) ───────────────────────────────
app.get('/health', (req, res) => res.json({ status: 'ok', ts: Date.now() }));

// ── Crons ─────────────────────────────────────────────────────────────────────
// Auto-scan markets every 4 hours
cron.schedule('0 */4 * * *', async () => {
  try { const { autoScan } = require('./src/agents/autobet'); await autoScan(); }
  catch (e) { console.error('[Cron:scan]', e.message); }
});

// Arbitrage scan every 30 min
cron.schedule('*/30 * * * *', async () => {
  try { const { scanArbitrage } = require('./src/agents/arbitrage'); await scanArbitrage(); }
  catch (e) { console.error('[Cron:arb]', e.message); }
});

// Broadcast live prices every 60 seconds
cron.schedule('* * * * *', async () => {
  try {
    const { getPrices, getFearGreed } = require('./src/utils/crypto');
    const [prices, fg] = await Promise.allSettled([getPrices(), getFearGreed()]);
    global.broadcast('prices', {
      crypto: prices.status === 'fulfilled' ? prices.value : {},
      fearGreed: fg.status === 'fulfilled' ? fg.value : {},
    });
  } catch (e) { console.error('[Cron:prices]', e.message); }
});

// ── SPA fallback ──────────────────────────────────────────────────────────────
app.get('*', (req, res) =>
  res.sendFile(path.join(__dirname, 'public', 'index.html'))
);

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`🚀 Predix running on port ${PORT}`));

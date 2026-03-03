const fs   = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, 'data');

function readJSON(file, fallback = {}) {
  try {
    const p = path.join(DATA_DIR, file);
    if (!fs.existsSync(p)) return fallback;
    return JSON.parse(fs.readFileSync(p, 'utf8'));
  } catch { return fallback; }
}

function writeJSON(file, data) {
  try {
    fs.writeFileSync(path.join(DATA_DIR, file), JSON.stringify(data, null, 2));
    return true;
  } catch (e) { console.error('[DB]', e.message); return false; }
}

// ── Bankroll ─────────────────────────────────────────────────────────────────
function getBankroll() {
  return readJSON('bankroll.json', { balance: 1000, history: [], dailySpent: 0, dailyDate: '' });
}
function saveBankroll(data) { return writeJSON('bankroll.json', data); }

// ── Bets ─────────────────────────────────────────────────────────────────────
function getBets() { return readJSON('bets.json', []); }
function saveBet(bet) {
  const bets = getBets();
  bets.unshift(bet);
  return writeJSON('bets.json', bets.slice(0, 500));
}
function updateBet(id, updates) {
  const bets = getBets();
  const idx  = bets.findIndex(b => b.id === id);
  if (idx === -1) return false;
  bets[idx] = { ...bets[idx], ...updates };
  return writeJSON('bets.json', bets);
}

// ── Memory / calibration ─────────────────────────────────────────────────────
function getMemory() {
  return readJSON('memory.json', {
    predictions: [],
    calibration: {},
    marketTypeStats: {},
    totalResolved: 0,
    totalWins: 0,
  });
}
function saveMemory(data) { return writeJSON('memory.json', data); }

// ── Settings ─────────────────────────────────────────────────────────────────
function getSettings() {
  return readJSON('settings.json', {
    autobet: { enabled: false, maxBet: 10, minConf: 70, dailyLimit: 50 },
    markets: { sports: true, crypto: true, polymarket: true, manifold: true, kalshi: true },
    keys: {},
  });
}
function saveSettings(data) { return writeJSON('settings.json', data); }

module.exports = {
  getBankroll, saveBankroll,
  getBets, saveBet, updateBet,
  getMemory, saveMemory,
  getSettings, saveSettings,
};

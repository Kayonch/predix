const fs = require('fs');
const path = require('path');
const DATA = path.join(__dirname, '../data');

function read(file) {
  try { return JSON.parse(fs.readFileSync(path.join(DATA, file), 'utf8')); }
  catch { return file.includes('bankroll') ? { balance: parseFloat(process.env.STARTING_BANKROLL||1000), history: [] } : []; }
}
function write(file, data) {
  fs.writeFileSync(path.join(DATA, file), JSON.stringify(data, null, 2));
}
module.exports = { read, write };

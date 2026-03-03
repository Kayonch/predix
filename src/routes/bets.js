const router = require("express").Router();
const { read, write } = require("../utils/store");

router.get("/", async (req, res) => {
  try {
    const bets = read("bets.json");
    const { status, platform, limit=100 } = req.query;
    let list = Array.isArray(bets) ? bets : [];
    if (status)   list = list.filter(b => b.status===status);
    if (platform) list = list.filter(b => b.platform===platform);
    const wins  = list.filter(b=>b.status==="won").length;
    const losses= list.filter(b=>b.status==="lost").length;
    const pnl   = list.reduce((s,b)=>b.status==="won"?s+b.stake*((b.odds||2)-1):b.status==="lost"?s-b.stake:s,0);
    res.json({ bets:list.slice(0,parseInt(limit)), stats:{ total:list.length, wins, losses, winRate:wins+losses>0?Math.round(wins/(wins+losses)*100):0, totalPnl:parseFloat(pnl.toFixed(2)) } });
  } catch(e){ res.status(500).json({error:e.message}); }
});

router.post("/", async (req,res) => {
  try {
    const bet = { id:Date.now().toString(), ...req.body, status:req.body.status||"pending", ts:Date.now() };
    const bets = read("bets.json"); bets.unshift(bet);
    write("bets.json", bets.slice(0,500));
    if(global.broadcast) global.broadcast("bet_placed", bet);
    res.json(bet);
  } catch(e){ res.status(500).json({error:e.message}); }
});

router.patch("/:id/resolve", async (req,res) => {
  try {
    const { outcome } = req.body;
    const bets = read("bets.json");
    const idx  = bets.findIndex(b=>b.id===req.params.id);
    if(idx===-1) return res.status(404).json({error:"Not found"});
    const bet  = bets[idx];
    const won  = (bet.side==="yes"&&outcome==="yes")||(bet.side==="no"&&outcome==="no");
    const pnl  = won ? parseFloat((bet.stake*((bet.odds||2)-1)).toFixed(2)) : -bet.stake;
    bets[idx]  = {...bet, status:won?"won":"lost", outcome, pnl, resolvedAt:Date.now()};
    write("bets.json", bets);
    const bankroll = read("bankroll.json");
    bankroll.balance = parseFloat((bankroll.balance+pnl).toFixed(2));
    bankroll.history.push({ts:Date.now(), balance:bankroll.balance, event:"Resolved: "+bet.market, pnl});
    write("bankroll.json", bankroll);
    if(global.broadcast) global.broadcast("bet_resolved",{id:bet.id, won, pnl, market:bet.market});
    res.json(bets[idx]);
  } catch(e){ res.status(500).json({error:e.message}); }
});

router.delete("/:id", async (req,res) => {
  try { write("bets.json", read("bets.json").filter(b=>b.id!==req.params.id)); res.json({ok:true}); } catch(e){ res.status(500).json({error:e.message}); }
});

module.exports = router;

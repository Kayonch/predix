const router = require('express').Router();
const { read, write } = require('../utils/store');
router.get('/', async (req,res) => {
  try {
    const mem=read('memory.json'), list=Array.isArray(mem)?mem:(mem.predictions||[]);
    const resolved=list.filter(p=>p.resolved), correct=resolved.filter(p=>p.outcome==='correct');
    const winRate=resolved.length>0?Math.round(correct.length/resolved.length*100):0;
    const bands={};
    resolved.forEach(p=>{const b=Math.floor((p.confidence||70)/10)*10,k=b+'-'+(b+9);
      if(!bands[k])bands[k]={total:0,correct:0};bands[k].total++;
      if(p.outcome==='correct')bands[k].correct++;});
    const calibration=Object.entries(bands).map(([k,v])=>({band:k,total:v.total,accuracy:Math.round(v.correct/v.total*100)})).sort((a,b)=>a.band.localeCompare(b.band));
    const typeStats={};
    resolved.forEach(p=>{const t=p.platform||'unknown';if(!typeStats[t])typeStats[t]={total:0,correct:0};typeStats[t].total++;if(p.outcome==='correct')typeStats[t].correct++;});
    res.json({predictions:list.slice(0,100),total:list.length,resolved:resolved.length,correct:correct.length,winRate,calibration,typeStats,ts:Date.now()});
  } catch(e){res.status(500).json({error:e.message});}
});
router.patch('/:id/resolve', async (req,res) => {
  try {
    const {outcome}=req.body, mem=read('memory.json'), list=Array.isArray(mem)?mem:(mem.predictions||[]);
    const idx=list.findIndex(p=>p.id===req.params.id);
    if(idx===-1)return res.status(404).json({error:'Not found'});
    list[idx]={...list[idx],resolved:true,outcome,resolvedAt:Date.now()};
    write('memory.json',Array.isArray(mem)?list:{...mem,predictions:list});
    res.json(list[idx]);
  } catch(e){res.status(500).json({error:e.message});}
});
router.delete('/clear',async(req,res)=>{
  try{write('memory.json',[]);res.json({ok:true});}catch(e){res.status(500).json({error:e.message});}
});
module.exports=router;

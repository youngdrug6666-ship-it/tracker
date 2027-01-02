#!/usr/bin/env node
// Compare the curated summon links, levels and AC/HP rules with the raw
// Foundry actors, the 2014 spell catalogue and the external numerical cache.
'use strict';
const assert=require('node:assert/strict');
const R=require('./bestiary-runtime.cjs'),H=require('./bestiary-facts.cjs'),HP=require('../bestiary-hp');
const F=require('../foundry-data'),C=require('../spell-catalogue');
async function audit(folder){
 const {raw,map,catalogue}=await R.load();
 const records=R.json('summons-2014.json'),sources=H.sources(folder);
 const spells=C.build(raw.spells,R.json('spell-metadata.json'),F);
 const previous=new Map(map);
 HP.install(map,catalogue,raw,records);
 assert.equal(map.size,3376);
 assert.equal(catalogue.length,map.size);
 assert.equal(catalogue.filter(m=>m.summon).length,55);
 assert.equal(new Set(records.map(r=>r.id)).size,records.length);
 const byId=new Map([...map.values()].filter(m=>m._summon).map(m=>[m._summon.id,m]));
 assert.equal(byId.size,records.length);
 let links=0,forms=0,companions=0,levels=0;
 for(const r of records){
  const m=byId.get(r.id),rule=r.rule;
  assert.ok(m&&!m._customMonster&&!m._supplementPack,r.name);
  if(r.beast){
   assert.equal(previous.get(r.name.toLowerCase()),map.get(r.name.toLowerCase()));
   assert.equal(map.get(r.name.toLowerCase()).source.book,'LL');
   assert.equal(m.source.book,'TCE');
   assert.equal(m.source.page,'61');
  }
  if(r.parent){
   forms++;
   const parent=byId.get(r.parent),base=parent._summon;
   assert.ok(Object.values(base.choices).includes(m.name));
   assert.equal(m.source.book,'TCoE');
   assert.equal(m.hp,rule.base);
   assert.equal(m.ac,rule.ac);
   assert.equal(rule.min,base.rule.min);
   assert.equal(rule.step,base.rule.step);
   for(const k of H.stats)assert.equal(m.stats[k].score,parent.stats[k].score);
  }else if(r.spellId){
   links++;
   const spell=spells.find(s=>s.uuid.endsWith('.'+r.spellId));
   assert.equal(HP.forSpell(spell,map),m);
   assert.equal(spell.level,rule.min);
   assert.ok(spell.description.includes('.'+r.id+']'));
   for(const [form,name] of Object.entries(r.choices)){
    const selected=map.get(name.toLowerCase());
    assert.equal(selected._summon.parent,r.id);
    assert.ok(spell.description.includes('.'+selected._summon.id+']'));
    assert.equal(rule.forms[form],selected.hp);
    assert.equal(rule.armor?.[form]??rule.ac,selected.ac);
   }
  }else companions++;
  if(!r.parent&&folder){
   const x=sources.get({name:r.name,source:m.source});
   if(x){
    assert.equal(x.page,r.page);
    assert.ok(H.stats.every(k=>x[k]===m.stats[k].score),m.name);
    const special=x.hp.special;
    const values=rule.forms?Object.values(rule.forms):[rule.base];
    assert.equal(Math.min(...values),rule.base);
    for(const hp of values)assert.ok(special.includes(String(hp)),r.name);
    if(rule.level){
     assert.equal(rule.step,special.includes('five times')?5:special.includes('four times')?4:1);
     assert.equal(!!rule.int,special.includes('Intelligence modifier'));
     assert.equal(!!rule.pb,!!x.ac[0].special?.includes('PB'));
    }else{
     assert.ok(special.includes('+ '+rule.step+' for each spell level above '+rule.min));
     assert.ok(x.ac[0].special.includes('level of the spell'));
    }
    assert.equal(parseInt(x.ac[0].special??x.ac[0].ac),rule.ac);
   }else{
    assert.equal(r.url,'https://dnd.su/class/137-artificer/');
    assert.equal(rule.ac,rule.int?17:18);assert.equal(rule.step,5);
    assert.equal(rule.min,rule.int?15:r.name.includes('Explosive')?9:3);
   }
  }
  for(const form of Object.keys(rule.forms||{single:0})){
   const max=rule.level?20:9;
   for(let rank=rule.min;rank<=max;rank++){
    const pb=2+Math.floor((rank-1)/4);
    const hp=HP.calculate(rule,rank,form,3),ac=HP.armor(rule,rank,form,pb);
    assert.ok(hp>0&&ac>0,r.name);levels++;
    if(rank<max)assert.equal(HP.calculate(rule,rank+1,form,3),hp+rule.step);
   }
  }
 }
 assert.deepEqual([links,forms,companions],[11,27,17]);
 return {links,forms,companions,levels,catalogue:catalogue.length};
}
module.exports={audit};
if(require.main===module)audit(process.argv[2]).then(console.log).catch(e=>{console.error(e);process.exitCode=1;});

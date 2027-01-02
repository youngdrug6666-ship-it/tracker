const test=require('node:test');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const R=require('../tools/bestiary-runtime.cjs');
const B=require('../bestiary'),HP=require('../bestiary-hp');
const records=R.json('bestiary-hp.json');
const counts={variant:58,outside:95,unattributed:20,conflict:6,value:6,'local-form':12,dice:12,scaling:15,fixed:10,printed:3,insufficient:1,half:26};
const data=R.load();
test('every one of the original 264 mismatches has a disposition and only reviewed stock rows change',async()=>{
 const {map,catalogue,forSupplements:before}=await data;
 assert.equal(records.length,264);
 assert.equal(new Set(records.map(r=>r.id)).size,264);
 assert.deepEqual(Object.fromEntries(Object.entries(Object.groupBy(records,r=>r.decision)).map(([k,v])=>[k,v.length])),counts);
 const changed=catalogue.filter((r,i)=>r!==before.catalogue[i]);
 assert.equal(changed.length,130);
 for(const r of records){
  const key=r.name.toLowerCase(),m=map.get(key),orig=before.map.get(key);
  const old=before.catalogue.find(row=>row.name===m.name),row=catalogue.find(x=>x.name===m.name);
  assert.equal(orig.hp,r.original,r.name);
  assert.equal(old.hpFormula,r.dice,r.name);
  assert.equal(old.hpAvg,r.mean,r.name);
  assert.notEqual(orig.hp,r.mean);
  if(['outside','unattributed','local-form','conflict','insufficient'].includes(r.decision)){
   assert.equal(m,orig);assert.equal(row,old);continue;
  }
  assert.equal(HP.review(m).id,r.id,r.name);
  assert.equal(m.hp,r.hp??orig.hp);
  assert.equal(row.hpAvg,m.hp);
  assert.equal(row.hpFormula,m.hpFormula);
  assert.equal(B.parseHP(m.hpFormula).average,m.hp);
  assert.equal(row.cr,m.cr);
  if(r.decision==='half')assert.equal(row.hpFormula,String(Math.floor(r.parentHP/2)));
  if(r.decision==='scaling'){
   assert.equal(row.scalingHP,true);
   const max=r.rule.level?20:9;
   for(const form of Object.keys(r.rule.forms||{default:0})){
    assert.equal(HP.calculate(r.rule,r.rule.min-1,form),null);
    assert.equal(HP.calculate(r.rule,max+1,form),null);
    assert.equal(HP.calculate(r.rule,max,form)-HP.calculate(r.rule,r.rule.min,form),(max-r.rule.min)*r.rule.step);
   }
  }
 }
 const get=name=>[...map.values()].find(m=>m.name.endsWith(' / '+name));
 assert.equal(get('Glabrezu').hp,157);
 assert.equal(get('Duergar').hpFormula,'4d8+8');
 assert.equal(get('Fiendish Orc').hpFormula,'11d8+44');
 assert.equal(get('Ishel').cr,.5);assert.equal(get('Ishel').xp,100);
 assert.equal(get('Reduced-Threat Behir').hpFormula,'84');
 assert.equal(get('Chief Guh').hpFormula,'160');
 assert.equal(get('Animated Object (Tiny)').hpFormula,'20');
 assert.equal(HP.calculate(get('Steel Defender')._hpReview.rule,5,null,3),30);
 const spirit=get('Bestial Spirit')._hpReview.rule;
 assert.equal(HP.calculate(spirit,3,'Воздух'),25);
 assert.equal(HP.calculate(spirit,3,'Земля'),35);
 assert.equal(HP.calculate(spirit,3,'Неизвестно'),null);
});
test('stale, ambiguous or authored HP records are never patched',async()=>{
 const {forSupplements:{map,catalogue}}=await data;
 const r=records.find(r=>r.decision==='value'),key=r.name.toLowerCase();
 const orig=map.get(key),old=catalogue.find(row=>row.name===r.name);
 for(const delta of [{_customMonster:true},{_supplementPack:'custom'},{_foundryRaw:false},{_multipleVersions:true},{uuid:'new'},{source:{...orig.source,rules:'2024'}},{ac:0},{hp:10},{cr:0},{hpFormula:'3d6'}]){
  const m={...orig,...delta},copy=new Map([[key,m]]),rows=[old];
  HP.apply(copy,rows,[r]);
  assert.equal(copy.get(key),m);assert.equal(rows[0],old);
 }
});
test('all 293 packaged campaign creatures match their pre-release snapshot',async()=>{
 const {forSupplements:{map,catalogue,parseSlots}}=await data;
 const report=require('../strahd-supplements').prepare(R.json('strahd-supplements.json'),map,catalogue,parseSlots,new Map());
 const spawn=[...map.values()].find(m=>m.name.endsWith('/ Vampire Spawn'));
 const all=[...report.records,...require('../coffin-spawn-variants').build(spawn),...require('../strahd-campaign').augment(map,catalogue,parseSlots),...R.json('data/kikimor-vnae/creatures.json').actors,...R.json('data/belozvon/actors.json')];
 const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
 assert.equal(all.length,293);
 assert.equal(hash(all.map(m=>[m.name,hash(m)])),'ac333c70e4eee97c1e3b540d211396326931eb801898ace398ced25a2da0c917');
});
test('2014 summon forms, classes and collisions are checked in the final display layer',async()=>{
 const summary=await require('../tools/audit-summons.cjs').audit();
 assert.deepEqual(summary,{links:11,forms:27,companions:17,levels:708,catalogue:3376});
 const C=require('../combat-rules');
 const {map,catalogue,raw}=await data;
 const cards=new Map(map);
 HP.install(cards,catalogue.slice(),raw,R.json('summons-2014.json'));
 const get=name=>[...cards.values()].find(m=>m.name.endsWith(' / '+name)&&m._summon);
 const drake=get('Drake Companion'),dragon=get('Draconic Spirit');
 assert.equal(HP.armor(drake._summon.rule,5,null,4),18);
 assert.equal(HP.armor(drake._summon.rule,5,null,8),null);
 assert.equal(HP.armor(get('Celestial Spirit')._summon.rule,7,'Защитник'),20);
 assert.equal(HP.calculate(get('Dancing Item')._summon.rule,6),40);
 assert.equal(HP.calculate(get('Homunculus Servant')._summon.rule,6,null,4),11);
 assert.equal(HP.calculate(get('Improved Steel Defender')._summon.rule,15,null,4),81);
 assert.equal(HP.calculate(get('Force Ballista')._summon.rule,5),25);
 assert.equal(HP.calculate(get('Explosive Force Ballista')._summon.rule,8),null);
 for(const form of Object.keys(drake._summon.rule.forms)){
  const fields=HP.traits(drake,{summon:{id:drake._summon.id,form}});
  for(const type of C.types)assert.equal(C.damage(11,1,type,fields).amount,type===form.toLowerCase()?0:11);
 }
 assert.equal(C.damage(11,1,'огонь',drake).amount,11);
 assert.equal(HP.traits(drake,{summon:{id:'other',form:'Огонь'}}),drake);
 const gems=HP.traits(dragon,{summon:{id:dragon._summon.id,form:'Самоцветный'}});
 assert.equal(C.damage(11,1,'огонь',gems).amount,11);
 assert.equal(C.damage(11,1,'силовое поле',gems).amount,5);
 for(const [name,type,expected] of [['Дух огня, элементаль','огонь',0],['Дух воды, элементаль','огонь',11],['Дух земли, элементаль','рубящий',5],['Дух воздуха, элементаль','звук',5]]){
  assert.equal(C.damage(11,1,type,cards.get(name.toLowerCase())).amount,expected);
 }
});

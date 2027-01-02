'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const R=require('../tools/bestiary-runtime.cjs'),C=require('../combat-rules.js'),B=require('../bestiary.js');
const H=require('../tools/bestiary-facts.cjs'),{inspect,additional,matrix}=require('../tools/audit-defenses.cjs');

test('2014 items, forms and qualified groups stay conditional in batch damage',async()=>{
 const {map,forSupplements}=await R.load({ignoreHP:true});
 const byName=new Map([...map.values()].map(m=>[m.name.split(' / ').at(-1),m]));
 function hit(name,type,n){
  const m=byName.get(name);
  assert.ok(m,name);
  const x=C.damage(11,1,type,m);
  assert.equal(x.amount,n,name+' '+type);
  if(n===11)assert.ok(x.reasons.includes('проверьте условия'),name+' '+type);
 }
 for(const [name,type] of [
  ['Klauth','холод'],['Xanathar','силовое поле'],['Kasimir Velikov','холод'],['Duchess Brimskarda','дробящий'],
  ['Duke Zalto','электричество'],['Drannin Splithelm','холод'],['Lesser Mummy Lord','огонь'],['Rath Modar','огонь'],
  ['Avarice','холод'],['Maggie Keeneyes (Tier 3)','психический'],['Holga Kilgore','электричество'],
  ['Halaster Blackcloak','огонь'],['Halaster Blackcloak','электричество'],['Severin','колющий'],
  ['Severin','яд'],['Lava Child','рубящий'],['Elemental Spirit','огонь'],['Elemental Spirit','колющий'],
  ['Draconic Spirit','силовое поле'],['Draconic Spirit','кислота'],['Mad Maggie','колющий'],
  ['Vasilka','рубящий'],['Kraken','дробящий'],['Spirit Troll','колющий'],['The Abbot','рубящий']
 ])hit(name,type,11);
 hit('Kraken','электричество',0);
 hit('Lava Child','огонь',0);
 hit('Elemental Spirit','яд',0);
 hit('Avarice','огонь',5);
 hit('Drannin Splithelm','яд',5);
 hit('Dream Eater','психический',0);
 hit('Zikran','кислота',5);
 hit('Swarm of Rats','дробящий',5);
 for(const t of ['кислота','холод','огонь','электричество','яд'])hit('Drake Companion',t,11);
 hit('Reduced-Threat Clay Golem','колющий',11);
 hit('Reduced-Threat Wight','рубящий',11);
 hit('Reduced-Threat Glabrezu','холод',5);
 hit('Reduced-Threat Glabrezu','рубящий',11);
 hit('Glabrezu','рубящий',11);
 assert.equal(byName.get('Kraken').damage_resistances,'');
 assert.equal(byName.get('Dream Eater').damage_immunities,'психический');
 assert.doesNotMatch(byName.get('Spirit Troll').damage_immunities,/излучение/);
 assert.match(byName.get('Spirit Troll')._sourceWarning,/сопротивление/);
 assert.match(byName.get('Big Xorn').damage_resistances,/^колющий, рубящий от немагических атак .*адамантинового/);
 assert.match(byName.get('Fraz-Urb\'luu').damage_immunities,/немагических источников/);
 for(const name of ['Teremini Nightsedge','Vertrand Shadowdusk','Zikran','Drivvin Freth']){
  assert.match(byName.get(name).damage_resistances,/урон от заклинаний; .*с каменной кожей/);
 }
 const abbot=byName.get('The Abbot');
 assert.equal(forSupplements.map.get(abbot.name.toLowerCase()).damage_resistances,'излучение; дробящий, колющий, рубящий');
 const facts=R.json('bestiary-facts.json');
 for(const patch of [{_customMonster:true},{_foundryRaw:false},{source:{book:'CoS',rules:'2024'}},{hp:99},{damage_resistances:'авторский вариант'}]){
  const copy={...forSupplements.map.get(abbot.name.toLowerCase()),...patch};
  const old=copy.damage_resistances;
  assert.equal(B.applyFacts(copy,facts).damage_resistances,old);
 }
});

test('2014 reduced-threat checks require a verified MM parent and floor its hit points',()=>{
 const base={name:'Test',source:'MM',cr:'3',hp:{average:45},immune:['fire'],...Object.fromEntries(H.stats.map(k=>[k,12]))};
 const source={get:()=>base};
 const x={name:'Reduced-Threat Test',source:'TftYP',copied:true,templates:true,base:{source:'MM',name:'Test'},
  otherMods:[],coreMods:{},hpMod:{},defenseMods:{}};
 const m={name:x.name,source:{book:'TftYP',rules:'2014'},_foundryRaw:true,stats:Object.fromEntries(H.stats.map(k=>[k,{score:12}])),
  cr:3,hp:22,_hpReview:{decision:'half',parentHP:45},damage_immunities:'огонь'};
 const checked=additional(m,x,source);
 assert.equal(checked.kind,'reduced');
 assert.deepEqual(matrix(m,checked.rule),[]);
 assert.equal(matrix({...m,damage_immunities:'огонь; звук'},checked.rule).length,1);
 for(const patch of [{hp:23},{_customMonster:true},{_supplementPack:true},{_hpReview:{decision:'half',parentHP:44}}]){
  assert.equal(additional({...m,...patch},x,source),undefined);
 }
 assert.equal(additional(m,{...x,defenseMods:{immune:{}}},source),undefined);
});

test('one-level copies require strict matching and reject overrides and unresolved templates',()=>{
 const keys=Object.fromEntries(H.stats.map(k=>[k,12]));
 const stats=Object.fromEntries(H.stats.map(k=>[k,{score:12}]));
 const base={name:'Base',source:'MM',cr:'3',hp:{average:80},...keys,
  resist:[{resist:['bludgeoning','piercing','slashing'],note:'from nonmagical attacks'}]};
 const source={get:()=>base};
 const m={name:'Variant',source:{book:'CoS',rules:'2014'},_foundryRaw:true,stats,cr:3,hp:80,
  damage_resistances:'дробящий, колющий, рубящий'};
 const x={name:'Variant',source:'CoS',copied:true,base:{name:'Base',source:'MM'}};
 const field=H.facts(m,x,null,source).changes.damage_resistances;
 assert.match(field[1],/от немагических атак/);
 for(const patch of [{templates:true},{resist:[]},{resist:null},{cr:'4'},{str:10},{otherMods:['_']},
    {defenseMods:{resist:{mode:'unknown'}}},{hpMod:{hp:{}}}]){
  assert.equal(H.facts(m,{...x,...patch},null,source),undefined);
 }
 assert.equal(H.facts({...m,_customMonster:true},x,null,source),undefined);
 assert.ok(inspect(m,base).issues.some(i=>i[1]==='wrong-amount'));
 assert.deepEqual(inspect({...m,damage_resistances:field[1]},base).issues,[]);
});

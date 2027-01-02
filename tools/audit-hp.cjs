#!/usr/bin/env node
// Review the original mismatches, before applying the HP layer. Only the pinned
// 2014 corpus and explicitly checked exceptions below can produce overrides.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const R=require('./bestiary-runtime.cjs'),H=require('./bestiary-facts.cjs'),B=require('../bestiary');
const {createHash}=require('node:crypto');
const reference={
 'Master Thief':[84,'13d8+26','https://dr-eigenvalue.github.io/bestiary/creature/master-thief'],
 'Glabrezu':[157,'15d10+75','https://www.dndbeyond.com/monsters/16902-glabrezu'],
 'Djinni':[161,'14d10+84','https://www.dndbeyond.com/monsters/16842-djinni'],
 'Wood Woad':[75,'10d8+30','https://dnd.su/multiverse/bestiary/7069-wood-woad/'],
 'Elder Brain':[210,'20d10+100','https://dnd.su/bestiary/599-elder-brain/'],
 'Duergar':[26,'4d8+8','https://www.dndbeyond.com/monsters/16850-duergar'],
 'Duergar Darkhaft':[26,'4d8+8','https://dnd.su/bestiary/5834-duergar-darkhaft/'],
 'Duergar Keeper of the Flame':[26,'4d8+8','https://dnd.su/bestiary/5835-duergar-keeper-of-the-flame/'],
 'Duergar Alchemist':[26,'4d8+8','https://dnd.su/bestiary/5896-duergar-alchemist/'],
 'Fiendish Orc':[93,'11d8+44','https://5e14.ttg.club/bestiary/fiendish_orc'],
 'Vine Blight':[26,'4d8+8','vine-blight'],
 'Ulitharid':[127,'17d10+34','https://dnd.su/bestiary/600-ulitharid/'],
 'Cloud Giant Smiling One':[262,'21d12+126','cloud-giant-smiling-one'],
 'Gar Shatterkeel':[112,'15d8+45','gar-shatterkeel'],
 'Razerblast':[112,'15d8+45','razerblast'],
 'Thurl Merosska':[71,'11d8+22','thurl-merosska'],
 'Hook Horror Spore Servant':[75,'10d10+20','hook-horror-spore-servant']
};
const crosscheck={
 "Aarakocra Simulacrum": "https://dnd.huijiwiki.com/wiki/%E6%80%AA%E7%89%A9/SKT/Aarakocra_Simulacrum",
 "Vladimir Horngaard": "https://www.fantasygrounds.com/library/dnd5e/npcs/vladimir-horngaard/",
 "Chief Guh": "https://www.fantasygrounds.com/library/dnd5e/npcs/chief-guh/",
 "Duke Zalto": "https://www.fantasygrounds.com/library/dnd5e/npcs/duke-zalto/",
 "Guthash": "https://www.fantasygrounds.com/library/dnd5e/npcs/guthash/",
 "Durnn": "https://www.fantasygrounds.com/library/dnd5e/npcs/durnn/",
 "Mercykiller Bloodhound": "https://www.fantasygrounds.com/library/dnd5e/npcs/mercykiller-bloodhound/",
 "King Hekaton": "https://runerollers.com/apps/platform/library/adventures/storm-kings-thunder-skt",
 "King of Feathers": "https://www.fantasygrounds.com/library/dnd5e/npcs/king-of-feathers/",
 "Jade Tigress": "https://www.fantasygrounds.com/library/dnd5e/npcs/jade-tigress/",
 "Citadel Spider": "https://www.fantasygrounds.com/library/dnd5e/npcs/citadel-spider/",
 "Dzaan's Simulacrum": "https://www.fantasygrounds.com/library/dnd5e/npcs/dzaans-simulacrum/",
 "Broken King Antigonos": "https://www.fantasygrounds.com/library/dnd5e/npcs/broken-king-antigonos/",
 "Mimic Chair": "https://www.fantasygrounds.com/library/dnd5e/npcs/mimic-chair/",
 "Thane Kayalithica": "https://forge.ecrooks.net/codex/sources/SKT/7",
 "Harshnag": "https://www.fantasygrounds.com/library/dnd5e/npcs/harshnag/",
 "Four-Armed Gargoyle": "https://5e.tools/bestiary/fourarmed-gargoyle-tftyp.html",
 "Jarl Storvald": "https://www.fantasygrounds.com/library/dnd5e/npcs/jarl-storvald/"
};
const uncertain=new Set(['Jade Tigress','Mercykiller Bloodhound','Citadel Spider']);
const local=new Set(['MoMi','LL','Cawood','KTHB','TDCSR','Laserllama','MHH','GH:PG','SCPC','RK','UA21MoS','UA:GO']);
const companion={
 'Drake Companion':'следопыта','Wildfire Spirit':'друида',
 'Deck Defender':'персонажа','Steel Defender':'изобретателя'
};
const forms={
 'Bestial Spirit':{'Воздух':20,'Земля':30,'Вода':30},
 'Fiendish Spirit':{'Дьявол':40,'Демон':50,'Юголот':60},
 'Undead Spirit':{'Скелет':20,'Призрак':30,'Гнилостная нежить':30}
};
function dynamic(name,special,hp){
 const level=special.match(/\+ (\d+) for each spell level above (\d)/);
 const rule={base:hp};
 if(level){
  Object.assign(rule,{step:+level[1],min:+level[2]});
  if(forms[name])rule.forms=forms[name];
  assert.equal(Math.min(...(rule.forms?Object.values(rule.forms):[parseInt(special)])),hp,name);
  for(const n of Object.values(rule.forms||{}))assert.ok(special.includes(String(n)),name);
 }else{
  assert.ok(companion[name]&&special.includes('five times your')&&parseInt(special)===hp,name);
  Object.assign(rule,{step:5,min:name==='Wildfire Spirit'?2:name==='Deck Defender'?1:3,level:companion[name]});
  if(special.includes('Intelligence modifier'))rule.int=true;
 }
 return rule;
}
function review(m,db){
 const x=db.get(m),name=H.english(m),book=m.source.book;
 if(!book||local.has(book))return {decision:book?'outside':'unattributed'};
 if(!x){
  if(book==='OotA'&&name==='Prince Livid'&&m.hp===30)return {decision:'variant',page:111,url:'https://dnd.su/bestiary/5914-prince-livid/'};
  if(book==='TCoE'||book==='TCE'||name==="Strahd Zombie's Leg")return {decision:'local-form'};
  if(name==='Kendrick Rielsbarrow')return {decision:'insufficient'};
  throw Error('New record without an audited source: '+m.name);
 }
 const meta={page:x.page};
 if(crosscheck[name])meta.url=crosscheck[name];
 if(x.copied)meta.parent=x.base.source+' / '+x.base.name;
 if(name==='Bepis Honeymaker')return {...meta,decision:'conflict',url:'https://www.fantasygrounds.com/library/dnd5e/npcs/bepis-honeymaker/'};
 if(name==='Ishel'){
  assert.equal(x.hp.average,m.hp);
  assert.equal(H.number(x.cr),0.5);
  assert.equal(m.xp,50);
  return {...meta,decision:'variant',sourceCR:H.number(x.cr),url:'https://dnd.su/bestiary/7455-ishel/'};
 }
 if(book==='WDH'&&['Jenks','Nat','Squiddly','Terenzio Cassalanter','Elzerina Cassalanter'].includes(name)){
  return {...meta,decision:'conflict',url:'https://www.fantasygrounds.com/library/dnd5e/npcs/'+name.toLowerCase().replaceAll(' ','-')+'/'};
 }
 if(!x.hp&&!x.copied)throw Error('Missing HP: '+name);
 let core=x;
 for(let depth=0;depth<4&&core.base;depth++){
  const base=db.get({source:{book:core.base.source},name:core.base.name});
  assert.ok(base,'No parent for '+name);
  assert.deepEqual(core.hpMod,{});
  assert.deepEqual(core.coreMods,{});
  core={...base,...core,base:base.base};
 }
 assert.ok(H.stats.every(k=>m.stats[k].score===core[k]),name+' ability drift');
 if(Number.isFinite(H.number(core.cr)))assert.equal(m.cr,H.number(core.cr),name+' CR drift');
 if(reference[name]){
  const [hp,formula,ref]=reference[name];
  const parsed=B.parseHP(formula);
  assert.equal(parsed.average,hp,name);
  assert.equal(m.stats.con.mod*Number(formula.split('d')[0]),Number(formula.split('+')[1]),name);
  assert.ok(hp===m.hp||m.hpFormula===formula,name);
  const srd=db.srd(m);
  if(srd){assert.equal(srd.hit_points,hp);assert.equal(B.parseHP(srd.hit_points_roll).formula,formula);}
  return {...meta,decision:hp!==m.hp?'value':'dice',hp,formula,url:ref.startsWith('https:')?ref:'https://5ecompendium.github.io/bestiary/creature/'+ref};
 }
 if(book==='TftYP'&&name.startsWith('Reduced-Threat ')){
  assert.ok(x.templates&&x.base.source==='MM'&&x.base.name===name.slice('Reduced-Threat '.length));
  assert.equal(Math.floor(core.hp.average/2),m.hp,name);
  return {...meta,decision:'half',parentHP:core.hp.average};
 }
 if(name==='Syndra Silvane'){
  assert.equal(m.hp,79);
  return {...meta,decision:'variant'};
 }
 const special=core.hp?.special;
 if(special){
  if(!/^\d+$/.test(special))return {...meta,decision:'scaling',rule:dynamic(name,special,m.hp)};
  assert.equal(Number(special),m.hp,name);
  return {...meta,decision:'fixed'};
 }
 assert.equal(x.hp?.average,m.hp,name);
 assert.equal(B.parseHP(x.hp.formula)?.formula,m.hpFormula,name);
 return {...meta,decision:uncertain.has(name)?'printed':'variant'};
}
async function run(){
 const db=H.sources(process.argv[2]);
 assert.equal(db.books.length,49,'Use tools/bestiary-sources.py first');
 const {map}=await R.load({ignoreHP:true});
 const rows=[];
 for(const m of map.values()){
  const parsed=B.parseHP(m.hpFormula);
  if(!parsed||parsed.average===m.hp)continue;
  assert.ok(m._foundryRaw&&!m._customMonster&&m.source.rules==='2014'&&!m._multipleVersions);
  rows.push({id:m.uuid.split('.').pop(),name:m.name,key:B.factKey(m),ac:m.ac,original:m.hp,dice:parsed.formula,mean:parsed.average});
 }
 assert.equal(rows.length,264,'Source changed. Recheck affected records before generating overrides.');
 const digest=createHash('sha256').update(JSON.stringify(rows)).digest('hex');
 assert.equal(digest,'427a3905d362821755288532488824491c469f7414c814676722bb740ad8a319','Review changed identities and source values');
 const entries=rows.map(r=>({...r,...review(map.get(r.name.toLowerCase()),db)}));
 const output='[\n'+entries.map(r=>JSON.stringify(r)).join(',\n')+'\n]\n';
 console.log(Object.fromEntries(Object.entries(Object.groupBy(entries,x=>x.decision)).map(([k,v])=>[k,v.length])));
 if(process.argv.includes('--write'))fs.writeFileSync(path.join(R.root,'bestiary-hp.json'),output);
 else assert.deepEqual(JSON.parse(output),R.json('bestiary-hp.json'));
}
run().catch(error=>{console.error(error);process.exitCode=1;});

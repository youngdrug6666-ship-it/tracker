#!/usr/bin/env node
// Run from the repository root. No live campaign, localStorage or IndexedDB access.
// node tools/audit-bestiary.cjs [--sources ../best-facts] [--out ../bestiary-review.json]
'use strict';
const fs=require('node:fs'),path=require('node:path');
const R=require('./bestiary-runtime.cjs'),H=require('./bestiary-facts.cjs');
const B=require('../bestiary'),F=require('../foundry-data'),C=require('../spell-catalogue');
const param=flag=>process.argv.includes(flag)?process.argv[process.argv.indexOf(flag)+1]:null;
const sections=['features','actions','bonus_actions','reactions','legendary_actions','mythic_actions','lair_actions','regional_effects'];
const abilities=['Сила','Ловкость','Телосложение','Интеллект','Мудрость','Харизма'];
const skillStats='dex wis int str cha int wis cha int wis int wis cha cha int dex dex wis'.split(' ');
const skillToStat=Object.fromEntries(Object.values(B.skillLabels).map((label,i)=>[label,skillStats[i]]));
const xp=[10,200,450,700,1100,1800,2300,2900,3900,5000,5900,7200,8400,10000,11500,13000,15000,18000,20000,22000,25000,33000,41000,50000,62000,75000,90000,105000,120000,135000,155000];
const levels=['подтверждённая ошибка','вероятная ошибка','допустимое отличие версии','авторское изменение','недостаточно данных'];
const tally=arr=>Object.fromEntries([...new Set(arr)].sort().map(k=>[k,arr.filter(v=>v===k).length]));
const damage={acid:/кислот/,bludgeoning:/дробящ/,piercing:/колющ/,slashing:/рубящ|режущ/,fire:/огн|огонь/,cold:/холод/,lightning:/электр|молни/,thunder:/звук|гром/,necrotic:/некрот/,poison:/яд/,radiant:/излуч|лучист/,psychic:/псих/,force:/силов/};
const skillKey=s=>H.stats[abilities.indexOf(s)]||skillToStat[s];
const markup=/\[object Object\]|\b(?:undefined|null|inst|self|touch|physical|unlimited|permanent)\b|@(?:UUID|Compendium|ActorEmbeddedItem|srd5e|condition|spell|item)[[.]|reference[\[{]|\[\[|\*\*|[{}]|<[/!]?[a-z][^>]*>/i;
function unclosed(html){
 const stack=[];
 for(const [,end,t] of String(html).toLowerCase().matchAll(/<(\/?)(p|div|ul|ol|li|span|table|tr|th|td|strong|em|a)\b[^>]*>/g)){
  if(!end)stack.push(t);else if(stack.pop()!==t)return true;
 }
 return stack.length>0;
}
function supplements(data){
 const {map,catalogue,parseSlots}=data;
 const report=require('../strahd-supplements').prepare(R.json('strahd-supplements.json'),map,catalogue,parseSlots,new Map());
 const spawn=[...map.values()].find(m=>m.name.endsWith('/ Vampire Spawn'));
 const strahd=[...report.records,...require('../coffin-spawn-variants').build(spawn),...require('../strahd-campaign').augment(map,catalogue,parseSlots)];
 const express=R.json('data/kikimor-vnae/creatures.json');
 return {strahd,express:express.actors.map(m=>({...m,image:express.images[m.imageIndex]||'images/едяной_мефит___Ice_Mephit.jpg'})),belozvon:R.json('data/belozvon/actors.json'),missing:report.missing};
}
async function run(){
 const data=await R.load(),{raw,map,catalogue,rows}=data,source=H.sources(param('--sources'));
 const pack=supplements(data.forSupplements);
 const displayed=new Map(map),library=catalogue.slice();
 require('../bestiary-hp').install(displayed,library,raw,R.json('summons-2014.json'));
 const linked=new Map([...displayed.values()].filter(m=>m._summon).map(m=>[m._summon.id,m]));
 const spells=C.build(raw.spells,R.json('spell-metadata.json'),F),aliases=R.json('spell-aliases.json');
 const stock=[...map.values()],custom=[...pack.strahd,...pack.express,...pack.belozvon],issues=[],fixes=[];
 const names=new Set(raw.monsters.map(m=>m.name)),actorIds=new Set(raw.monsters.map(m=>m.uuid.split('.').pop()));
 const images=new Set(fs.readdirSync(path.join(R.root,'images')).map(f=>'images/'+f));
 const users=new Set(custom.map(m=>m.name));
 const hpTable=new Map(R.json('bestiary-hp.json').map(r=>[r.id,r]));
 const factTable=R.json('bestiary-facts.json');
 const manifest=R.json('bestiary-structure-source.json'),snapshot=new Map(manifest.map(m=>[m.source+'|'+H.norm(m.name),m]));
 const external=[],matched=[],srd=[],cached=[],subset=[],count={entry:0,spellRef:0,attack:0,dc:0},folderList=R.json('campaign_folders.json').folders;
 const issue=(m,kind,level,detail='')=>issues.push({name:m.name,kind,level:levels[level],detail});
 const records=new Map();
 for(const m of raw.monsters){
  if(!records.has(m.name))records.set(m.name,[]);
  records.get(m.name).push(m);
  if(!m.uuid||!m.source||!m.name||H.stats.some(k=>!Number.isFinite(m.stats?.[k]?.score)))issue(m,'raw-fields',0,m.uuid);
  if(m.source?.rules!=='2014')issue(m,'edition',2,m.source?.rules);
  if(!sections.filter(k=>k!=='mythic_actions').every(k=>Array.isArray(m[k])))issue(m,'raw-sections',0,m.uuid);
  if(!map.has(m.name.trim().toLowerCase()))issue(m,'missing-detail',0,m.uuid);
 }
 for(const [name,versions] of records)if(versions.length>1){
  const books=versions.map(v=>v.source?.book);
  issue({name},'same-name',new Set(books).size>1?2:4,books);
 }
 for(const ref of pack.missing)issue({name:ref.baseName},'missing-supplement-link',0);
 for(const row of rows){
  const hp=B.parseHP(row.hpFormula);
  if(!hp)issue(row,'hp-formula',4,row.hpFormula);
  if(!Number.isFinite(row.ac)||!Number.isFinite(row.cr)||!names.has(row.name))issue(row,'catalogue-link',0);
  if(hp&&(/^d/i.test(row.hpFormula)||/[+-]\s*\d+\s*[+-]/.test(row.hpFormula)))fixes.push([row.name,'hp-parser',hp.formula]);
 }
 const readImage=m=>{
  if(m.image?.startsWith('data:image/'))return;
  if(m.image&&(images.has(m.image)||fs.existsSync(path.join(R.root,m.image))))return;
  issue(m,'image',4,data.primary.get(m.name.toLowerCase())?.image||m.image||'');
 };
 for(const m of [...stock,...custom]){
  const own=users.has(m.name)&&custom.includes(m);
  const flag=(kind,level,detail)=>issue(m,kind,own?3:level,detail);
  readImage(m);
  const mods=H.stats.map(k=>m.stats?.[k]?.mod);
  for(const [i,k] of H.stats.entries()){
   const score=m.stats?.[k]?.score;
   if(!Number.isFinite(score)||score<=0||score>30)flag('ability',4,k);
   else if(mods[i]!==Math.floor((score-10)/2))flag('modifier',1,k);
  }
  if(!(m.ac>0)||m.ac>30)flag('ac',4,m.ac);
  if(!(Number(m.hpAvg??m.hp)>0))flag('hp-dynamic',4);
  if(!m.actions?.length)flag('actions-missing',4);
  if(!own){
   if(!m.source?.book)flag('book-missing',4);
   if(!m.name.includes(' / '))flag('english-missing',4);
   for(const k of ['type','alignment','size','speed','senses'])if(!m[k])flag(k+'-missing',4);
   if(m.profBonus!==Math.max(2,Math.ceil(m.cr/4)+1))flag('proficiency',1,m.profBonus);
   if(m.initBonus!==m.stats?.dex?.mod)flag('initiative',2,m.initBonus);
   const expected=xp[m.cr]??({0.125:25,0.25:50,0.5:100})[m.cr];
   if(expected!==m.xp&&!(m.cr===0&&m.xp===0))flag('xp',1,[m.xp,expected]);
   const hp=B.parseHP(m.hpFormula);
   const decision=hpTable.get(m.uuid.split('.').pop());
   const reviewed=decision&&decision.name===m.name&&decision.key===B.factKey(m)&&decision.dice===m.hpFormula&&decision.ac===m.ac;
   if(m._hpReview){
    fixes.push([m.name,'hp-'+m._hpReview.decision,m.hp,m.hpFormula]);
    if(m._hpReview.sourceCR===m.cr&&m.xp===100)fixes.push([m.name,'cr-xp',m.cr,m.xp]);
   }
   if(reviewed&&linked.has(decision.id)&&decision.decision==='local-form'){
    fixes.push([m.name,'hp-summon',linked.get(decision.id)._summon.rule]);
   }else if(hp&&hp.average!==Number(m.hp)){
    const category=reviewed&&['local-form','unattributed','outside','conflict','insufficient'].includes(decision.decision)?decision.decision:null;
    flag(category?'hp-'+category:'hp-average',category?4:1,[m.hpFormula,m.hp]);
   }
   for(const field of ['skills','saves'])for(const part of B.list(m[field])){
    const parsed=part.match(/^(.+?) ([+-]?\d+)$/),ab=parsed&&skillKey(parsed[1]);
    if(!ab||![0,1,2].some(n=>Number(parsed[2])===m.stats[ab]?.mod+m.profBonus*n))flag(field,4,part);
   }
   for(const k of ['speed','languages','senses','damage_immunities','damage_resistances','condition_immunities','damage_vulnerabilities'])if(markup.test(m[k]))flag('markup',0,k);
   if(m._sourceWarning)flag('defense-conflict',4,m._sourceWarning);
   const facts=factTable[m.uuid.split('.').pop()];
   for(const [section,name] of facts?.restored||[])if(m[section]?.some(i=>i.name===name&&i.description))fixes.push([m.name,'restored',name]);
   for(const [,name,to] of facts?.moves||[])if(m[to].some(i=>i.name===name))fixes.push([m.name,to,name]);
   for(const [name,cost] of facts?.mythicCost||[])if(m.mythic_actions.some(i=>i.name===name&&i.cost===cost))fixes.push([m.name,'mythic-cost',name]);
   if(facts?.changes)for(const [field,[before,after]] of Object.entries(facts.changes)){
    if(m[field]===after)fixes.push([m.name,field]);
    else flag('stale-override',4,field);
   }
  }
  const all=sections.flatMap(k=>(m[k]||[]).map(i=>({...i,section:k})));
  const seen=new Set(),dcs=new Set(),hits=new Set();
  for(const i of all){
   count.entry++;
   const d=i.description||'',name=i.name||'',rawText=String(i._sourceDescription??d);
   const id=i.section+'|'+name+'|'+d;
   if(seen.has(id))flag('duplicate-ability',1,name);
   seen.add(id);
   if(!B.clean(d))flag('empty-ability',4,name);
   // Original English names in brackets (e.g. spells) can contain words like "self".
   const displayed=(own?B.clean(d):d).replace(/\[[a-z][a-z '-]*\]/gi,'');
   if(markup.test(displayed)||markup.test(B.clean(name)))flag('markup',0,name);
   if(unclosed(rawText))flag('html-balance',1,name);
   if(i.section==='features'&&/^(Мультиатака|Легендарные действия|Действия логова)$/i.test(name)
     ||i.section!=='features'&&/^Легендарное сопротивление/i.test(name)
     ||i.section!=='lair_actions'&&/^Логово:/i.test(name))flag('section',1,name);
   if(['legendary_actions','mythic_actions'].includes(i.section)&&!i.intro&&!(i.cost>0)&&!/^(?:Легендарные|Мифические) действия$/i.test(name))flag('cost',4,name);
   if(/бонус атаки не указан|урон не указан в экспорте|значение требует расчёта/i.test(d))flag('dynamic-attack',4,name);
   for(const [,v] of d.matchAll(/(?:СЛ|DC)\s*(\d+)/gi)){count.dc++;if(!/заклинания|колдовство/i.test(name)&&!['regional_effects','lair_actions'].includes(i.section))dcs.add(+v);if(+v<1||+v>35)flag('dc-range',1,[name,v]);}
   if(!/заклинания|колдовство/i.test(name))for(const [,v] of d.matchAll(/([+-]\d+)\s*к (?:броску|попаданию|атаке)/gi)){count.attack++;if(!['regional_effects','lair_actions'].includes(i.section))hits.add(+v);if(+v<-5||+v>25)flag('attack-range',1,[name,v]);}
   for(const [,ref,label] of rawText.matchAll(/@(?:UUID|Compendium)\[([^\]]+)\](?:\{([^}]+)\})?/g)){
    if(/(?:actors|monsters|bestiary)/i.test(ref)){
     if(!actorIds.has(ref.split('.').pop()))flag('monster-link',4,label||ref);
    }else if(/spells/i.test(ref)){
     count.spellRef++;
     if(!C.byId(spells,aliases,ref)&&!C.find(spells,aliases,label))flag('spell-link',4,label||ref);
    }
   }
   for(const [,href] of rawText.matchAll(/href=["']([^"']+)['"]/gi)){
    if(/^(https?:|#)/i.test(href))continue;
    if(!fs.existsSync(path.join(R.root,href)))flag('link',4,href);
   }
  }
  if(own)continue;
  for(const name of m.spells||[])if(!C.find(spells,aliases,name))flag('spell-missing',4,name);
  if(!m.spells?.length&&all.some(i=>/^(?:Заклинания|Врождённые заклинания|Колдовство)$/i.test(i.name)))flag('caster-review',4);
  for(const k of ['damage_resistances','damage_immunities','damage_vulnerabilities','condition_immunities']){
   const base=data.primary.get(m.name.toLowerCase())?.[k];
   const replacement=factTable[m.uuid.split('.').pop()]?.changes?.[k];
   if(base&&base!=='—'&&!m[k]&&!(replacement?.[0]&&replacement[1]===''&&m[k]===''))flag('defense-lost',4,k);
  }
  const x=source.get(m),s=source.srd(m),cache=snapshot.get(m.source?.book+'|'+H.norm(H.english(m)));
  if(cache&&H.number(cache.cr)===m.cr&&cache.hp===m.hp&&cache.stats?.every((v,i)=>v===m.stats[H.stats[i]].score))cached.push(m.name);
  if(s){
   srd.push(m.name);
   const srStats=['strength','dexterity','constitution','intelligence','wisdom','charisma'];
   for(const [index,k] of H.stats.entries())if(m.stats[k]?.score!==s[srStats[index]])flag('srd-'+k,4,s[srStats[index]]);
   if(s.hit_points!==m.hp||s.challenge_rating!==m.cr||s.xp!==m.xp||!s.armor_class.some(a=>a.value===m.ac)||s.proficiency_bonus!==m.profBonus)flag('srd-core',4,[s.hit_points,s.challenge_rating,s.xp,s.armor_class.map(a=>a.value)]);
   if(s.senses.passive_perception!==m.passivePerception)flag('srd-passive',4,s.senses.passive_perception);
   for(const [mode,label] of Object.entries(H.modes)){
    const n=parseInt(s.speed[mode]);if(n>0&&!m.speed.includes(label+' '+n+' '))flag('srd-speed',4,[mode,n]);
   }
  }
  if(!x)continue;
  const core={...Object.fromEntries(H.stats.map(k=>[k,m.stats[k]?.score])),hp:m.hp,cr:m.cr,passive:m.passivePerception};
  let checked=0;
  for(const [k,actual] of Object.entries(core)){
   const value=k==='cr'?H.number(x.cr):k==='hp'?x.hp?.average:x[k];
   if(!Number.isFinite(value))continue;
   checked++;
   if(actual!==value){
    const checked=k==='hp'&&m._hpReview?.decision==='value'&&m._hpReview.original===value;
    flag('source-'+k,checked?2:4,[actual,value]);
   }
  }
  if(x.ac?.some(a=>Number.isFinite(a.ac??a))){
   checked++;
   if(!x.ac.some(a=>(a.ac??a)===m.ac))flag('source-ac',4,[m.ac,x.ac.map(a=>a.ac??a)]);
  }
  if(checked){external.push(m.name);if(x.copied)subset.push(m.name);}
  if(!H.match(m,x))continue;
  matched.push(m.name);
  if(x.hp.formula&&B.parseHP(x.hp.formula)?.formula!==B.parseHP(m.hpFormula)?.formula){
   const checked=m._hpReview?.dice===B.parseHP(x.hp.formula)?.formula;
   flag('source-hp-formula',checked?2:4,x.hp.formula);
  }
  for(const [k,label] of Object.entries(H.modes)){
   const n=x.speed?.[k]?.number??x.speed?.[k];
   if(n>0&&!m.speed.includes(label+' '+n+' '))flag('source-speed',4,[k,n]);
  }
  if(x.speed?.canHover&&!/парени/.test(m.speed))flag('hover',4);
  for(const s of x.senses||[]){
   const [,k,n]=s.match(/^(\w+) (\d+)/)||[];
   if(n&&H.senses[k]&&!m.senses.includes(H.senses[k]+' '+n+' '))flag('source-senses',4,s);
  }
  for(const [k,field] of Object.entries({...H.defenses,vulnerable:'damage_vulnerabilities'})){
   for(const g of x[k]||[]){
    for(const t of g[k]||[g])if(damage[t]&&!damage[t].test(m[field].toLowerCase()))flag('source-defense',4,[field,t]);
    for(const [test,ru] of [[/nonmagical/,/не\s*маг/],[/silver/,/серебр/],[/adamantine/,/адамант/],[/dim light/,/тускл/]])if(test.test(g.note)&&!ru.test(m[field]))flag('source-condition',4,[field,g.note]);
   }
  }
  if(x.conditionImmune?.length&&!m.condition_immunities)flag('condition-immunity',4,x.conditionImmune);
  for(const [k,v] of Object.entries(x.save||{})){
   const label=abilities[H.stats.indexOf(k)];if(label&&!m.saves.includes(label+' '+v))flag('source-save',4,[k,v]);
  }
  for(const [k,v] of Object.entries(x.skill||{})){
   const label=B.skillLabels[k.replaceAll(' ','-')];if(label&&!m.skills.includes(label+' '+v))flag('source-skill',4,[k,v]);
  }
  for(const [k,field] of Object.entries({reaction:'reactions',legendary:'legendary_actions',mythic:'mythic_actions',bonus:'bonus_actions'}))if(x[k]?.length&&!m[field]?.some(i=>!i.intro))flag('source-section',x[k].every(i=>/form only/i.test(i.name))?2:4,k);
  const rules=['action','bonus','reaction','trait','legendary','mythic'].flatMap(k=>x[k]||[]);
  const refHits=new Set(rules.flatMap(i=>i.hit)),refDCs=new Set(rules.flatMap(i=>i.dc));
  if(refHits.size)for(const h of hits)if(!refHits.has(h))flag('source-attack',4,h);
  if(refDCs.size)for(const dc of dcs)if(!refDCs.has(dc))flag('source-dc',4,dc);
 }
 const dirs=fs.readdirSync(R.root,{withFileTypes:true}).filter(i=>i.isDirectory()&&!i.name.startsWith('.'));
 const empty=dirs.filter(dir=>!fs.readdirSync(path.join(R.root,dir.name)).length).map(d=>d.name);
 const allSources=[...new Set([...external,...srd])];
 const result={
  coverage:{raw:raw.monsters.length,catalogueRows:rows.length,details:stock.length,catalogue:catalogue.length,additional:custom.length,total:custom.length+stock.length,strahd:pack.strahd.length,express:pack.express.length,belozvon:pack.belozvon.length,txt:data.custom.length,...count},
  comparison:{external:allSources.length,srd:srd.length,book:external.length,partialCopies:subset.length,exact:matched.length,cachedOnlyCheck:cached.length,books:source.books.length},
  folders:{empty,duplicateLabels:[...new Set(folderList.filter((v,i)=>folderList.indexOf(v)!==i))],unreferencedLabels:[...new Set(folderList.filter(v=>!stock.some(m=>m.source?.book===v)))]},
  summons:{profiles:linked.size,restored:displayed.size-map.size,displayed:library.length+custom.length},
  hpReview:{original:hpTable.size,applied:stock.filter(m=>m._hpReview).length,linkedForms:fixes.filter(f=>f[1]==='hp-summon').length,decisions:tally([...hpTable.values()].map(r=>r.decision))},
  flags:{total:issues.length,records:new Set(issues.map(x=>x.name)).size,byLevel:tally(issues.map(i=>i.level)),byKind:tally(issues.map(i=>i.kind))},
  applied:tally(fixes.map(f=>f[1]))
 };
 console.log(JSON.stringify(result,null,2));
 if(process.argv.includes('--review')){
  if(source.books.length!==49)throw Error('Use all 49 cached books before updating the published issue list');
  const grouped=new Map();
  for(const {name,kind,level,detail} of issues){
   if(!grouped.has(name))grouped.set(name,[]);
   grouped.get(name).push([kind,level,detail]);
  }
  const value={...result,columns:['kind','confidence','detail'],issues:Object.fromEntries(grouped),fixes};
  fs.writeFileSync(path.join(__dirname,'bestiary-review.json'),JSON.stringify(value)+'\n');
 }
 const out=param('--out');
 if(out)fs.writeFileSync(out,JSON.stringify({...result,external:allSources,matched,srd,subset,cached,issues,fixes},null,2)+'\n');
}
run().catch(error=>{console.error(error);process.exitCode=1;});

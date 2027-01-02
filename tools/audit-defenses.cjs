#!/usr/bin/env node
// Reads only the bundled 2014 catalogue and an offline facts cache.
// node tools/audit-defenses.cjs ../best-expanded [--out ../review-defenses.json]
'use strict';
const fs=require('node:fs');
const R=require('./bestiary-runtime.cjs'),H=require('./bestiary-facts.cjs'),C=require('../combat-rules.js');
const types={acid:'кислота',bludgeoning:'дробящий',cold:'холод',fire:'огонь',force:'силовое поле',lightning:'электричество',necrotic:'некротический',piercing:'колющий',poison:'яд',psychic:'психический',radiant:'излучение',slashing:'рубящий',thunder:'звук'};
const dragon=['acid','cold','fire','lightning','poison'];
// Cross-checked with each item's *own* rules, separately from the monster's
// printed summary. Halaster's scepter, for example, grants two resistances.
const items={
 'Duchess Brimskarda':Object.keys(types),'Xanathar':['force'],'Kasimir Velikov':['cold'],'Klauth':['cold'],
 'Duke Zalto':['lightning'],'Drannin Splithelm':['cold'],'Lesser Mummy Lord':['fire'],
 'Rath Modar':['fire'],'Avarice':['cold'],'Maggie Keeneyes (Tier 3)':['psychic'],
 'Halaster Blackcloak':['fire','lightning'],'Holga Kilgore':['lightning']
};
const labels={
 'silver':/серебр/iu,'adamantine':/адамант/iu,'dim light':/тускл/iu,
 'nonmagical':/не\s*маг/iu,'metal weapons':/металл/iu,'magic weapons':/магическ/iu,
 'that is nonmagical':/источник/iu,'stoneskin':/каменн/iu,
 'mask of the Dragon Queen':/маск/iu,'Ring of Winter':/кольц/iu,'one of the following':/одному из/iu,
 'Earth only':/земл/iu,'Air only':/воздух/iu,'Fire only':/огненн/iu,'Water only':/вод/iu,
 'Chromatic and Metallic Only':/цветн/iu,'Gem Only':/самоцвет/iu
};
const hasRule=x=>['resist','immune'].some(k=>x?.[k]?.some(t=>typeof t==='object'));
const hasLocal=m=>Object.values(H.defenses).some(key=>m[key]?.split(/[;,]/).some(s=>s.trim()&&!C.types.includes(s.trim().toLowerCase())));
function inspect(m,x){
 const issues=[],probes=[],notes=[];
 for(const [k,field] of Object.entries(H.defenses)){
  const protectedTypes=new Set(),fixed=new Set(),value=m[field]||'';
  function visit(entry,qualified=false){
   if(typeof entry==='string'){(qualified?protectedTypes:fixed).add(entry);return;}
   if(entry.special){
    if(entry.special==='damage from spells')Object.keys(types).forEach(t=>protectedTypes.add(t));
    else if(/animated breath|Dragon's Resistance|draconic essence/.test(entry.special))dragon.forEach(t=>protectedTypes.add(t));
    else issues.push([k,'unknown-special']);
    return;
   }
   const note=[entry.note,entry.preNote].filter(Boolean).join(' ');
   if(note)notes.push(note);
   for(const [phrase,pattern] of Object.entries(labels)){
    if(note.includes(phrase)&&!pattern.test(value))issues.push([k,'missing-condition',phrase]);
   }
   if(!entry[k])issues.push([k,'unknown-group']);
   for(const t of entry[k]||[])visit(t,true);
  }
  for(const entry of x[k]||[])visit(entry);
  // The genasi trait survives independently of the archmage's spell.
  if(k==='resist'&&x.source==='CM'&&x.name==='Zikran')fixed.add('acid');
  if(k==='resist'&&items[x.name]){
   for(const t of items[x.name]){fixed.delete(t);protectedTypes.add(t);}
   if(!/кольцо|посох|зелья|скипетр|доспех|топор/i.test(value))issues.push([k,'missing-item']);
  }
  // Check each field in isolation: an immunity must not hide an accidental
  // unconditional resistance on the same monster. Use the actual damage code.
  if(!protectedTypes.size)continue;
  for(const t of new Set([...protectedTypes,...fixed])){
   const ru=types[t];
   if(!ru){issues.push([k,'unknown-type',t]);continue;}
   const answer=C.damage(11,1,ru,{[field]:value});
   const expected=fixed.has(t)?(k==='resist'?5:0):11;
   probes.push([k,t,expected,answer.amount]);
   if(answer.amount!==expected)issues.push([k,'wrong-amount',t,expected,answer.amount]);
   else if(expected===11&&!answer.reasons.includes('проверьте условия'))issues.push([k,'no-review',t]);
  }
 }
 return {probes,issues,notes};
}

// Audit only. A reduced-threat template or a level-dependent stat block must
// never enable general rewriting of a creature's fields.
function additional(m,x,source){
 if(!x||!m._foundryRaw||m._customMonster||m._supplementPack||m.source?.rules!=='2014'||
    x.source!==m.source.book||x.name!==H.english(m))return;
 if(x.source==='TftYP'&&x.copied&&x.templates&&x.base?.source==='MM'&&
    x.name==='Reduced-Threat '+x.base.name&&m._hpReview?.decision==='half'&&
    !x.otherMods.length&&[x.coreMods,x.hpMod,x.defenseMods].every(obj=>!Object.keys(obj).length)){
  const base=source.get({name:x.base.name,source:{book:'MM'}});
  if(!base||base.copied||base.hp?.average!==m._hpReview.parentHP||x.hp||x.immune||x.resist)return;
  const rule={...base,...x,copied:false,hp:{average:Math.floor(base.hp.average/2)}};
  if(H.match(m,rule))return {rule,kind:'reduced'};
 }
 if(x.copied||!['TCE','FTD','BMT'].includes(x.source)||x.cr!=null||m.cr!==0||
    !x.hp?.special?.includes('level')||!H.stats.every(k=>x[k]===m.stats?.[k]?.score))return;
 if(x.name==='Homunculus Servant'){
  if(m.hp!==0||m.ac!==13||!x.hp.special.startsWith('1 + your Intelligence modifier + your artificer level'))return;
 }else if(x.name==='Dancing Item'){
  if(m.hp!==10||m.ac!==16||x.hp.special!=='10 + five times your bard level')return;
 }else if(m._hpReview?.decision!=='scaling'||m._hpReview.rule?.base!==m.hp)return;
 if(x.name==='Drake Companion'){
  if(x.source!=='FTD'||x.hp.special.indexOf('5 + five times your ranger level')!==0||
     !x.immune?.[0]?.special?.includes('draconic essence')||!m.features.some(f=>f.name==='Сущность дракона'))return;
 }else if((x.ac[0].ac??parseInt(x.ac[0].special))!==m.ac)return;
 return {rule:x,kind:'companion'};
}

// Include types which should be entirely absent, even on a form with no
// listed damage defenses. Do not mix these checks into the conditional count.
function matrix(m,x){
 const issues=[];
 for(const [k,field] of Object.entries(H.defenses)){
  const fixed=(x[k]||[]).filter(t=>typeof t==='string');
  for(const [type,ru] of Object.entries(types)){
   const expected=fixed.includes(type)?(k==='resist'?5:0):11;
   const actual=C.damage(11,1,ru,{[field]:m[field]}).amount;
   if(actual!==expected)issues.push([k,type,expected,actual]);
  }
 }
 return issues;
}

async function audit(folder){
 const source=H.sources(folder);
 if(source.books.length!==49)throw Error('Use all 49 books, cache format 2');
 const {map,primary,catalogue}=await R.load({ignoreHP:true}),manifest=R.json('bestiary-facts.json');
 // Scope the audit to stock cards, before independently generated forms.
 require('../bestiary-hp').apply(map,catalogue,R.json('bestiary-hp.json'));
 const expanded=[];
 const rows=[],summary={total:map.size,linked:0,conditional:0,byKind:{},probes:0,issues:0,fields:{resist:0,immune:0}};
 for(const m of map.values()){
  const x=source.get(m),verified=H.defenseMatch(m,x,source)||additional(m,x,source);
  if(['reduced','companion','summon'].includes(verified?.kind)){
   const issues=matrix(m,verified.rule);
   expanded.push({name:m.name,book:x.source,kind:verified.kind,issues});
   summary.issues+=issues.length;
  }
  if(verified)summary.linked++;
  const raw=primary.get(m.name.toLowerCase()),lost=raw?.damage_resistances&&raw.damage_resistances!=='—'&&!m.damage_resistances;
  const entry=manifest[m.uuid?.split('.').pop()],changes={};
  for(const [k,v] of Object.entries(H.defenses)){
   const pair=entry?.changes?.[v];
   if(pair&&m[v]===pair[1]){changes[k]=pair;summary.fields[k]++;}
  }
  const rule=verified?.rule||x;
  if(!hasRule(rule)&&!hasLocal(m)&&!lost&&!items[rule?.name]&&!Object.keys(changes).length)continue;
  let kind=verified?.kind||(x?'partial':'unmatched');
  if(m.name.endsWith(' / Galvan'))kind='reconstruction';
  if(m.name.endsWith(' / Rezmir'))kind='listed-immunity';
  const check=verified&&!['reconstruction','listed-immunity'].includes(kind)?inspect(m,verified.rule):null;
  if(check?.probes.length){
   summary.probes+=check.probes.length;
   summary.conditional++;
  }
  summary.byKind[kind]=(summary.byKind[kind]||0)+1;
  if(check?.issues.length)summary.issues+=check.issues.length;
  rows.push({name:m.name,book:m.source?.book,kind,base:rule?.base?.name,
   resist:m.damage_resistances,immune:m.damage_immunities,changes,
   warning:m._sourceWarning,checks:check?.probes.length,issues:check?.issues});
 }
 summary.expanded={cards:expanded.length,probes:expanded.length*2*Object.keys(types).length};
 return {summary,rows,expanded};
}
module.exports={audit,inspect,additional,matrix};
if(require.main===module)audit(process.argv[2]).then(result=>{
 console.log(JSON.stringify(result.summary,null,2));
 const out=process.argv.indexOf('--out');
 if(out>=0)fs.writeFileSync(process.argv[out+1],JSON.stringify(result,null,2)+'\n');
 if(result.summary.issues)process.exitCode=1;
});

// Narrow, reviewed 2014 rules only. This module runs while building the
// manifest, never on a player's or DM's browser data.
'use strict';
const fields={resist:'damage_resistances',immune:'damage_immunities'};
const physical='дробящий, колющий, рубящий';
const attacks=' от немагических атак';
const nonmagic=' от немагических источников';
const silver=' (кроме посеребрённого оружия)';
const adamant=' (кроме адамантинового оружия)';
const id=m=>m.uuid?.split('.').pop();
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const conditions={
 'from nonmagical attacks':attacks,
 'that is nonmagical':nonmagic,
 "from nonmagical attacks that aren't silvered":attacks+silver,
 'from nonmagical attacks not made with silvered weapons':attacks+silver,
 "from nonmagical attacks that aren't adamantine":attacks+adamant,
 'from nonmagical attacks not made with adamantine weapons':attacks+adamant,
 "from nonmagical attacks that aren't adamantine or silvered":attacks+silver+adamant,
 'from nonmagical attacks while in dim light or darkness':attacks+' только в тусклом свете или темноте'
};

// Resolve one level of inheritance. Omitted fields inherit, explicit fields
// override. Reject unknown modifiers instead of assuming their effects.
function inherited(x,source){
 if(!x.base?.name||!x.base.source||x.templates||x.otherMods?.includes('_')||
    Object.keys(x.hpMod||{}).length||Object.keys(x.coreMods||{}).length)return;
 const base=source?.get({name:x.base.name,source:{book:x.base.source}});
 if(!base||base.copied)return;
 const obj={...base,...x,copied:false};
 for(const [k,mod] of Object.entries(x.defenseMods||{})){
  if(!['resist','immune'].includes(k))continue;
  if(!['appendArr','removeArr'].includes(mod.mode))return;
  const items=[].concat(mod.items);
  if(mod.mode==='appendArr')obj[k]=[...(obj[k]||[]),...items];
  else obj[k]=(obj[k]||[]).filter(g=>!items.includes(g));
 }
 return obj;
}
function resolve(m,x,source,h){
 if(!m._foundryRaw||m._customMonster||m.source?.rules!=='2014')return;
 if(h.match(m,x))return {rule:x,kind:'direct'};
 if(!x&&id(m)==='yw28xOvIKUjpwm9l'&&h.book(m)==='PaBTSO'&&h.english(m)==='Agatha'){
  // PaBTSO chapter 3 uses the MM banshee rather than a separate stat block.
  const base=source?.get({name:'Banshee',source:{book:'MM'}});
  if(base&&!base.copied&&m.ac===12){
   const rule={...base,name:'Agatha',source:'PaBTSO',base:{name:base.name,source:base.source}};
   if(h.match(m,rule))return {rule,kind:'named-base'};
  }
 }
 if(!x||x.source!==h.book(m)||h.norm(x.name)!==h.norm(h.english(m)))return;
 if(x.copied){
  const rule=inherited(x,source);
  if(h.match(m,rule))return {rule,kind:'inherited'};
  // These templates also modify non-defense data. Only translate labels
  // already present, and require the spell to occur in the local spell list.
  if(['w8yCkBiksunKLz7Y','KtgkhrmISibJwKRU','Y6Y7OsUOGVWMFwNc'].includes(id(m))&&
     x.base?.name==='Archmage'&&x.base.source==='MM'&&!x.resist&&!x.defenseMods?.resist&&
     m.features?.some(f=>/каменная кожа/i.test(f.description))){
   const base=source?.get({name:'Archmage',source:{book:'MM'}});
   const checked={...base,...x,copied:false};
   if(base&&!base.copied&&h.match(m,checked))return {rule:checked,kind:'spell-label'};
  }
  return;
 }
 // Summons have no fixed CR or HP in the rules. Check base HP, spell level
 // and AC formula, as well as all six scores. Never relax the general matcher.
 const summons={E3jWvR4z9IMR3VzF:['FTD','Draconic Spirit',14,5],LmzNg1HMX0qOjzE2:['TCE','Elemental Spirit',11,4]};
 const spec=summons[id(m)];
 if(spec&&x.source===spec[0]&&x.name===spec[1]&&m.ac===spec[2]&&m.hp===50&&m.cr===0&&x.cr==null&&
    x.hp?.special?.startsWith('50 + 10 for each spell level above '+spec[3]+'th')&&
    x.ac?.[0]?.special?.startsWith(m.ac+' + the level of the spell')&&h.stats.every(k=>x[k]===m.stats?.[k]?.score)){
  return {rule:x,kind:'summon'};
 }
 // This printing and the export differ on Constitution. Require both exact
 // values, AC, HP, CR and the other five scores for this specific defense.
 if(id(m)==='UHe057GK3ZNs7vce'&&x.source==='MPMM'&&x.name==='Water Elemental Myrmidon'&&
    x.con===16&&m.stats.con.score===15&&m.ac===18&&x.ac?.[0]?.ac===18&&m.hp===127&&m.cr===7&&
    h.match(m,{...x,con:15}))return {rule:x,kind:'manual-core'};
}

function correct(m,{rule:x},result,changes){
 const put=(k,before,after)=>{
  const field=fields[k];
  if(m[field]===before&&before!==after)changes[field]=[before,after];
 };
 const equipment=rx=>m.features?.some(f=>rx.test(f.description));
 for(const [k,field] of Object.entries(fields)){
  const current=m[field];
  const group=x[k]?.find(g=>Array.isArray(g?.[k])&&
   ['bludgeoning/piercing/slashing','piercing/slashing'].includes(g[k].slice().sort().join('/')));
  if(!group||!current)continue;
  if(group.preNote==='nonmagical'&&group.note==='(from stoneskin)'&&current.includes('с каменной кожей')){
   put(k,current,current.replace(physical+'; ',''));
   continue;
  }
  const suffix=conditions[group.note];
  if(!suffix||group.preNote)continue;
  const label=group[k].length===3?physical:'колющий, рубящий';
  // The matcher never manufactures new types for the likes of the xorn.
  for(const previous of [label,label+silver,label+adamant,label+attacks]){
   if(current!==previous&&!current.endsWith('; '+previous))continue;
   if(previous!==label&&!suffix.includes(previous.slice(label.length))&&suffix!==nonmagic)continue;
   const prefix=current.slice(0,-previous.length).replace(/(?:^|; )silver; /,'; ');
   put(k,current,prefix+label+suffix);
  }
 }
 if(x.resist?.some(g=>g.special?.includes("matching the animated breath's form"))){
  put('resist','','Урон, соответствующий форме существа (кислота, холод, огонь, электричество или яд)');
 }
 // Unusual cases verified individually. UUID, old field and the source
 // fingerprint must still match. See DEFENSE_AUDIT.md for cross-checks.
 switch(id(m)){
  case 'ro302BssEr5jYrCe':
  case 'w8yCkBiksunKLz7Y':
   put('resist','damage from spells, немагический дробящий, колющий, and рубящий (from stoneskin)','урон от заклинаний; немагический дробящий, колющий и рубящий урон (с каменной кожей)');
   break;
  case 'KtgkhrmISibJwKRU':
   put('resist','урон от заклианний, дробящий, колющий, режущий от немагических атак (каменная кожа)','урон от заклинаний; немагический дробящий, колющий и рубящий урон (с каменной кожей)');
   break;
  case 'Y6Y7OsUOGVWMFwNc':
   put('resist','кислота; кислота, урон от заклинаний; немагический дробящий, колющий, режущий урон (от каменной кожи).','кислота; урон от заклинаний; немагический дробящий, колющий и рубящий урон (с каменной кожей)');
   break;
  case 'yxF7DEiMyOlclZqk': // MM, Kraken
   if(!x.resist?.length&&x.immune?.[0]==='lightning'&&x.immune[1]?.note==='from nonmagical attacks'){
    put('resist','холод','');
    put('immune','электричество; звук','электричество; '+physical+attacks);
   }
   break;
  case 'oJCdEHN24EFlOCHA': // MCV2DC, Dream Eater
   if(same(x.immune,['psychic'])&&x.resist?.length===1&&x.resist[0].note==='from nonmagical attacks'){
    put('resist','холод; огонь; электричество; '+physical+attacks,physical+attacks);
    put('immune','яд','психический');
   }
   break;
  case 'EDvbc38pSJskh5bT': // MPMM, Spirit Troll
   if(x.immune?.[0]?.note==='from nonmagical attacks'&&x.immune[0].immune.includes('piercing')){
    put('immune','излучение; дробящий, рубящий'+attacks,physical+attacks);
    result.warning='Тролль-дух, MPMM, с. 247. Для немагических атак в печатной версии указано сопротивление, в электронных справочниках встречается иммунитет. Выберите вариант своей книги.';
   }
   break;
  case 'fhOTibJUm0ofzIW8': // WDMM, Lava Child
   if(x.immune?.[1]?.note==='from metal weapons')put('immune','огонь; '+physical+'; дробящему, колющему и режущему урону от оружия из металла','огонь; '+physical+' от металлического оружия');
   break;
  case 'x9xIx2hbNP3ZDxTA': // VGM, not the MPMM warlock
   if(same(x.resist?.[0]?.resist,['slashing'])&&x.resist[0].note.includes('silvered'))put('resist','дробящий, колющий и рубящий урон от немагических атак, а также от немагического оружия, которое при этом не посеребрено','рубящий'+attacks+silver);
   break;
  case 'ARo3Pfv46dOrXsZM':
   if(x.resist?.[0]?.note==='from nonmagical attacks')put('resist','дробящий от немагических атак; дробящий from немагический attacks','дробящий'+attacks);
   break;
  case 'E3jWvR4z9IMR3VzF':
   if(x.resist?.[1]?.note==='(Gem Only)')put('resist','кислота; холод; огонь; электричество; яд; силовое поле; некротический; психический; излучение; звук; (Только цветной и металлический): кислота, огонь, холод, молния, яд. (Только самоцветный): гром, лучистый, некротический, психический, силовой.','кислота, холод, огонь, электричество, яд (только цветной или металлический дракон); силовое поле, некротический, психический, излучение, звук (только самоцветный дракон)');
   break;
  case 'LmzNg1HMX0qOjzE2':
   if(x.resist?.[1]?.note==='(Earth only)')put('resist','электричество; звук; кислота; колющий, рубящий; молния и гром (только воздух), колющие и режущие (только земля), кислота (только вода)','электричество, звук (только воздух); колющий, рубящий (только земля); кислота (только вода)');
   if(x.immune?.[1]?.note==='(Fire only)')put('immune','яд; огонь; огонь (только Огонь)','яд; огонь (только огненная форма)');
   break;
  case 'l19lJyeCndqxztDg':
   if(x.resist?.[0]?.preNote?.includes('mask of the Dragon Queen'))put('resist','Пока надета маска королевы драконов: кислота, холод, молния, яд, и дробящий; колющий; режущий от немагических атак','кислота, холод, электричество, яд (пока надета маска Королевы драконов); '+physical+attacks+' (пока надета маска Королевы драконов)');
   break;
  case 'ZsAxFEzLM0EGmncl':
   if(x.resist?.[0]?.note?.includes('ruidium armor')&&equipment(/руидиевый доспех/i))put('resist','психический; психическое (предоставляется руидиевой броней)','психический (пока надет руидиевый доспех)');
   break;
  case 'Q4KDVpnwmiGCvgkY':
   // The item's own rule puts *both* damage types behind attunement.
   if(x.resist?.[1]?.note?.includes('blast scepter')&&equipment(/скипетр/i))put('resist','огонь; электричество; Молния, предоставляемый "скипетром взрывов", см "Особое снаряжение"','огонь, электричество (при настройке на скипетр взрывов)');
   break;
  case 'JNkaGRKV37XbPyce':
   if(x.resist?.[0]?.note?.includes('darksteel greataxe')&&equipment(/топор из тёмной стали/i))put('resist','электричество','электричество (пока при ней двуручный топор из тёмной стали)');
   break;
  case '3v9tmX3ZiyVk07R8':
   if(equipment(/зелье неуязвимости/i))put('resist','','весь урон в течение 1 минуты после приёма зелья неуязвимости');
   break;
  case 'aP1SJvOE3HXOn0oM':
   if(x.resist?.[0]?.preNote?.includes('ring of force resistance')&&equipment(/кольцо устойчивости \(сила\)/i))put('resist','','силовое поле (пока надето кольцо сопротивления и действует настройка)');
   break;
  case 'pFwTQIVvU9aTQOgu':
   if(equipment(/кольцо теплоты/i))put('resist','','холод (пока надето кольцо теплоты и действует настройка)');
   break;
  case 'vdf0EYHosHyRAxie':
   if(equipment(/кольцо устойчивости \(холод\)/i))put('resist','','холод (пока надето кольцо сопротивления и действует настройка)');
   break;
  case 'SN3F64oNu9ikRI71':
   if(equipment(/кольцо устойчивости \(молния\)/i))put('resist','электричество','электричество (пока надето кольцо сопротивления и действует настройка)');
   break;
  case 'BCOTbzDIbyPZq48X':
   if(equipment(/кольцо устойчивости \(холод\)/i))put('resist','холод; яд','яд; холод (пока надето кольцо сопротивления и действует настройка)');
   break;
  case '7OMhl8oKwJ7E46mR':
   if(equipment(/кольцо устойчивости \(огонь\)/i))put('resist','огонь','огонь (пока надето кольцо сопротивления и действует настройка)');
   break;
  case 'V8Ge3ctIrjlWoUT7':
   if(equipment(/посохом мороза/i))put('resist','холод; огонь','огонь; холод (пока держит посох мороза и действует настройка)');
   break;
  case 'GbeLFs1TNWKCzh64':
   if(equipment(/посох огня/i))put('resist','','огонь (пока держит посох огня и действует настройка)');
   break;
 }
}
module.exports={resolve,correct,fields};

(function(root){
'use strict';
const keys=['str','dex','con','int','wis','cha'];
const scalar=v=>v && typeof v==='object'?v.value:v;
function number(v,fallback=0){v=scalar(v);return v!==''&&v!=null&&Number.isFinite(Number(v))?Number(v):fallback;}
// Arithmetic parser: no eval, JavaScript execution or property access.
function expression(input,vars={}){
 if(typeof input==='number')return input;
 let text=String(scalar(input)??'').trim().replace(/−/g,'-').replace(/\[([\w.]+)\]/g,(_,key)=>{key=key.toUpperCase();if(!Object.hasOwn(vars,key))throw Error('Неизвестная переменная '+key);return '('+vars[key]+')';});
 const tokens=text.match(/\d+(?:\.\d+)?|[A-Za-z]+|>=|<=|==|!=|[><()+*/%,−-]/g)||[];
 if(tokens.join('')!==text.replace(/\s/g,''))throw Error('Неподдерживаемая формула '+text);
 let i=0;
 const functions={min:Math.min,max:Math.max,floor:Math.floor,ceil:Math.ceil,round:Math.round,abs:Math.abs,if:(condition,yes,no)=>condition?yes:no};
 function atom(){const token=tokens[i++];if(token==='+'||token==='-')return (token==='-'?-1:1)*atom();if(token==='('){const n=compare();if(tokens[i++]!==')')throw Error('Скобки');return n;}if(Object.hasOwn(functions,token)){if(tokens[i++]!=='(')throw Error('Функция');const args=[compare()];while(tokens[i]===','){i++;args.push(compare());}if(tokens[i++]!==')')throw Error('Скобки');return functions[token](...args);}if(token!=null&&/^\d/.test(token))return Number(token);throw Error('Неверная формула');}
 function mul(){let n=atom();while(['*','/','%'].includes(tokens[i])){const op=tokens[i++],r=atom();n=op==='*'?n*r:op==='/'?n/r:n%r;}return n;}
 function add(){let n=mul();while(['+','-'].includes(tokens[i])){const op=tokens[i++],r=mul();n=op==='+'?n+r:n-r;}return n;}
 function compare(){
  const left=add(),op=tokens[i];
  if(!['<','>','<=','>=','==','!='].includes(op))return left;
  i++;const right=add();
  return Number({'<':left<right,'>':left>right,'<=':left<=right,'>=':left>=right,'==':left===right,'!=':left!==right}[op]);
 }
 const result=compare();if(i!==tokens.length||!Number.isFinite(result))throw Error('Неверная формула');return result;
}
function variables(data){const v={LVL:number(data.info?.level,1),LEVEL:number(data.info?.level,1),PB:number(data.proficiency,2),PROF:number(data.proficiency,2)};for(const key of keys){v[key.toUpperCase()]=Math.floor((number(data.stats?.[key]?.score,10)-10)/2);v[key.toUpperCase()+'_SCORE']=number(data.stats?.[key]?.score,10);}return v;}
function spellAbility(data){const base=data.spellsInfo?.base;const aliases={интеллект:'int',мудрость:'wis',харизма:'cha',intelligence:'int',wisdom:'wis',charisma:'cha'};const value=String(base?.code||scalar(base)||'cha').toLowerCase().trim();return keys.includes(value)?value:aliases[value]||'cha';}
const skillStats={
 athletics:'str',acrobatics:'dex','sleight of hand':'dex',stealth:'dex',arcana:'int',
 history:'int',investigation:'int',nature:'int',religion:'int','animal handling':'wis',
 insight:'wis',medicine:'wis',perception:'wis',survival:'wis',deception:'cha',
 intimidation:'cha',performance:'cha',persuasion:'cha'
};
const rank=v=>Math.min(2,Math.max(0,number(v)));
const present=v=>scalar(v)!=null&&String(scalar(v)).trim()!=='';
function active(d,b){
 if(!b||typeof b.target!=='string'||b.disabled||b.included||b.conditional?.default===false)return false;
 const s=b.source;
 if(s?.kind==='effect')return Array.isArray(d.effects)&&d.effects.some(e=>e.id===s.refId&&!e.disabled);
 if(s?.kind==='attunement')return Array.isArray(d.attunementsList)&&d.attunementsList.some(a=>a.id===s.refId&&a.checked);
 return true;
}
function calculator(d,warnings){
 const layers=(Array.isArray(d.bonuses)?d.bonuses:[]).filter(b=>active(d,b)).map(b=>{
  const mode=b.mode||(b.kind==='override'?'set':'add');
  // LSS uses 'set' both as the base and as a final override (priority 100).
  const priority=b.priority??(b.kind==='override'?100:mode==='set'?0:mode==='add'?10:20);
  return {...b,mode,priority};
 }).sort((a,b)=>a.priority-b.priority);
 const used=new Set();
 function read(v,fallback){
  if(!present(v))return fallback;
  try{return expression(v,variables(d));}catch(e){warnings.push(e.message);return fallback;}
 }
 function apply(target,base){
  const targets=Array.isArray(target)?target:[target];
  targets.forEach(t=>used.add(t));
  let value=base;
  for(const b of layers){
   if(!targets.includes(b.target)||['advantage','disadvantage'].includes(b.mode))continue;
   const input=present(b.expr)?b.expr:b.value;
   if(!present(input))continue;
   try{
    const n=expression(input,variables(d));
    switch(b.mode){
     case 'add':value+=n;break;
     case 'set':value=n;break;
     case 'upgrade':case 'max':value=Math.max(value,n);break;
     case 'downgrade':case 'min':value=Math.min(value,n);break;
     case 'multiply':value*=n;break;
     default:throw Error('Режим '+b.mode);
    }
   }catch(e){warnings.push(b.target+': '+e.message);}
  }
  return value;
 }
 return {apply,read,used,layers};
}
// Re-evaluate raw numeric inputs, never the totals returned by an earlier call.
function derived(d,calc,ability=spellAbility(d)){
 const {apply,read}=calc,raw=d._trackerBase,v=variables(d),attack=v.PROF+v[ability.toUpperCase()];
 const result={
  ac:apply('ac',read(raw.ac,10+v.DEX)),shield:apply('shield',read(raw.shield,2)),
  hp:apply('hp.max',read(raw.hp,0)+number(d.vitality['hp-max-bonus'])),
  speed:apply('speed.walk',read(raw.speed,30)),
  initiative:apply(['initiative','check.all','stat.dex.check'],read(raw.initiative,v.DEX)),
  spellAttack:apply(['spell.attack','spellAttack','attack.all'],read(d.spellsInfo?.mod,attack)),
  spellDC:apply(['spell.dc','spellDC'],read(d.spellsInfo?.save,8+attack))
 };
 result.spellAttack=read(d.spellsInfo?.mod?.customModifier,result.spellAttack);
 result.spellDC=read(d.spellsInfo?.save?.customModifier,result.spellDC);
 for(const [group,fields] of [['save',d.saves],['skill',d.skills]]){
  for(const [key,field] of Object.entries(fields)){
   const stat=group==='save'?key:field.baseStat||skillStats[key];
   if(!keys.includes(stat))continue;
   const natural=v[stat.toUpperCase()]+rank(field.isProf)*v.PROF;
   const target=group+'.'+key;
   const bonus=read(field.bonusExpr,number(raw.bonus[target]));
   const total=apply(group==='save'?[target,'save.all']:[target,'stat.'+stat+'.check','check.all'],natural+bonus);
   const resolved=read(field.customModifier,total);
   field.bonus=resolved-natural;
   if(group==='skill'&&['perception','investigation','insight'].includes(key)){
    field._passiveExtra=read(field.customPassive,apply('passive.'+key,10+resolved))-10-resolved;
   }
  }
 }
 return result;
}
function refresh(hero){
 const d=hero.heroData,h=hero.heroControls;
 if(!d?._trackerBase||!h)return;
 const signature=[h.spellAbility,h.proficiency,...keys.map(k=>hero.stats[k].score),...Object.values(d.skills).map(x=>x.isProf),...keys.map(k=>d.saves[k].isProf)].join('/');
 if(h.lssSignature===signature)return;
 h.lssSignature=signature;
 const data={...d,stats:hero.stats,proficiency:h.proficiency};
 const previous=h.lssValues||d._trackerInitial,next=derived(data,calculator(data,[]),h.spellAbility);
 if(!previous)return;
 const standard=h.proficiency+hero.stats[h.spellAbility].mod;
 // Keep edits made in the tracker as offsets from the sheet.
 const delta=(key)=>next[key]-previous[key];
 if(h.acFormula)h.baseAc+=delta('ac');
 if(Number.isFinite(hero.speed))hero.speed=Math.max(0,hero.speed+delta('speed'));
 if(Number.isFinite(hero.maxHp)&&delta('hp'))hero.maxHp=Math.max(1,hero.maxHp+delta('hp'));
 h.shieldBonus=next.shield;
 h.initiativeExtra+=delta('initiative')-(hero.stats.dex.mod-previous.dex);
 h.spellAttackExtra+=delta('spellAttack')-(standard-previous.standard);
 h.spellDcExtra+=delta('spellDC')-(standard-previous.standard);
 h.lssValues={...next,dex:hero.stats.dex.mod,standard};
}
function resolve(source){
 const d=structuredClone(source);if(d._trackerLssResolved)return d;
 d.stats||={};d.vitality||={};d.saves||={};d.skills||={};
 const warnings=[],calc=calculator(d,warnings),{apply,read,layers,used}=calc;
 const level=Math.max(1,number(d.info?.level,1));
 const proficiency=number(d.proficiencyCustom)||number(d.proficiency)||2+Math.floor((level-1)/4);
 d.proficiency=apply('proficiency',proficiency);
 for(const key of keys){
  if(typeof d.stats[key]!=='object'||!d.stats[key])d.stats[key]={score:number(d.stats[key],10)};
  const stat=d.stats[key];stat.score=apply('stat.'+key+'.score',number(stat.score,10));stat.modifier=Math.floor((stat.score-10)/2);
  const save=d.saves[key]||={};
  const trained=rank(apply('prof.save.'+key,rank(save.isProf)));
  save.isProf=trained===2?2:!!trained;
 }
 for(const [key,baseStat] of Object.entries(skillStats)){
  const skill=d.skills[key]||={baseStat};
  skill.baseStat||=baseStat;
  skill.isProf=rank(apply('prof.skill.'+key,rank(skill.isProf)));
 }
 const v=d.vitality;
 const raw=d._trackerBase={
  ac:scalar(v.ac),hp:scalar(v['hp-max']),shield:scalar(v.shield?.mod),
  initiative:scalar(v.initiative??d.initiative),speed:scalar(v.speed),bonus:{}
 };
 for(const [group,fields] of [['save',d.saves],['skill',d.skills]])for(const [key,field] of Object.entries(fields))if(field.bonus!=null)raw.bonus[group+'.'+key]=number(field.bonus);
 const vars=variables(d),initial=d._trackerInitial=derived(d,calc);
 initial.dex=vars.DEX;initial.standard=vars.PROF+vars[spellAbility(d).toUpperCase()];
 d._trackerAcFormula=String(raw.ac??'').includes('[')?raw.ac:(!present(raw.ac)?'10+[DEX]':layers.some(b=>b.target==='ac'&&b.expr)?'LSS':null);
 d._trackerAcExtra=0;
 d._trackerUsesConHp=/\[CON\]/i.test(String(raw.hp))||layers.some(b=>b.target==='hp.max'&&/\[CON\]/i.test(String(b.expr)));
 v.ac={value:initial.ac};v['hp-max']={value:initial.hp};v.speed={value:initial.speed};
 v.shield={value:scalar(v.shield)===true,mod:initial.shield};
 d._trackerSpellAttack=initial.spellAttack;d._trackerSpellDc=initial.spellDC;
 d._trackerInitiative=initial.initiative;
 for(const [field,prefix] of [['spells','spellSlot.'],['spellsPact','pactSlot.']]){
  const slots=d[field]||={};
  for(let level=1;level<=9;level++){
   const key='slots-'+level,slot=slots[key]||{},max=apply(prefix+level,number(slot));
   if(max>0||key in slots)slots[key]={...slot,value:Math.max(0,max)};
  }
 }
 for(const w of d.weaponsList||[]){
  const abilityMod=vars[String(w.ability||'').toUpperCase()]||0;
  const base=read(w.mod,abilityMod+(w.isProf?d.proficiency:0)+number(w.modBonus??w.modCustom));
  w.mod={value:apply(['weapon.'+w.id+'.attack','attack.all','stat.'+w.ability+'.attack'],base)};
  w._damageBonus=apply(['weapon.'+w.id+'.damage','damage.weapon','stat.'+w.ability+'.damage'],0);
 }
 const profs=new Set([...Object.keys(d.prof||{}).map(k=>'prof.'+k),...layers.map(b=>b.target)].filter(t=>/^prof\.(weapon|armor|tool)/.test(t)));
 d._trackerProficiencies=[...profs].map(target=>({target,rank:apply(target,number(d.prof?.[target.slice(5)]))})).filter(b=>b.rank>0);
 for(const b of layers)if(!used.has(b.target)&&(b.expr!=null||b.value!=null))warnings.push('Бонус не распознан: '+b.target);
 d._trackerSources=[...new Set(layers.map(b=>b.source?.label||b.label).filter(Boolean))];
 if(Object.keys(d.bonusesSkills||{}).length||Object.keys(d.bonusesStats||{}).length)warnings.push('В листе есть устаревшие бонусы. Сверьте навыки и характеристики.');
 d._trackerWarnings=[...new Set(warnings)];d._trackerLssResolved=1;return d;
}
function importHero(input,id,conditionLabels={}){
 const parse=v=>typeof v==='string'?JSON.parse(v.replace(/^\uFEFF/,'')):v;
 const source=parse(input),sheet=parse(source?.data??source);
 if(!sheet?.stats||!sheet?.vitality||!sheet?.name)throw Error('Ожидается JSON персонажа Long Story Short');
 const d=resolve(sheet),v=d.vitality,info=d.info||{};
 const label=field=>typeof scalar(field)==='string'?scalar(field).trim():'';
 const maxHp=number(v['hp-max']);
 if(maxHp<1)throw Error('В листе нет положительного максимума ХП. Проверьте раздел здоровья.');
 const conditions=new Set(),exhaustion=Math.max(0,Math.min(6,Math.floor(number(d.exhaustion))));
 for(const key of Array.isArray(d.conditions)?d.conditions:[]){
  const code=String(key).toLowerCase();
  if(Object.hasOwn(conditionLabels,code)){
   const translated=conditionLabels[code];
   conditions.add(translated[0].toUpperCase()+translated.slice(1));
  }else d._trackerWarnings.push('Проверьте состояние в исходном листе: '+key);
 }
 if(scalar(v.isDying)===true)conditions.add('Бессознательный');
 if(exhaustion)conditions.add('Истощённый');
 if(String(source.edition||d.edition)==='2024'||d.bonuses?.some?.(b=>String(b?.source?.refId).startsWith('srd-2024:')))d._trackerWarnings.push('В листе есть данные редакции 2024. Проверьте совместимость эффектов и истощения с правилами 2014.');
 const avatar=d.avatar?.webp||d.avatar?.jpeg||d.avatar?.png||null;
 let portrait=null;
 if(typeof avatar==='string'){
  if(/^data:image\/(?:jpeg|png|webp|gif);base64,[a-z0-9+/=]+$/i.test(avatar))portrait=avatar;
  else if(/^https?:\/\/[^\s"'()<>]+$/i.test(avatar))portrait=avatar;
  else d._trackerWarnings.push('Формат портрета не распознан. Загрузите изображение отдельно.');
 }
 const level=number(info.level,1);
 return {
  id,name:label(d.name)||'Импортный герой',level,race:[label(info.race),label(info.subrace)].filter(Boolean).join(' · '),
  class:label(info.charClass)||label(info.class),subclass:label(info.charSubclass)||label(info.subclass),
  ac:v.ac.value+(v.shield.value?v.shield.mod:0),maxHp,currentHp:number(v['hp-current'],maxHp),
  tempHp:number(v['hp-temp']),speed:v.speed.value,hpFormula:null,initBonus:d._trackerInitiative,initiative:0,
  conditions,exhaustion,inspiration:scalar(d.inspiration)===true,isMonster:false,log:[],avatar:portrait,
  spellSaveDC:d._trackerSpellDc,spellAttack:d._trackerSpellAttack,proficiency:d.proficiency,
  stats:structuredClone(d.stats),heroData:d,heroSource:source,spellSlots:{},_spellImportVersion:3
 };
}
root.LssEngine={importHero,expression,resolve,variables,spellAbility,refresh};if(typeof module!=='undefined'&&module.exports)module.exports=root.LssEngine;
})(typeof globalThis!=='undefined'?globalThis:window);

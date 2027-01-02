(function(root){
'use strict';
let loading;
async function load(){
 if(!loading)loading=(async()=>{
  if(typeof Worker!=='undefined')try{const result=await new Promise((resolve,reject)=>{const worker=new Worker('foundry-worker.js?v=1');worker.onmessage=e=>{worker.terminate();e.data.error?reject(Error(e.data.error)):resolve(e.data);};worker.onerror=e=>{worker.terminate();reject(Error(e.message||'Worker unavailable'));};worker.postMessage('load');});api.aliases=result.aliases;return result.data;}catch(error){console.warn('Фоновая загрузка недоступна, используется обычная',error);}

  const manifest=await fetch('foundry-data.json?v=1').then(r=>{if(!r.ok)throw Error('Foundry data unavailable');return r.json();});
  const pieces=await Promise.all(manifest.files.map(p=>fetch(p+'?v='+manifest.version).then(r=>{if(!r.ok)throw Error('Missing Foundry data part');return r.text();})));
  const bytes=Uint8Array.from(atob(pieces.join('')),c=>c.charCodeAt(0));
  const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  const data=JSON.parse(await new Response(stream).text());
  const counts=await fetch('foundry-resources.json?v=1').then(r=>r.ok?r.json():{}).catch(()=>({}));
  api.aliases=await fetch('spell-aliases.json?v=1').then(r=>r.ok?r.json():{}).catch(()=>({}));
  for(const m of data.monsters)m.legendaryResistanceCount=counts[m.name]||0;
  return data;
 })().catch(error=>{console.warn('Foundry data fallback',error);return {monsters:[],spells:[]};});
 return loading;
}
function applyMonster(base,raw){
 const m={...base,...raw,image:base.image||null,description:base.description||''};
 if(raw.ac!==undefined && !(Number(raw.ac)>0))m.ac=base.ac;
 if(Number.isFinite(raw.passivePerception) && !/Пассивное восприятие/i.test(m.senses||''))m.senses=(m.senses?m.senses+', ':'')+'Пассивное восприятие '+raw.passivePerception;
 if(raw.legendaryResistanceCount>0)m.features=(m.features||[]).map(i=>/^легендарн(?:ая устойчивость|ое сопротивление)/i.test(i.name)&&!/(?:день|day)/i.test(i.name)?{...i,name:i.name+' ('+raw.legendaryResistanceCount+'/день)'}:i);
 // Previous guessed sections must not overwrite explicit raw/source sections.
 delete m._sectionRules;delete m._sourceLegendaryCount;delete m._regularActionNames;
 m._sourceLegendaryCount=raw.legendaryCount;
 return m;
}
function parameter(value){if(value?.units==='inst'||(Number(value?.value)===0&&['touch','self','spec','any'].includes(value?.units)))return value.units;return [value?.value,value?.units].filter(v=>v!==undefined&&v!==null&&v!=='').join(' ');}
const times={action:'действие',bonus:'бонусное действие',reaction:'реакция',minute:'мин.',hour:'ч.',special:'Особое — см. описание'};
function spellDescription(text){
 // A few transfers have a dangling final </div> or a single opening roll bracket.
 let depth=0;
 return String(text||'').replace(/(?<!\[)\[\/r\s+/gi,'[[/r ').replace(/<\/?div\b[^>]*>/gi,tag=>{
  if(!tag.startsWith('</')){depth++;return tag;}
  if(!depth)return '';
  depth--;return tag;
 });
}
function applySpell(spell,raw){
 const props=raw.properties||[];const activation=raw.activation||{};
 return {...spell,uuid:raw.uuid,level:raw.level,castingTime:[activation.value,times[activation.type]||activation.type].filter(v=>v!==undefined&&v!==null&&v!=='').join(' '),range:parameter(raw.range),duration:parameter(raw.duration),description:spellDescription(raw.description),
 components:{verbal:props.includes('vocal'),somatic:props.includes('somatic'),material:props.includes('material'),materialDesc:raw.materials?.value||null},ritual:props.includes('ritual'),concentration:props.includes('concentration'),
 activationCondition:String(activation.condition||'').replace(/^on hit$/i,'при попадании').replace(/^1 attack$/i,'1 атака').replace(/^when you are forced to make an Intelligence, Wisdom, or Charisma saving throw$/i,'когда вы совершаете спасбросок Интеллекта, Мудрости или Харизмы'),
 materialCost:raw.materials?.cost||0,materialConsumed:!!raw.materials?.consumed,
 // Foundry grants include custom classes, optional choices and third-party books.
 subclasses:spell.subclasses||[],foundryGrants:raw.grantedSubclasses||[],_foundryRaw:true};
}
const api={load,applyMonster,applySpell};root.FoundryData=api;if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);

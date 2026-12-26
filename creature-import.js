(function(root){
'use strict';
const defaults='Астральный экспресс';
const fields={features:'features',actions:'actions',bonusActions:'bonus_actions',reactions:'reactions',legendaryActions:'legendary_actions',lairActions:'lair_actions',regionalEffects:'regional_effects'};
const clean=v=>String(v??'').replace(/<br\s*\/?>|<\/p>|<\/li>/gi,'\n').replace(/<[^>]*>/g,'').replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').replace(/@\w+(?:\[[^\]]*\])+\{([^}]+)\}/g,'$1').replace(/\[\[([^\]]+)\]\](?:\{([^}]+)\})?/g,(_,roll,label)=>label||roll).replace(/[<>]/g,'').trim();
const list=x=>Array.isArray(x)?x:typeof x==='string'?[x]:[];
const trait=x=>[...list(x?.value??x),x?.custom].filter(Boolean).map(clean).join(', ');
const n=(x,d=0)=>Number.isFinite(Number(x))?Number(x):d;
const labels={str:'Сила',dex:'Ловкость',con:'Телосложение',int:'Интеллект',wis:'Мудрость',cha:'Харизма'};
const skills={acr:'Акробатика',ani:'Уход за животными',arc:'Магия',ath:'Атлетика',dec:'Обман',his:'История',ins:'Проницательность',itm:'Запугивание',inv:'Анализ',med:'Медицина',nat:'Природа',prc:'Внимательность',prf:'Выступление',per:'Убеждение',rel:'Религия',slt:'Ловкость рук',ste:'Скрытность',sur:'Выживание'};
function convert(a,folder){
 if(!a||!clean(a.name)||a.system&&a.type!=='npc')throw Error('Нужен JSON существа или Actor NPC из Foundry.');
 const s=a.system||{},at=s.attributes||{},t=s.traits||{},d=s.details||{},hp=at.hp||{};
 const formula=String(a.hpFormula||hp.formula||hp.max||hp.value||a.hp||'').replace(/\s/g,'').replace(/д/gi,'d');
 if(!/^\d{1,7}$|^[1-9]\d{0,2}d[1-9]\d{0,3}(?:[+-]\d{1,6})?$/i.test(formula)||formula==='0')throw Error(clean(a.name)+': проверь ХП или формулу.');
 const ac=n(a.ac??at.ac?.value??at.ac?.flat??at.ac?.calcValue);
 if(ac<=0)throw Error(clean(a.name)+': нет КД. Используй макрос Foundry.');
 const entries={},spells=list(a.spells).map(x=>clean(x.name??x)),slots={};
 for(const [key,alias] of Object.entries(fields))entries[key]=list(a[key]??a[alias]??a.entries?.[key]).map(x=>({name:clean(x.name),description:clean(x.description?.value??x.description??x.text??(typeof x==='string'?x:''))}));
 for(const item of a.items||[]){
  if(item.type==='spell'){spells.push(clean(item.name));continue;}
  const sys=item.system||{},act=Object.values(sys.activities||{})[0]?.activation?.type||sys.activation?.type||sys.type?.value;
  const key=({action:'actions',bonus:'bonusActions',legendary:'legendaryActions',lair:'lairActions',regional:'regionalEffects'})[act]||(/^reaction/.test(act)?'reactions':item.type==='weapon'?'actions':'features');
  const description=clean(sys.description?.value??item.description);
  if(description||['feat','weapon'].includes(item.type))entries[key].push({name:clean(item.name),description});
 }
 for(let i=1;i<=9;i++){const slot=a.spellSlots?.[i]??a.slots?.[i]??s.spells?.['spell'+i];slots[i]=n(slot?.max??slot?.override??slot?.value??slot);}
 const img=String(a.image||a.img||a.prototypeToken?.texture?.src||'');
 const image=/^data:image\/(?:png|webp|jpeg|gif);base64,[a-z0-9+/=]+$/i.test(img)||/^https?:\/\/[^\s<>"']+$/i.test(img)?img:'';
 const stats=Object.fromEntries(Object.keys(labels).map(k=>[k,n(a.stats?.[k]?.score??a.stats?.[k]??a[k]??s.abilities?.[k]?.value,10)]));
 const cr=n(a.cr??d.cr),prof=n(a.profBonus??a.prof??at.prof,2+Math.floor(Math.max(0,cr-1)/4));
 const skillRanks={};for(const [k,v] of Object.entries(s.skills||{}))if(skills[k])skillRanks[skills[k]]=n(v.value);
 const draft={...stats,name:clean(a.name),ac,hpFormula:formula,entries,spells,slots,image,cr,prof,init:a.initBonus??a.init??at.init?.total??'',magicAbility:Object.hasOwn(labels,at.spellcasting)?at.spellcasting:'int',type:clean(d.type?.value??d.type??a.type),size:clean(a.size??t.size),alignment:clean(a.alignment??d.alignment),skillRanks,saves:Object.keys(labels).filter(k=>s.abilities?.[k]?.proficient),languages:trait(a.languages??t.languages),resist:trait(a.damage_resistances??t.dr),vulner:trait(a.damage_vulnerabilities??t.dv),immun:trait(a.damage_immunities??t.di),conditions:trait(a.condition_immunities??t.ci)};
 const m=root.MonsterBuilder.build(draft);
 const distances=(obj,keys)=>Object.entries(keys).filter(([k])=>n(obj?.[k])>0).map(([k,v])=>v+' '+n(obj[k])+' фт.').join(', ');
 m.speed=clean(a.speed)||distances(at.movement,{walk:'Ходьба',fly:'Полёт',swim:'Плавание',burrow:'Копание',climb:'Лазание'})||m.speed;
 m.senses=trait(a.senses)||distances(at.senses,{darkvision:'Тёмное зрение',blindsight:'Слепое зрение',tremorsense:'Чувство вибрации',truesight:'Истинное зрение'});
 for(const key of ['skills','saves'])if(trait(a[key]))m[key]=trait(a[key]);
 for(const key of ['spellSaveDC','spellAttack','xp'])if(a[key]!=null)m[key]=n(a[key]);
 m.description=clean(a.description??d.biography?.value);m.importFolder=folder;m.source=folder;
 delete m._builderDraft;
 return m;
}
function parse(data,folder){
 const rows=Array.isArray(data)?data:data?.actors??data?.monsters??[data];
 if(!Array.isArray(rows)||!rows.length)throw Error('В файле нет существ.');
 return rows.map(a=>convert(a,folder));
}
root.CreatureImport={parse,defaults};
})(globalThis);

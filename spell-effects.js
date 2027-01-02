(function(root){
'use strict';
const name=s=>String(s.spellName||s.name||'').split(/\s+\/\s+/)[0];
const identity=s=>String(s.spellName||s.name||'').split(/\s+\/\s+/).pop().trim().toLowerCase();
const kindOf=s=>({'mage armor':'mageArmor',haste:'haste',bless:'bless',bane:'bane',fireball:'fireball'})[identity(s)]||'marker';
const isMageArmor=s=>kindOf(s)==='mageArmor';
const has=(c,kind)=>c.activeSpellEffects?.some(e=>e.kind===kind);
function remove(all,id,targetId=null){
 if(!id)return;
 for(const c of all){
  if(targetId!=null&&String(targetId)!==String(c.id))continue;
  const effect=c.activeSpellEffects?.find(e=>e.id===id);
  if(!effect)continue;
  c.activeSpellEffects=c.activeSpellEffects.filter(e=>e.id!==id);
  if(effect.kind==='haste'&&!has(c,'haste'))c.hasteRecovery='waiting';
  updateMonsterArmor(c);
 }
 if(all.some(c=>c.activeSpellEffects?.some(e=>e.id===id)))return;
 for(const c of all)if(c.concentrationEffect===id){
   delete c.concentrationEffect;c.conditions?.delete('Концентрация');c.concentrationChecks=[];
 }
}
function endConcentration(all,caster){
 caster.concentrationChecks=[];
 if(caster.concentrationEffect)remove(all,caster.concentrationEffect);
 caster.conditions?.delete('Концентрация');
}
function leaveCombat(all,c){
 endConcentration(all,c);
 for(const effect of [...(c.activeSpellEffects||[])])remove(all,effect.id,c.id);
}
function slotNumber(key){return Number(String(key).replace(/^(?:pact|coven)-/,''));}
function availableSlots(caster,spell){
 return Object.entries(caster?.spellSlots||{}).filter(([key,s])=>
  Number(spell.level)>0&&slotNumber(key)>=Number(spell.level)&&s.max-(s.used||0)>0)
  .sort(([a],[b])=>slotNumber(a)-slotNumber(b)||Number(a.startsWith('coven-'))-Number(b.startsWith('coven-'))||Number(a.startsWith('pact-'))-Number(b.startsWith('pact-')));
}
function defaultSlot(caster,spell){return availableSlots(caster,spell)[0]?.[0]||'';}
function limit(spell,key){
 const level=slotNumber(key)||Number(spell.level)||1;
 switch(identity(spell)){
  case 'bless':case 'bane':return 2+level;
  case 'fly':return Math.max(1,level-2);
  case 'haste':case 'mage armor':return 1;
  default:return Infinity;
 }
}
function scaling(spell,key){
 const level=slotNumber(key)||Number(spell.level);
 if(kindOf(spell)==='fireball'&&level>=3&&level<=9)return (level+5)+'d6';
 return spell.damageScaling?.[level]||spell.healScaling?.[level]||'';
}
function cast(all,{spell,casterId,targetId,targetIds=[targetId],slotLevel=null,unarmored=false,round=null}){
 const find=id=>all.find(c=>String(c.id)===String(id));
 const caster=find(casterId),targets=[...new Set(targetIds.map(find))];
 if(!caster||!targets.length||targets.includes(undefined))throw Error('Выберите заклинателя и цель.');
 if(targets.length>limit(spell,slotLevel))throw Error('Слишком много целей для этого круга.');
 if(String(slotLevel||'').startsWith('coven-')){
   if(!root.HagCoven?.active(all,caster))throw Error('Шабаш неактивен: нужны три карги в пределах 30 футов.');
   if(!root.HagCoven.spells.some(([en])=>identity(spell)===en))throw Error('Это заклинание не входит в общую магию шабаша.');
 }
 if(isMageArmor(spell)&&!unarmored)throw Error('Для Доспехов мага выберите цель без доспеха и подтвердите это.');
 let slot;
 if(slotLevel!=null){
   slot=caster.spellSlots?.[slotLevel];
   if(!slot||!availableSlots(caster,spell).some(([key])=>key===String(slotLevel)))throw Error('Нет подходящей свободной ячейки.');
 }
 if(spell.concentration)endConcentration(all,caster);
 if(slot)slot.used=Number(slot.used||0)+1;
 const id='cast-'+Date.now()+'-'+Math.random().toString(36).slice(2,8);
 const persistent=!!spell.concentration||isMageArmor(spell)||!/^\s*(inst|instantaneous|мгновенно)(?:\s|$)/i.test(spell.duration||'inst');
 if(persistent){
   const rounds=durationRounds(spell.duration);
   const effect={id,name:name(spell),casterId:caster.id,casterName:root.CombatLabels?.label(caster)||String(caster.name||'Заклинатель'),
     concentration:!!spell.concentration,kind:kindOf(spell),duration:spell.duration||'',createdAt:Date.now(),
     expiresRound:Number.isFinite(round)&&rounds?round+rounds:null};
   for(const target of targets){
     target.activeSpellEffects||=[];
     if(isMageArmor(spell))target.activeSpellEffects=target.activeSpellEffects.filter(e=>e.kind!=='mageArmor');
     target.activeSpellEffects.push({...effect,targetId:target.id});
     updateMonsterArmor(target);
   }
 }
 if(spell.concentration){
   caster.conditions||=new Set();caster.conditions.add('Концентрация');caster.concentrationEffect=id;
 }
 return {id,persistent};
}
function durationRounds(value){
 const m=String(value||'').match(/(\d+)\s*(round|раунд|minute|мин|hour|час|ч\.|day|день|дня|дней)/i);
 if(!m)return null;
 const unit=m[2].toLowerCase();
 return Number(m[1])*(/round|раунд/.test(unit)?1:/minute|мин/.test(unit)?10:/hour|час|ч\./.test(unit)?600:14400);
}
function advance(all,round,turn=null){
 const ids=new Set();
 for(const c of all)for(const e of c.activeSpellEffects||[]){
   if(!Number.isFinite(e.expiresRound)||round<e.expiresRound)continue;
   if(turn&&round===e.expiresRound&&e.casterId!==turn.id&&all.some(x=>x.id===e.casterId&&Number(x.initiative)))continue;
   ids.add(e.id);
 }
 for(const id of ids)remove(all,id);
 return ids.size;
}
const hasteBonus=c=>has(c,'haste')?2:0;
const speed=(c,base)=>has(c,'haste')?2*base:base;
function armorBase(c,base){
 return (has(c,'mageArmor')?13+Math.floor((Number(c.stats?.dex?.score||10)-10)/2):Number(base))+hasteBonus(c);
}
function updateMonsterArmor(c){
 if(!c.isMonster)return;
 if(has(c,'mageArmor')||hasteBonus(c)){
   if(c.spellEffectBaseAc==null)c.spellEffectBaseAc=Number(c.ac)-(root.FeatRules?.total(c,'ac')||0);
   c.ac=armorBase(c,c.spellEffectBaseAc)+(c._featApplied?.fields?.ac||0);
 }else if(c.spellEffectBaseAc!=null){
   c.ac=c.spellEffectBaseAc+(c._featApplied?.fields?.ac||0);delete c.spellEffectBaseAc;
 }
}
root.SpellEffects={kindOf,limit,scaling,durationRounds,advance,cast,remove,endConcentration,leaveCombat,armorBase,isMageArmor,hasteBonus,speed,updateMonsterArmor,availableSlots,defaultSlot};
if(typeof module!=='undefined')module.exports=root.SpellEffects;
})(typeof globalThis!=='undefined'?globalThis:window);

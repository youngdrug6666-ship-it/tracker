(function(root){
'use strict';
function ensure(all){
 const groups=new Map();
 for(const c of all){
  if(!c.isMonster)continue;
  const key=String(c.sourceName||c.name||'Существо').trim().toLowerCase();
  if(c.monsterNumberGroup!==key){delete c.monsterNumber;c.monsterNumberGroup=key;}
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push(c);
 }
 for(const members of groups.values()){
  const used=new Set();
  for(const c of members){if(Number.isInteger(c.monsterNumber)&&c.monsterNumber>0&&!used.has(c.monsterNumber))used.add(c.monsterNumber);else delete c.monsterNumber;}
  for(const c of members)if(!c.monsterNumber){let n=1;while(used.has(n))n++;c.monsterNumber=n;used.add(n);}
 }
}
function typeKey(c){return String(c?.sourceName||c?.name||'Существо').normalize('NFKC').trim().toLowerCase();}
function publicLabel(c){return c?.isMonster&&c.nameKnown!==true?'Неизвестное существо'+(c.monsterNumber?' №'+c.monsterNumber:''):label(c);}
function syncKnowledge(all,known){const keys=new Set(known);for(const c of all)if(c.isMonster)c.nameKnown=keys.has(typeKey(c));}
function toggleKnowledge(all,c,known){const key=typeKey(c),keys=new Set(known);if(keys.has(key))keys.delete(key);else keys.add(key);const result=[...keys];syncKnowledge(all,result);return result;}
function label(c){return String(c?.name||'Существо').split(/\s+\/\s+/)[0]+(c?.isMonster&&c.monsterNumber?' №'+c.monsterNumber:'');}
function effectSource(effect,all){
 const source=all.find(c=>String(c.id)===String(effect.casterId));
 return source?label(source):effect.casterName?effect.casterName+' (вне боя)':'Заклинатель вне боя';
}
function durationLabel(value){const words={minute:'мин.',minutes:'мин.',hour:'ч.',hours:'ч.',day:'дн.',days:'дн.',round:'раунд',rounds:'раундов',inst:'Мгновенно',instantaneous:'Мгновенно',special:'Особая'};return String(value||'').replace(/\b[a-z]+\b/gi,v=>words[v.toLowerCase()]||v);}
function effectTooltip(effect,all){const note={bless:'+1к4 к атакам и спасброскам',bane:'−1к4 к атакам и спасброскам',haste:'+2 КД, скорость ×2, преимущество на спасброски ЛОВ. После окончания наступает вялость',mageArmor:'Базовый КД 13 + ЛОВ до надевания доспеха или снятия эффекта'}[effect.kind];
 const target=all.find(c=>c.id===effect.targetId);
 return effect.name+(target?' · Цель: '+label(target):'')+(note?' · '+note:'')+' · Наложил: '+effectSource(effect,all)+(effect.duration?' · Длительность: '+durationLabel(effect.duration):'')+(effect.concentration?' · До потери концентрации':'')+' · Нажмите ×, чтобы снять';}
const api={ensure,label,typeKey,publicLabel,syncKnowledge,toggleKnowledge,effectSource,effectTooltip};root.CombatLabels=api;if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof globalThis==='object'?globalThis:window);

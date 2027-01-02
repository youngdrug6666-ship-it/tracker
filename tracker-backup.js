(function(root){
'use strict';
function validate(value){if(!value||value.format!=='m4c9-tracker-backup'||value.version!==1||!value.sessions||typeof value.sessions!=='object'||Array.isArray(value.sessions))throw Error('Это не резервная копия трекера.');const entries=Object.entries(value.sessions);if(!entries.length||entries.some(([id,s])=>!id||['__proto__','prototype','constructor'].includes(id)||!s||!Array.isArray(s.combatants)||!Number.isFinite(s.currentRound)||
  new Set(s.combatants.map(c=>c?.id)).size!==s.combatants.length||
  s.combatants.some(c=>!c||!Number.isFinite(c.id)||typeof c.name!=='string'||
   (c.conditions?.__type==='Set'&&!Array.isArray(c.conditions.values))||
   (c.activeSpellEffects!=null&&!Array.isArray(c.activeSpellEffects))||
   (c.log!=null&&!Array.isArray(c.log)))))throw Error('В копии повреждены данные кампаний.');if(!Array.isArray(value.monsters)||value.monsters.some(m=>!m||!m._customMonster||typeof m.name!=='string'))throw Error('В копии повреждён свой бестиарий.');return structuredClone(value);}
function create(sessions,currentSession,monsters){return {format:'m4c9-tracker-backup',version:1,createdAt:new Date().toISOString(),sessions:structuredClone(sessions),currentSession,monsters:structuredClone(monsters)};}
function merge(current,value,stamp=Date.now()){const backup=validate(value),sessions=structuredClone(current),ids={};for(const [id,s] of Object.entries(backup.sessions)){let key=id,n=Object.keys(ids).length;while(Object.hasOwn(sessions,key))key='restored_'+stamp+'_'+n++;ids[id]=key;sessions[key]={...s,name:(s.name||'Кампания')+(key!==id?' · копия':'')};}return {sessions,currentSession:Object.hasOwn(ids,backup.currentSession)?ids[backup.currentSession]:Object.values(ids)[0],monsters:backup.monsters};}
root.TrackerBackup={validate,create,merge};if(typeof module!=='undefined')module.exports=root.TrackerBackup;
})(typeof window==='undefined'?globalThis:window);

/* 2014 rules. Only exact, unconditional labels qualify for automatic damage. */
(function(root){
'use strict';
const types=['кислота','дробящий','холод','огонь','силовое поле','электричество','некротический','колющий','яд','психический','излучение','рубящий','звук'];
// Inflected names and synonyms can trigger a prompt, never a multiplier.
const mentions={
 кислота:/кислот/,дробящий:/дробящ/,холод:/холод/,огонь:/огн|огонь/,
 'силовое поле':/силов/,электричество:/электр|молни/,некротический:/некрот/,
 колющий:/колющ/,яд:/яд/,психический:/псих/,излучение:/излуч|лучист/,
 рубящий:/рубящ|режущ/,звук:/звук|гром/
};
function damage(initial,scale,type,defenses={},manual=false){
 const n=Math.max(0,Math.floor(initial*scale));
 const reasons=[];
 let amount=n;
 if(scale&&scale!==1)reasons.push(scale===0.5?'½':scale===0.25?'¼':'×2');
 if(manual)return {amount,reasons:[...reasons,'вручную']};
 if(!type||!types.includes(type)||!scale)return {amount,reasons};
 const flags={};
 for(const [key,label] of [['immunities','иммунитет'],['resistances','сопротивление'],['vulnerabilities','уязвимость']]){
   const value=String(defenses['damage_'+key]||'').trim().toLowerCase();
   if(!value||value==='—')continue;
   const groups=value.split(';').map(group=>group.split(',').map(s=>s.trim()));
   // Never split a qualified physical group into unconditional resistances.
   const exact=groups.some(group=>group.every(x=>types.includes(x))&&group.includes(type));
   if(exact)flags[key]=label;
   else if(mentions[type].test(value)||/заклинани|немагич|оружи|при |кроме |атак|урон|магичес|тускл|одному из|устойчивост|сущност.{0,8}дракон|драконь.{0,5}сущност|всем видам/.test(value))flags.review=true;
 }
 if(flags.immunities){amount=0;reasons.push(flags.immunities);}
 else{
   if(flags.resistances){amount=Math.floor(amount/2);reasons.push(flags.resistances);}
   if(flags.vulnerabilities){amount*=2;reasons.push(flags.vulnerabilities);}
   if(flags.review)reasons.push('проверьте условия');
 }
 return {amount,reasons};
}
function preview(c,amount,healing){
 if(healing)return Math.min(c.maxHp,c.currentHp+amount);
 const s=c.strahdBoss;
 const absorbed=(Number(c.tempHp)||0)+(s?.heartExists?s.heartHp:0)+(s?.armor?s.armorHp:0);
 return Math.max(0,c.currentHp-Math.max(0,amount-absorbed));
}
function startTurn(c,round){
 const actions=c.legendaryResources?.actions;
 if(actions&&(actions.lastTurn==null||round>actions.lastTurn)){
   actions.used=0;actions.round=round;actions.lastTurn=round;
 }
 if(c.hasteRecovery==='waiting')c.hasteRecovery='current';
}
function endTurn(c){
 if(c?.hasteRecovery==='current')delete c.hasteRecovery;
}
const api={types,damage,preview,startTurn,endTurn};
root.CombatRules=api;if(typeof module!=='undefined')module.exports=api;
})(typeof globalThis==='undefined'?window:globalThis);

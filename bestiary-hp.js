// HP rules for the reviewed 2014 stock catalogue. No changes to saved actors.
(function(root){
'use strict';
const B=typeof module!=='undefined'&&module.exports?require('./bestiary'):root.Bestiary;
const fixed=['fixed','half','variant','printed','scaling'];
function applies(m,row,r){
 return !!m?._foundryRaw&&!m._customMonster&&!m._supplementPack&&!m._multipleVersions&&
  m.source?.rules==='2014'&&m.name===r.name&&m.uuid?.split('.').pop()===r.id&&
  m.hp===r.original&&m.ac===r.ac&&B.factKey(m)===r.key&&m.hpFormula===r.dice&&
  row.name===m.name&&row.hpFormula===r.dice&&row.hpAvg===r.mean;
}
function apply(map,library,records){
 const byName=new Map(records.map(r=>[r.name,r]));
 for(const [index,row] of library.entries()){
  const r=byName.get(row.name);
  if(!r)continue;
  const key=row.name.toLowerCase(),m=map.get(key);
  if(!applies(m,row,r))continue;
  const roll=r.decision==='value'||r.decision==='dice';
  if(!roll&&!fixed.includes(r.decision))continue;
  const hp=roll?r.hp:m.hp,formula=roll?r.formula:String(hp);
  if(B.parseHP(formula)?.average!==hp)continue;
  if(r.decision==='half'&&Math.floor(r.parentHP/2)!==hp)continue;
  const updated={...m,hp,hpFormula:formula,_hpReview:r};
  if(r.sourceCR===0.5&&m.cr===0.25&&m.xp===50){
   updated.cr=0.5;updated.xp=100;
  }
  // Copies referenced by the campaign pack must keep their original data.
  map.set(key,updated);
  library[index]={...row,cr:updated.cr,hpAvg:hp,hpFormula:formula,scalingHP:!!r.rule};
 }
}
// Bind the reviewed spell forms and class companions by source and actor ID.
// Install after campaign clones and before local custom records are loaded.
function install(map,library,raw,records){
 const byId=new Map(raw.monsters.map(m=>[m.uuid?.split('.').pop(),m]));
 const rows=new Map(library.map((m,i)=>[m.name,i]));
 for(const r of records){
  const m=r.beast?byId.get(r.id):map.get(r.name.toLowerCase());
  if(!m?._foundryRaw||m._customMonster||m._supplementPack||m.source?.rules!=='2014'||
    m.uuid?.split('.').pop()!==r.id||m.name!==r.name||m.ac!==r.ac||m.hpFormula!==r.dice||B.factKey(m)!==r.key)continue;
  const name=r.beast?m.name.replace(' / ',' · TCE / '):m.name;
  let actor=m,row=library[rows.get(name)];
  if(r.beast){
   if(map.has(name.toLowerCase())||row)continue;
   const sky=r.rule.base===4;
   actor=B.organize({...structuredClone(m),name,type:'Зверь',size:sky?'sm':'med',alignment:'Без мировоззрения',
    source:{...m.source,page:'61'},ac:13,hpFormula:'',xp:0,initBonus:m.stats.dex.mod});
   row={name,initBonus:actor.initBonus,folder:'Звери',cr:0,ac:13,hpFormula:''};
   rows.set(name,library.length);
  }
  if(!row||row.hpFormula!==actor.hpFormula)continue;
  const rule=r.rule;
  map.set(name.toLowerCase(),{...actor,_summon:r});
  library[rows.get(name)]={...row,scalingHP:true,acLabel:armorLabel(rule),summon:true};
 }
}
function armorLabel(u){
 if(!u?.ac)return '';
 if(u.level)return String(u.ac)+(u.pb?' + БМ':'');
 return u.ac+' + круг'+(u.armor?' (+2 защитнику)':'');
}
function armor(rule,level,form,pb){
 if(!rule.ac)return null;
 if(rule.pb&&(!Number.isInteger(pb)||pb<2||pb>6))return null;
 return (rule.armor?.[form]??rule.ac)+(rule.pb?pb:rule.level?0:level);
}
function forSpell(spell,map){
 if(!spell?._foundryRaw)return;
 const id=spell.uuid?.split('.').pop();
 if(!id)return;
 for(const actor of map.values()){
  const data=review(actor);
  if(data?.spellId===id&&spell.spellName===data.spell&&spell.source===actor.source.book&&spell.level===data.rule.min)return actor;
 }
}
function traits(m,c){
 const rule=review(m);
 if(!rule?.rule?.forms||rule.id!==c?.summon?.id||!Object.hasOwn(rule.rule.forms,c.summon.form))return m;
 const form=c.summon.form;
 if(rule.id==='aUur1FBuZo7kilUv')return {...m,damage_immunities:form.toLowerCase()};
 if(rule.id==='E3jWvR4z9IMR3VzF')return {...m,damage_resistances:form==='Самоцветный'
  ?'силовое поле, некротический, психический, излучение, звук':'кислота, холод, огонь, электричество, яд'};
 return m;
}

function review(m){
 return m?._foundryRaw&&!m._customMonster&&!m._supplementPack?(m._summon||m._hpReview):null;
}
function calculate(rule,level,form,mod=0){
 const min=rule.min,max=rule.level?20:9;
 const base=rule.forms?Object.hasOwn(rule.forms,form)?rule.forms[form]:null:rule.base;
 if(!Number.isInteger(level)||level<min||level>max||!Number.isInteger(base))return null;
 if(rule.int&&(!Number.isInteger(mod)||mod< -5||mod>10))return null;
 const value=base+rule.step*(rule.level?level:level-min)+(rule.int?mod:0);
 return value>0?value:null;
}
function description(m){
 const r=review(m);
 if(!r)return '';
 if(r.rule){
  const u=r.rule;
  if(u.level)return (u.base?u.base+' + ':'')+(u.step===1?'':u.step+' × ')+'уровень '+u.level+(u.int?' + модификатор Интеллекта':'');
  const start=u.forms&&new Set(Object.values(u.forms)).size>1?Object.entries(u.forms).map(([k,v])=>k+' '+v).join(', '):String(u.base);
  return start+' ХП. Ещё '+u.step+' ХП за каждый круг выше '+u.min+'-го.';
 }
 if(r.decision==='half')return 'Ослабленная версия · половина от '+r.parentHP+' ХП с округлением вниз';
 if(r.decision==='variant')return 'Для этого варианта задано '+m.hp+' ХП. Кости базового существа не бросаются.';
 if(r.decision==='printed')return 'В книге указано '+m.hp+' ХП. Среднее по '+r.dice+' равно '+r.mean+'. В бою используется число из книги.';
 if(r.decision==='fixed')return 'Фиксированное значение по правилам источника';
 return '';
}
function configure(m,multiple,add,initialSlot){
 const r=review(m),rule=r.rule;
 const dlg=document.createElement('dialog');
 dlg.className='count-dialog summon-hp';
 dlg.setAttribute('aria-labelledby','summon-title');
 dlg.innerHTML='<form><h3 id="summon-title"></h3><p></p><div class="summon-inputs"></div><output aria-live="polite"></output><footer><button class="btn" type="button">Отмена</button><button class="btn">Добавить в бой</button></footer></form>';
 const form=dlg.querySelector('form'),controls=dlg.querySelector('.summon-inputs');
 form.querySelector('h3').textContent=m.name.split(' / ')[0];
 form.querySelector('p').textContent=description(m)+(rule.ac?' · КД '+armorLabel(rule):'');
 function field(label,control){
  const el=document.createElement('label');
  el.append(label,control);controls.append(el);
  return control;
 }
 function number(label,min,max,value){
  return field(label,Object.assign(document.createElement('input'),{type:'number',min,max,step:1,value,required:true}));
 }
 const level=number(rule.level?'Уровень '+rule.level:'Круг заклинания',rule.min,rule.level?20:9,rule.min);
 if(!rule.level&&Number.isInteger(initialSlot)&&initialSlot>=rule.min&&initialSlot<=9)level.value=initialSlot;
 let choice;
 if(rule.forms){
  choice=field(rule.pb?'Сущность':'Форма',document.createElement('select'));
  for(const name of Object.keys(rule.forms))choice.add(new Option(name,name));
 }
 const mod=rule.int?number('Модификатор Интеллекта',-5,10,0):null;
 const pb=rule.pb?number('Бонус мастерства',2,6,2+Math.floor((rule.min-1)/4)):null;
 // In multiclass games proficiency follows total level. Allow an explicit override.
 let manualPB=false;
 if(pb)pb.oninput=()=>{manualPB=true;};
 const count=multiple?number('Количество',1,50,4):null;
 const update=()=>{
  const rank=level.valueAsNumber,formName=choice?.value;
  if(pb&&!manualPB&&level.validity.valid)pb.value=2+Math.floor((rank-1)/4);
  const hp=calculate(rule,rank,formName,mod?.valueAsNumber);
  const ac=armor(rule,rank,formName,pb?.valueAsNumber);
  const valid=hp!==null&&(!rule.ac||ac!==null)&&(!count||count.validity.valid);
  form.querySelector('output').value=valid?hp+' ХП'+(count?' у каждого':'')+(ac?' · КД '+ac:''):'Проверьте параметры';
  return valid?{hp,ac,level:rank,form:formName,id:r.id,pb:pb?.valueAsNumber,mod:mod?.valueAsNumber}:null;
 };
 form.oninput=update;
 form.onsubmit=e=>{
  e.preventDefault();
  const result=update();
  if(!result||!form.reportValidity())return;
  add(count?.valueAsNumber??1,result.hp,result);dlg.close();
 };
 dlg.onkeydown=e=>e.stopPropagation();
 dlg.onclose=()=>dlg.remove();
 dlg.querySelector('[type=button]').onclick=()=>dlg.close();
 document.body.append(dlg);update();dlg.showModal();level.select();
}
const api={apply,review,calculate,description,configure,install,armorLabel,armor,forSpell,traits};
root.BestiaryHP=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:window);

/* Optional DM controls for already-rendered stat blocks. */
(function(root){
'use strict';
const damageGroups=[
 ['огонь','огнём|огнем|огня|огонь|огненн[а-яё]*'],['холод','холод(?:а|ом)?'],
 ['звук','звуком|громом'],['электричество','электричеством|молнией'],['яд','ядом|яда'],
 ['кислота','кислотой|кислотный'],['излучение','излучением|лучист[а-яё]+'],
 ['некротический','некротическ[а-яё]*|некротикой'],['психический','психическ[а-яё]+'],
 ['силовое поле','силовым полем'],['колющий','колющ[а-яё]+'],['рубящий','рубящ[а-яё]+|режущ[а-яё]+'],['дробящий','дробящ[а-яё]+']
];
const statusNames={отравлен:'Отравленный',ошеломлён:'Ошеломлённый',испуган:'Испуганный',схвачен:'Схваченный',ослеплён:'Ослеплённый',опутан:'Опутанный',парализован:'Парализованный',очарован:'Очарованный',недееспособен:'Недееспособный',оглушён:'Оглохший'};
const labels={str:'СИЛ',dex:'ЛОВ',con:'ТЕЛ',int:'ИНТ',wis:'МДР',cha:'ХАР'};
const types=damageGroups.map(([label,pattern])=>[label,new RegExp('^(?:'+pattern+')$','i')]);
const parts=['СЛ\\s*\\d+','\\d+\\s*(?:фт\\.?|фут[а-яё]*)',...damageGroups.map(row=>row[1]),...Object.keys(statusNames)];
const tokens=new RegExp('(?<![а-яёa-z0-9])(?:'+parts.join('|')+')(?![а-яёa-z0-9])','gi');
function calculation(monster,n,dc){
 const bonus=Number(monster.profBonus);
 if(!Number.isFinite(bonus))return 'Взято из описания способности.';
 const options=Object.keys(labels).filter(k=>monster.stats?.[k]?.mod+bonus+(dc?8:0)===n);
 if(!options.length)return 'Значение из описания. Проверьте особые бонусы и предметы.';
 return 'Возможный расчёт по значениям карточки · '+(dc?'8 + ':'')+'БМ '+bonus+' + модификатор '+options.map(k=>labels[k]).join(' или ')+'.';
}
function annotate(body,monster,hints){
 for(const el of body.querySelectorAll('.dice-formula-link')){
   const formula=el.dataset.formula.replace(/\s+/g,'');
   const attack=formula.match(/^1[dк]20([+-]\d+)$/i);
   el.dataset.tooltip=(attack?calculation(monster,Number(attack[1]),false)+' ':'')+'Бросить '+formula.replace(/d/ig,'к')+(attack?' · Shift с преимуществом, Alt с помехой':'');
   el.tabIndex=0;el.role='button';
 }
 const walker=document.createTreeWalker(body,NodeFilter.SHOW_TEXT),nodes=[];
 while(walker.nextNode())if(!walker.currentNode.parentElement.closest('button,a,[data-tooltip],.spell-link,.dice-formula-link'))nodes.push(walker.currentNode);
 for(const node of nodes){
   const text=node.data,output=document.createDocumentFragment();
   let index=0;
   for(const hit of text.matchAll(tokens)){
     const word=hit[0],entry=types.find(([,re])=>re.test(word)),condition=statusNames[word.toLowerCase()];
     const el=document.createElement('span');
     el.textContent=word;el.className='mechanic-term';
     if(entry){
       const lines=[['Сопротивление',monster.damage_resistances],['Иммунитет',monster.damage_immunities],['Уязвимость',monster.damage_vulnerabilities]];
       el.dataset.tooltip=['Тип урона · '+entry[0],'Защита этого существа при получении урона',...lines.map(([k,v])=>k+' · '+(v||'—'))].join('\n');
     }else if(condition&&hints[condition])el.dataset.tooltip=hints[condition];
     else if(/^сл/i.test(word))el.dataset.tooltip=calculation(monster,Number(word.match(/\d+/)[0]),true);
     output.append(text.slice(index,hit.index),el);index=hit.index+word.length;
   }
   if(index){output.append(text.slice(index));node.replaceWith(output);}
 }
}
function controls({title,actor,item,section,refresh,log}){
 const match=item.name?.match(/перезарядка\s*[:(]?\s*([1-6])(?:\s*[-–—]\s*([1-6]))?(?!\d)/i);
 if(match)title.dataset.tooltip='В начале своего хода бросьте к6. Восстановление при результате '+match[1]+(match[2]?'–'+match[2]:'')+'.';
 if(!actor)return;
 const key=section+'|'+item.name;
 if(match){
   const button=document.createElement('button');button.type='button';button.className='ability-spend';
   function sync(){
     const used=actor.rechargePending?.includes(key);
     button.textContent=used?'Восстановить':'Использовать';
     button.dataset.tooltip=used?'Отметить успешную перезарядку вручную':'Отметить расход. В начале хода появится напоминание.';
   }
   button.onclick=()=>{
     actor.rechargePending||=[];
     const i=actor.rechargePending.indexOf(key);
     if(i<0)actor.rechargePending.push(key);else actor.rechargePending.splice(i,1);
     log(actor,(i<0?'Расход · ':'Готово · ')+item.name);sync();refresh();
   };
   sync();title.append(button);
 }
 const pool=actor.legendaryResources?.actions,cost=Number(item.cost);
 if(section==='detailLegendary'&&pool&&Number.isInteger(cost)&&cost>0){
   const spend=document.createElement('button');spend.type='button';spend.className='ability-spend';
   spend.dataset.cost=cost;spend.textContent='Потратить '+cost;
   spend.disabled=pool.max-pool.used<cost;
   spend.onclick=()=>{
     if(!root.MonsterMechanics.spend(actor,'actions',cost))return;
     log(actor,item.name+' · −'+cost+' лег. действ.');refresh();
     for(const btn of title.closest('section').querySelectorAll('[data-cost]'))btn.disabled=pool.max-pool.used<Number(btn.dataset.cost);
   };
   title.append(spend);
 }
}
function roll(formula,event,rollOnce){
 if(!/^1[dк]20(?:\s*[+-]\s*\d+)?$/i.test(formula)||!!event.shiftKey===!!event.altKey)return rollOnce(formula);
 const a=rollOnce(formula),b=rollOnce(formula);
 return {total:(event.shiftKey?Math.max:Math.min)(a.total,b.total),details:[(event.shiftKey?'Преимущество':'Помеха')+' · '+a.total+' и '+b.total]};
}
root.EncounterTools={annotate,controls,roll};
if(typeof module!=='undefined')module.exports=root.EncounterTools;
})(globalThis);

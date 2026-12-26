// Foundry VTT: создать макрос типа «Скрипт» и выполнить от имени мастера.
(async()=>{
 const moduleId='kikimor-vnae';
 const packs=[...game.packs].filter(p=>['Actor','Adventure'].includes(p.documentName)&&(p.metadata.packageName===moduleId||p.collection.startsWith(moduleId+'.')));
 if(!packs.length)return ui.notifications.warn('Включи модуль kikimor-vnae и проверь его справочники Actor.');
 const actors=[],missing=[];
 for(const pack of packs)for(const doc of await pack.getDocuments())for(const actor of (pack.documentName==='Adventure'?[...doc.actors]:[doc])){
  if(actor.type!=='npc')continue;
  const a=actor.toObject(),at=actor.system.attributes;
  a.ac=at.ac.value??at.ac.flat??(10+Math.floor((actor.system.abilities.dex.value-10)/2));a.initBonus=at.init?.total;a.profBonus=at.prof;a.spellSaveDC=at.spelldc;
  a.hpFormula=at.hp.formula||at.hp.max||at.hp.value;
  for(const [k,v] of Object.entries(actor.system.spells||{}))if(v.max!=null)(a.system.spells[k]??={}).max=v.max;
  for(const item of a.items){
   const live=actor.items.get(item._id);
   if(live?.system?.description?.value)item.system.description.value=live.system.description.value;
  }
  for(const path of [actor.img,actor.prototypeToken?.texture?.src].filter(Boolean)){
   try{
    const img=new Image();img.crossOrigin='anonymous';img.src=path;await img.decode();
    const scale=Math.min(1,360/Math.max(img.naturalWidth,img.naturalHeight)),canvas=document.createElement('canvas');
    canvas.width=Math.round(img.naturalWidth*scale);canvas.height=Math.round(img.naturalHeight*scale);
    canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
    a.image=canvas.toDataURL('image/webp',.78);break;
   }catch{}
  }
  if(!a.image)missing.push(actor.name);
  actors.push(a);
 }
 if(!actors.length)return ui.notifications.warn('В справочниках нет NPC.');
 const url=URL.createObjectURL(new Blob([JSON.stringify({actors})],{type:'application/json'})),link=document.createElement('a');
 link.href=url;link.download=moduleId+'-npcs.json';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
 ui.notifications.info('NPC: '+actors.length+'. Без портрета: '+missing.length);
 if(missing.length)console.warn('Без портрета:',missing);
})().catch(err=>ui.notifications.error(err.message));

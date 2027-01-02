/* Explicit public projection: no monster mechanics or pending participants. */
(function(root){
  function image(value){
    if(typeof value!=='string'||!value.trim())return '';
    if(/^data:image\/(?:png|jpeg|webp|gif);base64,/i.test(value))return value;
    try{const url=new URL(value,typeof location==='object'?location.href:'https://example.invalid/');return /^https?:$/.test(url.protocol)?url.href:'';}catch{return '';}
  }
  function publicName(c){return root.CombatLabels?.publicLabel(c)||(c.isMonster&&c.nameKnown!==true?'Неизвестное существо'+(c.monsterNumber?' №'+c.monsterNumber:''):String(c.name||'Участник').split(/\s+\/\s+/)[0]+(c.isMonster&&c.monsterNumber?' №'+c.monsterNumber:''));}
  function participant(c,visible){
    const isAlly=!c.isMonster||c.isAlly===true;
    const hp=Number(c.currentHp),max=Number(c.maxHp);
    const health=Number.isFinite(hp)&&Number.isFinite(max)&&max>0?(hp<=0?'down':hp<=max/4?'critical':hp<=max/2?'bloodied':hp<=max*.75?'injured':hp<max?'wounded':'healthy'):'unknown';
    const raw=c.conditions instanceof Set?[...c.conditions]:Array.isArray(c.conditions)?c.conditions:Array.isArray(c.conditions?.values)?c.conditions.values:[];
    const conditions=raw.filter(v=>typeof v==='string').map(v=>/^Истощ/i.test(v)&&Number(c.exhaustion)>0?'Истощение '+Number(c.exhaustion):v);
    if(Number(c.exhaustion)>0&&!conditions.some(v=>v.startsWith('Истощ')))conditions.push('Истощение '+Number(c.exhaustion));
    const result={id:String(c.id),name:publicName(c),initiative:Number(c.initiative),image:c.isMonster&&c.nameKnown!==true?'':image(c.avatar),isMonster:!!c.isMonster,isAlly,health,conditions:[...new Set(conditions)]};
    result.effects=(c.activeSpellEffects||[]).map(e=>{const caster=visible?.find(x=>String(x.id)===String(e.casterId));return {name:String(e.name||'Эффект'),casterName:caster?publicName(caster):'Источник скрыт'};});
    if(isAlly)result.metrics={hp:Number.isFinite(hp)?hp:null,maxHp:Number.isFinite(max)?max:null,tempHp:Number(c.tempHp)||0,ac:Number.isFinite(Number(c.ac))?Number(c.ac):null};
    return result;
  }
  function project(combatants,currentIndex,round){
    const visible=combatants.filter(c=>Number.isFinite(Number(c.initiative))&&Number(c.initiative)!==0);
    const active=combatants[currentIndex];
    return {version:1,round:Number(round)||0,currentId:active&&visible.includes(active)?String(active.id):null,
      participants:visible.map(c=>participant(c,visible))};
  }
  function step(combatants,index,direction){
    if(!combatants.length)return null;
    let next=index,wrapped=false;
    for(let i=0;i<combatants.length;i++){
      next+=direction;
      if(next>=combatants.length){next=0;wrapped=true;}
      if(next<0){next=combatants.length-1;wrapped=true;}
      if(Number.isFinite(Number(combatants[next].initiative))&&Number(combatants[next].initiative)!==0)return {index:next,wrapped};
    }
    return null;
  }
  const api={project,step};
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(typeof window!=='object')return;
  let state=null,revision=0;
  const key='dnd_player_display_v1';
  const sourceId='master-'+Date.now()+'-'+Math.random().toString(36).slice(2),ownerKey=key+'_owner';
  let channel=null;
  try{if(typeof BroadcastChannel==='function')channel=new BroadcastChannel(key);}catch{}
  function publishMessage(message){
    try{if(channel){channel.postMessage(message);return true;}}catch{}
    return false;
  }
  let previousImages=new Map();
  const portraits=new Map();
  function ownsDisplay(){
    try{const owner=localStorage.getItem(ownerKey);return !owner||owner===sourceId;}catch{return true;}
  }
  // Unknown monsters' file names often contain the complete bilingual name.
  // Render the visible portrait without forwarding its URL, EXIF or SVG markup.
  async function portrait(url){
    if(!url)return '';
    if(!portraits.has(url)){
      const ready=(async()=>{
        try{
          const img=new Image();
          img.crossOrigin='anonymous';img.referrerPolicy='no-referrer';img.src=url;
          await img.decode();
          const canvas=document.createElement('canvas'),scale=Math.min(1,960/Math.max(img.naturalWidth,img.naturalHeight));
          canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));
          canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
          canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
          return canvas.toDataURL('image/webp',.84);
        }catch{return '';}
      })();
      portraits.set(url,ready);
      if(portraits.size>64)portraits.delete(portraits.keys().next().value);
    }
    return portraits.get(url);
  }
  function send(persist=true){
    if(!state||!ownsDisplay())return;
    const message={...state,sourceId,revision,sentAt:Date.now()};
    // One copy per portrait in a frame. Subsequent HP/turn updates only need
    // references while the receiver still holds the previous revision.
    const distinct=new Map(),images=new Map();
    const participants=message.participants.map(p=>{
      if(!p.image.startsWith('data:'))return p;
      images.set(p.id,p.image);
      if(distinct.has(p.image))return {...p,image:'',imageFrom:distinct.get(p.image)};
      distinct.set(p.image,p.id);
      if(persist&&previousImages.get(p.id)===p.image)return {...p,image:'',reuseImage:true};
      return p;
    });
    const sent=publishMessage({...message,participants});
    if(!persist)return;
    previousImages=sent?images:new Map();
    try{
      // The public cache must not displace campaigns, photos or audio settings.
      let size=0;
      for(const p of message.participants)size+=p.image.length;
      const cache=size<256000||!sent?message:{...message,compact:true,participants:message.participants.map(p=>({...p,image:p.image.startsWith('data:')?'':p.image}))};
      localStorage.setItem(key,JSON.stringify(cache));
    }catch{}
  }
  function pulse(){
    if(!state||!ownsDisplay())return;
    const payload={type:'pulse',sourceId,sentAt:Date.now(),revision};
    publishMessage(payload);
    try{localStorage.setItem(key+'_pulse',JSON.stringify(payload));}catch{}
  }
  function equal(a,b){
    if(!a||a.currentId!==b.currentId||a.round!==b.round||a.participants.length!==b.participants.length)return false;
    return a.participants.every((p,i)=>{
      const q=b.participants[i];
      return p.image===q.image&&JSON.stringify({...p,image:''})===JSON.stringify({...q,image:''});
    });
  }
  api.publish=(combatants,index,round)=>{
    const frame=project(combatants,index,round);
    const pending=[],byId=new Map(combatants.map(c=>[String(c.id),c]));
    for(const p of frame.participants){
      const c=byId.get(p.id);
      if(!c.isMonster||c.nameKnown===true||!c.avatar)continue;
      const url=image(c.avatar);
      if(!url)continue;
      const known=portraits.get(url);
      if(typeof known==='string')p.image=known;
      else pending.push(portrait(url).then(data=>{
        if(portraits.has(url))portraits.set(url,data);
        if(data)p.image=data;
      }));
    }
    const duplicate=ownsDisplay()&&equal(state,frame);
    state=frame;
    try{if(localStorage.getItem(ownerKey)!==sourceId)localStorage.setItem(ownerKey,sourceId);}catch{}
    if(!duplicate){revision++;send();}
    if(pending.length)Promise.all(pending).then(()=>{
      if(state!==frame||!ownsDisplay())return;
      revision++;send();
    });
  };
  channel?.addEventListener('message',event=>{if(event.data?.type==='request')send(false);});
  setInterval(pulse,5000);
  root.PlayerDisplay=api;
})(typeof window==='object'?window:globalThis);

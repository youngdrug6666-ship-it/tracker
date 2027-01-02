(() => {
  const key='dnd_player_display_v1',stage=document.getElementById('stage'),order=document.getElementById('order');
  let state=null,selected=null,following=true,signature='',orderSignature='',received=0,renderedId=null,deckDirection=1;
  let fitObserver=null,revision=-1,badgeSignature='',imageSerial=0;
  let imageIds=new Map();
  function indexImages(participants){
    const current=new Map();
    for(const p of participants)if(p.image)current.set(p.image,current.get(p.image)||imageIds.get(p.image)||++imageSerial);
    imageIds=current;
  }
  const healthLabels={healthy:'Невредим',wounded:'Ранен',injured:'Сильно ранен',bloodied:'Окровавлен',critical:'Тяжёлая травма',down:'Выведен из боя',unknown:''};
  let channel=null;
  try{if(typeof BroadcastChannel==='function')channel=new BroadcastChannel(key);}catch{}
  let sentImages=new Map();
  function packImages(list){
    const unique=new Map(),next=new Map();
    const result=list.map(p=>{
      if(!p.image.startsWith('data:'))return p;
      next.set(p.id,p.image);
      if(unique.has(p.image))return {...p,image:'',imageFrom:unique.get(p.image)};
      unique.set(p.image,p.id);
      return sentImages.get(p.id)===p.image?{...p,image:'',reuseImage:true}:p;
    });
    sentImages=next;
    return result;
  }
  function make(tag,className,text){const el=document.createElement(tag);if(className)el.className=className;if(text!==undefined)el.textContent=text;return el;}
  function safeImage(value){if(typeof value!=='string'||!value.trim())return '';if(/^data:image\/(?:png|jpeg|webp|gif);base64,/i.test(value))return value;try{const u=new URL(value,location.href);return /^https?:$/.test(u.protocol)?u.href:'';}catch{return '';}}
  let source='',lastTurn='',lastSent='';
  const choiceKey=key+'_selection';
  const tv=setupTVLink((data,guest)=>{
    if(guest&&data.type==='pulse'){received=Date.now();connection();}
    else if(guest&&data.type==='frame'){receive(data.frame,true);apply(data.choice);}
    else if(data.type==='selection'&&apply(data)&&!guest)broadcast(data);
  },()=>{lastSent='';sentImages.clear();sendFrame();});
  function sendFrame(){
    if(!state||!tv.connected||tv.remote)return;
    const frame={...state,sourceId:source,version:1,sentAt:received};
    const stamp=JSON.stringify([source,revision,state.currentId,state.round,state.participants.map(p=>({...p,image:imageIds.get(p.image)}))]);
    if(stamp===lastSent){tv.send({type:'pulse',time:received});return;}
    lastSent=stamp;frame.participants=packImages(frame.participants);tv.send({type:'frame',frame,choice:choice()});
  }
  function choice(){return {type:'selection',selected,following,turn:lastTurn,direction:deckDirection};}
  function broadcast(data){
    channel?.postMessage(data);
    try{localStorage.setItem(choiceKey,JSON.stringify(data));}catch{}
  }
  function choose(id,follow=false){
    if(!state)return;
    following=follow;selected=id;render();
    const data=choice();if(!tv.remote)broadcast(data);tv.send(data);
  }
  function apply(data){
    if(!state||data?.turn!==lastTurn||!state.participants.some(p=>p.id===data.selected))return false;
    
    following=!!data.following;selected=following?state.currentId:data.selected;
    deckDirection=data.direction===-1?-1:1;render();return true;
  }
  function receive(message,fromTV=false){
    if(!fromTV&&tv.remote)return;
    if(message?.type==='selection'){if(apply(message))tv.send(message);return;}
    if(!message)return;
    try{const owner=localStorage.getItem(key+'_owner');if(!fromTV&&owner&&message.sourceId!==owner)return;}catch{}
    if(message.type==='pulse'){
      if(source!==message.sourceId||revision!==message.revision){channel?.postMessage({type:'request'});return;}
      received=Date.now();connection();
      if(tv.connected&&!tv.remote)tv.send({type:'pulse'});
      return;
    }
    if(message.version!==1 || !Array.isArray(message.participants))return;
    if(!fromTV&&message.compact&&channel)return;
    if(!fromTV&&source===message.sourceId&&Number.isFinite(message.revision)&&message.revision<=revision)return;
    if(!fromTV&&message.participants.some(p=>p?.reuseImage)&&(source!==message.sourceId||revision+1!==message.revision)){
      channel?.postMessage({type:'request'});return;
    }
    const previousImages=new Map((state?.participants||[]).map(p=>[p.id,p.image]));
    const images=new Map();
    revision=Number.isFinite(message.revision)?message.revision:-1;
    const participants=message.participants.filter(p=>p&&typeof p.id==='string'&&typeof p.name==='string'&&Number.isFinite(p.initiative)&&p.initiative!==0).map(p=>{
      const isAlly=!p.isMonster||p.isAlly===true;
      const image=p.reuseImage?previousImages.get(p.id)||'':p.imageFrom?images.get(p.imageFrom)||'':safeImage(p.image);
      images.set(p.id,image);
      const result={id:p.id,name:p.name,initiative:p.initiative,image,isMonster:!!p.isMonster,isAlly,health:Object.hasOwn(healthLabels,p.health)?p.health:'unknown',conditions:Array.isArray(p.conditions)?p.conditions.filter(v=>typeof v==='string').slice(0,24):[]};
      result.effects=Array.isArray(p.effects)?p.effects.filter(e=>e&&typeof e.name==='string'&&typeof e.casterName==='string').slice(0,24).map(e=>({name:e.name,casterName:e.casterName})):[];
      if(isAlly&&p.metrics)result.metrics={hp:Number.isFinite(p.metrics.hp)?p.metrics.hp:null,maxHp:Number.isFinite(p.metrics.maxHp)?p.metrics.maxHp:null,tempHp:Number(p.metrics.tempHp)||0,ac:Number.isFinite(p.metrics.ac)?p.metrics.ac:null};
      return result;
    });
    const currentId=participants.some(p=>p.id===message.currentId)?message.currentId:null;
    const turn=JSON.stringify([message.sourceId,message.round,currentId]);
    const changed=turn!==lastTurn;
    source=message.sourceId;lastTurn=turn;
    if(state && changed){
      if(!fromTV)try{const old=JSON.parse(localStorage.getItem(choiceKey));if(old&&old.turn!==turn)localStorage.removeItem(choiceKey);}catch{}
      const previous=state.participants.findIndex(p=>p.id===state.currentId),next=participants.findIndex(p=>p.id===currentId);
      if(previous>=0&&next>=0)deckDirection=next===(previous+1)%participants.length?1:next===(previous-1+participants.length)%participants.length?-1:Math.sign(next-previous)||1;
      following=true;selected=currentId;
    }
    state={participants,currentId,round:Number(message.round)||0};
    indexImages(participants);
    received=fromTV?Date.now():Number(message.sentAt)||Date.now();
    if(following)selected=currentId;
    if(selected && !participants.some(p=>p.id===selected)){following=true;selected=currentId;}
    if(changed&&!fromTV)try{apply(JSON.parse(localStorage.getItem(choiceKey)));}catch{}
    render();connection();if(!fromTV)sendFrame();
  }
  function connection(){const live=received>0&&Date.now()-received<16000;const el=document.getElementById('connection');el.textContent=live?'Связь с мастером':received?'Мастер не на связи':'Ожидание мастера';el.classList.toggle('connected',live);}
  function fillBadges(badges,person){badges.replaceChildren();
        if(healthLabels[person.health])badges.append(make('span','health-badge '+person.health,((person.health==='bloodied'||person.health==='critical')?'🩸 ':person.health==='wounded'?'✚ ':'')+healthLabels[person.health]));
        if(person.metrics){const m=person.metrics;badges.append(make('span','ally-metric','♥ '+(m.hp??'—')+' / '+(m.maxHp??'—')+(m.tempHp?' · +'+m.tempHp+' врем.':'')),make('span','ally-metric','🛡 КД '+(m.ac??'—')));}
        person.conditions.forEach(condition=>badges.append(make('span','state-badge'+(/концентра/i.test(condition)?' concentration':''),(/концентра/i.test(condition)?'◎ ':'◈ ')+condition)));
        person.effects.forEach(effect=>{const badge=make('span','state-badge','✨ '+effect.name);badge.title='Наложил: '+effect.casterName;badges.append(badge);});
  }
  function render(){
    const list=state?.participants||[],chosen=list.find(p=>p.id===selected),active=!!chosen&&chosen.id===state.currentId;
    document.getElementById('round').textContent='Раунд '+(state?state.round:'—');
    const nextSignature=JSON.stringify([chosen?[chosen.id,chosen.name,imageIds.get(chosen.image),chosen.initiative,chosen.isMonster,chosen.isAlly]:null,active,!!state,list.map(p=>[p.id,p.name,imageIds.get(p.image)])]);
    if(signature!==nextSignature){
      const changing=!!chosen&&renderedId!==chosen.id;
      const previous=changing?stage.querySelector('.public-card:not(.deck-exit)')?.cloneNode(true):null;
      badgeSignature='';signature=nextSignature;fitObserver?.disconnect();stage.replaceChildren();
      if(previous){previous.classList.add('deck-exit');previous.classList.remove('deck-enter');previous.setAttribute('aria-hidden','true');previous.style.setProperty('--direction',deckDirection);previous.querySelectorAll('.turn-flames').forEach(el=>el.remove());stage.append(previous);setTimeout(()=>previous.remove(),650);}
      renderedId=chosen?.id||null;
      if(chosen){
        const deck=make('div','fan-deck');deck.setAttribute('aria-label','Другие участники');
        const others=list.filter(p=>p.id!==chosen.id).slice(0,10);
        others.forEach((p,i)=>{
          const offset=i-(others.length-1)/2;
          const side=offset===0?1:Math.sign(offset);
          const spread=offset+side*.8;
          const preview=make('button','fan-card'+(p.id===state.currentId?' current':''));preview.type='button';preview.style.left=(50+spread*70/Math.max(3,others.length+2))+'%';preview.style.setProperty('--offset',spread);preview.style.setProperty('--tilt',spread*7+'deg');preview.style.setProperty('--rise',Math.abs(spread)*9+'px');preview.style.zIndex=String(10-Math.floor(Math.abs(spread)));preview.setAttribute('aria-label','Посмотреть '+p.name);
          if(p.image){const img=make('img');img.src=p.image;img.alt='';img.onerror=()=>img.remove();preview.append(img);}
          preview.append(make('span','fan-name',p.name));preview.onclick=()=>{choose(p.id);};deck.append(preview);
        });stage.append(deck);
        const card=make('article','public-card'+(active?' active':'')+(changing?' deck-enter':''));card.style.setProperty('--direction',deckDirection);
        const artSpace=make('div','art-space'),art=make('div','art-frame '+chosen.health);
        if(chosen.image){
          const portrait=make('img','portrait');portrait.src=chosen.image;portrait.alt=chosen.name;
          const fit=()=>{const box={width:artSpace.clientWidth,height:artSpace.clientHeight};const ratio=portrait.naturalWidth&&portrait.naturalHeight?portrait.naturalWidth/portrait.naturalHeight:.72;const width=Math.min(box.width,box.height*ratio);art.style.width=width+'px';art.style.height=(width/ratio)+'px';};
          portrait.onload=fit;portrait.onerror=()=>{portrait.remove();art.prepend(make('div','placeholder',chosen.isMonster?'◆':'✦'));};art.append(portrait);
          fitObserver=new ResizeObserver(fit);fitObserver.observe(artSpace);
        }else art.append(make('div','placeholder',chosen.isMonster?'◆':'✦'));
        art.append(make('div','card-shade'));
        if(active){const flame=make('div','turn-flames');flame.setAttribute('aria-hidden','true');art.append(flame);}
        const status=make('div','card-status',active?'СЕЙЧАС ХОДИТ':'ПРОСМОТР УЧАСТНИКА');art.append(status);artSpace.append(art);card.append(artSpace);
        const heading=make('div','card-heading');heading.append(make('h2','',chosen.name));
        const badges=make('div','public-badges');
        heading.append(badges);card.append(heading);stage.append(card);
      }else{
        const empty=make('div','empty');empty.append(make('h2','',list.length?'Ожидание следующего хода':'Стол готов к приключению'));
        empty.append(make('p','',list.length?'Мастер выбирает участника. Можно посмотреть карточки стрелками или в списке справа.':'Участники появятся, когда мастер назначит им инициативу.'));
        if(!state)empty.append(make('small','','Открой этот экран из меню трекера в том же браузере. Для телевизора перенеси окно на второй монитор. Для другого браузера выбери «Связать ТВ».'));
        stage.append(empty);
      }
    }
    const liveCard=stage.querySelector('.public-card:not(.deck-exit)');
    if(chosen&&liveCard){
      const nextBadges=JSON.stringify([chosen.health,chosen.metrics,chosen.conditions,chosen.effects]);
      if(nextBadges!==badgeSignature){
        badgeSignature=nextBadges;
        fillBadges(liveCard.querySelector('.public-badges'),chosen);
        liveCard.querySelector('.art-frame').className='art-frame '+chosen.health;
      }
    }
    const nextOrder=JSON.stringify([list.map(p=>[p.id,p.name,p.initiative,p.isMonster,imageIds.get(p.image),p.health,p.conditions]),state?.currentId,selected,following]);
    if(nextOrder!==orderSignature){
      orderSignature=nextOrder;
      const turnIndex=list.findIndex(p=>p.id===state?.currentId);
      const next=turnIndex>=0&&list.length>1?list[(turnIndex+1)%list.length]:null;
      const caption=document.getElementById('nextTurn');
      caption.textContent=next?'Далее · '+next.name:'Текущий ход отмечен фиолетовым';
      caption.classList.toggle('upcoming',!!next);
      const fragment=document.createDocumentFragment();
      const focused=order.contains(document.activeElement)?document.activeElement.dataset.id:null;
      list.forEach((p,index)=>{
        const li=make('li'),button=make('button','order-item'+(p.id===state.currentId?' active':'')+(p.id===selected?' selected':''));
        button.type='button';button.dataset.id=p.id;
        if(p===next)button.classList.add('up-next');
        button.setAttribute('aria-label',p.name+', инициатива '+p.initiative+(p.id===state.currentId?', сейчас ходит':p===next?', следующий ход':''));
        if(p.id===state.currentId)button.setAttribute('aria-current','true');
        button.append(make('span','order-number',index+1));
        if(p.image){const img=make('img','order-image');img.src=p.image;img.alt='';img.onerror=()=>{img.replaceWith(make('span','order-image','◆'));};button.append(img);}else button.append(make('span','order-image',p.isMonster?'◆':'✦'));
        const copy=make('span','order-copy');copy.append(make('span','order-name',p.name));if(p.health==='wounded'||p.health==='injured'||p.health==='bloodied'||p.health==='critical'||p.health==='down')copy.append(make('span','order-health '+p.health,healthLabels[p.health]));if(p.conditions.length)copy.append(make('span','order-conditions',p.conditions.join(' · ')));button.append(copy,make('span','order-init',p.initiative));button.onclick=()=>{choose(p.id);};li.append(button);fragment.append(li);
      });
      order.replaceChildren(fragment);
      if(focused)Array.from(order.querySelectorAll('button')).find(b=>b.dataset.id===focused)?.focus({preventScroll:true});
      const currentItem=order.querySelector(following?'[aria-current="true"]':'.selected');if(currentItem){const changed=order.dataset.currentId!==String(state?.currentId);order.style.paddingBottom=Math.max(0,order.clientHeight-currentItem.offsetHeight-8)+'px';const top=currentItem.getBoundingClientRect().top-order.getBoundingClientRect().top+order.scrollTop;order.scrollTo({top,behavior:changed&&!matchMedia('(prefers-reduced-motion: reduce)').matches?'smooth':'instant'});}order.dataset.currentId=String(state?.currentId);
    }
    const index=list.findIndex(p=>p.id===selected);
    document.getElementById('position').textContent=list.length?(index>=0?index+1:'—')+' / '+list.length:'—';
    for(const id of ['previous','following'])document.getElementById(id).disabled=!list.length;
    const follow=document.getElementById('follow');follow.classList.toggle('following',following);follow.textContent=following?'За текущим ходом':'К текущему ходу';follow.disabled=!state?.currentId;
  }
  function browse(delta){deckDirection=delta;const list=state?.participants||[];if(!list.length)return;let index=list.findIndex(p=>p.id===selected);if(index<0)index=delta>0?-1:0;choose(list[(index+delta+list.length)%list.length].id);}
  document.getElementById('previous').onclick=()=>browse(-1);document.getElementById('following').onclick=()=>browse(1);
  document.getElementById('follow').onclick=()=>{choose(state?.currentId,true);};
  document.getElementById('fullscreen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{document.getElementById('fullscreen').textContent='Используй F11';}};
  document.addEventListener('fullscreenchange',()=>{document.getElementById('fullscreen').textContent=document.fullscreenElement?'⛶ Выйти из полного экрана':'⛶ Полный экран';});
  document.addEventListener('keydown',event=>{if(event.defaultPrevented||event.ctrlKey||event.metaKey||event.altKey||event.target.closest('input,textarea,select,dialog,[contenteditable="true"]'))return;if(event.key==='ArrowLeft'){event.preventDefault();browse(-1);}if(event.key==='ArrowRight'){event.preventDefault();browse(1);}});
  let touchX=null;stage.addEventListener('touchstart',event=>{touchX=event.touches[0].clientX;},{passive:true});stage.addEventListener('touchend',event=>{if(touchX===null)return;const delta=event.changedTouches[0].clientX-touchX;touchX=null;if(Math.abs(delta)>60)browse(delta<0?1:-1);},{passive:true});
  channel?.addEventListener('message',event=>receive(event.data));
  window.addEventListener('storage',event=>{if((event.key===key||event.key===choiceKey||event.key===key+'_pulse')&&event.newValue){try{receive(JSON.parse(event.newValue));}catch{}}});
  // Don't reveal the last session on a TV reopened after the master closed.
  try{
    const cached=JSON.parse(localStorage.getItem(key)),pulse=JSON.parse(localStorage.getItem(key+'_pulse'));
    if(cached&&pulse&&pulse.sourceId===cached.sourceId&&pulse.revision===cached.revision)cached.sentAt=Math.max(cached.sentAt,pulse.sentAt);
    if(cached&&Date.now()-cached.sentAt<16000)receive(cached);
  }catch{}
  channel?.postMessage({type:'request'});setInterval(connection,3000);render();
})();

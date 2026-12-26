function setupTVLink(onData,onReady){
 const panel=document.createElement('dialog');
 panel.style.cssText='color:#eee6ff;background:#1b1729;border:1px solid #73548d;border-radius:16px;width:min(410px,90vw);padding:20px;line-height:1.5';
 panel.innerHTML=`<form method="dialog"><button style="float:right">Закрыть</button></form><strong>Связать ТВ</strong>
 <p>В одном профиле браузера окна связаны автоматически. Для разных браузеров на одном компьютере:</p>
 <button id="offer">1. Создать код на основном экране</button>
 <p>Скопируй код в другое окно игроков и нажми «Принять». Затем верни ответный код в первое окно и нажми «Принять» там.</p>
 <textarea aria-label="Код связи" placeholder="Вставь код из другого окна" style="width:100%;height:72px;background:#100d1c;color:#ddd;border:1px solid #644987;border-radius:8px"></textarea>
 <button id="copy">Копировать</button> <button id="accept">Принять</button> <button id="disconnect">Отключить</button>
 <p role="status"></p>`;
 document.body.append(panel);
 const q=s=>panel.querySelector(s),box=q('textarea'),status=q('[role=status]'),button=document.getElementById('linkTV');
 let pc,dc,remote=false,timer,queue=[];
 button.onclick=()=>panel.showModal();
 panel.onkeydown=e=>e.stopPropagation();
 function reset(){
  clearTimeout(timer);const old=pc;pc=null;dc=null;remote=false;queue=[];old?.close();box.value='';button.textContent='Связать ТВ';
 }
 function pump(){
  while(dc?.readyState==='open'&&dc.bufferedAmount<262144&&queue.length)dc.send(queue.shift());
 }
 function send(data){
  if(dc?.readyState!=='open')return;
  const bytes=new TextEncoder().encode(JSON.stringify(data));
  for(let i=0;i<bytes.length;i+=16000)queue.push(bytes.slice(i,i+16000));
  queue.push('end');pump();
 }
 function attach(ch){
  dc=ch;ch.binaryType='arraybuffer';ch.bufferedAmountLowThreshold=65536;ch.onbufferedamountlow=pump;
  let parts=[],pending=Promise.resolve();
  ch.onmessage=e=>{
   if(ch!==dc)return;
   if(e.data!=='end'){parts.push(e.data);return;}
   const b=new Blob(parts);parts=[];
   pending=pending.then(()=>b.text()).then(s=>{if(ch===dc)onData(JSON.parse(s),remote);}).catch(()=>{status.textContent='Не удалось прочитать данные.';});
  };
  ch.onopen=()=>{if(dc!==ch)return;clearTimeout(timer);button.textContent='ТВ подключён';status.textContent='Связь установлена';box.value='';panel.close();if(!remote)onReady();};
  ch.onclose=()=>{if(dc===ch){reset();status.textContent='Связь прервана. Создай новый код.';}};
 }
 async function start(offer){
  reset();remote=!!offer;
  const conn=pc=new RTCPeerConnection({iceServers:[]});
  status.textContent='Подготовка кода…';
  if(offer){conn.ondatachannel=e=>{if(pc===conn)attach(e.channel);};await conn.setRemoteDescription(offer);}
  else attach(conn.createDataChannel('players'));
  await conn.setLocalDescription(offer?await conn.createAnswer():await conn.createOffer());
  if(conn.iceGatheringState!=='complete')await new Promise(resolve=>{conn.onicegatheringstatechange=()=>{if(conn.iceGatheringState==='complete')resolve();};setTimeout(resolve,4000);});
  if(conn!==pc||dc?.readyState==='open')return;
  box.value=btoa(JSON.stringify(conn.localDescription));box.select();
  status.textContent=offer?'Скопируй ответный код на основной экран.':'Скопируй код на ТВ. Вставь ответ вместо этого кода.';
 }
 q('#offer').onclick=()=>start().catch(()=>{reset();status.textContent='Прямое соединение недоступно.';});
 q('#accept').onclick=async()=>{
  try{
   const data=JSON.parse(atob(box.value.trim()));
   if(data.type==='offer')return await start(data);
   if(data.type!=='answer'||pc?.signalingState!=='have-local-offer')throw Error();
   await pc.setRemoteDescription(data);status.textContent='Подключение…';
   timer=setTimeout(()=>{if(dc?.readyState!=='open')status.textContent='Не удалось связаться. Попробуй два окна одного браузера.';},12000);
  }catch{status.textContent='Проверь код и порядок подключения.';}
 };
 q('#copy').onclick=async()=>{box.select();try{await navigator.clipboard.writeText(box.value);status.textContent='Код скопирован';}catch{status.textContent='Нажми Ctrl+C';}};
 q('#disconnect').onclick=()=>{reset();status.textContent='Отключено';};
 return {send,get connected(){return dc?.readyState==='open';},get remote(){return remote&&dc?.readyState==='open';}};
}

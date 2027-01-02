/* Per-campaign snapshots in the existing store. The old 'state' is a read-only
   recovery point. Publish the new index only after a verified atomic copy. */
(function(root){
'use strict';
const head='campaign-index-v2', key=id=>'campaign-v2/'+id;
function check(state){
 const sessions=state?.sessions;
 if(!sessions||typeof sessions!=='object'||Array.isArray(sessions)||!Object.keys(sessions).length)
   throw Error('Нет читаемых кампаний. Автосохранение остановлено.');
 for(const [id,s] of Object.entries(sessions)){
   if(!id||['__proto__','constructor','prototype'].includes(id)||!Array.isArray(s?.combatants)
     ||s.combatants.some(c=>!c||typeof c!=='object'||!Number.isFinite(c.id)))
      throw Error('Повреждены данные кампании. Исходная копия сохранена.');
 }
 return state;
}
function transaction(db,mode,run){
 return new Promise((resolve,reject)=>{
  const tx=db.transaction('campaigns',mode);
  const store=tx.objectStore('campaigns');
  let result,error;
  const guard=fn=>event=>{try{fn(event?.target.result)}catch(e){error=e;tx.abort()}};
  tx.oncomplete=()=>resolve(result);
  tx.onabort=()=>reject(error||tx.error||Error('Запись прервана'));
  guard(()=>run(store,guard,value=>{result=value}))();
 });
}
async function open(){
 const db=await new Promise((resolve,reject)=>{
   const req=indexedDB.open('tracker-campaigns-v1',1);
   req.onupgradeneeded=()=>req.result.createObjectStore('campaigns');
   req.onerror=()=>reject(req.error);
   req.onsuccess=()=>resolve(req.result);
 });
 let version=null, queue=Promise.resolve(), retryAll=false;
 const state=await transaction(db,'readwrite',(store,guard,done)=>{
   store.get(head).onsuccess=guard(index=>{
     if(index!==undefined){
       if(!Array.isArray(index?.ids)||!index.ids.length||!Number.isSafeInteger(index.version))throw Error('Повреждён список кампаний');
       version=index.version;
       const entries=[];
       if(new Set(index.ids).size!==index.ids.length)throw Error('Повтор кампании в сохранении');
       for(const id of index.ids)store.get(key(id)).onsuccess=guard(value=>{
         entries.push([id,value]);
         if(entries.length===index.ids.length)done(check({sessions:Object.fromEntries(entries),current:index.current}));
       });
       return;
     }
     store.get('state').onsuccess=guard(saved=>{
       if(saved===undefined){
         const legacy=localStorage.getItem('dnd_sessions');
         if(legacy===null)return done(null);
         saved={sessions:JSON.parse(legacy),current:localStorage.getItem('dnd_current_session')};
       }
       check(saved);
       const ids=Object.keys(saved.sessions);
       for(const id of ids){
         store.put(saved.sessions[id],key(id));
         store.get(key(id)).onsuccess=guard(value=>{
           if(JSON.stringify(saved.sessions[id])!==JSON.stringify(value))throw Error('Не удалось проверить перенос');
         });
       }
       version=1;
       store.put({ids,current:saved.current,version},head);
       done(saved);
     });
   });
 });
 function save({sessions,current},all=false){
   // saveCurrentStateToSession replaces, never mutates, each combatants snapshot.
   const copy=Object.fromEntries(Object.entries(sessions).map(([id,s])=>[id,{...s}]));
   const ids=Object.keys(copy);
   if(!Object.hasOwn(copy,current))return Promise.reject(Error('Нет текущей кампании'));
   const task=queue.then(async()=>{
     const next=(version??0)+1;
     await transaction(db,'readwrite',(store,guard)=>{
       store.get(head).onsuccess=guard(index=>{
         if((index?.version??null)!==version)throw Error('Другая вкладка изменила кампании. Сохраните копию перед обновлением.');
         for(const id of (all||retryAll||!index?ids:[current]))store.put(copy[id],key(id));
         for(const id of index?.ids||[])if(!Object.hasOwn(copy,id))store.delete(key(id));
         store.put({ids,current,version:next},head);
       });
     });
     version=next;
     retryAll=false;
   });
   queue=task.catch(()=>{retryAll=true});
   return task;
 }
 return {state,save};
}
root.CampaignStore={open};
})(window);

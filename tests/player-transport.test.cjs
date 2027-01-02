const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const script=fs.readFileSync('player-display.js','utf8');
const frames=[],store=new Map();
let pulse,request,full=false;
const ctx={
 window:{},URL,
 setInterval:f=>pulse=f,
 localStorage:{
  getItem:key=>store.get(key),
  setItem:(key,value)=>{if(full)throw Error('QuotaExceededError');store.set(key,value);}
 },
 BroadcastChannel:class{
  postMessage(message){frames.push(structuredClone(message));}
  addEventListener(_,fn){request=()=>fn({data:{type:'request'}});}
 }
};
vm.runInNewContext(script,ctx);
const api=ctx.window.PlayerDisplay;
const heroes=Array.from({length:50},(_,i)=>({
 id:i,initiative:55-i,name:'Страж '+i,ac:18,currentHp:58,maxHp:62,
 avatar:'data:image/webp;base64,'+'A'.repeat(100000)+(i%5),
 conditions:['Отравленный','Истощённый'],exhaustion:2
}));
api.publish(heroes,0,1);
assert.equal(frames[0].participants.filter(p=>p.image).length,5);
const size=message=>Buffer.byteLength(JSON.stringify(message));
assert(size(frames[0])<600000);
assert(store.get('dnd_player_display_v1').length<30000);
for(let i=0;i<20;i++)api.publish(heroes,0,1);
assert.equal(frames.length,1);
heroes[0].currentHp=56;
api.publish(heroes,0,1);
assert.equal(frames.length,2);
assert(size(frames[1])<30000);
assert.equal(frames[1].participants[0].metrics.hp,56);
pulse();assert.equal(frames[2].type,'pulse');assert(size(frames[2])<200);
request();assert.equal(frames[3].participants.filter(p=>p.image).length,5);
full=true;
assert.doesNotThrow(()=>api.publish(heroes,1,1));
assert.equal(frames[4].currentId,'1');
assert.doesNotThrow(pulse);
const hidden=api.project([{isMonster:true,name:'Тайна',avatar:'images/secret-name.webp',id:1,initiative:2,ac:22}],0,1);
assert(!JSON.stringify(hidden).includes('secret-name'));
console.log('PASS player channel 50 participants / 5 distinct synthetic portraits, bytes',JSON.stringify({initial:size(frames[0]),hp:size(frames[1]),pulse:size(frames[2])}));

// Run from the repository root with Playwright + Chromium installed.
// Optional flags: --example ../character-example.json --screens ../tv-screens --webrtc
const assert=require('node:assert/strict');
const fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require('playwright');
const get=flag=>process.argv.includes(flag)?process.argv[process.argv.indexOf(flag)+1]:null;
const root=path.resolve(__dirname,'..'),origin='http://localhost:47391/';
const width=1366,height=768;
const types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.json':'application/json','.webp':'image/webp','.jpg':'image/jpeg','.png':'image/png','.svg':'image/svg+xml','.txt':'text/plain; charset=utf-8'};
const screens=get('--screens'),example=get('--example');
const fixture={
 name:{value:'Лира'},info:{level:{value:9},race:{value:'Эльф'},charClass:{value:'Бард 6 / Чародей 3'},charSubclass:{value:'Знания'}},
 stats:{wis:{score:16},dex:{score:16},cha:{score:18}},skills:{perception:{isProf:2}},
 vitality:{'hp-max':{value:71},'hp-current':{value:52},'hp-temp':{value:6},shield:{value:true,mod:'3'},ac:{value:'10+[DEX]'}},
 conditions:['poisoned'],exhaustion:'2',inspiration:true,spellsInfo:{base:{code:'cha'}},spells:{'slots-1':{value:4,filled:2}},
 bonuses:[{target:'save.all',value:1},{target:'spellAttack',value:1}]
};
async function run(){
 const browser=await chromium.launch();
 const errors=[];
 try{
  async function context(){
   const ctx=await browser.newContext({viewport:{width,height},reducedMotion:'reduce'});
   ctx.on('page',p=>{
    p.on('pageerror',err=>errors.push(err.message));
    p.on('dialog',async dialog=>{errors.push(dialog.message());await dialog.dismiss();});
   });
   // Serve the working tree only inside an isolated context, without an external server.
   await ctx.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.origin!==origin.slice(0,-1))return route.abort();
    const name=decodeURIComponent(url.pathname.slice(1))||'index.html';
    const file=path.resolve(root,name);
    if(!file.startsWith(root+path.sep)||name.includes('..')||name.startsWith('.'))return route.abort();
    try{
     let body=await fs.readFile(file);
     // Only this in-memory test copy exposes the closure's variables.
     if(name==='index.html')body=body.toString('utf8').replace('let combatants = [];',`let combatants = [];
       Object.defineProperties(window,{
         isSaved:{get:()=>!pendingWrites&&!unsaved},combatants:{get:()=>combatants},monstersReady:{get:()=>monstersReady},
         currentTurnIndex:{get:()=>currentTurnIndex,set:n=>currentTurnIndex=n}
       });
       Object.assign(window,{renderCombat,showHeroDetails});`);
     await route.fulfill({body,contentType:types[path.extname(file)]||'application/octet-stream'});}
    catch{await route.fulfill({status:404,body:''});}
   });
   ctx.setDefaultTimeout(7500);
   return ctx;
  }
  const ctx=await context(),master=await ctx.newPage(),tv=await ctx.newPage(),mirror=await ctx.newPage();
  await Promise.all([master.goto(origin),tv.goto(origin+'players.html'),mirror.goto(origin+'players.html')]);
  await master.waitForFunction(()=>window.monstersReady,null,{timeout:45000});
  async function upload(data,count){
   await master.locator('#jsonFileInput').setInputFiles({name:'hero.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
   await master.waitForFunction(n=>combatants.length===n,count);
  }
  await upload({version:'2',jsonType:'character',edition:'2014',data:JSON.stringify(fixture)},1);
  await upload({...fixture,name:'Ольда',conditions:[]},2);
  if(example)await upload(JSON.parse(await fs.readFile(example,'utf8')),3);
  const original=await master.evaluate(()=>combatants.map(c=>[c.name,c.ac,c.currentHp,c.maxHp,c.spellAttack,c.spellSaveDC]));
  assert.deepEqual(original[0],['Лира',16,52,71,9,16]);
  if(example)assert.deepEqual(original[2].slice(1),[13,24,27,5,13]);
  await master.evaluate(()=>showHeroDetails(combatants[0]));
  const detail=master.locator('#heroDetailsContent');
  assert.match(await detail.innerText(),/Знания/);
  assert.equal(await detail.locator('.hero-skill-prof').count(),18);
  await detail.locator('.hero-shield').click();assert.equal(await master.evaluate(()=>combatants[0].ac),13);
  await detail.locator('.hero-shield').click();await detail.locator('.hero-inspiration').click();
  assert.equal(await master.evaluate(()=>combatants[0].inspiration),false);
  await detail.locator('.hero-score[data-key="dex"]').fill('18');await master.keyboard.press('Tab');
  assert.equal(await master.evaluate(()=>combatants[0].ac),17);
  await master.keyboard.press('Escape');
  await master.waitForFunction(()=>window.isSaved);
  await master.reload({timeout:30000});await master.waitForFunction(()=>window.monstersReady&&combatants[0]?.ac===17,null,{timeout:45000});
  assert.equal(await master.evaluate(()=>combatants[0].spellSlots[1].used),2);
  const portrait=(await fs.readdir(path.join(root,'images'))).find(f=>/Clockwork_Dragon\.webp/.test(f));
  assert(portrait);
  await master.evaluate(avatar=>{
   const monsters=Array.from({length:15},(_,i)=>({
    id:100+i,isMonster:true,name:'Тайный дракон / Dragon',avatar,initiative:15-i,
    currentHp:95,maxHp:100,ac:29,tempHp:9,conditions:new Set(),exhaustion:0,log:[],spellSlots:{}
   }));
   combatants[0].initiative=22;combatants[1].initiative=20;
   combatants.push(...monsters,{...monsters[0],id:999,initiative:0,name:'Скрытый босс'});
   currentTurnIndex=combatants.indexOf(monsters[0]);
   renderCombat();
  },'images/'+portrait);
  for(const screen of [tv,mirror]){
   await screen.waitForFunction(()=>document.querySelectorAll('.order-item').length===17);
   await screen.waitForFunction(()=>document.querySelector('.portrait')?.naturalWidth>0);
   assert.match(await screen.locator('.public-card:not(.deck-exit) h2').innerText(),/Неизвестное существо №1/);
   assert.match(await screen.locator('#nextTurn').innerText(),/№2/);
   assert.equal(await screen.locator('.ally-metric').count(),0);
   const html=await screen.locator('body').innerHTML();
   assert(!/Тайный дракон|Clockwork_Dragon|Скрытый босс|КД 29/.test(html));
  }
  assert(!/Тайный дракон|Clockwork_Dragon|Скрытый босс|КД 29/.test(await master.evaluate(()=>localStorage.getItem('dnd_player_display_v1'))));
  const setHp=hp=>master.evaluate(n=>{combatants[currentTurnIndex].currentHp=n;renderCombat();},hp);
  await tv.evaluate(()=>window.initialCard=document.querySelector('.public-card:not(.deck-exit)'));
  for(const [hp,expected] of [[100,'Невредим'],[76,'Ранен'],[75,'Сильно ранен'],[50,'Окровавлен'],[25,'Тяжёлая травма'],[0,'Выведен из боя']]){
   await setHp(hp);
   await tv.waitForFunction(word=>document.querySelector('.public-card:not(.deck-exit) .health-badge')?.textContent.includes(word),expected);
  }
  assert(await tv.evaluate(()=>window.initialCard===document.querySelector('.public-card:not(.deck-exit)')&&!!document.querySelector('.art-frame.down')));
  await tv.locator('#following').click();await mirror.waitForFunction(()=>document.querySelector('.public-card:not(.deck-exit) h2')?.textContent.endsWith('№2'));
  await mirror.locator('#follow').click();await tv.waitForFunction(()=>document.querySelector('#follow').classList.contains('following'));
  await master.evaluate(()=>{currentTurnIndex=combatants.length-2;renderCombat();});
  await tv.waitForFunction(()=>document.querySelector('#nextTurn').textContent.includes('Лира')&&document.querySelector('#order').scrollTop>0);
  await master.evaluate(()=>{currentTurnIndex=0;renderCombat();});
  await tv.waitForFunction(()=>document.querySelector('.public-card:not(.deck-exit) h2')?.textContent==='Лира');
  const badges=await tv.locator('.public-card:not(.deck-exit) .public-badges').innerText();
  for(const part of ['52 / 71','+6 врем.','КД 17','Истощение 2','Отравленный'])assert(badges.includes(part),part);
  await tv.locator('#fullscreen').click();await tv.waitForFunction(()=>!!document.fullscreenElement);
  await tv.locator('#fullscreen').click();await tv.waitForFunction(()=>!document.fullscreenElement);
  for(const [w,h] of [[2560,1440],[1920,1080],[1600,900],[1536,864],[1440,900],[1366,768],[1280,720],[820,1180],[390,844]]){
   for(const zoom of [1,1.10,1.25]){
    await tv.setViewportSize({width:Math.floor(w/zoom),height:Math.floor(h/zoom)});
    const metrics=await tv.evaluate(()=>({overflow:document.documentElement.scrollWidth-innerWidth,portrait:document.querySelector('.public-card:not(.deck-exit) .art-frame').offsetHeight,control:document.querySelector('#follow').getBoundingClientRect().right-innerWidth}));
    assert(metrics.overflow<=1&&metrics.control<=1&&metrics.portrait>0,JSON.stringify({w,h,zoom,metrics}));
    if(screens&&zoom===1){await fs.mkdir(screens,{recursive:true});await tv.screenshot({path:path.join(screens,'players-'+w+'.png')});}
   }
  }
  if(process.argv.includes('--webrtc')){
   const guest=await (await context()).newPage();
   await guest.goto(origin+'players.html');
   await tv.locator('#linkTV').click();await tv.locator('#offer').click();
   await guest.locator('#linkTV').click();
   async function transfer(from,to){
    await from.waitForFunction(()=>document.querySelector('dialog textarea').value.length>0);
    const code=await from.locator('dialog textarea').inputValue();
    await to.locator('dialog textarea').fill(code);
    await to.locator('#accept').click();
    await to.waitForFunction(sent=>document.querySelector('dialog textarea').value!==sent,code,{timeout:15000});
   }
   await transfer(tv,guest);await transfer(guest,tv);
   await guest.waitForFunction(()=>document.querySelectorAll('.order-item').length===17);
   await guest.locator('#following').click();
   await mirror.waitForFunction(()=>document.querySelector('.public-card:not(.deck-exit) h2')?.textContent==='Ольда');
   await master.evaluate(()=>{currentTurnIndex=combatants.findIndex(c=>c.id===104);renderCombat();});
   await guest.waitForFunction(()=>document.querySelector('.public-card:not(.deck-exit) h2')?.textContent.endsWith('№5')&&document.querySelector('.public-card:not(.deck-exit) .portrait')?.naturalWidth>0);
   console.log('PASS WebRTC between isolated browser profiles');
  }
  await master.evaluate(()=>{
    const people=Array.from({length:50},(_,i)=>({id:i,name:'Страж '+(i+1),initiative:51-i,currentHp:90,maxHp:100,ac:17,conditions:['Отравленный']}));
    PlayerDisplay.publish(people,0,8);
    people[0].currentHp=47;
    PlayerDisplay.publish(people,0,8);
  });
  await mirror.waitForFunction(()=>document.querySelectorAll('.order-item').length===50&&document.querySelector('.public-card:not(.deck-exit) .public-badges')?.textContent.includes('47 / 100'));
  assert.deepEqual(errors,[]);
  console.log('PASS Chromium imports + existing-state reload, 2 player windows, privacy, badges, portrait, queue wrap, fullscreen, 27 CSS viewports');
 }catch(e){if(errors.length)console.error(errors);throw e;}finally{await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});

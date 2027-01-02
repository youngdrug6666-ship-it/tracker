// Playwright. Local files, ephemeral profiles and synthetic fixtures only.
const http=require('node:http'), fs=require('node:fs'), path=require('node:path');
const assert=require('node:assert/strict'), {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'), compare=process.env.TRACKER_BASELINE;
const runDir=process.env.TRACKER_TEST_DIR||process.cwd();
const file=name=>path.resolve(runDir,name);
const errors=[];
const mime={js:'text/javascript',html:'text/html',css:'text/css',json:'application/json',svg:'image/svg+xml',jpg:'image/jpeg',webp:'image/webp',png:'image/png',ogg:'audio/ogg',wav:'audio/wav'};
function serve(req,res){
 const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname).replace(/^\/tracker\//,'')||'index.html';
 const dir=compare&&fs.existsSync(path.resolve(compare,pathname))?path.resolve(compare):root;
 const filename=path.resolve(dir,pathname);
 if(!filename.startsWith(dir+path.sep)||!fs.existsSync(filename)||!fs.statSync(filename).isFile()){res.writeHead(404);res.end();return}
 res.setHeader('content-type',(mime[path.extname(filename).slice(1)]||'application/octet-stream')+'; charset=utf-8');
 if(pathname==='index.html'){
   res.end(fs.readFileSync(filename,'utf8').replace('let combatants = [];', '$& window.testTracker={get all(){return combatants},get ready(){return monstersReady},get list(){return monstersLibrary},get spells(){return allSpellsList},get active(){return currentTurnIndex},get round(){return currentRound},get sessions(){return sessions},get current(){return currentSessionId},get saved(){return !pendingWrites&&!unsaved},addHero,addCombatant,applyDamage,applyHeal,renderCombat,saveCurrentStateToSession,showSpellDetail,showMonsterDetails,toggleCondition,loadSession,newSession,openBatchDamage,rollGroupedMonsterInitiative,sortByInitiative,nextTurn,undoCombatAction};'));return;
 }
 fs.createReadStream(filename).pipe(res);
}
async function bench(p) {
 const result=[];
 for(const n of [5,10,20,30,50]){
  const row=await p.evaluate(n=>{
    const t=testTracker;
    while(t.all.length<n)t.addHero();
    const card=document.querySelectorAll('.combat-card')[1];
    let times=[];
    for(let i=0;i<7;i++){
      const start=performance.now();
      t.applyDamage(t.all[0],1);
      void document.body.offsetHeight;
      times.push(performance.now()-start);
    }
    const otherCardPreserved=card.isConnected;const start=performance.now();t.rollGroupedMonsterInitiative(true);void document.body.offsetHeight;
    return {n,hpMedianMs:+times.sort((a,b)=>a-b)[3].toFixed(1),initiativeMs:+(performance.now()-start).toFixed(1),otherCardPreserved}
  },n);
  console.log(row);result.push(row);
  await p.waitForFunction(()=>testTracker.saved);
 }
 fs.writeFileSync(file(compare?'before.json':'after.json'),JSON.stringify(result,null,2));
}
async function main(){
 const server=http.createServer(serve);
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const url='http://127.0.0.1:'+server.address().port+'/tracker/';
 let browser;
 try {
  browser=await chromium.launch();
  async function fresh(legacy){
    const ctx=await browser.newContext({viewport:{width:1536,height:864}});
    await ctx.route('https://**',route=>route.fulfill({body:'',contentType:'text/css'}));
    const page=await ctx.newPage();
    if(legacy)await page.addInitScript(saved=>{if(!localStorage.getItem('dnd_sessions'))localStorage.setItem('dnd_sessions',saved)},JSON.stringify(legacy));
    page.on('pageerror',err=>errors.push(err.stack));page.on('console',m=>{if(m.type()==='error')errors.push([m.location().url,m.text().slice(0,200)])});
    page.on('response',r=>{if(r.status()>=400)errors.push([r.status(),r.url()])});
    page.on('dialog',d=>{console.log(d.message());d.dismiss()});
    const start=Date.now();
    await page.goto(url,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.testTracker?.ready,null,{timeout:90000});
    console.log('ready ms',Date.now()-start,await page.evaluate(()=>[testTracker.list.length,fullMonstersMap.size,testTracker.spells.length,performance.getEntriesByType('resource').reduce((n,r)=>n+r.decodedBodySize,0)]));
    return page;
  }
  const p=await fresh();p.setDefaultTimeout(7500);
  if(process.argv.includes('--hp'))await hitPoints(p);
  else if(process.argv.includes('--bench'))await bench(p);
  else if(process.argv.includes('--catalogue'))await catalogue(p);else if(process.argv.includes('--ui'))await ui(p);else await game(p,fresh,url);
  assert.deepEqual(errors,[]);
 }finally{if(errors.length)console.log(errors.slice(0,10));await browser?.close();server.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});



async function game(p,fresh,url){
 const saved=page=>page.waitForFunction(()=>window.testTracker?.ready&&testTracker.saved,null,{timeout:60000});
 const screen=async(page,name)=>page.screenshot({path:file(name+'.png'),animations:'disabled'});
 await p.evaluate(()=>{
   const t=testTracker;
   for(let i=0;i<5;i++)t.addHero();
   function add(en,ally=false){
     const m=t.list.find(m=>m.name.toLowerCase().endsWith(' / '+en.toLowerCase()));
     if(!m)throw Error('Missing '+en);
     const full=fullMonstersMap.get(m.name.toLowerCase());
     t.addCombatant({...m,isMonster:true,avatar:full.image,speed:30},true);
     const c=t.all.at(-1);c.isAlly=ally;
     if(c.maxHp<12)c.maxHp=c.currentHp=12;
   }
   for(let i=0;i<4;i++)add('Goblin');
   for(const name of ['Archmage','Ancient White Dragon','Lich','Pit Fiend','Awakened Tree'])add(name);
   add('Guard',true);
   t.renderCombat();t.saveCurrentStateToSession();
 });
 await saved(p);
 const id=async en=>p.evaluate(en=>testTracker.all.find(m=>m.name.toLowerCase().endsWith(' / '+en.toLowerCase())).id,en);
 const mage=await id('Archmage'),dragon=await id('Ancient White Dragon');
 const card=n=>'[data-combat-id="'+n+'"] ';
 assert.equal(await p.locator('.combat-card').count(),15);
 await screen(p,'game');
 await p.evaluate(()=>scrollTo(0,document.documentElement.scrollHeight));await screen(p,'resources');
 await p.evaluate(()=>scrollTo(0,0));
 const layouts=[];
 for(const [w,h] of [[2560,1440],[1920,1080],[1600,900],[1536,864],[1440,900],[1366,768],[1280,720],[820,1180],[390,844]]){
   for(const zoom of [1,1.1,1.25]){
     const width=Math.round(w/zoom),height=Math.round(h/zoom);
     await p.setViewportSize({width,height});
     const data=await p.evaluate(()=>{const cards=[...document.querySelectorAll('.combat-card')];
       return {cols:getComputedStyle(document.querySelector('#combatantsGrid')).gridTemplateColumns.split(' ').length,overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth,cardOverflow:Math.max(...cards.map(c=>c.querySelector('.card-content').scrollWidth-c.querySelector('.card-content').clientWidth)),heights:[...new Set(cards.map(c=>c.clientHeight))]};
     });
     layouts.push({w,h,zoom,...data});
     if(w===390&&zoom===1)await screen(p,'phone');
   }
 }
 assert.deepEqual(layouts.filter(l=>l.overflow>1||l.cardOverflow>1),[]);console.log('PASS 27 CSS viewports');
 fs.writeFileSync(file('layouts.json'),JSON.stringify(layouts));
 await p.setViewportSize({width:1536,height:864});
 if(process.argv.includes('--layout'))return;
 await p.locator('#rollEveryoneInitBtn').click();
 await p.locator('#sortInitBtn').click();
 assert.equal(await p.evaluate(()=>new Set(testTracker.all.filter(c=>c.name.endsWith(' / Goblin')).map(c=>c.initiative)).size),1);
 await p.evaluate(()=>{for(let i=0;i<testTracker.all.length*2;i++)testTracker.nextTurn()});
 assert.equal(await p.evaluate(()=>testTracker.round),3);
 await p.locator(card(dragon)+'.legendary-spend[data-resource=actions]').click();
 await p.locator(card(dragon)+'.legendary-spend[data-resource=resistance]').click();
 const resource=()=>p.evaluate(n=>testTracker.all.find(c=>c.id===n).legendaryResources,dragon);
 assert.equal((await resource()).resistance.used,1);
 await p.evaluate(n=>{for(let i=0;i<testTracker.all.length;i++){testTracker.nextTurn();if(testTracker.all[testTracker.active].id===n)break}},dragon);
 assert.equal((await resource()).actions.used,0);assert.equal((await resource()).resistance.used,1);
 const caster=async en=>{
    await p.evaluate(en=>{const s=testTracker.spells.find(m=>m.spellName.toLowerCase().endsWith(' / '+en));if(!s)throw Error(en);testTracker.showSpellDetail(s)},en);
    const form=p.locator('#spellCastForm');
    await form.locator('select[name=caster]').selectOption(String(mage));
    if(en!=='fireball')await form.locator('select[name=target]').selectOption('1');
    return form;
 };
 const submit=async form=>{await form.locator('[type=submit]').click();assert.equal(await form.locator('#spellCastStatus').innerText(),'Применено');await p.keyboard.press('Escape')};
 const get=n=>p.evaluate(n=>testTracker.all.find(c=>c.id===n),n);
 console.log('mage slots',(await get(mage)).spellSlots);
 let form=await caster('mage armor');
 await form.locator('[name=unarmored]').check();await submit(form);
 assert.equal((await get(1)).ac,13);
 await p.locator(card(1)+'.spell-effect-remove').click();assert.equal((await get(1)).ac,14);
 form=await caster('bless');
 await form.locator('summary').click();for(const n of [2,3])await form.locator('input[name=extra][value="'+n+'"]').check();
 await submit(form);
 for(const n of [1,2,3])assert.equal((await get(n)).activeSpellEffects[0].kind,'bless');
 assert.equal((await get(mage)).spellSlots[1].used,2);
 await p.locator(card(2)+'.spell-effect-remove').click();
 assert.equal((await get(2)).activeSpellEffects.length,0);assert.equal((await get(1)).activeSpellEffects.length,1);
 form=await caster('haste');await submit(form);
 assert.equal((await get(1)).ac,16);assert.equal((await get(3)).activeSpellEffects.length,0);
 const dmg=p.locator('#dmgVal-'+mage);
 await dmg.fill('11');await dmg.press('Enter');
 assert.equal((await get(mage)).concentrationChecks[0].dc,10);
 await p.locator(card(mage)+'.concentration-fail').click();
 assert.equal((await get(1)).ac,14);assert.equal((await get(1)).hasteRecovery,'waiting');
 form=await caster('fireball');
 await form.locator('[name=slot]').selectOption('4');
 await form.locator('[type=submit]').click();
 const batch=p.locator('#damageTable');
 await batch.locator('input[name=base]').fill('10');
 const rows=batch.locator('.target');
 const row=label=>rows.filter({hasText:label}).first();
 await row('Герой 1').locator('[data-scale="0.5"]').click();
 await row('Герой 2').locator('[data-scale="1"]').click();
 await row('Пробуждённое дерево').locator('[data-scale="1"]').click();
 await row('Исчадие ада').locator('[data-scale="1"]').click();
 assert.match(await row('Пробуждённое дерево').locator('output').innerText(),/20/);
 assert.match(await row('Исчадие ада').locator('.damage-total').innerText(),/иммунитет/);
 await screen(p,'batch');
 await batch.locator('input[name=base]').press('Enter');
 await p.keyboard.press('Escape');
 assert.equal((await get(1)).currentHp,25);assert.equal((await get(2)).currentHp,20);
 assert.equal((await get(mage)).spellSlots[4].used,1);
 await p.evaluate(()=>testTracker.openBatchDamage(1));
 await batch.locator('[data-kind=heal]').click();
 await batch.locator('input[name=base]').fill('100');await batch.locator('[type=submit]').click();
 assert.equal((await get(1)).currentHp,30);
 await p.locator('#undoCombatBtn').click();assert.equal((await get(1)).currentHp,25);
 await p.locator('#undoCombatBtn').click();assert.equal((await get(1)).currentHp,30);assert.equal((await get(mage)).spellSlots[4].used,0);
 await p.evaluate(()=>{const t=testTracker;for(const c of t.all.slice(0,4))for(const cond of ['Отравленный','Испуганный','Истощённый'])t.toggleCondition(c,cond)});
 await saved(p);
 const state=page=>page.evaluate(()=>testTracker.all.map(c=>[c.id,c.name,c.currentHp,c.ac,c.initiative,c.exhaustion,[...c.conditions],c.legendaryResources,c.spellSlots]));
 const expected=await state(p);
 await p.reload();await saved(p);assert.deepEqual(await state(p),expected);
 await p.evaluate(()=>testTracker.newSession());await saved(p);assert.equal(await p.locator('.combat-card').count(),0);
 await p.evaluate(()=>testTracker.loadSession('default'));await saved(p);assert.deepEqual(await state(p),expected);
 console.log('PASS 15 actors, turns, resources, cast, concentration, damage, healing, 2 undos, reload and sessions');
 await storage(p);await backup(p,fresh,saved,state,expected);
}


// Silent PCM fixture, no real audio assets or browser state.
function silentFile(name){
 const b=Buffer.alloc(44+8000*30,128);
 b.write('RIFF');b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);
 b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(8000,24);b.writeUInt32LE(8000,28);
 b.writeUInt16LE(1,32);b.writeUInt16LE(8,34);b.write('data',36);b.writeUInt32LE(b.length-44,40);
 return {name:name+'.wav',mimeType:'audio/wav',buffer:b};
}
async function backup(p,fresh,saved,state,expected){
 await p.locator('.audio-orb').click();
 await p.locator('.audio-new-folder').click();await p.locator('.audio-folder-form input').fill('Тест папки');
 await p.locator('.audio-folder-form input').press('Enter');
 await p.locator('.audio-upload input').setInputFiles([silentFile('Бой зимний лес'),silentFile('Второй файл')]);
 await p.locator('.audio-track').nth(1).waitFor();
 await p.locator('.audio-search').fill('лес бой');assert.equal(await p.locator('.audio-track').count(),1);
 await p.locator('[data-rename]').click();await p.locator('.audio-rename-form input').fill('Зимний лес');
 await p.locator('.audio-rename-form input').press('Enter');
 await p.locator('.audio-search').fill('');
 const tracks=p.locator('.audio-track [data-play]');
 await tracks.first().click();
 await p.waitForFunction(()=>[...document.querySelectorAll('audio')].some(a=>!a.paused&&a.duration));
 await tracks.nth(1).click();
 await p.waitForFunction(()=>document.querySelectorAll('audio').length===2);
 assert.equal(await p.evaluate(()=>[...document.querySelectorAll('audio')].filter(a=>!a.paused).length),1);
 await p.locator('[data-toggle-mix]').first().click();
 await p.waitForFunction(()=>[...document.querySelectorAll('audio')].every(a=>!a.paused));
 await p.locator('.audio-mute').click();assert.ok(await p.evaluate(()=>[...document.querySelectorAll('audio')].every(a=>!a.volume&&!a.paused)));
 await p.locator('.audio-mute').click();await p.locator('.audio-repeat').click();
 await p.locator('.audio-seek').fill('50');
 assert.ok(await p.evaluate(()=>[...document.querySelectorAll('audio')].some(a=>a.loop&&a.currentTime>=14)));
 await p.locator('.audio-seek').hover();await p.locator('.audio-time-preview:visible').waitFor();
 await p.locator('.audio-stop-all').click();
 await p.locator('.audio-close').click();
 await p.evaluate(()=>{
   localStorage.setItem('dnd_custom_monsters_v1',JSON.stringify([{name:'Дух тестовой копии',_customMonster:true,stats:{},ac:13,hp:12,hpFormula:'2d8+3',image:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a5K8AAAAASUVORK5CYII=',importFolder:'Моя папка'}]));
 });
 const download=p.waitForEvent('download');
 await p.evaluate(()=>document.querySelector('#exportBackupBtn').click());
 const path=await (await download).path();
 const {unpack}=require('../full-backup.js');
 const fromZip=await unpack(new Blob([fs.readFileSync(path)]));
 const original=JSON.parse(await fromZip.get('manifest.json').text());
 assert.equal(original.audio.length,2);
 for(const row of original.audio)assert.deepEqual(Buffer.from(await fromZip.get(row.file).arrayBuffer()),silentFile('x').buffer);
 const other=await fresh();
 await other.locator('#backupFileInput').setInputFiles({name:'copy.zip',mimeType:'application/zip',buffer:fs.readFileSync(path)});
 await other.waitForFunction(()=>/восстановлены|Не удалось/.test(document.querySelector('#backupStatus').textContent));
 assert.match(await other.locator('#backupStatus').textContent(),/восстановлены/);
 await saved(other);
 assert.deepEqual(await state(other),expected);
 const restored=await other.evaluate(async()=>{
    const db=await new Promise(r=>{const q=indexedDB.open('dnd_tracker_audio',1);q.onsuccess=()=>r(q.result)});
    const tracks=await new Promise(r=>{const q=db.transaction('tracks').objectStore('tracks').getAll();q.onsuccess=()=>r(q.result)});
    const rows=await Promise.all(tracks.map(async t=>[t.id,t.name,t.kind,t.folder,t.blob.size,[...new Uint8Array(await crypto.subtle.digest('SHA-256',await t.blob.arrayBuffer()))]]));
    const t=testTracker;
    return {rows,custom:JSON.parse(localStorage.dnd_custom_monsters_v1),prefs:JSON.parse(localStorage.dnd_audio_settings_v1),session:t.sessions[t.current],count:Object.keys(t.sessions).length};
 });
 const old=original.campaigns.sessions[original.campaigns.currentSession];
 assert.deepEqual(restored.custom,original.campaigns.monsters);
 assert.deepEqual(restored.session.combatants,old.combatants);
 assert.equal(restored.count,3);
 assert.deepEqual(restored.prefs.folders,JSON.parse(original.settings.dnd_audio_settings_v1).folders);
 for(const row of original.audio){
   const b=silentFile('x').buffer;
   assert.deepEqual(restored.rows.find(r=>r[0]===row.id),[row.id,row.name,row.kind,row.folder,b.length,[...require('node:crypto').createHash('sha256').update(b).digest()]]);
 }
 console.log('PASS mixer, search, folder, upload, rename, mute, seek, repeat, ZIP import in a second profile, complete combatants, custom art and audio bytes');
 const legacy={game:{name:'Legacy',combatants:[{id:7,name:'Импорт',maxHp:30,currentHp:17,conditions:['Отравленный']}],currentTurnIndex:0,currentRound:7,nextId:8}};
 const oldProfile=await fresh(legacy);
 assert.equal(await oldProfile.evaluate(()=>testTracker.round),7);
 await oldProfile.evaluate(()=>testTracker.applyDamage(testTracker.all[0],3));await saved(oldProfile);
 await oldProfile.reload();await saved(oldProfile);
 assert.equal(await oldProfile.evaluate(()=>testTracker.all[0].currentHp),14);
 assert.deepEqual(await oldProfile.evaluate(()=>JSON.parse(localStorage.getItem('dnd_sessions'))),legacy);
 console.log('PASS legacy localStorage migration, untouched original, IndexedDB readback');
}



async function catalogue(p){
 await p.context().route('**/images/**',route=>route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>'}));
 const stats={total:0,empty:[],failed:[],markers:[],titles:0,recharges:0};
 const n=await p.evaluate(()=>testTracker.list.length);
 for(let start=0;start<n;start+=60){
  const block=await p.evaluate(start=>{
    const report={failed:[],empty:[],markers:[],titles:0,recharges:0};
    for(const m of testTracker.list.slice(start,start+60)){
     try{
       testTracker.showMonsterDetails(m.name,true);
       const modal=document.getElementById('detailModal');
       if(document.getElementById('detailName').textContent!==m.name)report.empty.push(m.name);
       const body=modal.textContent;
       const marker=body.match(/(?:\[object Object\]|@ActorEmbeddedItem|@UUID\[|@Compendium\[|reference\{|\[\[\/|\bundefined\b|\bnull\b|\*\*1d20)/i);
       if(marker)report.markers.push([m.name,marker[0]]);
       report.titles+=modal.querySelectorAll('.bestiary-entry-title').length;
       report.recharges+=modal.querySelectorAll('.bestiary-entry-title[data-tooltip]').length;
     }catch(e){report.failed.push([m.name,e.stack?.slice(0,320)])}
    }
    return report;
  },start);
  for(const key of ['failed','empty','markers'])stats[key].push(...block[key]);
  stats.total=Math.min(n,start+60);stats.titles+=block.titles;stats.recharges+=block.recharges;
  fs.writeFileSync(file('rendered.json'),JSON.stringify(stats,null,2));
  if(block.failed.length>5)break;
 }
 console.log('rendered stat blocks',stats.total,stats.titles,stats.recharges,'markers',stats.markers.length,stats.markers.slice(0,4),'exceptions',stats.failed.slice(0,2));
 assert.equal(stats.failed.length,0);assert.equal(stats.empty.length,0);
}
async function ui(p){
 const button=selector=>p.locator(selector).first();
 await button('#toggleBtn').click();
 await button('#searchInput').fill('дракон древний белый');
 const row=p.locator('#monsterList .monster-item').filter({hasText:'Ancient White Dragon'}).first();
 await row.locator('.add-btn').click({modifiers:['Shift']});
 await p.locator('.count-dialog input').press('Enter');
 assert.equal(await p.locator('.combat-card').count(),4);
 await p.keyboard.press('Escape');
 await button('.info-burger').click();
 await button('#detailModal .ability-spend:not([data-cost])').click();
 assert.equal(await p.evaluate(()=>testTracker.all[0].rechargePending.length),1);
 await button('#detailLegendary [data-cost="2"]').click();
 assert.equal(await p.evaluate(()=>testTracker.all[0].legendaryResources.actions.used),2);
 const attack=button('#detailActions [data-formula^="1d20"]');
 await attack.click({modifiers:['Shift']});
 assert.match(await p.locator('#diceResultModal p').textContent(),/Преимущество/);
 await p.keyboard.press('Escape');assert.ok(await p.locator('#detailModal').isVisible());
 await p.keyboard.press('Escape');assert.ok(!await p.locator('#detailModal').isVisible());
 await p.evaluate(()=>testTracker.showMonsterDetails(testTracker.list.find(m=>m.name.endsWith(' / Archmage')).name));
 const link=button('#detailModal .spell-link');
 await link.hover();
 const pin=p.locator('#appTooltip button');await pin.click();
 await p.mouse.move(10,10);
 assert.ok(await pin.isVisible());assert.match(await pin.textContent(),/Закрыть/);
 await p.keyboard.press('Escape');assert.ok(!await pin.isVisible());assert.ok(await p.locator('#detailModal').isVisible());
 await p.keyboard.press('Escape');
 await p.locator('#dmgVal-2').fill('19');
 await p.locator('#dmgVal-1').fill('5');await p.locator('#dmgVal-1').press('Enter');
 assert.equal(await p.locator('#dmgVal-2').inputValue(),'19');assert.equal(await p.evaluate(()=>document.activeElement.id),'dmgVal-1');
 await p.evaluate(()=>document.activeElement.blur());await p.keyboard.press('Control+z');
 assert.equal(await p.evaluate(()=>testTracker.all[0].currentHp===testTracker.all[0].maxHp),true);
 console.log('PASS search, 4 copies, recharge mark, legendary cost, advantage, Escape stack, pin, HP focus, pending input & Ctrl+Z');
}



async function storage(p){
 // No writes outside a disposable browser context. Simulate an existing v1 database.
 await p.evaluate(async()=>{
    const db=await new Promise((ok,no)=>{const r=indexedDB.open('tracker-campaigns-v1');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
    const scope='test-only-legacy',derive=indexedDB.open.bind(indexedDB);
    indexedDB.open=(name,ver)=>derive(name==='tracker-campaigns-v1'?scope:name,ver);
    const legacy={current:'s12',sessions:{}};
    for(let i=0;i<80;i++)legacy.sessions['s'+i]={name:'session '+i,currentRound:i+1,nextId:2,currentTurnIndex:0,combatants:[{name:'fixture',id:1,currentHp:30,conditions:{__type:'Set',values:['Отравленный']}}]};
    const temp=await new Promise((ok,no)=>{const r=indexedDB.open(scope,1);r.onupgradeneeded=()=>r.result.createObjectStore('campaigns');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
    const transact=(write=false)=>new Promise((ok,no)=>{const tx=temp.transaction('campaigns',write?'readwrite':'readonly');const s=tx.objectStore('campaigns');const r=write?s.put(legacy,'state'):s.get('state');tx.oncomplete=()=>ok(r.result);tx.onabort=()=>no(tx.error)});
    await transact(true);
    const a=await CampaignStore.open(),b=await CampaignStore.open();
    const equal=(left,right)=>{if(JSON.stringify(left)!==JSON.stringify(right))throw Error('migration mismatch')};
    equal(a.state.sessions,legacy.sessions);
    const calls=[],put=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(value,key){calls.push(key);return put.call(this,value,key)};
    a.state.sessions.s12.combatants[0].currentHp=3;
    await a.save(a.state);
    equal(calls,['campaign-v2/s12','campaign-index-v2']);
    let blocked=false;
    try{await b.save(b.state)}catch(e){blocked=e.message.includes('вкладка')}
    if(!blocked)throw Error('write conflict not detected');
    equal((await CampaignStore.open()).state.sessions,a.state.sessions);equal(await transact(),legacy);
    IDBObjectStore.prototype.put=put;indexedDB.open=derive;temp.close();db.close();
 });
 console.log('PASS 80 v1 sessions, atomic migration, snapshot readback, only one session written, stale second tab rejected');
}

async function hitPoints(p){
 const find=async name=>{
  await p.locator('#searchInput').fill(name);
  const row=p.locator('#monsterList .monster-item').filter({hasText:' / '+name}).first();
  await row.waitFor();return row;
 };
 const last=()=>p.evaluate(()=>testTracker.all.at(-1)?.maxHp);
 await p.locator('#toggleBtn').click();
 await find('Duergar');
 const regular=p.locator('#monsterList .monster-item').filter({has:p.locator('b',{hasText:/ \/ Duergar$/})});
 await regular.locator('.info-btn').click();
 assert.equal(await p.locator('#detailHP').innerText(),'26 (4d8+8)');
 await p.keyboard.press('Escape');
 const half=await find('Reduced-Threat Behir');
 assert.match(await half.innerText(),/♥ 84/);
 await half.locator('.add-btn').click();
 assert.equal(await last(),84);
 assert.equal(await p.locator('.combat-card .random-hp').count(),0);
 await (await find('Bestial Spirit')).locator('.add-btn').click({modifiers:['Shift']});
 const dlg=p.locator('.summon-hp'),level=dlg.locator('input').first();
 await level.fill('4');
 await dlg.locator('select').selectOption({label:'Земля'});
 await dlg.locator('input').last().fill('3');
 assert.equal(await dlg.locator('output').innerText(),'40 ХП у каждого · КД 15');
 await p.screenshot({path:file('summon.png')});
 await dlg.locator('footer button').last().click();
 assert.deepEqual(await p.evaluate(()=>testTracker.all.map(m=>m.maxHp)),[84,40,40,40]);
 await (await find('Steel Defender')).locator('.add-btn').click();
 await level.fill('5');
 await dlg.locator('input').last().fill('3');
 assert.equal(await dlg.locator('output').innerText(),'30 ХП · КД 15');
 await level.fill('21');
 assert.equal(await dlg.locator('output').innerText(),'Проверьте параметры');
 await p.keyboard.press('Escape');
 await dlg.waitFor({state:'detached'});
 assert.equal(await p.locator('.combat-card').count(),4);
 await p.setViewportSize({width:390,height:844});
 await (await find('Fiendish Spirit')).locator('.add-btn').click();
 await level.fill('7');
 await dlg.locator('select').selectOption({label:'Юголот'});
 assert.equal(await dlg.locator('output').innerText(),'75 ХП · КД 19');
 assert.ok(await dlg.evaluate(el=>el.scrollWidth<=el.clientWidth));
 await dlg.locator('footer button').last().click();
 assert.equal(await last(),75);
 await p.waitForFunction(()=>testTracker.saved);
 await p.reload({waitUntil:'domcontentloaded'});
 await p.waitForFunction(()=>window.testTracker?.ready,null,{timeout:90000});
 assert.deepEqual(await p.evaluate(()=>testTracker.all.map(m=>m.maxHp)),[84,40,40,40,75]);
 assert.equal(await p.locator('.combat-card .random-hp').count(),0);
 assert.deepEqual(await p.evaluate(()=>testTracker.all.map(m=>m.ac)),[17,15,15,15,19]);
 assert.equal(await p.evaluate(()=>testTracker.all[1].sourceName),'Дух земли, животное');
 await p.setViewportSize({width:1366,height:768});
 assert.equal(await p.evaluate(()=>testTracker.list.filter(r=>r.summon).length),55);
 assert.equal(await p.evaluate(()=>testTracker.spells.filter(s=>BestiaryHP.forSpell(s,fullMonstersMap)).length),11);
 await p.locator('#toggleBtn').click();
 await find('Beast of the Sky');
 const sky=p.locator('#monsterList .monster-item').filter({hasText:'· TCE / Beast of the Sky'});
 assert.equal(await p.locator('#monsterList .monster-item').count(),2);
 await sky.locator('.add-btn').click();
 await level.fill('7');
 assert.equal(await dlg.locator('output').innerText(),'32 ХП · КД 16');
 await dlg.locator('input').last().fill('4');
 await dlg.locator('footer button').last().click();
 assert.equal(await last(),32);
 assert.equal(await p.evaluate(()=>testTracker.all.at(-1).ac),17);
 await (await find('Drake Companion')).locator('.add-btn').click();
 await level.fill('9');
 await dlg.locator('select').selectOption({label:'Огонь'});
 assert.equal(await dlg.locator('output').innerText(),'50 ХП · КД 18');
 await dlg.locator('footer button').last().click();
 await p.keyboard.press('Escape');
 assert.match(await p.locator('.combat-card').last().locator('[aria-label="Иммунитеты к урону"]').getAttribute('data-tooltip'),/огонь/);
 await p.evaluate(()=>testTracker.showSpellDetail(testTracker.spells.find(s=>s.spellName.endsWith('/ Summon Celestial'))));
 await p.locator('.summon-action button').click();
 await dlg.locator('select').selectOption({label:'Защитник'});
 await level.fill('6');
 assert.equal(await dlg.locator('output').innerText(),'50 ХП · КД 19');
 await dlg.locator('footer button').last().click();
 assert.equal(await p.evaluate(()=>testTracker.all.at(-1).sourceName),'Дух защитника');
 assert.equal(await p.evaluate(()=>testTracker.all.at(-1).ac),19);
 assert.match(await p.locator('.summon-action span').innerText(),/Добавлено/);
 console.log('PASS 55 summons, 11 linked spells, same-name ranger companion, multiclass PB, drake immunity, celestial AC');
 console.log('PASS 2014 HP, fixed + scaling, form, level, quantity, validation, cancellation, phone and reload');
}

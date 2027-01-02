// Conservative metadata generator for the 2014 audit. Data stays in a separate
// override layer so a new export can invalidate individual stale corrections.
'use strict';
const fs=require('node:fs'),path=require('node:path');
const B=require('../bestiary.js');
const revision='0f39b6990933ece4bd4f3a608f741eefd26a9723';
const dirs={TCoE:'TCE','MCV4EC (MTG)':'MCV4EC','D&D:HaT':'HAT-TG'};
const book=m=>dirs[m.source?.book]||m.source?.book;
const english=m=>m.name.split(' / ').at(-1).trim().replace(/\s+\(Legacy\)$/i,'');
const norm=s=>String(s).toLowerCase().replace(/[\s'’.,:–—-]+/g,'');
const key=(src,name)=>src+'|'+norm(name);
const number=v=>{if(v==null)return null;const [n,d=1]=String(v.cr??v).split('/');return Number(n)/Number(d);};
const stats=['str','dex','con','int','wis','cha'];
const match=(m,x)=>!!x&&!x.copied&&m._foundryRaw&&!m._customMonster&&m.source?.rules==='2014'&&
  x.source===book(m)&&norm(x.name)===norm(english(m))&&m.hp===x.hp?.average&&m.cr===number(x.cr)&&stats.every(k=>x[k]===m.stats?.[k]?.score);
function sources(dir){
 const db=new Map(),srd=new Map(),books=[];
 if(dir)for(const file of fs.readdirSync(dir).sort()){
  if(!file.endsWith('.json'))continue;
  const data=JSON.parse(fs.readFileSync(path.join(dir,file),'utf8'));
  if(file==='srd2014-monsters.json'){
   if(!data.every(x=>x.url?.startsWith('/api/2014/monsters/')))throw Error('Only SRD 2014 is supported');
   for(const m of data)srd.set(norm(m.name),m);
   continue;
  }
  if(data.revision!==revision||!data.monsters?.length)throw Error('Unexpected cache file '+file);
  for(const x of data.monsters){
   const id=key(x.source,x.name);db.set(id,db.has(id)?null:x);
  }
  books.push(file.slice(0,-5));
 }
 return {get:m=>db.get(key(book(m),english(m))),srd:m=>book(m)==='MM'&&srd.get(norm(english(m))),books};
}
const armor={
 'natural armor':'природный доспех',shield:'щит','leather armor':'кожаный доспех','plate armor':'латы',
 'studded leather armor':'проклёпанная кожа','hide armor':'шкурный доспех','chain shirt':'кольчужная рубаха',
 breastplate:'кираса','unarmored defense':'защита без доспехов','chain mail':'кольчуга','scale mail':'чешуйчатый доспех',
 'half plate armor':'полулаты','splint armor':'наборный доспех','psychic defense':'психическая защита',
 'ring mail':'колечный доспех','padded armor':'стёганый доспех','bracers of defense':'наручи защиты',
 'ring of protection':'кольцо защиты','cloak of protection':'плащ защиты','mage armor':'доспехи мага'
};
const tags={
 human:'человек','any race':'любая раса',demon:'демон',shapechanger:'перевёртыш',wizard:'волшебник',elf:'эльф',devil:'дьявол',
 dwarf:'дварф',goblinoid:'гоблиноид',gem:'самоцветный',warlock:'колдун',sorcerer:'чародей',cleric:'жрец',gith:'гит',
 titan:'титан',yugoloth:'юголот',druid:'друид','half-elf':'полуэльф',sahuagin:'сахуагин',orc:'орк',lizardfolk:'людоящер',
 dinosaur:'динозавр',bard:'бард','mind flayer':'иллитид','yuan-ti':'юань-ти',tiefling:'тифлинг',dragonborn:'драконорождённый',
 metallic:'металлический',chromatic:'цветной',paladin:'паладин',gnome:'гном',warforged:'кованый','half-orc':'полуорк',
 kobold:'кобольд',drow:'дроу',goblin:'гоблин',gnoll:'гнолл',hag:'карга',vampire:'вампир',monk:'монах',ranger:'следопыт'
};
const restriction={
 '(hover)':'парение','(winged boots)':'крылатые сапоги','(30 ft. in goblin form)':'30 фт. в форме гоблина',
 'in wolf or hybrid form':'в форме волка или гибрида','in rat or hybrid form':'в форме крысы или гибрида',
 '(40 ft. in wolf form)':'40 фт. в форме волка','(30 ft. when rolling, 60 ft. rolling downhill)':'катясь 30 фт., под гору 60 фт.',
 '(ring of swimming)':'кольцо плавания','(hover) in its true form only':'парение только в истинной форме',
 '(50 ft. with overdrive)':'50 фт. в режиме перегрузки','(40 ft. swim 30 ft. in bear or hybrid form)':'в форме медведя или гибрида 40 фт., плавание 30 фт.',
 '(in a straight line)':'по прямой',"(mariner's armor)":'доспех моряка','(60 ft. with boots of speed)':'60 фт. в сапогах скорости',
 '(10 ft. while shackled)':'10 фт. в кандалах','(see special equipment)':'см. особое снаряжение',
 '(vertical movement only; hover)':'только по вертикали, парение','(40 ft. in boar form)':'40 фт. в форме кабана',
 '(in one direction chosen at the start of its turn)':'одно направление на выбор в начале своего хода',
 '(hover, Graystaff magic)':'парение с серым посохом','(see bad flier below)':'см. ограничение полёта',
 '(only while mounted; hover)':'только со всадником, парение','(climb 30 ft. fly 60 ft. in bat or hybrid form)':'в форме летучей мыши или гибрида лазание 30 фт., полёт 60 фт.',
 '(in elf form; 40 ft. in fox and hybrid form)':'в форме эльфа, 40 фт. в форме лисы или гибрида',
 '(40 ft. in hybrid form, 50 ft. in dire wolf form)':'40 фт. в форме гибрида, 50 фт. в форме лютого волка',
 '(40 ft., climb 30 ft. in bear or hybrid form)':'в форме медведя или гибрида 40 фт., лазание 30 фт.',
 '(wolf form only)':'только в форме волка','(fox form only)':'только в форме лисы','(goat form only)':'только в форме козы',
 '(owl form only)':'только в форме совы','(winged form only)':'только в крылатой форме','(ruidium armor)':'доспех из руидия',
 '(20 ft. and swim 40 ft. in hybrid form)':'в форме гибрида 20 фт., плавание 40 фт.',
 '(hunter form only)':'только в форме охотника','(hover sentry form only)':'парение только в форме часового',
 '(40 ft. in tiger form)':'40 фт. в форме тигра',
 '(can see invisible creatures out to the same range)':'видит невидимых на той же дистанции','(rat form only)':'только в форме крысы',
 "(see devil's sight below)":'см. дьявольское зрение','(beast form only)':'только в форме зверя','(requires cloud rune)':'требуется облачная руна',
 '(blind beyond this radius)':'слепота за пределами радиуса',"(can't see beyond this radius)":'не видит за пределами радиуса',
 '(blind beyond this distance)':'слепота за пределами радиуса'
};
const modes={walk:'Ходьба',fly:'Полёт',swim:'Плавание',burrow:'Копание',climb:'Лазание'};
const senses={darkvision:'Тёмное зрение',blindsight:'Слепое зрение',truesight:'Истинное зрение',tremorsense:'Чувство вибрации'};
const defenses={resist:'damage_resistances',immune:'damage_immunities'};
// Bilingual action names only. A translation alone must never reclassify a feature:
// insist on the *same edition and book* explicitly listing it in that section.
const aliases={
 'Negate Spell':'Отмена заклинания','Instinctive Charm':'Инстинктивное очарование','Psionic Shield':'Псионический щит',
 "Dragon Queen's Favor":'Благосклонность королевы драконов','Rapid Adaptation':'Быстрая адаптация',Shriek:'Душераздирающий вопль',
 'Grim Harvest':'Мрачная жатва','Arcane Ward':'Магическая защита',Portent:'Знамение','Distort Gravity':'Искажение гравитации',
 'Slow Fall':'Медленное падение','Flash Powder':'Световой порошок','Disarming Words':'Обезоруживающие слова',
 "Stone's Endurance":'Телосложение камня','Magic Allergy':'Аллергия на магию','Scouring Instruction':'Чёткие указания',
 'Engine of Pain':'Двигатель боли','Shape Theft':'Кража облика','Magic Shield':'Магический щит',
 'Violent Retaliation':'Жестокое возмездие','Protective Shield':'Ограждающий щит',Parry:'Парирование',
 'Tightening Embrace':'Сжимающие объятия','Intercept Attack':'Перехват атаки','Protective Thrall':'Раб защитник',
 'Biting Rebuke':'Язвительный упрёк','Uncanny Dodge':'Невероятное уклонение','Misty Escape':'Туманное исчезновение|Туманный побег|Туманное бегство',
 'Magical Discharge':'Магическая разрядка','Deadly Reach':'Смертельная досягаемость','Feed on Weakness':'Подпитка слабостью',
 'Reversal of Fortune':'Поворот судьбы','Block the Path':'Преграждение пути','Animated Attack':'Оживлённая атака',
 'Far Realm Step':'Шаг сквозь Дальний Предел','Bend Space':'Искажение пространства','Fuse Damage':'Отложенный урон',
 'Protective Link':'Защитная связь','Bloody Rampage':'Кровавое неистовство','Psychic Link':'Психическая связь',
 'Sense Thoughts':'Чутье мыслей','Spell Redirection':'Перенаправление заклинаний','Safe Descent':'Безопасный спуск',
 'Obscuring Mist':'Скрывающий туман','Second Wind':'Второе дыхание'
};
const bare=name=>name?.replace(/\s*[({].*$/,'').trim();
function facts(m,x,original){
 if(!match(m,x))return;
 const result={},changes={};
 // Only restore an empty field from the project's original Russian export.
 if(original?.name===m.name&&original.hp===m.hp&&original.cr===m.cr&&stats.every(k=>original.stats?.[k]?.score===m.stats[k].score)){
  for(const section of ['actions','features','reactions','bonus_actions'])for(const i of m[section]){
   if(i.description||i._displayDescription)continue;
   const candidates=(original[section]||[]).filter(old=>old.name===i.name&&old.description);
   if(candidates.length===1)(result.restored??=[]).push([section,i.name,candidates[0].description]);
  }
 }
 if(!m.damage_resistances&&x.resist?.some(g=>g.special?.includes("matching the animated breath's form"))){
  changes.damage_resistances=['','Урон, соответствующий форме существа (кислота, холод, огонь, электричество или яд)'];
 }
 for(const [type,section] of [['reaction','reactions'],['bonus','bonus_actions']]){
  for(const entry of x[type]||[]){
   const names=aliases[bare(entry.name)]?.toLowerCase().split('|');
   if(!names)continue;
   const candidates=['features','actions','reactions','bonus_actions'].flatMap(k=>m[k].filter(i=>names.includes(bare(i.name).toLowerCase())).map(i=>[k,i.name]));
   if(candidates.length!==1||candidates[0][0]===section)continue;
   (result.moves??=[]).push([...candidates[0],section]);
  }
 }
 for(const a of x.ac||[]){
  if(a?.ac!==m.ac||a.condition||!a.from?.length)continue;
  const labels=a.from.map(v=>armor[String(v).toLowerCase().replace(/^\{@item ([^|}]+).*$/,'$1')]);
  if(labels.every(Boolean)){result.armor=labels.join(' + ');result.ac=m.ac;}
 }
 if(x.type?.tags?.length){
  const words=x.type.tags.map(t=>t.prefix==='Drow'?'дроу':tags[t.tag||t]);
  if(words.every(Boolean))result.tags=words.join(', ');
 }
 if(x.cr?.lair||x.cr?.coven)result.alternateCR=x.cr.lair?'В логове '+x.cr.lair:'В шабаше '+x.cr.coven;
 for(const option of m.mythic_actions.filter(i=>!i.intro&&!i.cost)){
  const dice=option.description.match(/\d+d\d+/g)||[];
  const matches=(x.mythic||[]).filter(rule=>dice.length&&dice.every(d=>rule.dice.includes(d)));
  const cost=matches.length===1&&matches[0].name.match(/\(Costs (\d+) Actions\)/i);
  if(cost)(result.mythicCost??=[]).push([option.name,Number(cost[1])]);
 }
 for(const [k,field] of Object.entries(defenses)){
  const group=x[k]?.find(g=>g?.[k]?.slice().sort().join('/')==='bludgeoning/piercing/slashing');
  const current=m[field];
  if(!group||!current)continue;
  const note=group.note||'';
  if(/nonmagical/.test(note)&&!/дробящ/i.test(current)){
   result.warning='В '+x.source+' указана дополнительная защита от немагического дробящего, колющего и рубящего урона. Сверьте с версией приключения.';
  }
  if(group.preNote==='nonmagical'&&note==='(from stoneskin)'&&current.includes('с каменной кожей')){
   changes[field]=[current,current.replace('дробящий, колющий, рубящий; ','')];
   continue;
  }
  if(!/^(from nonmagical attacks|that is nonmagical)/.test(note)||!/(?:^|; )дробящий, колющий, рубящий$/.test(current))continue;
  let suffix=note==='that is nonmagical'?' от немагических источников':' от немагических атак';
  if(/silver/.test(note))suffix+=' (кроме посеребрённого оружия)';
  if(/adamantine/.test(note))suffix+=' (кроме адамантинового оружия)';
  if(/dim light/.test(note))suffix+=' только в тусклом свете или темноте';
  changes[field]=[current,current.replace(/(?:^|; )silver; /,'; ')+suffix];
 }
 let speed=m.speed,vision=m.senses;
 for(const [k,label] of Object.entries(modes)){
  const v=x.speed?.[k];if(v==null)continue;
  const n=v.number??v;
  if(!Number.isFinite(n))continue;
  const mode=label+' '+n+' фт.';
  if(n>0&&!speed.includes(label))speed+=(speed?', ':'')+mode;
  if(!speed&&n===0&&!Object.values(x.speed).some(v=>(v?.number??v)>0))speed=mode;
  const condition=restriction[v.condition];
  if(!condition||condition==='парение')continue;
  if(k==='fly')speed=speed.replace(' (парение)','');
  if(speed.includes(mode)&&!speed.includes(condition))speed=speed.replace(mode,mode+' ('+condition+')');
 }
 for(const s of x.senses||[]){
  const [all,k,n,condition]=s.match(/^(\w+) (\d+) ft\. (\(.+\))$/)||[];
  if(!all||!restriction[condition]||!senses[k]||/слепот|не видит|радиус/i.test(m.senses))continue;
  const t=senses[k]+' '+n+' фт.';
  vision=vision.replace(t,t+' ('+restriction[condition]+')');
 }
 if(speed!==m.speed)changes.speed=[m.speed,speed];
 if(vision!==m.senses)changes.senses=[m.senses,vision];
 if(Object.keys(changes).length)result.changes=changes;
 if(Object.keys(result).length)return {key:B.factKey(m),...result};
}
module.exports={sources,facts,match,number,stats,modes,senses,defenses,norm,english};

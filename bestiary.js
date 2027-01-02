(function(root){
'use strict';
const abilities=['str','dex','con','int','wis','cha'];
const abilityLabels={str:'Сила',dex:'Ловкость',con:'Телосложение',int:'Интеллект',wis:'Мудрость',cha:'Харизма'};
const skillLabels={acrobatics:'Акробатика','animal-handling':'Уход за животными',arcana:'Магия',athletics:'Атлетика',deception:'Обман',history:'История',insight:'Проницательность',intimidation:'Запугивание',investigation:'Анализ',medicine:'Медицина',nature:'Природа',perception:'Восприятие',performance:'Выступление',persuasion:'Убеждение',religion:'Религия','sleight-of-hand':'Ловкость рук',stealth:'Скрытность',survival:'Выживание'};
const codes={acr:'acrobatics',ani:'animal-handling',arc:'arcana',ath:'athletics',dec:'deception',his:'history',ins:'insight',itm:'intimidation',inv:'investigation',med:'medicine',nat:'nature',prc:'perception',per:'persuasion',rel:'religion',slt:'sleight-of-hand',ste:'stealth',sur:'survival'};
const types={aberration:'Аберрация',beast:'Зверь',celestial:'Небожитель',construct:'Конструкт',dragon:'Дракон',elemental:'Элементаль',fey:'Фея',fiend:'Исчадие',giant:'Великан',humanoid:'Гуманоид',monstrosity:'Монстр',ooze:'Слизь',plant:'Растение',undead:'Нежить'};
const modes={walk:'Ходьба',fly:'Полёт',swim:'Плавание',burrow:'Копание',climb:'Лазание'};
const senses={blindsight:'Слепое зрение',darkvision:'Тёмное зрение',tremorsense:'Чувство вибрации',truesight:'Истинное зрение',passive_perception:'Пассивное восприятие'};
const languages={common:'Общий',draconic:'Драконий',dwarvish:'Дварфийский',elvish:'Эльфийский',giant:'Великанский',gnomish:'Гномий',goblin:'Гоблинский',halfling:'Полуросликов',orc:'Орочий',abyssal:'Бездны',celestial:'Небесный',infernal:'Инфернальный',primordial:'Первичный',sylvan:'Сильван',undercommon:'Подземный',deep_speech:'Глубинная речь',aquan:'Акван',auran:'Ауран',ignan:'Игнан',terran:'Терран',telepathy:'Телепатия'};
const saveNames={str:'Силы',strength:'Силы',dex:'Ловкости',dexterity:'Ловкости',con:'Телосложения',constitution:'Телосложения',int:'Интеллекта',intelligence:'Интеллекта',wis:'Мудрости',wisdom:'Мудрости',cha:'Харизмы',charisma:'Харизмы'};
const damageNames={necrotic:'некротической энергией',piercing:'колющий',slashing:'рубящий',bludgeoning:'дробящий',cold:'холодом',fire:'огнём',poison:'ядом',acid:'кислотой',lightning:'электричеством',thunder:'звуком',force:'силовым полем',psychic:'психический',radiant:'излучением'};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function clean(value,paragraphs=false){
 if(value==null)return '';
 if(Array.isArray(value))return value.map(v=>clean(v,paragraphs)).filter(Boolean).join(', ');
 if(typeof value==='object')return clean(value.text??value.value??value.description??value.content??'',paragraphs);
 let s=String(value).replace(/\[object Object\]\s*;?\s*|\b(?:undefined|null)\b/gi,'')
  .replace(/The \{creature\} makes a number of attacks in one action\. These attacks can be of the same type or a mixed variety of its attack actions\./gi,'Существо совершает несколько атак одним действием. Оно может повторять одну атаку или сочетать разные виды атак.')
  .replace(/\{creature\}/gi,'существо');
 if(s.includes('[[')||s.includes('@')||s.includes('**')){
  s=s.replace(/\*\*1d20\s*[+-]\s*\d+\*\*\{([+-]\d+)\}/gi,'$1').replace(/\*\*/g,'')
   .replace(/@(?:condition|spell)\[([^\]]+)\](?!\{)/gi,'$1')
   .replace(/\[\[\/(?:heal|damage)\s+[^\]]+\]\]\{([^}]+)\}/gi,'$1')
   .replace(/\[\[\/heal\s+([^\]]+)\]\]/gi,'$1')
   .replace(/\[\[lookup\s+@item.level\]\]/gi,'круг заклинания')
   .replace(/\[\[max\((\d+),\s*@item\.level\s*-\s*(\d+)\)\]\]/gi,'круг заклинания минус $2 (минимум $1)')
   .replace(/\[\[max\((\d+),\s*floor\(@flags\.dnd5e\.summon\.level\s*\/\s*2\)\)\]\](?:\{Количество атак\})?/gi,'Число атак — половина круга заклинания с округлением вниз (минимум $1)')
   .replace(/\[\[\/\s+r\s+/gi,'[[/r ').replace(/\[\[\/attack\]\]/gi,'бонус атаки не указан')
   .replace(/\[\[\/damage average\]\]\s*урон[а]?/gi,'урон не указан в экспорте')
   .replace(/@srd5e\.userchar\.spellAttackRanged(?:\s*\(ваш модификатор броска атаки заклинанием\))?/gi,'ваш бонус атаки заклинанием')
   .replace(/(?:уровень|круг)\s+(\(\d+ яч[а-яё]+)\}/gi,'круг $1)')
   .replace(/\[\[\/damage\s+average extended\]\]/gi,'средний урон по описанию');
 }
 for(let i=0;i<3;i++)s=s.replace(/&amp;/gi,'&').replace(/&quot;/gi,'"').replace(/&#0*39;|&apos;/gi,"'").replace(/&nbsp;/gi,' ').replace(/&lt;/gi,'<').replace(/&gt;/gi,'>');
 s=s.replace(/<\/(?:p|div|li|h[1-6])\s*>|<br\s*\/?>/gi,'\n').replace(/<[^>]*>/g,' ');
 s=s.replace(/(?:&|@)*(?:reference|eference)(?:\[[^\]]*\])?\{([^}]+)\}/gi,'$1');
 s=s.replace(/(?:&|@)reference\[([^\]]+)\]/gi,(_,x)=>({prone:'сбит с ног',frightened:'испуган',difficultterrain:'труднопроходимая местность',heavilyobscured:'сильно заслоняющая местность'}[x.toLowerCase()]||x));
 s=s.replace(/@ActorEmbeddedItem\[[^\]]+\]\[[^\]]+\]\{([^}]+)\}/gi,' $1 ');
 s=s.replace(/([.!?])(?=[А-ЯЁ])/g,'$1 ').replace(/сотворяетодно/g,'сотворяет одно');
 s=s.replace(/@(?:ActorEmbeddedItem|condition|spell|Item|Actor)\[[^\]]+\]\{([^}]+)\}/gi,'$1');
 s=s.replace(/@(?:UUID|Compendium)\[[^\]]+\]\{([^}]+)\}/gi,'$1').replace(/@(?:UUID|Compendium)\[[^\]]+\]/gi,'');
 s=s.replace(/(?:испытание|спасбросок)?\s*\[\[\/save\s+([^\]]+)\]\](?:\{([^}]*)\})?/gi,(_,args,label)=>{const ability=args.match(/(?:ability=)?(strength|dexterity|constitution|intelligence|wisdom|charisma|str|dex|con|int|wis|cha)/i)?.[1]?.toLowerCase();const dc=Number(args.match(/dc=(\d+)/i)?.[1]||args.match(/\s(\d+)/)?.[1]||0)||Number(label?.match(/(?:Сл|DC)\s*(\d+)/i)?.[1]||0);return ' спасбросок '+(saveNames[ability]||label||'характеристики')+(dc>0?' Сл '+dc:'');});
 s=s.replace(/\[\[\/check\s+([^\]]+)\]\](?:\{([^}]*)\})?/gi,(_,args,label)=>{if(label)return label;const ability=args.match(/(?:ability=)?([a-z]+)/i)?.[1]?.toLowerCase(),dc=Number(args.match(/(?:dc=|\s)(\d+)/)?.[1]||0);return 'проверка '+(saveNames[ability]||'характеристики')+(dc>0?' Сл '+dc:'');});
 s=s.replace(/\[\[\/(?:r|roll|attack)\s+([^\]]+)\]\]\{([^}]+)\}/gi,'$2');
 s=s.replace(/\(\[\[\/damage\s+([^\]]+)\]\]\)\s+урона/gi,(_,v)=>{const type=v.match(/type=([a-z]+)/i)?.[1],formula=v.replace(/\s+type=\S+/g,'');return '('+formula+') урона'+(type?' ('+(damageNames[type]||type)+')':'');});
 s=s.replace(/\[\[\/(?:r|roll)\s+1d20\s*([+-]\s*\d+)\s*\]\]\s*\(\s*([+-]\d+)\s*\)/gi,(_,bonus,label)=>label);
 s=s.replace(/\[\[\/(?:r|roll)\s+([^\]]+)\]\]/gi,'$1').replace(/\[\[\/damage\s+([^\]]+)\]\]/gi,(_,v)=>{const type=v.match(/type=([a-z]+)/i)?.[1];return v.replace(/\s+type=\S+/g,'')+(type?' '+(damageNames[type]||type):'');});
 s=s.replace(/\[\[lookup[^\]]+\]\]/gi,'').replace(/\{@\w+\s+([^}|]+)(?:\|[^}]+)?\}/g,'$1');
 s=s.replace(/\b(?:DEC|PER|SLT|PRC|INV|ARC|ITM|ACR|ANI|ATH|HIS|INS|MED|NAT|REL|STE|SUR)\b/g,x=>skillLabels[codes[x.toLowerCase()]]||x);
 s=s.replace(/\b(?:STR|DEX|CON|INT|WIS|CHA)\b/gi,x=>abilityLabels[x.toLowerCase()]);
 s=s.replace(/\b(?:walk|fly|swim|burrow|climb|blindsight|darkvision|tremorsense|truesight|hover)\b/gi,x=>modes[x.toLowerCase()]||senses[x.toLowerCase()]||(x.toLowerCase()==='hover'?'парение':x));
 s=s.replace(/\bft\.?/gi,'фт.').replace(/Аркана/g,'Магия').replace(/Расследование/g,'Анализ').replace(/Внимание/g,'Восприятие').replace(/\bEro\b/g,'Его').replace(/Выносливость/g,'Телосложение').replace(/Выносливости/g,'Телосложения').replace(/Испытание\s*/g,'');
 s=s.replace(/\[\[\/(?:attack|skill|item|br)\s+([^\]]+)\]\](?:\{([^}]*)\})?/gi,(match,args,label)=>label||(/\[\[\/attack/i.test(match)?'бросок атаки':args.replace(/extended/gi,'')));
 s=s.replace(/\[\[[^\]]+\]\]\{([^}]+)\}/g,'$1');
 s=s.replace(/\[\[[^\]]+\]\]/g,'[значение требует расчёта]');
 const mechanical={acid:'кислота',bludgeoning:'дробящий',cold:'холод',fire:'огонь',force:'силовой',lightning:'электричество',necrotic:'некротический',piercing:'колющий',poison:'яд',psychic:'психический',radiant:'излучение',slashing:'рубящий',thunder:'звук',blinded:'ослеплённый',charmed:'очарованный',deafened:'оглохший',exhaustion:'истощение',frightened:'испуганный',grappled:'схваченный',incapacitated:'недееспособный',invisible:'невидимый',paralyzed:'парализованный',petrified:'окаменевший',poisoned:'отравленный',prone:'сбит с ног',restrained:'опутанный',stunned:'ошеломлённый',unconscious:'бессознательный',nonmagical:'немагический',magical:'магический',unarmed:'безоружный',melee:'ближний бой',ranged:'дальний бой'};
 s=s.replace(/\b(acid|bludgeoning|cold|fire|force|lightning|necrotic|piercing|poison|psychic|radiant|slashing|thunder|blinded|charmed|deafened|exhaustion|frightened|grappled|incapacitated|invisible|paralyzed|petrified|poisoned|prone|restrained|stunned|unconscious|nonmagical|magical|unarmed|melee|ranged)\b/gi,x=>mechanical[x.toLowerCase()]);

 s=s.replace(/\s+([,.;!?])/g,'$1')
  .replace(/(\d+ яч[а-яё]+)\}/gi,'$1)').replace(/([а-яё])\}(?=[\s.,]|$)/gi,'$1')
  .replace(/([,;:])(?=[а-яё])/gi,'$1 ').replace(/(^|[^а-яё])испытание\s+(?=(?:Силы|Ловкости|Телосложения|Интеллекта|Мудрости|Харизмы)\s+(?:со\s+)?СЛ)/gi,'$1спасбросок ');
 return (paragraphs?s.replace(/[^\S\n]+/g,' ').replace(/\n\s*\n+/g,'\n').trim():s.replace(/\s+/g,' ').trim());
}
const norm=s=>clean(s).toLowerCase().replace(/ё/g,'е').replace(/\s*\([^)]*\)/g,'').trim();
function list(value){if(Array.isArray(value))return value.map(v=>clean(v)).filter(Boolean);if(value&&typeof value==='object')return Object.entries(value).map(([k,v])=>`${modes[k]||senses[k]||k}: ${clean(v)}`);return clean(value).split(/\s*[,;]\s*(?![^()]*\))/).filter(x=>x&&x!=='—');}
function chips(value){const parts=list(value);return parts.length?parts.map(x=>`<span class="bestiary-chip">${esc(x)}</span>`).join(''):'<span class="bestiary-empty">Не указано</span>';}
Object.assign(languages,{deep:'Глубинная речь',druidic:'Друидический',cant:'Воровской жаргон',gith:'Гитский',gnoll:'Гнолльский',aarakocra:'Ааракокра'});
function languageText(value){
 return clean(value).replace(/\bcustom,\s*/gi,'').replace(/it knew in life/gi,'которые знало при жизни').replace(/but doesn't speak it/gi,'но не говорит на нём').replace(/one language known by its creator/gi,'один из языков создателя').replace(/\bany (one|two|three|four) languages?\b/gi,(_,n)=>({one:'один любой язык',two:'два любых языка',three:'три любых языка',four:'четыре любых языка'})[n.toLowerCase()])
  .replace(/all languages/gi,'все языки').replace(/understands/gi,'понимает').replace(/but (?:can.not|cannot|can['’]t) speak/gi,'но не может говорить')
  .replace(/\b(?:deep speech|[a-z_]+)\b/gi,x=>Object.hasOwn(languages,x.toLowerCase().replace(' ','_'))?languages[x.toLowerCase().replace(' ','_')]:x);
}
function srdKey(m){return String(m.name||'').split('/').at(-1).trim().toLowerCase().replace(/\s+/g,' ');}
function enrich(m,srd){
 if(!srd)return false;
 if(Number(m.cr)!==srd.cr || abilities.some((k,i)=>Number(m.stats?.[k]?.score)!==srd.stats[i]))return false;
 m.speed=Object.entries(srd.speed).filter(([k])=>k in modes).map(([k,v])=>`${modes[k]} ${clean(v)}`).join(', ')+(srd.speed.hover?' (парение)':'');
 m.senses=Object.entries(srd.senses).map(([k,v])=>`${senses[k]||k} ${clean(v)}`).join(', ');
 m.passivePerception=srd.senses.passive_perception;
 m.skills=srd.proficiencies.filter(p=>p.proficiency.index.startsWith('skill-')).map(p=>`${skillLabels[p.proficiency.index.slice(6)]||p.proficiency.name} ${p.value>=0?'+':''}${p.value}`).join(', ');
 m.saves=srd.proficiencies.filter(p=>p.proficiency.index.startsWith('saving-throw-')).map(p=>`${abilityLabels[p.proficiency.index.slice(13)]} +${p.value}`).join(', ');
 m.languages=languageText(srd.languages);m._srdVerified=true;
 const actionNames={Bite:'Укус',Claw:'Коготь',Claws:'Когти',Tail:'Хвост',Slam:'Удар',Multiattack:'Мультиатака',Fist:'Кулак',Shortsword:'Короткий меч',Longsword:'Длинный меч'};
 m._regularActionNames=(srd.regularActions||[]).map(n=>norm(actionNames[n]||n));return true;
}
function applyStructure(m,source){
 if(!source || Number(m.cr)!==Number(source.cr) || Number(m.hp)!==source.hp || abilities.some((k,i)=>Number(m.stats?.[k]?.score)!==source.stats[i]))return false;
 m._sectionRules=source.rules;m._structureVerified=true;m._structureSource=source.source;m._sourceLegendaryCount=source.legendaryCount;
 m._regularActionNames=source.rules.filter(r=>r.section==='actions').map(r=>norm(r.name));
 m._sensesUnverified=false;m.senses=(source.senses||[]).map(clean).join(', ');m.passivePerception=source.passive;
 m.skills=Object.entries(source.skill||{}).map(([k,v])=>(skillLabels[k.replace(/ /g,'-')]||k)+' '+v).join(', ');
 m.saves=Object.entries(source.save||{}).map(([k,v])=>(abilityLabels[k]||k)+' '+v).join(', ');
 m.languages=languageText((source.languages||[]).join(', '));
 m.speed=Object.entries(source.speed||{}).filter(([k,v])=>k!=='canHover' && (typeof v==='number'||typeof v?.number==='number')).map(([k,v])=>(modes[k]||k)+' '+(typeof v==='number'?v:v.number)+' фт.'+(v?.condition?' '+clean(v.condition):'')).join(', ')+(source.speed?.canHover?' (парение)':'');
 return true;
}
function organize(monster){
 // Entry objects and section arrays are replaced below. No nested input is mutated.
 const m={...monster};
 if(!m._foundryRaw && srdKey(m)==='vecna the archlich'){m.senses='Истинное зрение 120 фт., Пассивное восприятие 25';m._sensesUnverified=false;m.skills='Восприятие +15, История +14, Магия +22, Проницательность +15';m.damage_immunities='яд; дробящий, колющий и рубящий от немагических атак';}
 if(!m._foundryRaw && srdKey(m)==='strahd von zarovich'){m._regularActionNames=['безоружный удар','укус'];m.senses='Тёмное зрение 120 фт.';m._sensesUnverified=false;m.skills='Восприятие +12, Магия +15, Религия +10, Скрытность +14';m.languages='Общий, Бездны, Великанский, Драконий, Инфернальный, Эльфийский';}
 const sections=['features','actions','bonus_actions','reactions','legendary_actions','mythic_actions','lair_actions','regional_effects'];
 const entries=sections.flatMap(section=>(Array.isArray(m[section])?m[section]:[]).map(item=>{
  const display=String(item._displayDescription??item.description??'')
   .replace(/\[\[lookup @name(?: \w+)?\]\]/gi,()=>String(m.name||'Существо').split(' / ')[0].trim())
   .replace(/\[\[lookup @abilities\.(\w+)\.mod\]\]/gi,(_,ability)=>m.stats?.[ability]?.mod??'модификатор характеристики');
  return {...item,section,name:clean(item.name),_sourceDescription:item._sourceDescription??item.description,_displayDescription:display,description:clean(display,true)};
 }));
 const intro=entries.find(x=>/^легендарные действия$/i.test(x.name));
 const mythic=entries.find(x=>/^мифические действия$/i.test(x.name));
 const prefix=/^мифическ(?:ие действия|ое действие):\s*/i;
 const optionName=s=>String(s).replace(prefix,'').replace(/\s*\((?:стоит|стоимость|затрат[аы]?|costs?)\s*\d+[^)]*\)/gi,'').trim().replace(/\.$/,'').toLowerCase().replace(/ё/g,'е');
 const labels=entry=>new Set((entry?.description||'').split('\n').slice(1).map(optionName));
 const inLegend=labels(intro),inMythic=labels(mythic);
 const legendaryText=clean(intro?.description);m.legendaryCount=Number(legendaryText.match(/(?:совершить|совершает|использовать)\s+(\d+)\s+легендарн/i)?.[1])||m._sourceLegendaryCount||null;
 const legendaryNames=new Map();
 if(intro)for(const e of entries){if(e===intro||e.name==='—'||e.name.length<3||e._rawSection)continue;const name=e.name.replace(/\s*\([^)]*\)/g,'');const escaped=name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');const match=legendaryText.match(new RegExp('(?:^|[.!?]\\s+)'+escaped+'(?:\\s*\\(([^)]*)\\))?\\.','i'));if(match)legendaryNames.set(norm(e.name),Number(match[1]?.match(/\d+/)?.[0])||1);}
 for(const s of sections)m[s]=[];const seen=new Set();
 for(const e of entries){let section=e.section;
  const attack=/атака (?:оружием|заклинанием)|(?:рукопашная|дистанционная) атака/i.test(e.description);
  const rule=m._sectionRules?.find(r=>norm(r.name)===norm(e.name)&&r.attack===attack);
  if(rule){section=rule.section;e.cost=rule.cost||null;e.creatureRefs=rule.creatures||[];
   if(rule.spellAbility){const label={str:'Сила',dex:'Ловкость',con:'Телосложение',int:'Интеллект',wis:'Мудрость',cha:'Харизма'}[rule.spellAbility];
    for(const key of ['description','_displayDescription'])e[key]=String(e[key]||'').replace(/(используя\s+)(?:Интеллект|Мудрость|Харизму|Харизма|Ловкость|Силу)(\s+в качестве)/i,'$1'+(rule.spellAbility==='cha'?'Харизму':label)+'$2');
   }
  }
  else if(e._rawSection){section=e.section;}
  else
  if(/^легендарн(?:ая устойчивость|ое сопротивление)/i.test(e.name)){section='features';e.name=e.name.replace(/Легендарная устойчивость/i,'Легендарное сопротивление');}
  else if(/^логово\s*:|^действия логова/i.test(e.name))section='lair_actions';
  else if(/^эффекты местности|^местные эффекты|^региональные эффекты/i.test(e.name))section='regional_effects';
  else if(legendaryNames.has(norm(e.name)) && !(e.section==='actions' && m._regularActionNames?.includes(norm(e.name)))){
   if(e.section==='actions' && m._regularActionNames?.includes(norm(e.name)))m.actions.push({...e});
   section='legendary_actions';e.cost=legendaryNames.get(norm(e.name));
  }
  else if(srdKey(m)==='strahd von zarovich' && ['очарование','дети ночи'].includes(norm(e.name)))section='actions';
  else if(srdKey(m)==='vecna the archlich' && ['полет проклятых','гнилая судьба','заклинания'].includes(norm(e.name)))section='actions';
  else if(section==='features' && /^(мультиатака|.*дыхание|(?:пугающее|ужасающее) присутствие)(?:\s|$)/i.test(e.name))section='actions';
  if(/^легендарн(?:ая устойчивость|ое сопротивление)/i.test(e.name)){section='features';e.name=e.name.replace(/Легендарная устойчивость/i,'Легендарное сопротивление');}
  // A named list in the introduction can disambiguate mislabeled mythic options.
  const label=optionName(e.name);
  if(e===intro||e===mythic){
   section=e===intro?'legendary_actions':'mythic_actions';
   e.intro=true;delete e.cost;
   const names=new Set(entries.filter(i=>i.section==='legendary_actions'||i.section==='mythic_actions'||prefix.test(i.name)).map(i=>optionName(i.name)));
   // Strip only standalone duplicates that also have a full entry. Preserve limits,
   // costs published only in the introduction and extra paragraphs (e.g. Tiamat).
   e._displayDescription=e._displayDescription.split('\n').filter((s,n)=>{
    if(n===0||!names.has(optionName(s)))return true;
    const cost=s.match(/\((?:стоит|стоимость|затрат[аы]?|costs?)\s*(\d+)/i);
    return cost&&!entries.some(i=>i.cost===Number(cost[1])&&optionName(i.name)===optionName(s));
   }).join('\n');
   e.description=clean(e._displayDescription,true);
  }else if(prefix.test(e.name)||section==='legendary_actions'&&inMythic.has(label)){
   section=inLegend.has(label)&&!inMythic.has(label)?'legendary_actions':'mythic_actions';
   e.name=e.name.replace(prefix,'');
  }else if(/^ответные действия(?:\s*[–—-]\s*Примечание)?$/i.test(e.name)&&entries.some(i=>i.section==='reactions'&&i!==e)){
   m.reactionIntro={...e,intro:true};continue;
  }else if(/^Эффекты на местности$/i.test(e.name))section='regional_effects';
  else if(section==='features'&&/^Мультиатака$/i.test(e.name))section='actions';
  const key=section+'|'+e.name.toLowerCase()+'|'+e.description.toLowerCase()+'|'+(e.cost||'');if(seen.has(key))continue;seen.add(key);
  const {section:old,...item}=e;
  if(srdKey(m)==='vecna the archlich' && norm(item.name)==='полет проклятых' && !item.name.includes('('))item.name+=' (перезарядка 5–6)';
  const recharge=item.description.match(/^\((перезарядка[^)]*|\d+\s*(?:в день|раз[^)]*|\/день))\)\s*/i);
  if(recharge && (!item.name.includes('(')||item.name.toLowerCase().replace(/[–—]/g,'-').includes(recharge[1].toLowerCase().replace(/[–—]/g,'-')))){
   if(!item.name.includes('('))item.name+=' ('+recharge[1]+')';
   item.description=item.description.slice(recharge[0].length);item._displayDescription=String(item._displayDescription||'').replace(/^\((?:перезарядка[^)]*|\d+\s*(?:в день|раз[^)]*|\/день))\)\s*/i,'');
  }
  if(srdKey(m)==='ancient white dragon' && section==='lair_actions'){for(const field of ['description','_displayDescription'])item[field]=String(item[field]||'').replace(/Существо, завершающее свой ход в этом тумане, получает [^.]+урона холодом\./,'');}
  if(section==='legendary_actions'){item.cost ||= Number(item.name.match(/(?:стоит|стоимость|затрат[аы]|costs?)\s*(\d+)/i)?.[1])||null;item.name=item.name.replace(/^Легендарное действие:\s*/i,'');}
  m[section].push(item);
 }
 for(const section of ['legendary_actions','mythic_actions','reactions'])m[section].sort((a,b)=>Number(!!b.intro)-Number(!!a.intro));
 m.actions.sort((a,b)=>Number(/^мультиатака/i.test(b.name))-Number(/^мультиатака/i.test(a.name)));
 for(const key of ['skills','saves','speed','senses','damage_resistances','damage_immunities','damage_vulnerabilities','condition_immunities'])m[key]=typeof m[key]==='object'?m[key]:clean(m[key]);
 if(m._foundryRaw){
  if(m.damage_immunities==='silver')m.damage_immunities='Серебро — уточните условие в источнике';
  if(/\(парение\)$/.test(m.speed)&&/Полёт \d+ фт\./.test(m.speed))
   m.speed=m.speed.replace(/\s*\(парение\)$/i,'').replace(/Полёт \d+ фт\./,'$& (парение)');
  const states={surprised:'застигнут врасплох',diseased:'болезнь',bleeding:'кровотечение',cursed:'проклятие',silenced:'немота',transformed:'превращение'};
  m.condition_immunities=m.condition_immunities.replace(/\b(?:surprised|diseased|bleeding|cursed|silenced|transformed)\b/g,k=>states[k]);
 }
 m.languages=languageText(m.languages);m.type=types[String(m.type).toLowerCase()]||clean(m.type);
 return m;
}
function renderText(raw,options={}){
 const tokens=[];const protect=html=>{const marker='ZZBESTIARYTOKEN'+tokens.length+'ZZ';tokens.push(html);return ' '+marker+' ';};
 let text=String(raw||'').replace(/@ActorEmbeddedItem\[[^\]]+\]\[([^\]]+)\]\{([^}]+)\}/gi,' @UUID[$1]{$2} ').replace(/\}\s*(?=@(?:UUID|Compendium)\[)/g,'} ');
 text=text.replace(/@(?:UUID|Compendium)\[([^\]]+)\](?:\{([^}]+)\})?/gi,(all,id,label)=>{
  const name=label||options.resolveUuid?.(id)||'';
  const monster=/actors|monsters|bestiary/i.test(id)?options.findMonster?.(id,name):null;
  if(monster)return protect(options.monsterLink(monster,name||monster.name.split('/')[0]));
  const spell=!/actors|monsters|bestiary/i.test(id) ? options.findSpell?.(id,name) : null;
  return spell?protect(`<span class="spell-link" data-spell="${esc(spell.spellName)}">${esc(name||spell.spellName.split('/')[0])}</span>`):name;
 });
 for(const ref of options.creatureRefs||[]){
  const monster=options.findMonster?.('',ref);if(!monster)continue;
  const candidates=options.monsterAliases?.(monster)||[monster.name.split('/')[0].trim()];
  for(const label of candidates.sort((a,b)=>b.length-a.length)){
   const escaped=label.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
   text=text.replace(new RegExp('(^|[^а-яёa-z])('+escaped+')(?=$|[^а-яёa-z])','gi'),(_,before,found)=>before+protect(options.monsterLink(monster,found)));
  }
 }
 text=text.replace(/\[\[\/(?:r|roll|attack)\s+([^\]]+)\]\]\{([^}]+)\}/gi,(_,formula,label)=>protect(`<span class="dice-formula-link" data-formula="${esc(formula)}">${esc(label)}</span>`));
 text=text.replace(/\[\[\/(?:r|roll)\s+(1d20\s*([+-]\s*\d+))\s*\]\]\s*\(\s*([+-]\d+)\s*\)/gi,(_,formula,bonus,label)=>protect(`<span class="dice-formula-link" data-formula="${esc(formula)}">${esc(label)}</span>`));
 let html=esc(clean(text,true));
 html=html.replace(/(?:спасбросок\s+)?(Силы|Ловкости|Телосложения|Интеллекта|Мудрости|Харизмы)\s+(?:со\s+)?(?:СЛ|Сл)\s*(\d+)/g,(_,ability,dc)=>`<strong class="bestiary-save">Спасбросок ${ability} · Сл ${dc}</strong>`);
 // Dice remain interactive; spell links are created only from explicit references.
 if(options.wrapDice)html=options.wrapDice(html);
 for(let i=0;i<tokens.length;i++)html=html.replace('ZZBESTIARYTOKEN'+i+'ZZ',tokens[i]);
 return html.replace(/\n+/g,'<br>');
}
function parseHP(value){
 const s=String(value??'').toLowerCase().replace(/[\s]/g,'').replace(/к/g,'d').replace(/−/g,'-');
 if(/^\d+$/.test(s)&&Number(s)>0)return {average:Number(s),formula:s};
 const match=s.match(/^(\d*)d(\d+)((?:[+-]\d+)*)$/);
 if(!match)return null;
 const count=Number(match[1]||1),sides=Number(match[2]);
 const bonus=(match[3].match(/[+-]\d+/g)||[]).reduce((a,v)=>a+Number(v),0);
 const average=Math.floor(count*(sides+1)/2+bonus);
 if(count<1||count>1000||sides<1||sides>10000||!Number.isSafeInteger(average)||average<=0)return null;
 return {average,formula:count+'d'+sides+(bonus?(bonus>0?'+':'')+bonus:'')};
}
function reconcileCatalogue(rows,details){
 const groups=new Map();
 for(const row of rows){
  const key=row.name.trim().toLowerCase();
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push(row);
 }
 return Array.from(groups,([key,options])=>{
  const m=details.get(key);
  if(!m?._foundryRaw||m._customMonster)return options[0];
  const row=options.find(r=>r.cr===m.cr&&parseHP(r.hpFormula)?.average===m.hp&&r.ac===m.ac)
    ||options.find(r=>r.cr===m.cr&&parseHP(r.hpFormula)?.average===m.hp)||options.find(r=>r.cr===m.cr)||options[0];
  const parsed=parseHP(row.hpFormula);
  m._multipleVersions=options.length>1;
  const useAverage=Number(m.hp)>0&&(!parsed||m._multipleVersions&&parsed.average!==m.hp);
  m.hpFormula=useAverage?String(m.hp):parsed?.formula||'';
  m.initBonus=row.initBonus;
  return {...row,ac:m.ac>0?m.ac:row.ac,cr:m.cr,hpFormula:m.hpFormula,hpAvg:useAverage?m.hp:parsed?.average??m.hp};
 });
}
function factKey(m){return [m.source?.book,m.cr,m.hp,...abilities.map(k=>m.stats?.[k]?.score)].join('/');}
// The Strahd supplement references the original Abbot by name. Preserve
// its pre-audit fields for that clone only, without modifying the source actor.
const campaignBases=new WeakMap();
function supplementBases(map){
 const bases=new Map(map);
 for(const [key,m] of bases)if(campaignBases.has(m))bases.set(key,{...m,...campaignBases.get(m)});
 return bases;
}
function applyFacts(m,manifest){
 if(!m._foundryRaw||m._customMonster||m.source?.rules!=='2014')return m;
 const entry=manifest?.[m.uuid?.split('.').pop()];
 if(!entry||entry.key!==factKey(m))return m;
 if(m.uuid?.endsWith('.3tROzQYFTK2NH6wD')&&m.source.book==='CoS'&&!campaignBases.has(m)){
  campaignBases.set(m,{damage_resistances:m.damage_resistances,damage_immunities:m.damage_immunities});
 }
 if(entry.ac===m.ac)m.acOrigin=entry.armor;
 if(entry.tags)m.subtype=entry.tags;
 if(entry.alternateCR)m.alternateCR=entry.alternateCR;
 if(entry.warning)m._sourceWarning=entry.warning;
 for(const [section,name,description] of entry.restored||[]){
  const item=m[section]?.find(i=>i.name===name&&!i.description&&!i._displayDescription);
  if(item){item._displayDescription=description;item.description=clean(description,true);}
 }
 for(const [from,name,to] of entry.moves||[]){
  if(!['features','actions','reactions','bonus_actions'].includes(from)||!['reactions','bonus_actions'].includes(to))continue;
  const index=m[from]?.findIndex(i=>i.name===name);
  if(index>=0&&!m[to].some(i=>i.name===name))m[to].push(...m[from].splice(index,1));
 }
 for(const [name,cost] of entry.mythicCost||[]){
  const option=m.mythic_actions.find(i=>i.name===name&&!i.cost);
  if(option)option.cost=cost;
 }
 for(const field of ['speed','senses','damage_resistances','damage_immunities']){
  const pair=entry.changes?.[field];
  if(pair&&m[field]===pair[0])m[field]=pair[1];
 }
 return m;
}
function abilityHint(m,key){
 const skillMap={str:['athletics'],dex:['acrobatics','sleight-of-hand','stealth'],con:[],int:['arcana','history','investigation','nature','religion'],wis:['animal-handling','insight','medicine','perception','survival'],cha:['deception','intimidation','performance','persuasion']};
 const mod=m.stats?.[key]?.mod;
 const bonus=Number.isFinite(mod)?(mod>=0?'+':'')+mod:'?';
 const value=(field,label)=>list(m[field]).find(s=>s.startsWith(label+' '))?.slice(label.length+1)||bonus;
 return [abilityLabels[key]+' '+bonus,'Спасбросок '+value('saves',abilityLabels[key]),...skillMap[key].map(k=>skillLabels[k]+' '+value('skills',skillLabels[k]))].join(' · ');
}
root.Bestiary={applyFacts,supplementBases,factKey,parseHP,reconcileCatalogue,abilityHint,applyStructure,renderText,clean,esc,chips,list,organize,enrich,srdKey,languageText,skillLabels};if(typeof module!=='undefined'&&module.exports)module.exports=root.Bestiary;
})(typeof globalThis!=='undefined'?globalThis:window);

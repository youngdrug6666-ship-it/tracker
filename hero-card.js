(function (root) {
    'use strict';
    const abilities = {str:'СИЛ',dex:'ЛОВ',con:'ТЕЛ',int:'ИНТ',wis:'МДР',cha:'ХАР'};
    const skills = {
        acrobatics:['Акробатика','dex'], investigation:['Анализ','int'], athletics:['Атлетика','str'],
        perception:['Восприятие','wis'], survival:['Выживание','wis'], performance:['Выступление','cha'],
        intimidation:['Запугивание','cha'], history:['История','int'], 'sleight of hand':['Ловкость рук','dex'],
        arcana:['Магия','int'], medicine:['Медицина','wis'], deception:['Обман','cha'], nature:['Природа','int'],
        insight:['Проницательность','wis'], religion:['Религия','int'], stealth:['Скрытность','dex'],
        persuasion:['Убеждение','cha'], 'animal handling':['Уход за животными','wis']
    };
    const num = (v, fallback=0) => {
        v = v?.value ?? v;
        if (v === '' || v == null) return fallback;
        return Number.isFinite(Number(v)) ? Number(v) : fallback;
    };
    const mod = score => Math.floor((score-10)/2);
    const signed = n => (n >= 0 ? '+' : '') + n;
    const esc = v => String(v ?? '').replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    function passiveScore(hero,key) {
        const override=hero.heroControls?.passivePerceptionOverride;
        if(key==='perception'&&Number.isInteger(override)&&override>=0&&override<=99)return override;
        const skill=hero.heroData?.skills?.[key] || {}; const stat=hero.stats?.[skill.baseStat||skills[key][1]];
        const rank=skill.isProf===2?2:skill.isProf?1:0;
        return 10 + (stat?.mod ?? mod(num(stat?.score,10)))
            + rank*num(hero.proficiency ?? hero.heroControls?.proficiency,2) + num(skill.bonus) + num(skill._passiveExtra)
            + (key==='perception'?root.FeatRules?.total(hero,'passive')||0:0);
    }
    function passivePerception(hero){return passiveScore(hero,'perception');}
    function shieldBonus(hero){return num(hero.heroControls?.shieldBonus,2);}
    function setArmorClass(hero,value){
        const h=hero.heroControls;
        if(!h||!Number.isFinite(value)||hero.activeSpellEffects?.some(e=>e.kind==='mageArmor'))return;
        h.acFormula=null;
        const haste=root.SpellEffects?.hasteBonus?.(hero)||0;
        h.baseAc=value-itemTotal(hero,'bonus')-(h.shield?shieldBonus(hero):0)-haste-(root.FeatRules?.total(hero,'ac')||0);
        recalculate(hero);
    }
    function sheetText(value) {
        if (!value || typeof value !== 'object') return '';
        if (Array.isArray(value)) return value.map(sheetText).join(' ');
        return (typeof value.text==='string'?value.text+' ':'')
            + Object.entries(value).filter(([key])=>key!=='text').map(([,part])=>sheetText(part)).join(' ');
    }
    function sensesAndDefenses(hero) {
        const race=String(hero.race||hero.heroData?.info?.race?.value||'').toLocaleLowerCase('ru');
        const text=hero.heroData?.text||{};
        const prose=[text.traits,text.features,text.race,text.abilities].map(field=>{
            const content=field?.value??field;
            return typeof content==='string'?content:sheetText(content);
        }).join(' ').replace(/\s+/g,' ');
        const sight=prose.match(/т[её]мное зрение.{0,100}?(\d+)\s*(?:фт|фут|feet|ft)/i);
        const racialSight=/(?:^|\W)(?:эльф|полуэльф|тифлинг|аасимар|гном|дварф|дворф|орк|полуорк)(?:\W|$)/i.test(race);
        const distance=num(hero.heroData?.vitality?.darkvision);
        const darkvision=distance>0?'Тёмное зрение '+distance+' фт':sight?'Тёмное зрение '+sight[1]+' фт':/т[её]мное зрение/i.test(prose)||racialSight?'Тёмное зрение':null;
        const damage=[];
        for(const [pattern,label] of [[/сопротивлени[ея].{0,35}урону\s+холодом/i,'холод'],[/сопротивлени[ея].{0,35}урону\s+огн[её]м/i,'огонь'],[/сопротивлени[ея].{0,35}урону\s+ядом/i,'яд'],[/сопротивлени[ея].{0,35}урону\s+некротическ/i,'некротический'],[/сопротивлени[ея].{0,35}урону\s+лучист/i,'лучистый']])if(pattern.test(prose))damage.push(label);
        if(!damage.length){if(/(?:^|\W)тифлинг(?:\W|$)/i.test(race))damage.push('огонь');else if(/(?:^|\W)(?:дварф|дворф)(?:\W|$)/i.test(race))damage.push('яд');else if(/(?:^|\W)аасимар(?:\W|$)/i.test(race))damage.push('некротический','лучистый');}
        const poisonImmunity=/иммунитет\s+к\s+урону\s+ядом/i.test(prose);
        return {darkvision,resistances:[...new Set([...damage,...(root.FeatRules?.resistances(hero)||[])])],poisonImmunity};
    }
    function ensure(hero) {
        root.FeatRules?.before(hero);
        hero.stats ||= {};
        hero.heroData ||= {};
        for (const key of Object.keys(abilities)) {
            hero.stats[key] ||= {score:10};
            hero.stats[key].mod = mod(num(hero.stats[key].score,10));
        }
        if (!hero.heroData._trackerLssResolved && hero.heroData.bonuses?.length) {
            const engine = root.LssEngine || (typeof require==='function' ? require('./lss-engine.js') : null);
            if (engine) {
                const raw = hero.heroData;
                const resolved = engine.resolve(raw);
                hero.stats = structuredClone(resolved.stats);
                for(const key of Object.keys(abilities))hero.stats[key].mod=mod(num(hero.stats[key].score,10));
                hero.heroData = resolved;
                hero.ac = num(resolved.vitality.ac,10) + (resolved.vitality.shield?.value ? num(resolved.vitality.shield.mod,2) : 0);
                if(raw.vitality?.['hp-max']!=null){const maximum=num(resolved.vitality['hp-max'],hero.maxHp);if(maximum>0)hero.maxHp=maximum;}
                hero.speed = num(resolved.vitality.speed,30);
                hero.initBonus = resolved._trackerInitiative;
                hero.spellAttack = resolved._trackerSpellAttack;
                hero.spellSaveDC = resolved._trackerSpellDc;
                const previous = hero.heroControls;
                delete hero.heroControls;
                hero._preservedControls = previous;
            }
        }
        const d = hero.heroData;
        if(num(hero._spellImportVersion)<3 && root.LssEngine && (hero.heroSource || d.spellsInfo)){
            try{
                let source=hero.heroSource?.data??hero.heroSource??d;if(typeof source==='string')source=JSON.parse(source);
                const resolved=root.LssEngine.resolve(source),ability=root.LssEngine.spellAbility(resolved);
                const base=num(hero.proficiency??resolved.proficiency,2)+hero.stats[ability].mod;
                const h=hero.heroControls;
                // Preserve deliberate edits; repair only untouched imported offsets.
                const abilityMod=hero.stats[ability].mod;
                const duplicatedModifier=h && h.spellAbility===ability && h.spellAttackExtra===abilityMod && h.spellDcExtra===abilityMod && num(hero.spellAttack)===num(d._trackerSpellAttack)+abilityMod && num(hero.spellSaveDC)===num(d._trackerSpellDc)+abilityMod && resolved._trackerSpellAttack===base && resolved._trackerSpellDc===8+base;
                if(h && (duplicatedModifier || h.spellAttackExtra===num(d._trackerSpellAttack??hero.spellAttack)-base && h.spellDcExtra===num(d._trackerSpellDc??hero.spellSaveDC)-8-base)){
                    h.spellAbility=ability;h.spellAttackExtra=resolved._trackerSpellAttack-base;h.spellDcExtra=resolved._trackerSpellDc-8-base;
                }
                d._trackerSpellAttack=resolved._trackerSpellAttack;d._trackerSpellDc=resolved._trackerSpellDc;
            }catch(e){}
            hero._spellImportVersion=3;
        }
        hero.speed = num(hero.speed ?? d.vitality?.speed,30);
        d.skills ||= {}; d.saves ||= {};
        for (const [key,[label,baseStat]] of Object.entries(skills)) d.skills[key] ||= {label,baseStat,isProf:false};
        for (const key of Object.keys(abilities)) d.saves[key] ||= {isProf:false};
        if (!hero.heroControls) {
            const prof = num(hero.proficiency ?? d.proficiency,2);
            const value = d.spellsInfo?.base;
            const byName = {'мудрость':'wis','харизма':'cha','интеллект':'int'};
            const candidate = String(value?.code || byName[String(value?.value || '').toLowerCase()] || 'cha').toLowerCase();
            const spellAbility = root.LssEngine?.spellAbility(d) || (candidate in abilities ? candidate : 'cha');
            const expectedAttack = prof + (hero.stats[spellAbility]?.mod ?? 0);
            let dc = num(d._trackerSpellDc ?? hero.spellSaveDC,8+expectedAttack), attack = num(d._trackerSpellAttack ?? hero.spellAttack,expectedAttack);
            const swapped = dc === expectedAttack && attack === 8+expectedAttack;
            if (swapped) [dc,attack] = [attack,dc];
            hero.heroControls = {
                acFormula:d._trackerAcFormula, acExtra:num(d._trackerAcExtra), baseAc:num(hero.ac,10) - (d.vitality?.shield?.value === true ? num(d.vitality.shield.mod,2) : 0),
                shield:d.vitality?.shield?.value === true, shieldBonus:num(d.vitality?.shield?.mod,2), items:[], proficiency:prof, saveBonus:0,
                spellAbility, spellDcExtra:dc-8-expectedAttack, spellAttackExtra:attack-expectedAttack,
                initiativeExtra:num(hero.initBonus)-hero.stats.dex.mod, swappedSpellFields:swapped,
                weapons:(d.weaponsList || []).filter(w=>w.name?.value).map(w=>{
                    const ability = w.ability in abilities ? w.ability : '';
                    const originalMod = ability ? hero.stats[ability].mod : 0;
                    const trained = w.isProf === true || w.isProf === 1;
                    return {name:w.name.value, ability, proficient:trained,
                        attackExtra:num(w.mod,originalMod+(trained?prof:0))-originalMod-(trained?prof:0),
                        damage:String(w.dmg?.value || ''), damageBonus:num(w._damageBonus), originalMod};
                })
            };
            hero.spellSlots ||= {};
            for (const [prefix,source] of [['',d.spells],['pact-',d.spellsPact]]) {
                for (const [key,v] of Object.entries(source || {})) if (/^slots-[1-9]$/.test(key)) {
                    const level=key.slice(6), max=Math.max(0,num(v));
                    if (max && !hero.spellSlots[prefix+level]) hero.spellSlots[prefix+level]={max,used:Math.min(max,Math.max(0,num(v.filled)))};
                }
            }
        }
        if (hero._preservedControls) {
            hero.heroControls.items=hero._preservedControls.items || [];
            hero.heroControls.shield=hero._preservedControls.shield;
            delete hero._preservedControls;
        }
        if(num(hero._weaponImportVersion)<1){
            for(const w of hero.heroControls.weapons){
                if(w.ability && (w.attackExtra==null || !Number.isFinite(w.attackExtra) || w.originalMod==null)){
                    const original=(d.weaponsList||[]).find(raw=>raw.name?.value===w.name);
                    w.originalMod=hero.stats[w.ability].mod;
                    w.attackExtra=num(original?.mod,w.originalMod+(w.proficient?hero.heroControls.proficiency:0))-w.originalMod-(w.proficient?hero.heroControls.proficiency:0);
                }
            }
            hero._weaponImportVersion=1;
        }
        recalculate(hero);
        return hero;
    }
    function itemTotal(hero,field){return (hero.heroControls?.items||[]).reduce((sum,item)=>sum+(item.enabled?num(item[field]):0),0);}
    function saveTraining(hero,key){
        const saved=hero.heroData.saves[key].isProf;
        return saved===2?2:saved||root.FeatRules?.saveProficient(hero,key)?1:0;
    }
    function saveValue(hero,key){const d=hero.heroData.saves[key];return hero.stats[key].mod+saveTraining(hero,key)*hero.proficiency+num(hero.heroControls.saveBonus)+num(d.bonus)+itemTotal(hero,'saveBonus')+(root.FeatRules?.total(hero,'saveBonus')||0);}
    function breakdown(hero,kind,key){
        const h=hero.heroControls,rows=[];
        const itemField={ac:'bonus',save:'saveBonus',spellAttack:'spellAttackBonus',spellDC:'spellDcBonus'}[kind];
        let total;
        if(kind==='ac'){
            const armored=(hero.activeSpellEffects||[]).find(e=>e.kind==='mageArmor');
            rows.push(armored?'Доспехи мага: 13 + ЛОВ '+signed(hero.stats.dex.mod)+' = '+(13+hero.stats.dex.mod):'База КД (LSS / редактор): '+h.baseAc);
            if(h.shield)rows.push('Щит: '+signed(shieldBonus(hero)));
            if(root.SpellEffects?.hasteBonus?.(hero))rows.push('Ускорение: +2');
            total=hero.ac;
        }else if(kind==='save'){
            rows.push('Спасбросок '+abilities[key]+': характеристика '+signed(hero.stats[key].mod));
            if(saveTraining(hero,key))rows.push('Владение: '+signed(saveTraining(hero,key)*hero.proficiency));
            if(num(hero.heroData.saves[key].bonus))rows.push('Поправка LSS: '+signed(num(hero.heroData.saves[key].bonus)));
            if(num(h.saveBonus))rows.push('Доп. ко всем спасам: '+signed(num(h.saveBonus)));
            total=saveValue(hero,key);
        }else{
            if(kind==='spellDC')rows.push('База СЛ: 8');
            rows.push(abilities[h.spellAbility]+': '+signed(hero.stats[h.spellAbility].mod),'Владение: '+signed(hero.proficiency));
            const extra=kind==='spellDC'?h.spellDcExtra:h.spellAttackExtra;
            if(num(extra))rows.push('Поправка LSS / редактор: '+signed(num(extra)));
            total=kind==='spellDC'?hero.spellSaveDC:hero.spellAttack;
        }
        for(const item of h.items||[])if(item.enabled&&num(item[itemField]))rows.push((item.name||'Предмет')+': '+signed(num(item[itemField])));
        const featBonus=root.FeatRules?.total(hero,kind==='spellDC'?'spellDC':kind==='save'?'saveBonus':kind)||0;if(featBonus)rows.push('Черты: '+signed(featBonus));
        return rows.join(' · ')+' · Итого: '+(kind==='ac'||kind==='spellDC'?total:signed(total));
    }
    function recalculate(hero) {
        if(root.FeatRules)root.FeatRules.apply(hero,recalculateBase);else recalculateBase(hero);
    }
    function recalculateBase(hero) {
        const h=hero.heroControls;
        if (!h) return;
        for (const key of Object.keys(abilities)) hero.stats[key].mod=mod(num(hero.stats[key].score,10));
        hero.proficiency=h.proficiency;
        root.LssEngine?.refresh?.(hero);
        hero.initBonus=hero.stats.dex.mod+h.initiativeExtra;
        if(h.acFormula && root.LssEngine && !hero.heroData._trackerBase){try{h.baseAc=root.LssEngine.expression(h.acFormula,root.LssEngine.variables({...hero.heroData,stats:hero.stats,proficiency:h.proficiency}))+h.acExtra;}catch(e){}}
        hero.ac=(root.SpellEffects?root.SpellEffects.armorBase(hero,h.baseAc):h.baseAc)+(h.shield?shieldBonus(hero):0)+itemTotal(hero,'bonus');
        const attack=h.proficiency+hero.stats[h.spellAbility].mod;
        hero.spellAttack=attack+h.spellAttackExtra+itemTotal(hero,'spellAttackBonus'); hero.spellSaveDC=8+attack+h.spellDcExtra+itemTotal(hero,'spellDcBonus');
    }
    function weaponAttack(hero,w) {
        return w.attackExtra+(w.ability?hero.stats[w.ability].mod:0)+(w.proficient?hero.proficiency:0);
    }
    function weaponDamage(hero,w) {
        let damage=w.damage;
        if(/\[(?:str|dex|con|int|wis|cha|prof|lvl)\]/i.test(damage)){
            const vars=root.LssEngine?.variables({...hero.heroData,stats:hero.stats,proficiency:hero.proficiency})||{};
            damage=damage.replace(/\[([a-z]+)\]/ig,(value,key)=>vars[key.toUpperCase()]??value).replace(/\+\s*-/g,'−');
        }else if(w.ability){
            const current=hero.stats[w.ability].mod;
            damage=damage.replace(/([+−-])\s*(\d+)(?![\dкd])/i,(_,sign,n)=>signed((sign==='+'?Number(n):-Number(n))-w.originalMod+current));
        }
        return damage+(num(w.damageBonus)?' '+signed(w.damageBonus):'');
    }
    function statInputs(hero) {
        return `<div class="hero-stats">${Object.entries(abilities).map(([key,label])=>`<label>${label}<input class="hero-score" data-key="${key}" type="number" min="1" max="30" value="${hero.stats[key].score}" aria-label="${label}"><b>${signed(hero.stats[key].mod)}</b></label>`).join('')}</div>`;
    }
    function panel(hero,richText) {
        const h=hero.heroControls,d=hero.heroData;
        const saves=Object.entries(abilities).map(([key,label])=>`<tr><td>${label}</td><td><input class="hero-save-prof" data-key="${key}" type="checkbox" ${d.saves[key].isProf?'checked':''} aria-label="Владение спасброском ${label}"></td><td data-tooltip="${esc(breakdown(hero,'save',key))}">${signed(saveValue(hero,key))}</td></tr>`).join('');
        const skillRows=Object.entries(abilities).map(([ability,label])=>`<section class="hero-skill-group"><h4>${label} <span>${signed(hero.stats[ability].mod)}</span></h4>${Object.entries(d.skills).filter(([key,v])=>(v.baseStat || skills[key]?.[1])===ability).map(([key,v])=>{
            const rank=v.isProf===2?2:v.isProf?1:0;
            return `<div class="hero-skill-row"><span>${esc(v.label||skills[key]?.[0]||key)}</span><select class="hero-skill-prof" data-key="${esc(key)}" aria-label="Владение ${esc(v.label||key)}">${['—','Влад.','Комп.'].map((label,i)=>`<option value="${i}" ${rank===i?'selected':''}>${label}</option>`).join('')}</select><b>${signed(hero.stats[ability].mod+rank*hero.proficiency+num(v.bonus))}</b></div>`;
        }).join('')}</section>`).join('');
        const weapons=h.weapons.map((w,i)=>`<div class="hero-weapon"><b>${esc(w.name)}</b> ${signed(weaponAttack(hero,w))} · ${esc(weaponDamage(hero,w))}<div><select class="hero-weapon-ability" data-index="${i}" aria-label="Характеристика оружия"><option value="">Ручной бонус</option>${Object.entries(abilities).map(([key,label])=>`<option value="${key}" ${w.ability===key?'selected':''}>${label}</option>`).join('')}</select><label><input class="hero-weapon-prof" data-index="${i}" type="checkbox" ${w.proficient?'checked':''}> Владение</label><label>Доп. атака <input class="hero-weapon-extra" data-index="${i}" type="number" value="${w.attackExtra}"></label></div></div>`).join('');
        return `<div class="hero-quick"><button class="hero-inspiration ${hero.inspiration?'equipped':''}" aria-pressed="${!!hero.inspiration}">✦ Вдохновение ${hero.inspiration?'выдано':'нет'}</button><button class="hero-shield ${h.shield?'equipped':''}" aria-pressed="${h.shield}">🛡 Щит ${h.shield?'в руках':'убран'} (${signed(shieldBonus(hero))})</button><label>Скорость <input class="hero-speed" type="number" min="0" value="${num(hero.speed,30)}"> фт</label></div>
        <details class="hero-sheet" ${hero.heroPanelOpen?'open':''}><summary>Навыки, спасброски и снаряжение</summary>
        <div class="hero-options"><label>Бонус владения <input class="hero-proficiency" type="number" min="0" max="12" value="${hero.proficiency}"></label><label>Доп. ко всем спасброскам <input class="hero-save-bonus" type="number" value="${num(h.saveBonus)}"></label><label>КД без щита и предметов <input class="hero-base-ac" type="number" value="${h.baseAc}"></label></div>
        <div class="hero-saves"><table><caption>Спасброски</caption><tbody>${saves}</tbody></table></div><h4 class="hero-skills-title">Все навыки</h4><div class="hero-skills-grid">${skillRows}</div>
        <details><summary>Владения</summary>${richText(d.text?.prof ?? d.prof)||''}${(d._trackerProficiencies||[]).map(p=>`<p>${esc({'prof.weapon-other':'Прочее оружие','prof.weapon-simple':'Простое оружие','prof.weapon-martial':'Воинское оружие','prof.armor-light':'Лёгкие доспехи','prof.armor-medium':'Средние доспехи','prof.armor-heavy':'Тяжёлые доспехи','prof.armor-label':'Щиты','prof.armor-shield':'Щиты'}[p.target]||p.target)}</p>`).join('')||(!d.text?.prof&&!d.prof?'Не заполнены':'')}</details>
        <details><summary>Оружие</summary>${weapons||'Нет оружия в листе'}</details>
        <details><summary>Заклинания: настройки</summary><label>Характеристика <select class="hero-spell-ability">${Object.entries(abilities).map(([key,label])=>`<option value="${key}" ${key===h.spellAbility?'selected':''}>${label}</option>`).join('')}</select></label><label>Доп. Сл <input class="hero-spell-dc-extra" type="number" value="${h.spellDcExtra}"></label><label>Доп. атака <input class="hero-spell-attack-extra" type="number" value="${h.spellAttackExtra}"></label>${h.swappedSpellFields?'<p>В исходном LSS Сл и атака были переставлены: применены значения по характеристике и владению.</p>':''}</details>
        <details><summary>Предметы: КД, спасброски и заклинания</summary>${h.items.map((item,i)=>`<div class="hero-item"><input class="hero-item-enabled" data-index="${i}" type="checkbox" ${item.enabled?'checked':''} aria-label="Использовать предмет"><input class="hero-item-name" data-index="${i}" value="${esc(item.name)}" aria-label="Название предмета"><label>КД<input class="hero-item-bonus" data-index="${i}" type="number" value="${num(item.bonus)}" aria-label="КД"></label><label>Все спасы<input class="hero-item-save-bonus" data-index="${i}" type="number" value="${num(item.saveBonus)}" aria-label="Все спасы"></label><label>Атака закл.<input class="hero-item-spell-attack" data-index="${i}" type="number" value="${num(item.spellAttackBonus)}" aria-label="Атака закл."></label><label>СЛ закл.<input class="hero-item-spell-dc" data-index="${i}" type="number" value="${num(item.spellDcBonus)}" aria-label="СЛ закл."></label><button class="hero-item-remove" data-index="${i}" aria-label="Удалить предмет">×</button></div>`).join('')}<button class="hero-item-add">+ Предмет</button> <button class="hero-item-cloak">+ Плащ защиты</button><p>Повторный плащ защиты добавляется выключенным. Если бонус предмета уже включён в лист LSS, не добавляйте его дважды.</p></details></details>`;
    }
    function quick(hero) {
        const t=sensesAndDefenses(hero),h=hero.heroControls;
        const vision=h.visionOverride??(t.darkvision||'');
        const defense=h.defenseOverride??[t.resistances.join(', '),t.poisonImmunity?'Иммунитет к урону ядом':''].filter(Boolean).join('; ');
        return `<div class="hero-quick hero-quick-compact"><button class="hero-inspiration ${hero.inspiration?'equipped':''}" aria-pressed="${!!hero.inspiration}" title="Выдать или потратить вдохновение">✦ Вдох.</button><button class="hero-shield ${h.shield?'equipped':''}" aria-pressed="${h.shield}" title="Взять или убрать щит (${signed(shieldBonus(hero))})">🛡 Щит</button><button class="hero-vision ${vision?'equipped':''}" title="${esc(vision||'Нет тёмного зрения')} · нажмите для изменения">☾ Темн.зр.</button><button class="hero-defense ${defense?'equipped':''}" data-tooltip="${esc(defense||'Сопротивления не указаны')} · нажмите для изменения" title="${esc(defense||'Сопротивления не указаны')}">🛡 Сопр.</button></div>`;
    }
    function summaryStats(hero) {
        return `<div class="hero-stat-summary">${Object.entries(abilities).map(([key,label])=>`<div data-tooltip="${esc(hero.isMonster?'Характеристика '+label:breakdown(hero,'save',key))}"><span>${label}</span><b>${hero.stats[key].score} (${signed(hero.stats[key].mod)})</b></div>`).join('')}</div>`;
    }
    function slots(hero) {
        return `<section class="hero-modal-section"><h3>Ячейки заклинаний</h3><div class="hero-modal-slots">${Object.entries(hero.spellSlots || {}).map(([key,slot])=>`<div class="hero-modal-slot"><span>${key.startsWith('pact-')?'Договор '+key.slice(5):key+' уровень'}</span><b>${slot.max-(slot.used||0)} / ${slot.max}</b><button class="hero-detail-use-slot" data-level="${esc(key)}" title="Потратить ячейку">−</button><button class="hero-detail-restore-slot" data-level="${esc(key)}" title="Восстановить ячейку">+</button><label>Всего <input class="hero-detail-slot-max" data-level="${esc(key)}" type="number" min="0" value="${slot.max}"></label></div>`).join('') || '<p>Нет ячеек в листе</p>'}</div></section>`;
    }
    function importSummary(hero,richText){
        const d=hero.heroData;
        const sources=(d._trackerSources||[]).map(esc);
        const attuned=(Array.isArray(d.attunementsList)?d.attunementsList:[]).filter(x=>x.checked&&x.value).map(x=>esc(x.value));
        const classes=Object.entries(d.vitality?.['hp-dice-multi']||{}).filter(([,n])=>num(n?.max)>0).map(([die,n])=>esc(die)+' × '+num(n.max));
        const features=richText(d.text?.traits);
        const notes=[
            classes.length?'Кости хитов · '+classes.join(', '):'',
            attuned.length?'Настройка · '+attuned.join(', '):'',
            sources.length?'Источники бонусов LSS · '+sources.join(', '):''
        ].filter(Boolean);
        if(!notes.length&&!features)return '';
        return '<details class="hero-lss-notes"><summary>Особенности и бонусы листа</summary>'+notes.map(n=>'<p>'+n+'</p>').join('')+features+'</details>';
    }
    function details(hero,richText) {
        let content=panel(hero,richText);
        content=content.slice(content.indexOf('<details class="hero-sheet"'));
        content=content.replace(/<details class="hero-sheet"[^>]*><summary>[^<]*<\/summary>/, '<section class="hero-sheet hero-modal-section"><h3>Навыки и снаряжение</h3>');
        content=content.slice(0,-10)+'</section>';
        return `${hero.heroData._trackerWarnings?.length ? `<div class="hero-import-note">${hero.heroData._trackerWarnings.map(esc).join('<br>')}</div>` : ''}<section class="hero-modal-section"><h3>Характеристики</h3>${statInputs(hero)}<div class="hero-options"><label>Скорость <input class="hero-speed" type="number" min="0" value="${num(hero.speed,30)}"> фт</label><span>КД <b>${hero.ac}</b></span><span>Инициатива <b>${signed(hero.initBonus)}</b></span><span>Сл <b>${hero.spellSaveDC}</b> · Атака <b>${signed(hero.spellAttack)}</b></span></div><div class="hero-passives">Пассивные значения · Восприятие <b>${passivePerception(hero)}</b> · Анализ <b>${passiveScore(hero,'investigation')}</b> · Проницательность <b>${passiveScore(hero,'insight')}</b></div></section>${importSummary(hero,richText)}${slots(hero)}${content}`;
    }
    const boundDrag=new WeakSet();
    function bind(card,hero,changed) {
        const h=hero.heroControls;
        const on=(selector,apply,event='change')=>card.querySelectorAll(selector).forEach(el=>el.addEventListener(event,e=>{
            e.stopPropagation();if(el.matches('.hero-score'))el.dataset.featDelta=String(hero._featApplied?.stats?.[el.dataset.key]||0);root.FeatRules?.before(hero);apply(el);recalculate(hero);changed();
        }));
        on('.hero-detail-use-slot',el=>{const slot=hero.spellSlots[el.dataset.level];slot.used=Math.min(slot.max,(slot.used||0)+1);},'click');
        on('.hero-detail-restore-slot',el=>{const slot=hero.spellSlots[el.dataset.level];slot.used=Math.max(0,(slot.used||0)-1);},'click');
        on('.hero-detail-slot-max',el=>{const slot=hero.spellSlots[el.dataset.level];slot.max=Math.max(0,Math.floor(num(el.value)));slot.used=Math.min(slot.max,slot.used||0);});
        on('.hero-score',el=>{const score=Math.max(1,Math.min(30,num(el.value,10)-num(el.dataset.featDelta)));hero.stats[el.dataset.key].score=score;(hero.heroData.stats ||= {})[el.dataset.key]={...(hero.heroData.stats?.[el.dataset.key]||{}),score};});
        on('.hero-inspiration',()=>hero.inspiration=!hero.inspiration,'click');
        on('.hero-shield',()=>h.shield=!h.shield,'click');
        on('.hero-passive',()=>{
            let value=root.prompt('Пассивное восприятие (целое число 0–99). Пустое поле — расчёт из листа.',String(passivePerception(hero)));
            while(value!==null){
                const text=value.trim();
                if(!text){delete h.passivePerceptionOverride;break;}
                if(/^\d{1,2}$/.test(text)){h.passivePerceptionOverride=Number(text);break;}
                value=root.prompt('Введите целое число от 0 до 99. Пустое поле — автоматический расчёт.',value);
            }
        },'click');
        on('.hero-vision',()=>{const t=sensesAndDefenses(hero);const v=root.prompt('Тёмное зрение: дальность или описание. Пустое поле — нет.',h.visionOverride??t.darkvision??'');if(v!==null)h.visionOverride=v.trim();},'click');
        on('.hero-defense',()=>{const t=sensesAndDefenses(hero);const v=root.prompt('Сопротивления и иммунитеты. Пустое поле — нет.',h.defenseOverride??[t.resistances.join(', '),t.poisonImmunity?'Иммунитет к урону ядом':''].filter(Boolean).join('; '));if(v!==null)h.defenseOverride=v.trim();},'click');
        on('.hero-speed',el=>hero.speed=Math.max(0,num(el.value)-(root.FeatRules?.total(hero,'speed')||0)));
        on('.hero-proficiency',el=>h.proficiency=Math.max(0,Math.min(12,num(el.value,2))));
        on('.hero-save-bonus',el=>h.saveBonus=num(el.value));
        on('.hero-base-ac',el=>{h.acFormula=null;h.baseAc=num(el.value,10);});
        on('.hero-save-prof',el=>hero.heroData.saves[el.dataset.key].isProf=el.checked);
        on('.hero-skill-prof',el=>hero.heroData.skills[el.dataset.key].isProf=num(el.value));
        on('.hero-spell-ability',el=>h.spellAbility=el.value);
        on('.hero-spell-dc-extra',el=>h.spellDcExtra=num(el.value));
        on('.hero-spell-attack-extra',el=>h.spellAttackExtra=num(el.value));
        on('.hero-weapon-ability',el=>{const w=h.weapons[el.dataset.index];const old=weaponAttack(hero,w);w.damage=weaponDamage(hero,w);w.damageBonus=0;w.ability=el.value;w.originalMod=el.value?hero.stats[el.value].mod:0;w.attackExtra=old-w.originalMod-(w.proficient?hero.proficiency:0);});
        on('.hero-weapon-prof',el=>h.weapons[el.dataset.index].proficient=el.checked);
        on('.hero-weapon-extra',el=>h.weapons[el.dataset.index].attackExtra=num(el.value));
        on('.hero-item-add',()=>h.items.push({name:'Магический предмет',bonus:0,saveBonus:0,spellAttackBonus:0,spellDcBonus:0,enabled:true}),'click');
        on('.hero-item-cloak',()=>h.items.push({name:'Плащ защиты',bonus:1,saveBonus:1,spellAttackBonus:0,spellDcBonus:0,enabled:true}),'click');
        on('.hero-item-name',el=>h.items[el.dataset.index].name=el.value);
        on('.hero-item-bonus',el=>h.items[el.dataset.index].bonus=num(el.value));
        on('.hero-item-save-bonus',el=>h.items[el.dataset.index].saveBonus=num(el.value));
        on('.hero-item-spell-attack',el=>h.items[el.dataset.index].spellAttackBonus=num(el.value));
        on('.hero-item-spell-dc',el=>h.items[el.dataset.index].spellDcBonus=num(el.value));
        on('.hero-item-enabled',el=>h.items[el.dataset.index].enabled=el.checked);
        on('.hero-item-remove',el=>h.items.splice(Number(el.dataset.index),1),'click');
        card.querySelector('.hero-sheet')?.addEventListener('toggle',e=>{hero.heroPanelOpen=e.target.open;});
        if(!boundDrag.has(card)){boundDrag.add(card);card.addEventListener('dragstart',e=>{if(e.target.closest('input,button,select,summary,table'))e.preventDefault();});}
    }
    const api={ensure,setArmorClass,shieldBonus,passiveScore,recalculate,statInputs,panel,quick,summaryStats,slots,details,bind,weaponAttack,weaponDamage,itemTotal,saveValue,breakdown,passivePerception,sensesAndDefenses};
    root.HeroCard=api;
    if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:window);

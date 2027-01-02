'use strict';
const fs=require('node:fs'),path=require('node:path');
const C=require('../spell-catalogue');
const books='phb xge tce aag ai ftd idrotf llk sato scc bmt egw ggr'.split(' ');
const schools={A:'abj',C:'con',D:'div',E:'enc',V:'evo',I:'ill',N:'nec',T:'trs'};
const abilities={strength:'Сила',dexterity:'Ловкость',constitution:'Телосложение',intelligence:'Интеллект',wisdom:'Мудрость',charisma:'Харизма'};
const shapes={radius:'Радиус',line:'Линия',cube:'Куб',cone:'Конус',sphere:'Сфера, радиус',hemisphere:'Полусфера, радиус'};
const casts={minute:'мин.',hour:'ч.',bonus:'бонусное действие',action:'действие',reaction:'реакция'};
const areaOK=['Fireball','Shatter','Silence','Cloudkill','Darkness','Daylight','Web','Mass Cure Wounds','Sleep','Slow','Stinking Cloud','Zone of Truth','Alarm','Entangle','Faerie Fire','Insect Plague','Circle of Death'];
const damageOK=['Burning Hands','Thunderwave','Shatter','Guiding Bolt','Hellish Rebuke','Inflict Wounds','Fireball','Lightning Bolt','Blight','Cone of Cold','Circle of Death','Disintegrate'];
const healOK=['Cure Wounds','Healing Word','Mass Cure Wounds','Mass Healing Word','Prayer of Healing','Heal'];
const srdNames={
    'acid arrow':"melf's acid arrow",'arcane hand':"bigby's hand",'arcane sword':"mordenkainen's sword",
    "arcanist's magic aura":"nystul's magic aura",'black tentacles':"evard's black tentacles",
    'faithful hound':"mordenkainen's faithful hound",'floating disk':"tenser's floating disk",
    'freezing sphere':"otiluke's freezing sphere",'hideous laughter':"tasha's hideous laughter",
    'instant summons':"drawmij's instant summons",'irresistible dance':"otto's irresistible dance",
    'magnificent mansion':"mordenkainen's magnificent mansion",'private sanctum':"mordenkainen's private sanctum",
    'resilient sphere':"otiluke's resilient sphere",'secret chest':"leomund's secret chest",
    'telepathic bond':"rary's telepathic bond",'tiny hut':"leomund's tiny hut"
};
const specialKey=name=>C.normalize(name).replace(/^antipathy or sympathy$/,'antipathy/sympathy');
function duration(d) {
    if(d.duration)return d.duration.amount+' '+d.duration.type;
    if(d.type==='permanent')return d.ends?.includes('trigger')?'До рассеивания или срабатывания':'disp';
    return {special:'spec',instant:'inst'}[d.type];
}
function facts(e,srd) {
    const d=e.range.distance;
    const r=e.range.type==='point'?({feet:d.amount+' ft',miles:d.amount+' mi',unlimited:'any'}[d.type]||d.type):
        e.range.type==='special'?'spec':'self';
    const result={
        range:r,duration:duration(e.duration[0]),
        concentration:e.duration.some(x=>x.concentration),
        ritual:!!e.meta?.ritual,
        castingTime:e.time.map(t=>t.number+' '+casts[t.unit]).join(' или ')
    };
    if(e.duration.length>1)result.alternativeDuration=duration(e.duration[1]);
    if(shapes[e.range.type])result.area=shapes[e.range.type]+' '+d.amount+(d.type==='miles'?' миль':' фт.');
    if(areaOK.includes(srd?.name)&&srd.area_of_effect && !result.area) {
        const {type,size}=srd.area_of_effect;
        if(shapes[type])result.area=shapes[type]+' '+size+' фт.';
    }
    if(e.savingThrow)result.saveAbilities=e.savingThrow.map(t=>abilities[t]);
    if(e.spellAttack)result.attackTypes=e.spellAttack.map(t=>({M:'рукопашная',R:'дальнобойная'}[t])).filter(Boolean);
    if(e.components.m?.cost)result.materialCost=e.components.m.cost/100;
    if(e.components.m?.consume)result.materialConsumed=e.components.m.consume;
    if(damageOK.includes(srd?.name))result.damageScaling=srd.damage[0].damage_at_slot_level;
    // 5e-bits has only the base row for Disintegrate. Its 2014 higher_level,
    // the local description and TTG 5e14 all specify 3d6 per higher slot.
    if(srd?.index==='disintegrate'&&srd.higher_level?.some(t=>t.includes('3d6'))) {
        for(let slot=7;slot<=9;slot++)result.damageScaling[slot]=(10+3*(slot-6))+'d6 + 40';
    }
    if(healOK.includes(srd?.name))result.healScaling=srd.heal_at_slot_level;
    return result;
}
function readReferences(folder,srdFile,accessFile) {
    const sources=books.flatMap(b=>JSON.parse(fs.readFileSync(path.join(folder,'spells-'+b+'.json'),'utf8')).spell);
    const srd=new Map(JSON.parse(fs.readFileSync(srdFile,'utf8')).map(s=>[srdNames[C.normalize(s.name)]||C.normalize(s.name),s]));
    const access=JSON.parse(fs.readFileSync(accessFile,'utf8'));
    const refs={};
    for(const s of sources) {
        const name=specialKey(s.name),book=s.source.toLowerCase(),sr=book==='phb'?srd.get(name):null;
        if(!books.includes(book))throw Error('Unexpected edition '+s.source);
        refs[book+'|'+name]={
            source:s.source,level:s.level,school:schools[s.school],
            components:['v','s','m'].filter(c=>s.components?.[c]).map(c=>c.toUpperCase()),
            facts:facts(s,sr),upcast:!!s.entriesHigherLevel,srd:sr,access:access[book]?.[name]
        };
    }
    return refs;
}
module.exports={readReferences,specialKey};

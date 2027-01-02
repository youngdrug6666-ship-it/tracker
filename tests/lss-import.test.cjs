const assert=require('node:assert/strict');
const E=require('../lss-engine'),H=require('../hero-card');
require('../feat-rules');
const src={
 name:{value:'Герой'},info:{level:{value:9},charClass:{value:'Жрец 5 / Воин 4'},charSubclass:{value:'Свет'},race:{value:'Эльф'}},
 stats:{wis:{score:16},con:{score:14},dex:{score:14}},inspiration:true,
 vitality:{'hp-max':{value:30},'hp-max-bonus':{value:2},'hp-current':{value:0},'hp-temp':{value:9},darkvision:{value:120},shield:{value:true,mod:'3'},speed:{value:'25+5'},ac:{value:'10+[DEX]'},initiative:{value:null}},
 skills:{perception:{isProf:2,bonusExpr:'floor([PROF]/2)'},insight:{customPassive:17},investigation:{customModifier:4}},
 saves:{con:{isProf:true},dex:{isProf:2},cha:{customModifier:7}},
 conditions:['poisoned','blinded'],exhaustion:'3',
 spellsInfo:{base:{code:'wis'},save:{customModifier:'15+[WIS]'}},
 spells:{'slots-1':{value:4,filled:2}},spellsPact:{'slots-2':{filled:1}},prof:{'armor-label':{value:true}},
 effects:[{id:'offline',disabled:true},{id:'active'}],attunementsList:[{id:'one',checked:false},{id:'two',checked:true,value:'Плащ защиты'}],
 weaponsList:[{id:'blade',name:{value:'Клинок'},isProf:true,ability:'dex',dmg:{value:'1к8+[DEX]'}}],
 bonuses:[
  {target:'skill.perception',value:1},{target:'passive.perception',value:1},
  {target:'save.all',value:1,source:{kind:'attunement',refId:'two',label:'Плащ защиты'}},
  {target:'save.all',value:5,source:{kind:'effect',refId:'offline'}},
  {target:'ac',value:5,source:{kind:'attunement',refId:'one'}},
  {target:'ac',value:1,source:{kind:'attunement',refId:'two',label:'Плащ защиты'}},
  {target:'ac',value:4,source:{kind:'effect',refId:'missing'}},
  {target:'ac',value:4,disabled:true},{target:'attack.all',value:1,source:{kind:'effect',refId:'active'}},
  {target:'hp.max',expr:'[CON]*[LVL]'},{target:'spellAttack',value:1},{target:'spellDC',value:5},
  {target:'stat.dex.attack',value:1},{target:'pactSlot.2',mode:'set',value:2},{target:'damage.weapon',value:2}
 ]
};
const labels={poisoned:'отравленный',blinded:'ослеплённый'};
const initial=structuredClone(src);
for(const source of [src,{data:src},{jsonType:'character',version:'2',edition:'2014',data:JSON.stringify(src)}]){
 const hero=H.ensure(E.importHero(JSON.stringify(source),1,labels));
 assert.equal(hero.class,'Жрец 5 / Воин 4');assert.equal(hero.subclass,'Свет');
 assert.equal(hero.proficiency,4);assert(hero.inspiration);assert.equal(hero.exhaustion,3);
 assert.deepEqual([...hero.conditions],['Отравленный','Ослеплённый','Истощённый']);
 assert.deepEqual([hero.maxHp,hero.currentHp,hero.tempHp,hero.ac,hero.speed,hero.initBonus],[50,0,9,16,30,2]);
 assert.equal(H.sensesAndDefenses(hero).darkvision,'Тёмное зрение 120 фт');
 assert.equal(H.passivePerception(hero),25);assert.equal(H.passiveScore(hero,'insight'),17);assert.equal(H.passiveScore(hero,'investigation'),14);
 assert.equal(H.saveValue(hero,'con'),7);assert.equal(H.saveValue(hero,'dex'),11);assert.equal(H.saveValue(hero,'cha'),7);
 assert.deepEqual(hero.spellSlots,{'1':{max:4,used:2},'pact-2':{max:2,used:1}});
 assert.equal(hero.spellAttack,9);assert.equal(hero.spellSaveDC,18);
 assert.equal(hero.heroData._trackerProficiencies[0].target,'prof.armor-label');
 assert.equal(Object.keys(hero.heroData.skills).length,18);
 assert.deepEqual(hero.heroData._trackerWarnings,[]);
 const weapon=hero.heroControls.weapons[0];
 assert.equal(H.weaponAttack(hero,weapon),8);assert.equal(H.weaponDamage(hero,weapon),'1к8+2 +2');
 hero.stats.wis.score=18;hero.stats.con.score=16;hero.stats.dex.score=16;hero.heroControls.proficiency=5;
 H.recalculate(hero);H.ensure(hero);
 assert.deepEqual([hero.ac,hero.initBonus,hero.maxHp,hero.spellAttack,hero.spellSaveDC],[17,3,59,11,19]);
 assert.equal(H.passivePerception(hero),28);assert.equal(H.saveValue(hero,'con'),9);assert.equal(H.weaponAttack(hero,weapon),10);
 H.setArmorClass(hero,20);H.ensure(hero);assert.equal(hero.ac,20);hero.heroControls.shield=false;H.recalculate(hero);assert.equal(hero.ac,17);
 const restored=H.ensure(JSON.parse(JSON.stringify(hero)));assert.equal(restored.maxHp,59);assert.equal(restored.ac,17);
}
assert.deepEqual(src,initial);
assert.equal(E.resolve({...src,proficiencyCustom:7}).proficiency,7);
assert.equal(E.resolve({...src,proficiency:2,proficiencyCustom:0}).proficiency,2);
assert.equal(E.resolve({...src,bonuses:[{target:'ac',value:3},{target:'ac',mode:'set',value:14}]}).vitality.ac.value,17);
assert.equal(E.resolve({...src,bonuses:[{target:'ac',kind:'override',value:11},{target:'ac',value:3}]}).vitality.ac.value,11);
assert.equal(E.expression('if([LVL]>=4,4,3)',{LVL:9}),4);
assert.throws(()=>E.importHero({data:{stats:{}}},1));
console.log('PASS LSS v2/flat/nested imports, spell and pact slots, bonus sources, conditions, 18 skills, formulas, edits and reload');

const conHero=H.ensure(E.importHero({...src,stats:{...src.stats,con:{score:15}}},3,labels));
conHero.feats=[{id:'140-resilient',ability:'con',enabled:true}];
H.recalculate(conHero);assert.equal(conHero.maxHp,59);H.ensure(conHero);assert.equal(conHero.maxHp,59);
conHero.feats[0].enabled=false;H.recalculate(conHero);assert.equal(conHero.maxHp,50);

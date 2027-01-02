const test=require('node:test');
const assert=require('node:assert/strict');
const B=require('../bestiary');
const runtime=require('../tools/bestiary-runtime.cjs');

test('2014 data overrides are guarded and preserve conditional defenses and raw text',async()=>{
 const {map,raw,rows,catalogue}=await runtime.load();
 const get=name=>[...map.values()].find(m=>m.name.endsWith(' / '+name));
 assert.equal(rows.length,3396);
 assert.equal(catalogue.length,map.size);
 assert.equal(new Set(catalogue.map(x=>x.name)).size,3373);
 assert.equal(get('Ice Troll')._multipleVersions,true);
 assert.equal(catalogue.find(x=>x.name===get('Ice Troll').name).cr,get('Ice Troll').cr);
 const deathlock=get('Deathlock');
 assert.match(deathlock.damage_resistances,/немагических атак \(кроме посеребрённого/);
 assert.equal(get('Archmage').damage_resistances.split('дробящий').length,2);
 assert.match(get('Archmage').damage_resistances,/с каменной кожей/);
 assert.match(get('Ancient White Dragon').acOrigin,/природный/);
 assert.match(get('Werewolf').speed,/40 фт\. в форме волка/);
 assert.match(get('Balhannoth').senses,/за пределами радиуса/);
 assert.match(get('Babau').actions.find(i=>i.name==='Мультиатака').description,/Когтями/);
 assert.ok(get('Necromancer Wizard').reactions.some(i=>i.name==='Мрачная жатва'));
 assert.ok(get('Vecna the Archlich').reactionIntro.description.includes('Векна'));
 assert.equal(get('Vecna the Archlich').reactions.length,2);
 assert.equal(get('Copper Greatwyrm').mythic_actions.filter(i=>!i.intro).length,2);
 assert.ok(get('Copper Greatwyrm').mythic_actions.some(i=>i.name==='Укус'));
 assert.equal(get('Ancient Dragon Turtle').mythic_actions.find(i=>i.name==='Броня штормов').cost,2);
 assert.equal(get('Aspect of Tiamat').mythic_actions.filter(i=>!i.intro).length,2);
 assert.match(get('Tiamat').legendary_actions.find(i=>i.intro).description,/голов/);
 assert.doesNotMatch(get('Ancient White Dragon').legendary_actions[0]._displayDescription,/Атака хвостом/);
 assert.ok(raw.monsters.find(m=>m.name===deathlock.name).damage_resistances.includes('physical'));
 const facts=runtime.json('bestiary-facts.json');
 const from=facts[deathlock.uuid.split('.').pop()].changes.damage_resistances[0];
 for(const patch of [{hp:1},{_customMonster:true},{source:{book:'MM',rules:'2014'}},{source:{book:'MPMM',rules:'2024'}}]){
  const copy={...deathlock,damage_resistances:from,...patch};
  assert.equal(B.applyFacts(copy,facts).damage_resistances,from);
 }
 assert.equal(B.applyFacts({...deathlock,damage_resistances:'авторский вариант'},facts).damage_resistances,'авторский вариант');
});
test('multi-term HP, labels and explicit rolls survive formatting',()=>{
 assert.deepEqual(B.parseHP('20d12 + 120 + 40'),{average:290,formula:'20d12+160'});
 assert.deepEqual(B.parseHP('d8'),{average:4,formula:'1d8'});
 assert.equal(B.parseHP('2d8?'),null);
 assert.equal(B.clean('[[/damage 3d8 type=fire]]{3d8 + 4}'),'3d8 + 4');
 assert.equal(B.clean('**1d20+13**{+13}'),'+13');
 assert.equal(B.clean('[[/heal 2d8 +10]]'),'2d8 +10');
 assert.equal(B.clean('@condition[frightened]'),'испуганный');
 assert.equal(B.clean('[object Object]; яд'),'яд');
 assert.equal(B.clean('[[max(1, @item.level - 2)]]'),'круг заклинания минус 2 (минимум 1)');
 assert.deepEqual(B.list('Ходьба 30 фт. (40 фт., лазание 30 фт.), Плавание 30 фт.'),['Ходьба 30 фт. (40 фт., лазание 30 фт.)','Плавание 30 фт.']);
});

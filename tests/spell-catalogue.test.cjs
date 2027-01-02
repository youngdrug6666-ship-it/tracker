const assert=require('node:assert/strict'),fs=require('node:fs'),zlib=require('node:zlib'),vm=require('node:vm');
const F=require('../foundry-data'),C=require('../spell-catalogue'),B=require('../bestiary');
const aliases=require('../spell-aliases.json'),metadata=require('../spell-metadata.json'),uuids=require('../actor-items-full.json');
const raw=JSON.parse(zlib.gunzipSync(Buffer.from(require('../foundry-data.json').files.map(f=>fs.readFileSync(f,'utf8')).join(''),'base64')));
const list=C.build(raw.spells,metadata,F);
const byName=n=>C.find(list,aliases,n);
const resolve=id=>C.byId(list,aliases,id)||byName(uuids[id.split('.').pop()]);
assert.equal(list.length,1124);
assert.equal(list.filter(s=>s.accessKnown).length,524);
assert.equal(list.filter(s=>s.damageScaling).length,12);
for(const s of raw.spells)assert.equal(C.byId(list,aliases,s.uuid).source,s.source.book);
const details=n=>byName(n).spellName;
assert.equal(details('Сопротивление'),details('Resistance'));
assert.equal(details('Указание'),details('Guidance'));
assert.notEqual(details('Guidance'),details('Resistance'));
assert.equal(details('Слепота/Глухота'),details('Blindness/Deafness'));
assert.equal(details('Щит веры of faith'),details('shield of faith'));
assert.equal(byName('Conjure Elemental').level,5);
assert.equal(list.filter(s=>C.english(s.spellName)==='Conjure Elemental').length,2);
assert.equal(byName('Magic Stone').castingTime,'1 бонусное действие');
assert.equal(byName('Magic Stone').range,'touch');
assert.equal(byName('Summon Undead').concentration,true);
assert.equal(byName('Shillelagh').components.verbal,true);
assert.equal(byName('Hellish Rebuke').components.somatic,true);
assert.equal(byName('Fireball').damageScaling[3],'8d6');
assert.equal(byName('Fireball').damageScaling[9],'14d6');
assert.equal(byName('Disintegrate').damageScaling[9],'19d6 + 40');
assert.equal(byName('Cure Wounds').healScaling[3],'3d8 + MOD');
assert.equal(byName('Mind Sliver').duration,'1 round');
assert.equal(byName('Forbiddance').materialConsumed,'optional');
assert.equal(byName('Booming Blade').materialCost,0.1);
assert.deepEqual(byName('Guidance').subclasses,['Коллегия духов (бард)','Круг звёзд (друид)']);
assert.equal(byName('Resistance').subclasses.length,0);
assert(!byName('Shape Water').classes.some(c=>c.includes('TCE')));
assert(byName('Guidance').foundryGrants.length>0);
assert(C.matches(list,aliases,'указание')(byName('Guidance')));
assert(C.matches(list,aliases,'шар огненный')(byName('Fireball')));
assert(C.matches(list,aliases,'домен света')(byName('Fireball')));
assert(!/]]/.test(B.clean(byName('Storm of Vengeance').description)));
const opts={list,aliases,clean:B.clean,resolve};
assert.deepEqual(C.extract('Тень сменилась потоком. Свет освещает зал.',opts),[]);
assert.deepEqual(C.extract('@UUID[Compendium.effects.conditions.dark]{Тьма}',opts),[]);
const out=C.parse('3-й круг (2 ячейки): Огненный шар\n1-й круг (4 ячейки); Щит',opts);
assert.deepEqual(out.rows.map(r=>r.level),[1,3]);
for(const [slug,count] of [['Lich',26],['Archmage',27],['Vecna the Archlich',13],['Pit Fiend',4],['Necromancer',19]]) {
    const m=raw.monsters.find(m=>m.name.endsWith('/ '+slug));
    const cast=[...m.features,...m.actions].find(i=>/заклинания|колдовство/i.test(i.name));
    const rows=C.parse(cast.description,opts).rows;
    assert.equal(rows.flatMap(r=>r.parts).filter(p=>p.spell).length,count,slug);
}
const daily=C.parse('1 ра3 в день каждое: Тьма; Свет',opts);
assert.equal(daily.rows[0].heading,'1/день каждое');
assert.equal(daily.rows[0].parts.length,2);
const groups=C.npcIndex([['Дух / Spirit',['Свет']],['Дух / Ghost',['Тьма']]]);
assert(!groups.has('дух'));
assert.deepEqual([...groups.get('дух / spirit')],['Свет']);
const unresolved=raw.monsters.flatMap(s=>s.spells.filter(n=>!byName(n)));
assert.deepEqual(unresolved,['Плоть в лёд']);

// Check the main loading path and the legacy fallback without real network or storage.
const h=fs.readFileSync('index.html','utf8');
async function load(data) {
    const requests=[];
    const context={console:{log(){},warn(...args){throw Error(args.join(' '));}},SpellCatalogue:C,
        FoundryData:{...F,aliases,load:async()=>data},allSpellsList:[],npcSpellsMap:new Map(),
        fetch:async path=>{const file=path.split('?')[0];requests.push(file);return {ok:true,json:async()=>require('../'+file)};}};
    vm.createContext(context);
    vm.runInContext(h.slice(h.indexOf('    async function loadNPCSpells()'),h.indexOf('    // ========== Очистка текста')),context);
    await Promise.all([context.loadSpells(),context.loadNPCSpells()]);
    assert(context.npcSpellsMap.get('архимаг / archmage').size>20);
    assert(context.allSpellsList.length>1100);
    return requests.sort();
}
(async()=>{
    assert.deepEqual(await load(raw),['spell-metadata.json']);
    assert.deepEqual(await load({spells:[],monsters:[]}),['spell-metadata.json','spells.json','spells_full.json']);
    console.log('PASS 2014 spell catalogue, NPC grouping, aliases, scoped grants, units, scaling and fallback');
})().catch(err=>{console.error(err);process.exitCode=1;});

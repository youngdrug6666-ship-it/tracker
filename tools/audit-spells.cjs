#!/usr/bin/env node
'use strict';
// Local-only audit. --references DIR reads 13 files under DIR/spell-source,
// DIR/spell-classes.json and DIR/spell-en.json. No descriptions are exported.
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),crypto=require('node:crypto');
const {isDeepStrictEqual:same}=require('node:util');
const C=require('../spell-catalogue'),F=require('../foundry-data'),B=require('../bestiary');
const {readReferences,specialKey}=require('./spells-reference.cjs');
const root=path.resolve(__dirname,'..');
const read=f=>fs.readFileSync(path.resolve(root,f),'utf8').replace(/^\uFEFF/,'');
const json=f=>JSON.parse(read(f));
const arg=flag=>process.argv.includes(flag)?process.argv[process.argv.indexOf(flag)+1]:null;
const refDir=arg('--references');
if(process.argv.includes('--references')&&!refDir)throw Error('Missing reference directory');
if(arg('--facts')&&!refDir)throw Error('--facts requires --references');
const refs=refDir?readReferences(path.join(refDir,'spell-source'),path.join(refDir,'spell-en.json'),path.join(refDir,'spell-classes.json')):{};
const source=json('foundry-data.json');
const bytes=zlib.gunzipSync(Buffer.from(source.files.map(read).join(''),'base64'));
if(crypto.createHash('sha256').update(bytes).digest('hex')!==source.sha256)throw Error('Foundry manifest checksum mismatch');
const {spells,monsters}=JSON.parse(bytes),metadata=json('spell-metadata.json'),aliases=json('spell-aliases.json'),legacy=json('spells_full.json'),npc=json('spells.json');
const catalogue=C.build(spells,metadata,F),access=json('spell-access-source.json');
const issues=[],fixed=[],coverage=[],rawCount={},fieldCount={};
const report=(status,name,check,detail)=>issues.push({status,name,check,detail});
const issue=(name,check,detail)=>report('confirmed',name,check,detail);
const version=(name,check,detail)=>report('version',name,check,detail);
const uncertain=(name,check,detail)=>report('unknown',name,check,detail);
const count=(dest,k)=>dest[k]=(dest[k]||0)+1;
const comp=s=>['verbal','somatic','material'].map((k,i)=>s.components[k]?'VSM'[i]:'').join('');
const keyed=new Map(spells.map(s=>[s.uuid,s]));
const inspectKey=s=>C.book(s).toLowerCase()+'|'+specialKey(C.english(s.spellName));
const allowed=new Set('PHB TCE XGE SCAG DMG FTD EGW VRGR GGR ERLW SCC AI BGG IDROTF BMT AAG TDCSR SATO LLK'.split(' '));
function accessKeys(row){
    const out=[];
    for(const k of ['class','classVariant','subclass'])for(const [cs,csData] of Object.entries(row?.[k]||{})){
        if(!allowed.has(cs.toUpperCase()))continue;
        for(const [cls,value] of Object.entries(csData)){
            const label=[k,cs,cls].join('|');
            if(k!=='subclass')out.push(label+'|'+(value.definedInSources||[]).filter(s=>allowed.has(s.toUpperCase())).sort().join(','));
            else for(const [book,subs] of Object.entries(value)){
                if(allowed.has(book.toUpperCase()))for(const [name,sub] of Object.entries(subs)){
                    out.push([label,book,name,sub.name,(sub.subSubclasses||[]).slice().sort().join(',')].join('|'));
                }
            }
        }
    }
    return out.sort();
}
const byId=new Set(),dupes=new Map(),legacyKeys=new Set(legacy.map(C.key));
for(const s of spells) {
    if(!s.uuid||byId.has(s.uuid))issue(s.name,'uuid',s.uuid);
    byId.add(s.uuid);
    if(!C.byId(catalogue,aliases,s.uuid))issue(s.name,'lost-uuid',s.uuid);
    if(!s.source?.book||!s.name)issue(s.name,'identity');
    if(s.source?.rules!=='2014')version(s.name,'edition',s.source?.rules);
    if(!s.school)uncertain(s.name,'school');
    if(!Number.isInteger(s.level)||s.level<0||s.level>9)issue(s.name,'level',s.level);
    if(!s.description?.trim())issue(s.name,'empty-description');
    if(!s.range?.units||!s.duration?.units||!s.activation?.type)issue(s.name,'parameters');
    if(!C.english(s.name).match(/[A-Za-z]/)||!s.name.match(/[а-яё]/i)||!s.name.includes(' /'))uncertain(s.name,'bilingual-name');
    if(!s.properties?.some(x=>['vocal','somatic','material'].includes(x)))count(rawCount,'missingComponents');
    if(s.properties?.includes('[object Set]'))count(rawCount,'setArtifact');
    if(s.grantedSubclasses?.length)count(rawCount,'foundryGrants');
    if(!legacyKeys.has(C.key(s)))count(rawCount,'missingLegacy');
    if(/@\w+\[|\[\[/.test(s.description))count(rawCount,'foundryMarkup');
    const tags=s.description.matchAll(/<(\/?)(p|div|table|tr|th|td|ul|ol|li|span|strong|em|section|h[1-6])\b[^>]*>/gi),stack=[];
    for(const [text,close,tag] of tags) {
        if(close){if(stack.at(-1)===tag)stack.pop();else {stack.push('!');break;}}
        else if(!text.endsWith('/>'))stack.push(tag);
    }
    if(stack.length){
        count(rawCount,'htmlNesting');
        const normalized=F.applySpell({},s).description;
        if(normalized===s.description)report('likely',s.name,'html-nesting');
    }
    if(dupes.has(C.key(s)))version(s.name,'same-name-book',dupes.get(C.key(s)));
    else dupes.set(C.key(s),s.name);
}
const extCounters={compared:0,access:0,srd:0};
for(const s of catalogue) {
    const name=s.spellName,r=keyed.get(s.uuid),raw=F.applySpell({},r),key=inspectKey(s);
    const ext=refs[key],entry=access[key.split('|')[0]]?.[key.split('|')[1]],sr=ext?.srd;
    const checks={name,source:s.source,access:s.accessKnown,external:!!ext,srd:!!sr};
    coverage.push(checks);
    const text=B.clean(s.description);
    if(/\b(?:null|undefined)\b|\[object \w+\]|@\w+[.\[]|\[\[|]]|\btype=|\bextended\b|[\{\}]/.test(text))report('likely',name,'markup');
    if(!comp(s))uncertain(name,'components');
    if(s.components.material&&!s.components.materialDesc)uncertain(name,'material');
    if(s.components.material&&s.materialCost<0)issue(name,'negative-material-cost');
    if(!s.accessKnown)count(rawCount,'unverifiedAccess');
    if(!!entry!==s.accessKnown)issue(name,'access-key',key);
    if(s.subclasses.some(x=>/Коллегия знаний|Eldritch Knight|Arcane Trickster/i.test(x)))issue(name,'general-choice');
    if(new Set(s.subclasses).size!==s.subclasses.length)issue(name,'duplicate-subclass');
    for(const field of ['damageScaling','healScaling','attackTypes','saveAbilities','area','alternativeDuration'])if(s[field])count(fieldCount,field);
    for(const field of ['damageScaling','healScaling']){
        const scale=s[field];if(!scale)continue;
        if(!scale[s.level]||Object.keys(scale).length!==10-s.level||Object.entries(scale).some(([level,formula])=>+level<s.level||+level>9||!/^\d+(?:d\d+)?(?:\s*[+-]\s*(?:\d+|MOD))?$/.test(formula)))issue(name,'formula',field);
    }
    if(!ext)continue;
    extCounters.compared++;
    if(ext.access)extCounters.access++;
    if(!ext.access||!same(accessKeys(ext.access),accessKeys(entry)))report('likely',name,'access-source-delta');
    if(ext.level!==s.level||ext.school!==r.school)report('likely',name,'source-school-level');
    if(ext.components.join('')!==comp(s))report('likely',name,'source-components');
    if(comp(raw)!==comp(s))fixed.push({name,field:'components',before:comp(raw),after:comp(s)});
    for(const [field,expected] of Object.entries(ext.facts)) {
        if(!same(expected,s[field]))report('likely',name,'source-'+field);
        if(['range','duration','castingTime','ritual','concentration','materialConsumed','materialCost'].includes(field)&&!same(raw[field],s[field])){
            fixed.push({name,field,before:raw[field],after:s[field]});
        }
    }
    if(ext.upcast&&!/(высок|больш|ячейк|выше|дополнительн|круг|уровн)/i.test(text))uncertain(name,'upcast-text');
    if(!sr)continue;
    extCounters.srd++;
    if(s.level!==sr.level||s.ritual!==sr.ritual||s.concentration!==sr.concentration||comp(s)!==sr.components.join(''))report('likely',name,'srd-parameters');
    if(({abjuration:'abj',conjuration:'con',divination:'div',enchantment:'enc',evocation:'evo',illusion:'ill',necromancy:'nec',transmutation:'trs'})[sr.school.index]!==r.school)report('likely',name,'srd-school',sr.school.index);
    for(const d of sr.damage||[]) {
        const formula=d.damage_at_slot_level?.[s.level]||d.damage_at_character_level?.[1];
        if(!formula)continue;
        count(fieldCount,'srdDamageFormula');
        const dice=formula.match(/\d+d\d+/)?.[0];
        if(dice&&!text.toLowerCase().replace(/к(?=\d)/g,'d').includes(dice)){
            const perDart=sr.index==='magic-missile'&&/1d4\s*\+\s*1/i.test(text);
            if(perDart)count(fieldCount,'srdPerDart');
            else uncertain(name,'srd-damage-text',dice);
        }
    }
    const heal=sr.heal_at_slot_level?.[s.level];
    if(heal){
        count(fieldCount,'srdHealFormula');
        const dice=heal.match(/\d+d\d+/)?.[0];
        if(dice&&!text.toLowerCase().replace(/к(?=\d)/g,'d').includes(dice))uncertain(name,'srd-heal-text',dice);
    }
}
const useCounts={actors:0,links:0,unresolved:0,legacyLinks:npc.length,features:0,groups:0,groupLinks:0,plainFragments:0};
const ids=json('actor-items-full.json'),resolve=id=>C.byId(catalogue,aliases,id)||C.find(catalogue,aliases,ids[id.split('.').pop()]);
const rawLinks=new Set();
for(const m of monsters) {
    if(m.spells?.length)useCounts.actors++;
    for(const n of m.spells||[]) {
        rawLinks.add(m.name+'|'+C.english(n));
        useCounts.links++;
        if(!C.find(catalogue,aliases,n)&&!resolve(n)){
            useCounts.unresolved++;
            uncertain(m.name,'unresolved-spell',n);
        }
    }
    for(const it of [...m.actions,...m.features,...m.bonus_actions,...m.reactions,...m.legendary_actions]){
        if(!/заклинания|колдовство|spellcasting/i.test(it.name))continue;
        useCounts.features++;
        const parsed=C.parse(it.description,{list:catalogue,aliases,clean:B.clean,resolve});
        useCounts.groups+=parsed.rows.length;
        for(const row of parsed.rows)for(const part of row.parts) {
            if(part.spell)useCounts.groupLinks++;
            else useCounts.plainFragments++;
        }
    }
}
for(const {npcName,spellName} of npc)if(!rawLinks.has(npcName+'|'+C.english(spellName)))report('likely',npcName,'legacy-npc-link',spellName);
const summary={raw:spells.length,legacy:legacy.length,cards:catalogue.length,metadata:metadata.length,access:catalogue.filter(s=>s.accessKnown).length,rawCount,fieldCount,useCounts,external:extCounters,changes:fixed.length,changedCards:new Set(fixed.map(f=>f.name)).size,statuses:{},issues:{}};
for(const finding of issues){count(summary.issues,finding.check);count(summary.statuses,finding.status);}
if(arg('--json'))fs.writeFileSync(arg('--json'),JSON.stringify({summary,coverage,fixed,issues},null,2)+'\n');
if(arg('--facts')) {
    if(!refDir)throw Error('--facts requires --references');
    const compact=Object.fromEntries(Object.entries(refs).map(([k,{components,facts}])=>[k,{components,facts}]));
    fs.writeFileSync(arg('--facts'),JSON.stringify(compact));
}
console.log(JSON.stringify(summary,null,2));
if(summary.statuses.confirmed)process.exitCode=1;

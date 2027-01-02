(function(root) {
'use strict';
const schools={abj:'Ограждение',con:'Вызов',div:'Прорицание',enc:'Очарование',evo:'Воплощение',ill:'Иллюзия',nec:'Некромантия',trs:'Преобразование'};
const extraAliases={
    'животное посланник':'animal messenger','дубовая кора':'barkskin','газообразная форма':'gaseous form',
    'увеличение характеристик':'enhance ability','усиление характеристик':'enhance ability',
    'манипуляция с памятью':'modify memory','связь с иным миром':'contact other plane',
    'язвительная насмешкаery':'vicious mockery','щит веры of faith':'shield of faith',
    'увеличение/уменьшение1':'enlarge/reduce',
    'создание еды и питья (или вина)':'create food and water',
    'призыв элементаля воздуха':'conjure elemental','призыв элементаля воды':'conjure elemental',
    'призыв земляного элементаля':'conjure elemental','призыв огненного элементаля':'conjure elemental',
    'сопротивление':'resistance','указание':'guidance','наставление':'guidance','обнаружение яда и болезней':'detect poison and disease','приворот гуманоида':'charm person','паралич гуманоида':'hold person','полноценный образ':'major image','сила фантазма':'phantasmal force','полиглот':'tongues','доспехи мага':'mage armor','благословение':'bless','антипатия/симпатия':'antipathy or sympathy'};
const normalize=value=>String(value??'').toLowerCase().replace(/ё/g,'е').replace(/[’‘]/g,"'").replace(/[\u2010-\u2015\u2212]/g,'-').replace(/\s+/g,' ').trim();
const book=s=>String(s.source?.book||s.source?.custom||s.source||'').toUpperCase();
// A slash belongs to the spell unless preceded by whitespace (Blindness/Deafness).
const split=name=>String(name||'').split(/\s+\/\s*/).map(n=>n.trim());
const english=name=>split(name).at(-1).replace(/(?:,\s*Шиллейла)+$/i,'');
const key=s=>book(s)+'|'+normalize(english(s.spellName||s.name));
const shortId=id=>String(id??'').trim().split('.').pop();
const known2014=new Set('PHB XGE TCE SCAG FTD EGW SCC GGR AAG AI LLK IDROTF SATO BMT'.split(' '));
const rank=s=>book(s)==='PHB'?0:known2014.has(book(s))?1:2;

function build(rows,metadata,foundry) {
    const info=new Map(metadata.map(m=>[key(m),m])),seen=new Map(),list=[];
    for(const row of rows) {
        const name=split(row.name).join(' / ').replace(/(?:,\s*Шиллейла)+$/i,'');
        const meta=row.source?.rules && row.source.rules!=='2014'?undefined:info.get(key(row));
        let spell={
            spellName:name,level:row.level,school:schools[row.school]||row.school||'Не указана',
            source:row.source?.book||row.source?.custom||'—',castingTime:row.castingTime||'—',
            range:row.range||'—',duration:row.duration||'—',components:{...row.components},
            description:row.description||'',higherLevel:row.higherLevel||'',
            concentration:!!row.concentration,ritual:!!row.ritual,accessKnown:!!meta?.accessKnown,
            classes:meta?.classes||[],subclasses:meta?.subclasses||[]
        };
        if(row.activation)spell=foundry.applySpell(spell,row);
        if(meta?.components) {
            for(const [field,k] of [['verbal','V'],['somatic','S'],['material','M']])spell.components[field]=meta.components.includes(k);
        }
        if(meta?.facts)Object.assign(spell,meta.facts);
        // Keep both IDs for duplicate imports, and keep distinct editions/variants visible.
        const identity=[book(row),row.source?.rules,name,spell.level].join('|');
        const prior=seen.get(identity);
        if(prior && prior.description===spell.description && prior.school===spell.school &&
            prior.castingTime===spell.castingTime && prior.range===spell.range && prior.duration===spell.duration &&
            prior.concentration===spell.concentration && prior.ritual===spell.ritual &&
            JSON.stringify(prior.components)===JSON.stringify(spell.components)) {
            if(row.uuid)(prior.alsoKnownAs||=[]).push(row.uuid);
        } else {
            seen.set(identity,spell);
            list.push(spell);
        }
    }
    return list.sort((a,b)=>a.level-b.level||rank(a)-rank(b)||a.spellName.localeCompare(b.spellName,'ru'));
}

const cache=new WeakMap();
function index(list,aliases) {
    let result=cache.get(list);
    if(result && result.aliases===aliases && result.size===list.length)return result;
    const names=new Map(),ids=new Map(),search=new Map();
    for(const spell of list) {
        for(const id of [spell.uuid,spell.id,spell._id,...(spell.alsoKnownAs||[])]) {
            if(id){ids.set(id,spell);ids.set(shortId(id),spell);}
        }
        const variants=[spell.spellName,...split(spell.spellName),english(spell.spellName)];
        for(const n of variants.map(normalize)) {
            const previous=names.get(n);
            if(n && (!previous||rank(spell)<rank(previous)))names.set(n,spell);
        }
        search.set(spell,normalize([spell.spellName,book(spell),...(spell.subclasses||[])].join(' ')));
    }
    for(const [from,to] of Object.entries({...aliases,...extraAliases})) {
        const hit=names.get(normalize(to)),n=normalize(from);
        if(hit && (!names.has(n)||rank(hit)<rank(names.get(n)))) {
            names.set(n,hit);
            search.set(hit,search.get(hit)+' '+n);
        }
    }
    const starts=new Map();
    for(const [name,spell] of names) {
        if(!starts.has(name[0]))starts.set(name[0],[]);
        starts.get(name[0]).push({name,spell});
    }
    for(const choices of starts.values())choices.sort((a,b)=>b.name.length-a.name.length);
    result={names,ids,search,starts,aliases,size:list.length};
    cache.set(list,result);
    return result;
}
function find(list,aliases,value) {
    const {names}=index(list,aliases);
    const clean=normalize(value).replace(/(?:\s*\*|\s*\(посох\))$/,'');
    return names.get(clean)||names.get(normalize(english(value)))||null;
}
function byId(list,aliases,id) {
    if(!id)return null;
    const {ids}=index(list,aliases);
    return ids.get(id)||ids.get(shortId(id))||null;
}
function matches(list,aliases,query) {
    const {search}=index(list,aliases);
    const words=normalize(query).split(' ').filter(Boolean);
    return spell=>words.every(w=>search.get(spell).includes(w));
}
function compactNpcs(rows) {
    const groups=new Map();
    for(const {npcName,spellName} of rows) {
        if(!npcName||!spellName)continue;
        if(!groups.has(npcName))groups.set(npcName,new Set());
        groups.get(npcName).add(spellName);
    }
    return [...groups].map(([key,values])=>[key,[...values]]);
}
function npcIndex(groups) {
    const map=new Map(),shortNames=new Map();
    for(const [name,spells] of groups) {
        const full=name.toLowerCase().trim(),short=split(full)[0];
        map.set(full,new Set(spells));
        shortNames.set(short,shortNames.has(short)?null:full);
    }
    for(const [short,full] of shortNames)if(full && !map.has(short))map.set(short,map.get(full));
    return map;
}
const isSpellRef=id=>!/(?:^|\.)(?:actors?|actions?|features?|conditions?|monsters?|bestiary|equipment|weapons?|armor|skills?|classfeatures?)(?:\.|$)/i.test(id);
const reference=/@(?:UUID|Compendium|ActorEmbeddedItem)\[([^\]]+)\](?:\[([^\]]+)\])?(?:\{([^}]+)\})?/gi;
const marker=/(?:Неограниченн?о|Ритуал|\d+\s*(?:раз[а-я]*\s+)?(?:\/\s*(?:день|отдых)|в\s+день)(?:\s+каждое)?|Фокусы|Заговоры|\d+(?:-?(?:й|ый|ой))?(?:\s*(?:-|по)\s*\d+(?:-й)?)?\s+(?:круги?|уровень))(?:[ \t]*\([^)]*\))?[ \t]*(?::|(?<=\));|(?=\n))/gi;
function parse(raw,{list,aliases,resolve,clean}) {
    const {starts}=index(list,aliases),references=[],labels=[],slots=[];
    const text=clean(String(raw||'').replace(/(?<!\[)\[\/r\s+/gi,'[[/r ').replace(reference,(match,path,item,label)=>{
        const id=item||path;
        if(!isSpellRef(id))return label||'';
        const spell=resolve?.(id)||find(list,aliases,label);
        if(!spell)return label||'';
        references.push(spell);labels.push(label);
        return ' ⟨'+(references.length-1)+'⟩ ';
    }),true).replace(/[\u2010-\u2015\u2212]/g,'-');
    const cleaned=text.replace(/(\d+)\s+ра3\s+в\s+день/gi,'$1 раз в день')
        .replace(/\b1d20\s*([+-]\d+)\s*\(\1\)/gi,'$1');
    const marks=[...cleaned.matchAll(marker)].filter(m=>!/[а-яёa-z]$/i.test(cleaned.slice(0,m.index))||/^\d/.test(m[0]))
        .filter(m=>!/(?:мелкие|малые)\s+$/i.test(cleaned.slice(0,m.index)));
    const refLabel=(s)=>s.replace(/⟨(\d+)⟩/g,(_,n)=>split(references[n]?.spellName)[0]);
    let heading=refLabel(cleaned.slice(0,marks[0]?.index??cleaned.length));
    const atWill=heading.match(/неограниченно\s+(?:со)?твор(?:ять|ить)\s+([^.,\n]+)/i);
    if(atWill && marks.length) {
        const free=atWill[1].split(/\s+и\s+/i).map(n=>find(list,aliases,n));
        if(free.every(Boolean)) {
            slots.push({heading:'Неограниченно',level:null,parts:free.map(spell=>({spell}))});
            heading=heading.replace(/(Он|Она) может неограниченно сотворять [^.,\n]+, и у /i,'У ');
        }
    }
    const restore=refLabel;
    let note='';
    for(const [i,m] of marks.entries()) {
        let rest=cleaned.slice(m.index+m[0].length,marks[i+1]?.index??cleaned.length).trim();
        const footnote=rest.match(/\*\s*(?=(?:Эти\s+)?[Зз]аклинани[ея])[\s\S]+$/);
        if(footnote){note=restore(footnote[0].slice(1).trim());rest=rest.slice(0,footnote.index);}
        const parts=[];
        while(rest) {
            rest=rest.replace(/^[\s,;:.]+/,'');
            if(!rest)break;
            const source=rest.match(/^⟨(\d+)⟩/);
            const n=rest.toLowerCase().replace(/ё/g,'е').replace(/[’‘]/g,"'");
            const hit=source?{spell:references[source[1]],name:source[0]}:
                starts.get(n[0])?.find(({name})=>n.startsWith(name) &&
                    (!/[а-яёa-z]/i.test(rest[name.length]||'')||/[А-ЯЁ]/.test(rest[name.length])));
            if(hit?.spell) {
                rest=rest.slice(hit.name.length);
                const suffix=rest.match(/^\s*(\*)?\s*(\([^)]*\))?/);
                const label=source?labels[source[1]]:hit.name;
                const staff=source&&/\(посох\)/i.test(label||'')?'(посох)':'';
                parts.push({spell:hit.spell,label,star:!!suffix[1]||/\*$/.test(label||''),qualifier:restore(suffix[2]||staff)});
                rest=rest.slice(suffix[0].length);
            } else {
                // Keep unrecognized clauses intact. Never re-scan individual words as spells.
                const chunk=rest.match(/^[^,;\n⟨]+/u)?.[0]||rest[0];
                parts.push({text:restore(chunk).trim()});
                rest=rest.slice(chunk.length);
            }
        }
        if(parts.every(p=>p.spell))parts.sort((a,b)=>a.spell.level-b.spell.level);
        const heading=m[0].replace(/[:;]\s*$/,'').trim().replace(/(\d+)\s*(?:раз[а-я]*\s+)?в\s+день/i,'$1/день').replace(/Фокусы/i,'Заговоры').replace(/Неограничено/i,'Неограниченно');
        const level=heading.match(/^(\d+)(?:-?й)?\s+(?:круг|уровень)/i)?.[1];
        slots.push({heading,parts,level:level?Number(level):null});
    }
    const numbered=slots.filter(s=>s.level!=null).sort((a,b)=>a.level-b.level);
    return {references,heading,note,
        rows:slots.map(s=>s.level==null?s:numbered.shift())};
}
function extract(raw,options) {
    if(!raw)return [];
    const {references,rows}=parse(raw,options);
    return [...new Set([...references,...rows.flatMap(row=>row.parts.map(p=>p.spell))].filter(Boolean).map(s=>s.spellName))];
}
const api={build,index,find,byId,compactNpcs,npcIndex,extract,parse,isSpellRef,matches,normalize,split,english,key,book,schools};
root.SpellCatalogue=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:window);

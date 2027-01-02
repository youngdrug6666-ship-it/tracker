// Load the browser's real merge and TXT parsing functions without a browser profile.
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {gunzipSync}=require('node:zlib'),{createHash}=require('node:crypto');
const root=path.resolve(__dirname,'..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8').replace(/^\uFEFF/,'');
const json=f=>JSON.parse(read(f));
const B=require('../bestiary'),F=require('../foundry-data');

async function load({ignoreFacts=false,ignoreHP=ignoreFacts}={}){
 const manifest=json('foundry-data.json'),counts=json('foundry-resources.json');
 const bytes=gunzipSync(Buffer.from(manifest.files.map(read).join(''),'base64'));
 if(createHash('sha256').update(bytes).digest('hex')!==manifest.sha256)throw Error('Foundry payload does not match manifest');
 const raw=JSON.parse(bytes);
 if(raw.monsters.length!==manifest.monsters)throw Error('Foundry record count mismatch');
 for(const m of raw.monsters)m.legendaryResistanceCount=counts[m.name]||0;
 const html=read('index.html');
 const ctx=vm.createContext({
  FoundryData:{...F,load:async()=>raw},Bestiary:B,MonsterMechanics:require('../monster-mechanics'),
  setTimeout:cb=>cb(),structuredClone,console:{log(){},warn(...args){throw Error(args.join(' '));}},
  primaryMonstersMap:new Map(),exportMonstersMap:new Map(),fullMonstersMap:new Map(),customMonstersEntries:[],
  fetch:async name=>{
   const f=name.split('?')[0];
   if(ignoreFacts&&f==='bestiary-facts.json')return {ok:true,json:async()=>({})};
   const text=read(f);
   return {ok:true,json:async()=>JSON.parse(text),text:async()=>text};
  }
 });
 for(const [from,to] of [
  ['    const translations =','    // ========== Сессии'],
  ['    function cleanText','    function wrapDiceFormulas'],
  ['    function extractString','    // ========== Поиск заклинания'],
  ['function parseSpellSlots(description)','    function addCombatant('],
  ['    async function fetchJsonWithFallback','    async function loadNPCSpells']
 ]){
  const i=html.indexOf(from),j=html.indexOf(to,i);
  if(i<0||j<=i)throw Error('Browser loader changed. Check '+from);
  vm.runInContext(html.slice(i,j),ctx);
 }
 await ctx.loadFullMonstersJSON();
 const map=ctx.fullMonstersMap;
 const rows=read('mobs_full.txt').split(/\r?\n/).filter(Boolean).map(line=>{
  const [name,,ac,hpFormula,cr,initBonus,,folder]=line.split('|');
  return {name:name.trim(),ac:Number(ac),hpFormula:hpFormula.trim(),cr:Number(cr),initBonus:Number(initBonus),folder};
 });
 const catalogue=B.reconcileCatalogue(rows,map);
 const forSupplements={map:B.supplementBases(map),catalogue,parseSlots:ctx.parseSpellSlots};
 const stock=new Map(map),library=catalogue.slice();
 if(!ignoreHP)require('../bestiary-hp').apply(stock,library,json('bestiary-hp.json'));
 return {raw,map:stock,rows,catalogue:library,forSupplements,primary:ctx.primaryMonstersMap,exported:ctx.exportMonstersMap,custom:ctx.customMonstersEntries,parseSlots:ctx.parseSpellSlots};
}
module.exports={load,root,read,json};
if(require.main===module){
 const h=require('./bestiary-facts.cjs'),source=h.sources(process.argv[2]);
 if(source.books.length!==49)throw Error('A complete cache of the 49 published sources is required to rebuild');
 load({ignoreFacts:true}).then(({map,exported})=>{
  const manifest={};
  for(const m of map.values()){
   const metadata=h.facts(m,source.get(m),exported.get(m.name.toLowerCase()),source);
   if(metadata)manifest[m.uuid.split('.').pop()]=metadata;
  }
  fs.writeFileSync(path.join(root,'bestiary-facts.json'),JSON.stringify(manifest,null,0)+'\n');
  console.log(Object.keys(manifest).length+' guarded entries generated.');
 });
}

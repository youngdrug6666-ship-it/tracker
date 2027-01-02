"""Build 2014 spell access metadata from explicit spell-source lookup links.
Input: spell-access-source.json downloaded from 5etools-src data/generated.
General spell selection (Magical Secrets, wizard-list subclasses) is excluded.
"""
import json, gzip, base64, re, sys
from pathlib import Path
root=Path(__file__).resolve().parents[1]
lookup=json.loads((root/'spell-access-source.json').read_text(encoding='utf-8'))
allowed={s.lower() for s in 'PHB TCE XGE SCAG DMG FTD EGW VRGR GGR ERLW SCC AI BGG IDRotF BMT AAG TDCSR SatO LLK'.split()}
classes=dict(zip('Wizard Sorcerer Warlock Cleric Druid Bard Paladin Ranger Artificer Barbarian Monk Fighter Rogue'.split(),'Волшебник Чародей Колдун Жрец Друид Бард Паладин Следопыт Изобретатель Варвар Монах Воин Плут'.split()))
labels={
'Divine Soul':'Божественная душа','Arcana Domain':'Домен магии','Peace Domain':'Домен мира','Clockwork Soul':'Заводная душа','Oath of the Watchers':'Клятва смотрителей','Circle of the Moon':'Круг луны','Nature Domain':'Домен природы','Death Domain':'Домен смерти','Circle of Spores':'Круг спор','Oathbreaker':'Клятвопреступник','Forge Domain':'Домен кузни','Grave Domain':'Домен упокоения','The Undead':'Нежить','Knowledge Domain':'Домен знаний','Swarmkeeper':'Хранитель роя','Oath of Conquest':'Клятва покорения','Aberrant Mind':'Аберрантный разум','Path of the Ancestral Guardian':'Путь предков','Twilight Domain':'Домен сумерек','Circle of Wildfire':'Круг дикого огня','The Undying':'Бессмертный','Battle Smith':'Боевой кузнец','Oath of the Crown':'Клятва короны','Oath of Vengeance':'Клятва мести','The Hexblade':'Ведьмовской клинок','Horizon Walker':'Странник горизонта','Monster Slayer':'Убийца монстров','Circle of the Land':'Круг земли','Life Domain':'Домен жизни','Oath of Devotion':'Клятва преданности','Path of the Totem Warrior':'Путь тотемного воина','The Fathomless':'Бездонный','Alchemist':'Алхимик','The Fiend':'Исчадие','Trickery Domain':'Домен обмана','The Archfey':'Архифея','The Genie':'Гений','Light Domain':'Домен света','Way of the Sun Soul':'Путь солнечной души','Tempest Domain':'Домен бури','Oath of Redemption':'Клятва искупления','Fey Wanderer':'Странник фей','The Great Old One':'Великий Древний','College of Glamour':'Коллегия очарования','Order Domain':'Домен порядка','Oath of Glory':'Клятва славы','Oath of the Ancients':'Клятва древних','Artillerist':'Артиллерист','War Domain':'Домен войны','The Celestial':'Небожитель','Way of Shadow':'Путь тени','Shadow Magic':'Теневая магия','Gloom Stalker':'Сумрачный охотник','Path of the Giant':'Путь великана','Arcane Archer':'Мистический лучник','Armorer':'Бронник','College of Spirits':'Коллегия духов','Circle of Stars':'Круг звёзд','School of Illusion':'Школа иллюзии','Way of the Open Hand':'Путь открытой ладони','Psi Warrior':'Пси-воин','Drakewarden':'Наездник на драконах','Chronurgy Magic':'Магия хронургии','Graviturgy Magic':'Магия гравитургии'}
variants={'Arctic':'Арктика','Coast':'Побережье','Desert':'Пустыня','Forest':'Лес','Grassland':'Луга','Mountain':'Горы','Swamp':'Болото','Underdark':'Подземье','Dao':'Дао','Djinni':'Джинн','Efreeti':'Ифрит','Marid':'Марид'}
def read(file):
 return json.loads((root/file).read_text(encoding='utf-8'))

# Reuse only mechanics already checked against the exact book and English name.
# The optional input is the factual projection produced by tools/audit-spells.cjs.
if len(sys.argv)>1:
 verified=json.loads(Path(sys.argv[1]).read_text(encoding='utf-8'))
else:
 verified={s['source'].lower()+'|'+s['name'].lower().replace('’',"'").replace('antipathy or sympathy','antipathy/sympathy'):s
           for s in read('spell-metadata.json') if 'facts' in s}
manifest=read('foundry-data.json')
payload=base64.b64decode(''.join((root/f).read_text(encoding='ascii') for f in manifest['files']))
rows=json.loads(gzip.decompress(payload))['spells']
result=[];unmatched=[];seen=set()
for spell in sorted(rows,key=lambda s:(s['level'],s['name'])):
 name=re.split(r'\s+/\s*',spell['name'])[-1].strip()
 key=name.lower().replace('’',"'").replace('antipathy or sympathy','antipathy/sympathy')
 book=spell['source']['book'].lower()
 if spell['source'].get('rules')!='2014' or (book,spell['name']) in seen: continue
 seen.add((book,spell['name']))
 entry=lookup.get(book,{}).get(key)
 record={'name':name,'source':book.upper(),'classes':[],'subclasses':[],'accessKnown':entry is not None}
 ref=verified.get(book+'|'+key)
 if ref:
  record.update(components=ref['components'],facts=ref['facts'])
 if entry:
  for cs,values in entry.get('class',{}).items():
   if cs.lower() in allowed:
    record['classes'] += [classes[c] for c in values if c in classes]
  for cs,values in entry.get('classVariant',{}).items():
   if cs.lower() in allowed:
    for c,m in values.items():
     sources={s.lower() for s in m.get('definedInSources',[])} & allowed
     if c in classes and sources:
      # An XGE/FTD/BMT spell is not automatically an optional TCE expansion.
      optional=sources=={'tce'} and book!='tce'
      record['classes'].append(classes[c]+(' (TCE)' if optional else ''))
  for cs,class_entries in entry.get('subclass',{}).items():
   if cs.lower() not in allowed:continue
   for c,sources in class_entries.items():
    for ss,subs in sources.items():
     if ss.lower() not in allowed:continue
     for short,m in subs.items():
      if short in ['Lore','Eldritch Knight','Arcane Trickster']:continue
      if m['name']=='Divine Soul' and key not in ['cure wounds','inflict wounds','bless','bane','protection from evil and good']:continue
      # Access to a cantrip list or a high-level wizard choice is not a fixed grant.
      if m['name']=='Arcana Domain' and spell['level'] not in range(1,6):continue
      if m['name'] in ('Nature Domain','Death Domain','Circle of the Land') and spell['level']==0:continue
      if m['name'] in ('Chronurgy Magic','Graviturgy Magic') and book!='egw':continue
      if m['name'] not in labels:raise ValueError('Untranslated subclass '+m['name'])
      label=labels[m['name']]+' ('+classes[c].lower()+')'
      if m.get('subSubclasses'):label+=' · '+', '.join(variants.get(v,v) for v in m['subSubclasses'])
      record['subclasses'].append(label)
 else:unmatched.append(spell['name'])
 record['classes']=sorted(set(record['classes']));record['subclasses']=sorted(set(record['subclasses']));result.append(record)
(root/'spell-metadata.json').write_text(json.dumps(result,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
(root/'spell-access-audit.json').write_text(json.dumps({'total':len(result),'matched':sum(x['accessKnown'] for x in result),'unknown':unmatched},ensure_ascii=False,indent=2),encoding='utf-8')
print('Access matched:',sum(x['accessKnown'] for x in result),'/',len(result))

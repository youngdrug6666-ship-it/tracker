#!/usr/bin/env python3
"""Build a local, facts-only cache for audit-bestiary.cjs. No tracker files are read or uploaded."""
import json
import re
import sys
import time
from pathlib import Path
from urllib.request import Request, urlopen

REVISION = '0f39b6990933ece4bd4f3a608f741eefd26a9723'
ROOT = f'https://raw.githubusercontent.com/5etools-mirror-3/5etools-src/{REVISION}/data/bestiary/'
SRD = 'https://raw.githubusercontent.com/5e-bits/5e-database/a6212beb4b278917c2cff41c2b04c4ef4f3e0d6f/src/2014/en/5e-SRD-Monsters.json'
# Deliberate allowlist of pre-revision publications represented in the local export.
BOOKS = """MM MPMM VGM TftYP SKT OotA CoS WDH WDMM IDRotF FTD ToA WBtW GGR BAM BGG
JttRC VEoR CRCotN PaBTSO MPP PotA BGDIA GoS DSotDQ MOT CM SCC EGW BMT ERLW VRGR
TCE ToFW AI RoT HotDQ LoX MCV2DC MCV1SC MTF MisMV1 MCV3MC PHB DMG XGE LMoP MCV4EC HAT-TG""".split()
FIELDS = """name source page hp ac speed cr str dex con int wis cha passive senses languages
save skill resist immune vulnerable conditionImmune type size alignment legendary legendaryActions
trait action reaction bonus mythic spellcasting""".split()


def fetch(url):
    for attempt in range(3):
        try:
            with urlopen(Request(url, headers={'User-Agent': 'tracker-catalog-audit/1'}), timeout=30) as reply:
                return json.load(reply)
        except OSError:
            if attempt == 2:
                raise
            time.sleep(2**attempt)


def facts(monster):
    result = {k: monster[k] for k in FIELDS if k in monster}
    result['copied'] = '_copy' in monster
    if result['copied']:
        copy = monster['_copy']
        mods = copy.get('_mod', {})
        result['base'] = {key: copy.get(key) for key in ('name', 'source')}
        result['preserve'] = copy.get('_preserve', {})
        result['templates'] = bool(copy.get('_templates'))
        for label, keys in [('hpMod', ['hp']), ('coreMods', 'str dex con int wis cha cr ac'.split()),
                            ('defenseMods', 'resist immune vulnerable conditionImmune'.split())]:
            result[label] = {k: v for k, v in mods.items() if k.split('.')[0] in keys}
        result['otherMods'] = sorted(k for k in mods if k in ('*', '_'))

    for key in ('action', 'trait', 'bonus', 'reaction', 'mythic', 'legendary', 'spellcasting'):
        if not isinstance(result.get(key), list):
            continue
        def mechanics(entry):
            text = json.dumps(entry, ensure_ascii=False)
            return {
                'name': entry.get('name') if isinstance(entry, dict) else None,
                'hit': sorted(set(map(int, re.findall(r'\{@hit ([+-]?\d+)\}', text)))),
                'dc': sorted(set(map(int, re.findall(r'\{@dc (\d+)\}', text)))),
                'dice': sorted(set(re.findall(r'\{@damage (\d+d\d+)', text))),
            }
        result[key] = [mechanics(i) for i in result[key]]
    return result


if __name__ == '__main__':
    cache = Path(sys.argv[1]).resolve()
    cache.mkdir(parents=True, exist_ok=True)
    index = fetch(ROOT + 'index.json')
    srd = cache/'srd2014-monsters.json'
    if not srd.exists():
        srd.write_text(json.dumps(fetch(SRD)), encoding='utf8')
    from concurrent.futures import ThreadPoolExecutor

    def save_book(book):
        target = cache/f'{book}.json'
        if target.exists():
            cached = json.loads(target.read_text(encoding='utf8'))
            if cached.get('revision') == REVISION and cached.get('format') == 2:
                return
        rows = [facts(m) for m in fetch(ROOT + index[book])['monster'] if m.get('source') == book]
        target.write_text(json.dumps(dict(revision=REVISION, format=2, monsters=rows), ensure_ascii=False), encoding='utf8')
        print(book, len(rows), flush=True)

    with ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(save_book, BOOKS))

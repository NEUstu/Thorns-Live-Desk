"""Compile a self-contained season index from game tables, reference data and WebP portraits. No application code."""
import json, pathlib, shutil, sys, zipfile,hashlib
root = pathlib.Path(__file__).resolve().parents[1]
source = pathlib.Path(sys.argv[1]).resolve() if len(sys.argv)>1 else root.parent/'Garrison'
sa=source/'modules/stronghold'
hx=source/'modules/hongxue'
def load(path): return json.loads(path.read_bytes())
def table(name): return load(sa/'data'/(name+'.json'))
catalog=table('codex_extra')
profiles=table('operator_profiles')['operators']
ids=table('covenant_ids')
keys={v:k for k,v in ids.items()}
activity=load(source/'cache/activity_table.json')['activity']['AUTOCHESS']['act3autochess']['V3_1_1']
conditions={x['name']:x for x in activity['bondInfoDict'].values()}
pacts=table('covenants')['covenants']
for p in pacts:
    rule=conditions[p['name']]
    p.update(activateCount=rule['activeCount'],condition=rule['activeCondition'])
pairs={}
for n,v in catalog['equipment'].items():
    if v.get('transformBond') in keys:pairs.setdefault(keys[v['transformBond']],[]).append(n)
ops=table('operators')['operators']
for o in ops:
    p=profiles.get(o['name'],{})
    o.update({k:p.get(k) for k in ('profession','subProfession','position','normalSkill','eliteSkill','normalStats','eliteStats')})
    o.update(catalog['operators'].get(o['name'],{}))
gear=table('equipment')['equipment']
for g in gear:
    g.update({k:v for k,v in catalog['equipment'].get(g['name'],{}).items() if k not in g})
    g['categories']=table('equipment_categories')['categories'].get(g['name'],[])
bosses=table('bosses')['bosses']
for b in bosses: b.update(catalog['bosses'].get(b['enemyId'],{}))
db=dict(ops=ops,gear=gear,roles=table('operator_roles'),season='act3autochess/V3_1_1',
    strategies=table('strategies')['strategies'],income=table('round_income'),effects=table('covenant_effects')['covenants'],
    ids=ids,pairs=pairs,pacts=pacts,bosses=bosses,enemies=table('enemies'),modes=catalog['modes'],
    cameras=table('garrison_maps')['cameras'],initials=load(hx/'app/data/search_keys.json')['initials'])
assert len(pairs)==18 and len(pacts)==26
for cat in ('operators','strategies','equipment','bosses','enemies','skins'):
    dest=root/'assets'/cat
    dest.mkdir(exist_ok=True)
    for path in (sa/'ui/assets/data'/cat).glob('*.webp'):
        shutil.copyfile(path,dest/path.name)
for src,name in [(sa/'NOTICE','Stronghold-NOTICE'),(sa/'LICENSE','Stronghold-license'),(sa/'LICENSE.upstream','upstream-license'),(sa/'ASSETS.md','assets.md'),(source/'docs/hongxue-NOTICE.txt','Hongxue-NOTICE'),(source/'docs/hongxue-LICENSE.txt','Hongxue-license')]:
    shutil.copyfile(src,root/'credits'/name)
sdk=source/'cache/Webview2.zip'
assert hashlib.sha256(sdk.read_bytes()).hexdigest()=='5ea526bbd728adda0da4d31219267e96460494a427e4894c4e09d9f320f4b9aa'
with zipfile.ZipFile(sdk) as z:
    for k in ['lib/net462/Microsoft.Web.WebView2.Core.dll','lib/net462/Microsoft.Web.WebView2.WinForms.dll','runtimes/win-x64/native/WebView2Loader.dll','LICENSE.txt']:
        dest=root/('credits/WebView2.txt' if k=='LICENSE.txt' else pathlib.Path(k).name)
        if not dest.exists():dest.write_bytes(z.read(k))
shutil.copyfile(source/'tools/stronghold_ban.png',root/'data/opening.png')
(root/'web/db.js').write_text("const DB="+json.dumps(db,ensure_ascii=False,separators=(',',':'))+";",encoding='utf8')
print({k:len(v) for k,v in db.items()})

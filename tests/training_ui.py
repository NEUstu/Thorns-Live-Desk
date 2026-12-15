"""Use the local Qt WebEngine test server from damage_ui.py with a disposable profile."""
import damage_ui as harness


def source(name):
    return (harness.ROOT / "web" / name).read_text(encoding="utf-8")


harness.HTML = """<!doctype html><meta charset="utf-8">
<style>""" + source("main.css") + source("training.css") + """</style>
<div id="test"></div>
<script>""" + source("db.js") + "\n" + source("training.js") + """
;(async()=>{
 const el=document.getElementById('test'), q=s=>el.querySelector(s);
 let exported,patch,confirmOK=false;
 const ctx={db:DB,lineup:[{name:'棘刺',elite:true},{name:'银灰'}],target:'棘刺',
   download:(file,json)=>exported=json,apply:p=>patch=p,toast:s=>console.log(s)};
 const assert=(a,s)=>{if(!a)throw Error(s)};
 const click=name=>q('[data-tr="'+name+'"]').click();
 const input=(name,v)=>{
   const x=q('[data-tr-field="'+name+'"]');x.value=v;x.dispatchEvent(new Event('input',{bubbles:true}));
 };
 window.confirm=()=>confirmOK;
 Training.mount(el,ctx);
 for(const width of [310,380,550,700,980,1270]){
   el.style.width=width+'px';
   assert(el.scrollWidth<=width+1,'overflow '+width+' '+el.scrollWidth);
 }
 const search=q('[data-tr-query]');search.value='棘刺';search.dispatchEvent(new Event('input'));
 assert(q('[data-tr-list]').children.length===DB.ops.filter(x=>x.name.includes('棘刺')).length,'search');
 const op=DB.ops.find(x=>x.name==='棘刺');
 input('masteries/'+op.defaultSkill,3);input('module',op.defaultModule);
 input('rank',2);input('potential',6);input('trust',200);
 q('form').requestSubmit();click('apply');assert(!patch,'cancel application');
 confirmOK=true;click('apply');
 assert(patch.lineup[0].mastery===3&&patch.lineup[0].rank===2&&patch.lineup[0].trust===200,'values');
 assert(!patch.lineup[1].potential,'skip absent');
 Training.mount(el,ctx);click('export');
 assert(JSON.parse(exported).records.棘刺.potential===6,'restore');
 click('delete');click('export');assert(!JSON.parse(exported).records.棘刺,'delete');
 document.title='SUCCESS';
})().catch(e=>{console.error(e.stack);document.title='FAILED '+e.message});
</script>"""


if __name__ == "__main__":
    raise SystemExit(harness.main())

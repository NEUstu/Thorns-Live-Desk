"""Exercise the planner and board on a local, offscreen Chromium surface."""
from pathlib import Path
import os
from threading import Thread
from urllib.parse import unquote
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler

os.environ["QT_QPA_PLATFORM"] = "offscreen"
from PySide6.QtCore import QTimer, QUrl
from PySide6.QtWidgets import QApplication
from PySide6.QtWebEngineCore import QWebEnginePage, QWebEngineProfile

ROOT = Path(__file__).resolve().parents[1]
PAGE = r"""<!doctype html><meta charset="utf-8">
<link rel="stylesheet" href="/web/planner.css">
<div id="root"></div><script src="/web/db.js"></script><script src="/web/planner.js"></script>
<script>
(async()=>{
const root=document.querySelector('#root');
const q=s=>root.querySelector(s);
const test=(ok,name)=>{if(!ok)throw Error(name)};
const click=s=>{const e=q(s);test(e,s);e.click()};
const change=(s,v)=>{const e=q(s);test(e,s);e.value=v;e.dispatchEvent(new Event('change',{bubbles:true}))};
const unit=name=>({name,elite:false,bench:false,equipment:[],facing:'right'});
let mode='plan',last,overlay,msg;
const ctx={db:DB,lineup:['折光','黑键','车尔尼','空弦'].map(unit),goals:['莱塔尼亚'],capacity:8,
  bans:['棘刺'],strategy:'',round:3,layers:{},incomplete:[],map:'',mode:'mode_single_1',
  overlay:obj=>overlay=obj,toast:t=>msg=t,apply:patch=>{Object.assign(ctx,patch);last=Planner.mount(root,ctx,mode)}};
window.onerror=(m,u,l)=>document.title='FAIL '+m+' '+l;
const fit=()=>{
 for(const width of [320,345,422,688,824,1010,1260]){
   root.style.width=width+'px';
   const shell=q('.thorns-planner');
   test(shell.scrollWidth<=width+1,mode+' overflow at '+width+' to '+shell.scrollWidth);
 }
};
await Planner.mount(root,ctx,mode);fit();
const leita='[data-a="goal"][data-id="莱塔尼亚"]';
click(leita);await last;
test(ctx.goalLevels.莱塔尼亚===2&&q(leita).classList.contains('tp-high'),'save second tier');
ctx.goalLevels={};await Planner.mount(root,ctx,mode);
test(!q(leita).classList.contains('tp-high'),'switch preset');
click(leita);await last;click(leita);await last;
test(!ctx.goalLevels.莱塔尼亚&&!ctx.goals.length,'drop previous goal');
click(leita);await last;
test(ctx.goalLevels.莱塔尼亚===1,'restore first tier');
change('[data-k="addSupport"]','渡桥');await last;
click('[data-a="supportElite"]');await last;
change('[data-k="supportGear-0-0"]','变形同构体');await last;
test(ctx.support[0].elite&&ctx.support[0].equipment.includes('变形同构体'),'support equipment');fit();
click('[data-a="supportBench"]');await last;
test(!ctx.support.length&&ctx.lineup[4].bench&&ctx.lineup[4].elite,'move support');
ctx.lineup.pop();await Planner.mount(root,ctx,mode);
change('[data-k="addSupport"]','黑键');await last;
click('[data-a="supportRemove"]');await last;
test(!ctx.support.length,'drop support');
click('[data-a="pin"]');click('[data-a="showList"]');
test(q('[data-pick] button'),'search panel');
change('[data-k="capacity"]','9');await last;
click('[data-a="apply"]');await last;
test(ctx.stages.length===4&&ctx.lineup.length===9&&ctx.lineup.every(u=>u.name!=='棘刺'),'selection');
mode='board';ctx.lineup=['折光','黑键','车尔尼','空弦'].map(unit);
await Planner.mount(root,ctx,mode);fit();
test(q('.tp-grid svg polyline'),'route');
change('[data-k="map"]','m09');await last;
change('[data-k="mode"]','规程等级4');await last;
test(ctx.map==='m09'&&ctx.mode==='mode_single_4','commit map and mode');
change('[data-k="group"]','enemy_1299_ymkilr');
click('[data-a="weights"]');
click('[data-trait="invisible"]');test(!q('[data-trait="invisible"]').checked,'disable trait');
click('[data-pressure="costs"]');
change('[data-pressure="budget"]','13');
change('[data-pressure="health"]','145');
click('[data-pressure="tokens"]');fit();
test(q('[data-pressure="budget"]').value==='13','deployment budget');
test(q('[data-pressure="health"]').value==='145','health scaling');
click('[data-a="preview"]');
test(overlay.units.length===4&&ctx.lineup.every(t=>t.x===undefined),'preview does not modify squad');
click('[data-a="resetPressure"]');
click('[data-a="auto"]');await last;
test(ctx.lineup.every(u=>Number.isInteger(u.x)),'placement');
click('[data-a="overlay"]');test(overlay.units.length===4&&overlay.paths.length,'overlay');
// Move 空弦 to the bench to keep the accounting case independent of recommended facing.
click('[data-a="select"][data-id="3"]');
click('[data-a="bench"]');await last;
click('[data-a="select"][data-id="0"]');
click('[data-a="face"][data-id="left"]');await last;
test(ctx.lineup[0].facing==='left','facing');
change('[data-k="transfer"]','炎');await last;
test(ctx.lineup[0].equipment.includes('变形同构体'),'conversion');
change('[data-event="1-范围击倒"]','50');
click('[data-a="settle"]');await last;
test(ctx.layers.莱塔尼亚.permanent===17,'ledger '+ctx.layers.莱塔尼亚.permanent);
click('[data-a="settle"]');await last;test(ctx.layers.莱塔尼亚.permanent===17,'double count');
change('[data-k="round"]','14');await last;
test(q('[data-k="group"]').options.length===10,'boss choices');
click('[data-a="reset"]');await last;
test(ctx.lineup.every(u=>u.x===undefined),'reset');
click('[data-a="place"][data-x="0"][data-y="0"]');await last;
test(ctx.lineup[0].x===0&&ctx.lineup[0].y===0,'click placement');
change('[data-k="map"]','m04');await last;
test(ctx.lineup[0].x===undefined,'forbidden spot after manual map change');
ctx.lineup=[{...unit('涤火杰西卡'),x:0,y:0},{...unit('渡桥'),x:2,y:0}];
ctx.round=3;ctx.map='m01';await Planner.mount(root,ctx,mode);
click('[data-pressure="tokens"]');test(q('.tp-token'),'place standard token');
change('[data-k="summonDir-7"]','off');test(!q('.tp-token'),'switch off standard token');
change('[data-k="summonBlock-0"]','3');test(q('.tp-token'),'custom blocker');fit();
ctx.map='m10';await Planner.mount(root,ctx,mode);
test(q('[data-a="clean"]'),'invalid imported spot');
click('[data-a="clean"]');await last;
test(ctx.lineup[0].x===undefined&&ctx.lineup[1].x===2,'commit valid spots');
fit();document.title='PASS';
})().catch(err=>document.title='FAIL '+err.message+' '+err.stack);
</script>"""


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        url = unquote(self.path)
        if url == "/":
            raw, mime = PAGE.encode(), "text/html"
        else:
            f = (ROOT / url[1:]).resolve()
            if not f.is_relative_to(ROOT) or not f.is_file() or f.suffix not in (".css", ".js", ".json", ".webp"):
                self.send_error(404)
                return
            raw, mime = f.read_bytes(), {".css": "text/css", ".js": "text/javascript",
                                        ".json": "application/json", ".webp": "image/webp"}[f.suffix]
        self.send_response(200)
        self.send_header("Content-Type", mime + "; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)


def run():
    app = QApplication([])
    profile = QWebEngineProfile(app)
    page = QWebEnginePage(profile)
    with ThreadingHTTPServer(("127.0.0.1", 0), Handler) as s:
        Thread(target=s.serve_forever, daemon=True).start()

        def title(t):
            if t.startswith(("PASS", "FAIL")):
                print(t)
                app.exit(0 if t == "PASS" else 1)

        page.titleChanged.connect(title)
        QTimer.singleShot(30000, lambda: app.exit(2))
        page.load(QUrl(f"http://127.0.0.1:{s.server_port}/"))
        rc = app.exec()
        s.shutdown()
    del page, profile
    return rc


if __name__ == "__main__":
    raise SystemExit(run())

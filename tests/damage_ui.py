"""Render the independent Thorns damage panel in Qt WebEngine offscreen."""
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import unquote

os.environ["QT_QPA_PLATFORM"] = "offscreen"
from PySide6.QtWidgets import QApplication
from PySide6.QtWebEngineCore import QWebEnginePage, QWebEngineProfile
from PySide6.QtCore import QTimer, QUrl

ROOT = Path(__file__).resolve().parents[1]
HTML = """<!doctype html><meta charset="utf-8">
<link rel="stylesheet" href="/web/damage.css"><main id="panel"></main>
<script src="/web/damage.js"></script>
<script>
(async()=>{
 const container=document.querySelector('main');
 const ctx={lineup:[{name:'空弦',elite:true,equipment:['维式重锤']},{name:'逻各斯'},{name:'折光',bench:true}],
   bonds:{精准:{count:3,permanent:18,temporary:2}},strategy:'band_amiya'};
 function assert(ok,msg){if(!ok)throw Error(msg)}
 const find=q=>container.querySelector(q);
 function click(name){const b=find('[data-act="'+name+'"]');assert(b,'button '+name);b.click()}
 function input(path,val){
   const el=find('[data-key="'+path+'"]');assert(el,'input '+path);
   if(el.type==='checkbox')el.checked=val;else el.value=String(val);
   el.dispatchEvent(new Event('change',{bubbles:true}));
 }
 await Damage.mount(container,ctx);
 assert(find('.dm-name').textContent.includes('空弦'),'wrong initial operator');
 let old=find('.dm-stat strong').textContent;
 input('env.bonds.精准.permanent',100);
 assert(find('.dm-stat strong').textContent!==old,'stack change');
 for(const width of [380,550,980,1270]){
   container.style.width=width+'px';
   for(const tab of ['calc','time','compare','gear','rank','data']){
     click('tab/'+tab);
     assert(find('.dm-shell').scrollWidth<=width+1,'overflow '+width+' '+tab+' '+find('.dm-shell').scrollWidth);
     assert(find('.dm-shell table'),tab+' empty');
   }
 }
 click('tab/calc');click('copy');click('own/0');input('compare.0.env.res',50);
 assert(find('[data-key="compare.0.env.res"]').value==='50','independent environment');
 click('team');assert(find('.dm-grid').textContent.includes('逻各斯'),'import team');
 click('tab/gear');click('kit');input('kits.2.0','chess_item_1_01_e_b');input('axis','精准');
 assert(find('[data-fold="sweep"] table').textContent.includes('精准永久层数'),'sweep');
 assert(find('.dm-grid').textContent.includes('方案 C'),'third loadout');
 click('tab/rank');input('scope','special');
 assert(find('tbody').rows.length>5,'rank');
 click('tab/time');input('env.seconds',30);assert(find('svg').textContent.includes('30s'),'timeline');
 click('tab/calc');input('env.fromTeam',true);input('env.fromTeam',false);
 const thorns=[...find('[data-key="u.id"]').options].find(o=>o.text.startsWith('棘刺 · '));
 input('u.id',thorns.value);input('u.skill',2);input('env.casts',2);
 assert(find('.dm-shell').textContent.includes('常驻'),'special controls');
 input('env.enemy','enemy_2124_dyjsfg:0');input('env.mode','mode_single_20');
 assert(find('[data-key="env.hp"]').value==='1657500','boss hp');
 await Damage.mount(container,ctx);
 assert(find('[data-key="env.hp"]').value==='1657500','restore');
 document.title='SUCCESS';
})().catch(e=>{ console.error(e.stack);document.title='FAILED '+e.message; });
</script>"""


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        path = unquote(self.path)
        if path == "/":
            body = HTML.encode()
            mime = "text/html"
        elif path in ("/web/damage.js", "/web/damage.css", "/data/damage.json") or (
                path.startswith("/assets/operators/") and ".." not in path and path.endswith(".webp")):
            filename = ROOT / path[1:]
            if not filename.is_file():
                self.send_error(404)
                return
            body = filename.read_bytes()
            mime = {".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".webp": "image/webp"}[filename.suffix]
        else:
            self.send_error(404)
            return
        self.send_response(200)
        self.send_header("Content-Type", mime+"; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


class Page(QWebEnginePage):
    def javaScriptConsoleMessage(self, level, message, line, source):
        print(message, source, line)


def main():
    with ThreadingHTTPServer(("127.0.0.1", 0), Handler) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        app = QApplication([])
        profile = QWebEngineProfile(app)
        page = Page(profile)

        def done(title):
            if title.startswith(("SUCCESS", "FAILED")):
                print(title)
                app.exit(int(title != "SUCCESS"))

        page.titleChanged.connect(done)
        QTimer.singleShot(45000, lambda: app.exit(2))
        page.load(QUrl("http://127.0.0.1:%d/" % server.server_port))
        result = app.exec()
        server.shutdown()
        del page, profile
        return result


if __name__ == "__main__":
    raise SystemExit(main())

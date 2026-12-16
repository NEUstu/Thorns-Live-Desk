// Compile with Vision, FieldReader, MapReader, LayerReader and run from the
// project root. Copy vision/ next to the executable if building in cache/.
using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.Diagnostics;
using System.Linq;
using System.Web.Script.Serialization;

class LiveVisionTest {
    class Card { public string name {get;set;} public int slot {get;set;} public int x {get;set;} public int w {get;set;} }
    class Reading {
        public string scene {get;set;}
        public int? round {get;set;}
        public int? money {get;set;}
        public int? level {get;set;}
        public object[] units {get;set;}
        public Card[] shop {get;set;}
        public string strategy {get;set;}
        public string strategySource {get;set;}
        public string[] strategyCandidates {get;set;}
        public string[] enemyNames {get;set;}
    }
    static readonly JavaScriptSerializer json=new JavaScriptSerializer();
    static int checks;
    static void Assert(bool condition,string description) {
        if(!condition){
            Console.Error.WriteLine("Failed: "+description);
            throw new Exception(description);
        }
        checks++;
    }
    static Reading Read(Bitmap frame) {
        return json.Deserialize<Reading>(json.Serialize(Vision.Run(frame)));
    }
    static Reading TextScreen(params string[] rows){
        using(var frame=new Bitmap(1920,1080)){
            using(var g=Graphics.FromImage(frame))
            using(var font=new Font("Microsoft YaHei",32,GraphicsUnit.Pixel)){
                g.Clear(Color.FromArgb(25,28,32));
                for(int i=0;i<rows.Length;i++)g.DrawString(rows[i],font,Brushes.White,415,140+i*96);
            }
            return Read(frame);
        }
    }
    static void UnrelatedPages(){
        foreach(var label in new[]{"剩余可放置","战斗中","本回合结束时"}){
            var r=TextScreen(label,"棘刺","蓝毒","LV.4","第7名");
            Assert(r.scene=="unknown"&&r.units.Length==0&&r.round==null&&r.money==null&&r.level==null,
                "ordinary battle or description: "+label);
        }
        var summary=TextScreen("规程","最佳卫戍奖杯","每日10:00完成昨日数据更新","卫戍成就","特殊称号",
            "回合7","LV.3","棘刺","当前策略：强制休整");
        Assert(summary.scene=="unknown"&&summary.units.Length==0&&summary.round==null&&summary.level==null&&
            summary.strategy==""&&summary.strategyCandidates.Length==0,"season summary is not a live match");
        var live=TextScreen("回合7","战斗中","资金23","LV.15");
        Assert(live.scene=="board"&&live.round==7&&live.level==null,"live round and operator level");
    }
    static void Panel(Bitmap original) {
        using(var frame=(Bitmap)original.Clone()) {
            using(var g=Graphics.FromImage(frame))
            using(var font=new Font("Microsoft YaHei",32,GraphicsUnit.Pixel)){
                g.FillRectangle(Brushes.Black,290,120,1240,550);
                g.DrawString("本轮敌人",font,Brushes.White,415,140);
                g.DrawString("重装防御者",font,Brushes.White,415,244);
                g.DrawString("高能源石虫",font,Brushes.White,415,348);
            }
            var panel=json.Deserialize<Reading>(json.Serialize(Vision.Run(frame,true)));
            Assert(panel.scene=="shop"&&panel.shop.Length==5&&panel.money==6&&panel.round==7,"panel leaves HUD visible");
            Assert(panel.enemyNames.Contains("重装防御者")&&panel.enemyNames.Contains("高能源石虫"),"overlay on shop");
            Assert(panel.strategy=="band_prepfin","strategy beside panel");
            Assert(Read(original).enemyNames.Length==0,"panel dismissed");
        }
    }
    static void Borders(Bitmap original) {
        foreach(var size in new[]{new Size(1680,720),new Size(1280,800)}) {
            var viewport=new Rectangle((size.Width-1280)/2,(size.Height-720)/2,1280,720);
            var full=new Rectangle(Point.Empty,size);
            using(var frame=new Bitmap(size.Width,size.Height)) {
                Assert(Vision.Viewport(frame)==full,"blank frame");
                using(var g=Graphics.FromImage(frame)) g.DrawImage(original,viewport);
                Assert(Vision.Viewport(frame)==viewport,"centred black bars");
                using(var g=Graphics.FromImage(frame)){
                    g.Clear(Color.LightSteelBlue);
                    g.DrawImage(original,viewport);
                }
                Assert(Vision.Viewport(frame)==full,"native viewport");
            }
        }
    }
    static void WideHud(Bitmap original,bool open) {
        const int width=2558,height=1324;
        var expected=Read(original);
        int content=(int)Math.Round(height*16.0/9);
        using(var wide=new Bitmap(width,height)) {
            using(var g=Graphics.FromImage(wide)){
                g.Clear(Color.DarkSlateGray);
                g.DrawImage(original,new Rectangle(width-content,0,content,height));
                g.SetClip(new Rectangle(0,0,width,205));
                g.DrawImage(original,new Rectangle((width-content)/2,0,content,height));
            }
            var r=Read(wide);
            Assert(r.scene==expected.scene&&r.round==7&&r.money==expected.money,"native wide round and funds");
            Assert(r.strategy==expected.strategy,"native wide strategy icon");
            if(open){
                Assert(r.shop.Select(c=>c.name).SequenceEqual(expected.shop.Select(c=>c.name)),
                    "native wide cards: "+String.Join(" ",r.shop.Select(c=>c.name))+" vs "+String.Join(" ",expected.shop.Select(c=>c.name)));
                Assert(r.shop.Zip(expected.shop,(a,b)=>Math.Abs(a.x-(width-content+b.x*content/1920.0))<2&&
                    Math.Abs(a.w-b.w*content/1920.0)<2).All(ok=>ok),"native wide card bounds");
            }
        }
    }
    static void Replay(Bitmap frame,bool open) {
        int samples=7;
        var times=new long[samples];
        for(int pass=-1;pass<samples;pass++) {
            var timer=Stopwatch.StartNew();
            var r=Read(frame);
            string map=MapReader.Identify(frame);
            string[] visible;
            var layers=LayerReader.Identify(frame,out visible);
            var units=FieldReader.Identify(frame,open);
            timer.Stop();
            if(pass>=0)times[pass]=timer.ElapsedMilliseconds;
            else Console.WriteLine("{0} first analysis {1} ms",r.scene,timer.ElapsedMilliseconds);
            Assert(r.scene==(open?"shop":"board")&&r.round==7&&r.money==(open?6:0),"live HUD");
            Assert(r.strategy==(open?"band_prepfin":"band_mech")&&r.strategySource=="icon"&&r.strategyCandidates.Length==0,"live strategy");
            Assert(visible.Length==7&&visible.Contains("绝技")&&!layers.ContainsKey("绝技"),"non-numeric crest");
            Assert(open ? map=="m06" && layers["坚守"]==10 : map=="m05" && layers["灵巧"]==17,"map and layers");
            Assert(open ? units.Count(u=>u.name=="蓝毒")==2 : units.Count(u=>u.name=="云迹")==2,"duplicate sprites");
        }
        Array.Sort(times);
        Console.WriteLine("{0} repeated-frame analysis, {1} samples, median {2} ms, range {3}-{4} ms",
            open?"shop":"board",samples,times[samples/2],times.First(),times.Last());
    }
    static Bitmap Fixture(string name) {
        using(var source=new Bitmap("tests/Vision-"+name+".png")){
            var copy=new Bitmap(source.Width,source.Height,PixelFormat.Format32bppRgb);
            using(var g=Graphics.FromImage(copy))g.DrawImageUnscaled(source,0,0);
            return copy;
        }
    }
    public static int Main() {
        UnrelatedPages();
        using(var shop=Fixture("field-411-m06-duplicates"))
        using(var board=Fixture("prep-ready-1920x1080")) {
            Borders(shop);
            WideHud(shop,true);
            WideHud(board,false);
            Replay(shop,true);
            Panel(shop);
            var price=new Rectangle(1774,775,50,34);
            using(var g=Graphics.FromImage(shop))
                g.DrawImage(board,price,new Rectangle(1788,806,45,31),GraphicsUnit.Pixel);
            var spent=Read(shop);
            Assert(spent.money==0&&spent.shop.Length==5,"same cards, changed money");
            using(var g=Graphics.FromImage(shop))g.FillRectangle(Brushes.Black,1401,765,240,315);
            var sold=Read(shop);
            Assert(sold.shop.Length==4&&sold.shop.All(c=>c.name!="摆渡人"&&c.slot!=4),"sold slot vanished");
            using(var g=Graphics.FromImage(shop))g.Clear(Color.Black);
            Assert(FieldReader.Identify(shop,true).Count==0,"no stale sprites");
            var blank=Read(shop);
            Assert(blank.scene=="unknown"&&blank.strategy=="","no stale shop or strategy");
            Replay(board,false);
        }
        Console.WriteLine("Passed {0} live vision checks",checks);
        return 0;
    }
}

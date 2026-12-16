// Compile with Vision, FieldReader, MapReader, LayerReader and run from the
// project root. Copy vision/ next to the executable if building in cache/.
using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.Diagnostics;
using System.Linq;
using System.Web.Script.Serialization;

class LiveVisionTest {
    class Card { public string name {get;set;} public int slot {get;set;} }
    class Reading {
        public string scene {get;set;}
        public int? round {get;set;}
        public int? money {get;set;}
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
        using(var shop=Fixture("field-411-m06-duplicates"))
        using(var board=Fixture("prep-ready-1920x1080")) {
            Borders(shop);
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

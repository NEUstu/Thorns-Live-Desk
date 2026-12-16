using System;
using System.IO;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Imaging;
using System.Linq;
using System.Diagnostics;
using System.Web.Script.Serialization;
class VisionTest {
    static Dictionary<string,string> icons=new Dictionary<string,string>{
        {"Vision-field-411-m06-duplicates.png","band_prepfin"},
        {"Vision-prep-ready-1920x1080.png","band_mech"},
        {"Vision-shop-terminal-ui100-2000x1125.png","band_damaztic"},
        {"Vision-shop-ui100-2000x1125.png","band_smith"},
        {"Vision-shop-ursus-ui100-2000x1125.png","band_breakaway"}
    };
    static Dictionary<string,string> cases=new Dictionary<string,string> {
        {"Vision-shop-frontier-tier4-gray-glow.png","0,4,-,0,伊比利亚骨刺刀 卡涅利安 极光 艾雅法拉 瑕光 云迹,12"},
        {"Vision-shop-terminal-tier2-duplicates.png","2,2,-,0,源石溶剂 地灵 陨星 褐果 地灵,8"},
        {"Vision-shop-terminal-ui100-2000x1125.png","4,1,1,0,随身身份牌 深靛 陨星 慕斯,5"},
        {"Vision-shop-tier6-frozen.png","0,6,-,2,奥斯塔 拉普兰德 斥罪 鸿雪,-"},
        {"Vision-shop-ui100-2000x1125.png","4,1,1,0,盟约之币 深靛 深靛 深靛,5"},
        {"Vision-shop-ursus-ui100-2000x1125.png","4,1,1,0,虹彩活血饮料 灰喉 陨星 慕斯,5"},
        {"Vision-field-411-m06-duplicates.png","6,3,7,0,歌利亚头盔 夏栎 空弦 凯瑟琳 摆渡人,9"}
    };
    class Named {public string name{get;set;} public bool incomplete{get;set;} public int slot{get;set;} public int x{get;set;} public int w{get;set;}}
    class Reading {
        public int width{get;set;}
        public int? round{get;set;}
        public int? level{get;set;}
        public int? upgrade{get;set;}
        public int? money{get;set;}
        public string scene{get;set;}
        public bool starting{get;set;}
        public string[] visiblePacts{get;set;}
        public string boss{get;set;}
        public string strategy{get;set;}
        public string strategySource{get;set;}
        public string[] strategyCandidates{get;set;}
        public string[] enemyNames{get;set;}
        public string[] banned{get;set;}
        public string[] enemies{get;set;}
        public Named[] shop{get;set;}
        public Named[] covenants{get;set;}
    }
    static void Require(bool condition,string note) {
        if(!condition)throw new Exception("Mismatch: "+note);
    }
    static void Check(string path, bool synthetic, Bitmap frame=null) {
        var clock=Stopwatch.StartNew();
        var serializer=new JavaScriptSerializer();
        var output=serializer.Serialize(frame==null?Vision.Run(path):Vision.Run(frame));
        var r=serializer.Deserialize<Reading>(output);
        var name=Path.GetFileName(path);
        Console.WriteLine("{0} @{1} {2}ms {3}, {4} cards, r={5} m={6} l={7} up={8}",name,r.width,clock.ElapsedMilliseconds,r.scene,r.shop.Length,r.round,r.money,r.level,r.upgrade);
        string expected;
        if(icons.TryGetValue(name,out expected))
            Require(r.strategy==expected&&r.strategySource=="icon"&&r.strategyCandidates.Length==0,output);
        else if(cases.ContainsKey(name)||name.Contains("ban-")||name=="opening.png")
            Require(r.strategy==""&&r.strategySource=="",output);
        if(synthetic){
            Require(r.scene=="shop"&&r.round==7&&r.money==23&&r.level==3&&r.shop.Select(x=>x.name).SequenceEqual(new[]{"逻各斯","地灵","源石溶剂"}),output);
        }else if(cases.ContainsKey(name)){
            string[] e=cases[name].Split(',');
            Require(r.scene=="shop"&&r.money==int.Parse(e[0])&&r.level==int.Parse(e[1])&&(e[2]=="-"?r.round==null:r.round==int.Parse(e[2])),output);
            Require(String.Join(" ",r.shop.Select(x=>x.name))==e[4],output);
            Require(e[5]=="-"?r.upgrade==null:r.upgrade==int.Parse(e[5]),output);
            int slot=int.Parse(e[3]);
            foreach(var x in r.shop) Require(x.slot==slot++&&x.x>=0&&x.w>0&&x.x+x.w<=r.width,output);
        }else if(name=="opening.png"||name=="Vision-info-420-85.png"){
            Require(r.covenants.Length==26&&r.covenants.Count(c=>c.incomplete)==10&&r.boss=="假想敌：鳍"&&r.enemies.Length==3,output);
            Require(r.visiblePacts.Length==0,output);
            if(name=="opening.png")Require(r.starting,output);
        }else if(name=="Vision-user-ban-4-1920x1080.png"){
            var roster="真言 佩佩 鸿雪 森蚺 异客 至简 泡泡 莎草 艾丝黛尔 锏 圣聆初雪 凛御银灰 灵知 极光 耶拉 初雪 雪猎 角峰".Split(' ');
            Require(r.banned.OrderBy(n=>n).SequenceEqual(roster.OrderBy(n=>n)),output);
        }else if(name=="Vision-user-ban-1-1920x1080.png"){
            Require(r.covenants.Length==18&&r.covenants.Count(c=>c.incomplete)==2&&r.boss=="假想敌：铳",output);
        }else if(name=="Vision-prep-ready-1920x1080.png"){
            Require(r.scene=="board"&&r.money==0&&r.round==7,output);
        }
    }
    static Reading TextFrame(params string[] labels){
        using(var frame=new Bitmap(1920,1080)){
            using(var g=Graphics.FromImage(frame))
            using(var font=new Font("Microsoft YaHei",32,GraphicsUnit.Pixel)){
                g.Clear(Color.FromArgb(25,28,32));
                for(int i=0;i<labels.Length;i++)g.DrawString(labels[i],font,Brushes.White,415,140+104*i);
            }
            var json=new JavaScriptSerializer();
            string s=json.Serialize(Vision.Run(frame));
            Console.WriteLine("OCR: "+String.Join(" / ",labels));
            return json.Deserialize<Reading>(s);
        }
    }
    static void Intelligence(){
        var choice=TextFrame("选择策略","强制休整");
        Require(choice.strategy==""&&choice.strategyCandidates.SequenceEqual(new[]{"band_prepfin"}),"single choice");
        var options=TextFrame("策略选择","强制休整","坚不可摧");
        Require(options.strategy==""&&options.strategyCandidates.Length==2,"multiple choices");
        var picked=TextFrame("本局策略：众志合一");
        Require(picked.strategy=="band_amiya"&&picked.strategySource=="text"&&picked.strategyCandidates.Length==0,"selected strategy");
        var panel=TextFrame("敌人列表","重装防御者","高能源石虫");
        Require(panel.enemyNames.Contains("重装防御者")&&panel.enemyNames.Contains("高能源石虫")&&!panel.enemyNames.Contains("源石虫"),"enemy list");
        var roster=TextFrame("可选角色","重装防御者","暴躁铁皮");
        Require(roster.enemyNames.Length==0&&roster.strategy=="","unrelated text");
        var detail=TextFrame("对局详情","当前策略","强制休整","敌方领袖","矩兽","特训敌人·元素");
        Require(!detail.starting&&detail.strategy=="band_prepfin"&&detail.boss=="矩兽"&&detail.enemies.Contains("特训敌人·元素"),"mid-game details");
        var active=TextFrame("已激活盟约","精准","维多利亚","未激活盟约","伊比利亚");
        Require(active.visiblePacts.Length==2&&active.visiblePacts.Contains("精准")&&active.visiblePacts.Contains("维多利亚"),"active covenants");
        var list=TextFrame("本轮敌人","高能源石虫","重装防御者","矩兽");
        Require(list.enemyNames.Length==3&&list.boss=="矩兽","enemy panel boss");
        var multi=TextFrame("本轮敌人","矩兽","盐风主教昆图斯");
        Require(multi.enemyNames.Length==2&&multi.boss=="","no unique leader");
    }
    static void Synthetic(){
        string path=Path.Combine(Path.GetTempPath(),Guid.NewGuid().ToString("N")+".png");
        try {
            using(var pic=new Bitmap(1920,1080))
            using(var g=Graphics.FromImage(pic))
            using(var font=new Font("Microsoft YaHei",32,GraphicsUnit.Pixel)){
                g.Clear(Color.FromArgb(25,28,32));
                g.DrawString("商店",font,Brushes.White,90,140);
                g.DrawString("回合7",font,Brushes.White,340,140);
                g.DrawString("资金23",font,Brushes.White,690,140);
                g.DrawString("商店等级3",font,Brushes.White,1180,140);
                for(int i=0;i<3;i++)g.DrawString(new[]{"干员：逻各斯","干员：地灵","装备：源石溶剂"}[i],font,Brushes.White,320+480*i,940);
                pic.Save(path,ImageFormat.Png);
            }
            Check(path,true);
        } finally {File.Delete(path);}
    }
    public static int Main(string[] args){
        if(args.Length==0)return 1;
        if(Directory.GetParent(AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\')).Name=="Thorns"){
            var setup=new AppDomainSetup{ApplicationBase=Path.GetFullPath("Thorns"),PrivateBinPath="tests"};
            return AppDomain.CreateDomain("Runner",null,setup).ExecuteAssembly(typeof(VisionTest).Assembly.Location,args);
        }
        try {
            bool scaled=args.Contains("--scaled");
            foreach(var path in args) {
                if(path=="--scaled")continue;
                if(path=="--synthetic"){Synthetic();Intelligence();continue;}
                Check(path,false);
                if(scaled && (cases.ContainsKey(Path.GetFileName(path))||icons.ContainsKey(Path.GetFileName(path)))) {
                    using(var original=new Bitmap(path))
                    foreach(int h in new[]{720,900,1440})
                        using(var frame=new Bitmap(original,h*16/9,h)) Check(path,false,frame);
                }
            }
            return 0;
        } catch(Exception e){Console.WriteLine(e);return 1;}
    }
}

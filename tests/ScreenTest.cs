// Compile with src/Screen.cs, src/WindowCapture.cs and reference
// System.Drawing and System.Windows.Forms. No desktop frames are captured.
using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;

static class ScreenTest {
    static int checks;
    static void Expect(bool passed,string label){
        if(!passed)throw new Exception("Failed: "+label);
        checks++;
    }
    static GameState Check(Rectangle r,bool front=true,bool assistant=false,bool blocked=false){
        var monitor=new Rectangle(-1920,0,3840,1080);
        var s=new GameState{Handle=new IntPtr(1),Front=front,Bounds=r};
        return Game.CheckClient(s,assistant,monitor.Contains,(h,client)=>blocked);
    }
    static void Main(string[] args){
        const string unity="UnityWndClass";
        Expect(Game.Player(unity,"明日方舟",""),"game");
        Expect(Game.Player(unity,"明日方舟 - PC",""),"title suffix");
        Expect(Game.Player(unity,"Arknights (CN)",""),"localized title");
        Expect(Game.Player(unity,"","Arknights"),"known game process");
        Expect(!Game.Player("SdkWindow","明日方舟","GameSdk"),"wrong SDK window");
        Expect(!Game.Player("Chrome_WidgetWin_1","明日方舟","chrome"),"wrong browser window");
        Expect(!Game.Player("Qt5158QWindowIcon","明日方舟","Arknights"),"game icon window");
        Expect(!Game.Player("Chrome_WidgetWin_0","明日方舟","Arknights"),"hidden game browser");
        Expect(!Game.Player(unity,"明日方舟工具",""),"wrong utility");
        var big=new Rectangle(0,0,1920,1080);
        var small=new Rectangle(30,45,1280,720);
        Expect(Game.Rank(true,false,big)>Game.Rank(true,false,small),"large visible client");
        Expect(Game.Rank(true,true,small)>Game.Rank(true,false,big),"focused client");
        Expect(Game.Rank(true,false,small)>Game.Rank(false,false,big),"visible over hidden");
        Expect(Game.Rank(true,false,Rectangle.Empty,true)>Game.Rank(false,false,big),"minimized over hidden");
        var missing=new GameState();
        Expect(!missing.Found&&!missing.Ready&&missing.Code=="missing","missing");
        var ready=Check(big);
        Expect(ready.Ready&&ready.Found&&ready.Front&&ready.SizeText=="1920×1080","ready");
        Expect(Check(small,false,true).Ready,"assistant focused, game clear");
        Expect(Check(small,false,false).Code=="background","unrelated foreground window");
        Expect(Check(small,true,false,true).Code=="covered","covered foreground game");
        Expect(Check(small,false,true,true).Code=="covered","covered game behind assistant");
        var obscured=new GameState{Handle=new IntPtr(1),Front=false,Bounds=small};
        Expect(Game.CheckClient(obscured,false,r=>false,(h,r)=>true,true).Ready,"HWND capture behind another app");
        Expect(Game.CheckClient(obscured,true,r=>true,(h,r)=>true,true).Ready,"HWND capture behind sidebar");
        Expect(!Game.CheckClient(obscured,false,r=>true,(h,r)=>true,false).Ready,"no unsafe fallback");
        Expect(WindowCapture.Crop(small.Size,small,small)==new Rectangle(0,0,1280,720),"borderless");
        var border=new Rectangle(28,0,1284,767);
        Expect(WindowCapture.Crop(border.Size,small,border)==new Rectangle(2,45,1280,720),"DPI-scaled title bar");
        Expect(WindowCapture.Crop(big.Size,small,border).IsEmpty,"stale frame after resize");
        Expect(Check(new Rectangle(-1920,0,1920,1080)).Ready,"secondary monitor");
        Expect(Check(new Rectangle(-1921,0,1920,1080)).Code=="offscreen","outside monitor");
        Expect(Check(new Rectangle(2,2,320,180)).Code=="size","too small");
        Expect(Check(new Rectangle(0,0,9000,9000)).Code=="size","too large");
        using(var frame=new Bitmap(1280,720)){
            Expect(Game.Blank(frame),"black");
            using(var g=Graphics.FromImage(frame)){
                g.Clear(Color.FromArgb(32,32,36));
                Expect(Game.Blank(frame),"solid");
                g.FillRectangle(Brushes.White,0,500,1280,220);
                Expect(!Game.Blank(frame),"content");
            }
        }
        var files=Directory.GetFiles("tests","Vision-*.png");
        Expect(files.Length>0,"fixtures present");
        foreach(string path in files)using(var frame=new Bitmap(path))Expect(!Game.Blank(frame),path);
        Console.WriteLine("Window / capture checks: {0} passed ({1} offline samples).",checks,files.Length);
        if(Array.IndexOf(args,"--timing")<0)return;
        // Optional metadata-only timing, without activating or capturing a window.
        var clock=Stopwatch.StartNew();
        var current=Game.Probe();long first=clock.ElapsedMilliseconds;
        clock.Restart();
        for(int i=0;i<100;i++)Game.Probe();
        Console.WriteLine("Probe: {0}, startup {1}ms, repeated {2:F3}ms/call",
            current.Code,first,clock.Elapsed.TotalMilliseconds/100);
    }
}

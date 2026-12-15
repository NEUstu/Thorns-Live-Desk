using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Runtime.InteropServices;
using System.Windows.Forms;
using System.Collections.Generic;
using System.Diagnostics;
using System.Text;
using System.Threading;

sealed class GameState {
    public IntPtr Handle;
    public Rectangle Bounds;
    public bool Front;
    public string Code="missing",Reason="未找到《明日方舟》PC 游戏窗口。";
    public bool Found {get{return Handle!=IntPtr.Zero;}}
    public bool Ready {get{return Code=="ready";}}
    public string SizeText {get{return Bounds.IsEmpty?"":Bounds.Width+"×"+Bounds.Height;}}
    internal GameState State(string code,string reason){Code=code;Reason=reason;return this;}
}

static class Game {
    [StructLayout(LayoutKind.Sequential)] struct Rect {public int Left,Top,Right,Bottom;}
    [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern IntPtr FindWindowEx(IntPtr parent,IntPtr after,string cls,string title);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr h,StringBuilder text,int capacity);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr h,StringBuilder text,int capacity);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h,out uint pid);
    [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr h,uint direction);
    [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h,out Rect r);
    [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h,int attribute,out Rect r,int size);
    [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h,int attribute,out int flags,int size);
    [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern bool ClientToScreen(IntPtr h,ref Point pt);
    [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr h,out Rect rc);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
    [DllImport("user32.dll",EntryPoint="SetWindowDisplayAffinity")] static extern bool ApplyAffinity(IntPtr h,uint mode);
    [DllImport("user32.dll")] static extern bool GetWindowDisplayAffinity(IntPtr h,out uint mode);
    [DllImport("user32.dll")] static extern bool GetLayeredWindowAttributes(IntPtr h,out uint key,out byte alpha,out uint flags);
    [DllImport("kernel32.dll")] static extern uint GetCurrentProcessId();
    const uint ExcludeFromCapture=0x11;
    static readonly uint self=GetCurrentProcessId();
    static readonly HashSet<IntPtr> excluded=new HashSet<IntPtr>();
    static readonly object gate=new object();
    static readonly Stopwatch timer=Stopwatch.StartNew();
    static IntPtr selected,lastFront;
    static uint owner;
    static long expires;
    static long retryWindowAt;
    static volatile string captureMethod="";
    public static string CaptureMethod {get{return captureMethod;}}
    public static void StopCapture(){
        captureMethod="";
        Interlocked.Exchange(ref retryWindowAt,0);
        WindowCapture.Stop();
    }

    public static bool SetWindowDisplayAffinity(IntPtr h,uint mode){
        bool ok=ApplyAffinity(h,mode);
        lock(excluded){
            if(ok&&mode==ExcludeFromCapture)excluded.Add(h);
            else excluded.Remove(h);
        }
        return ok;
    }
    static bool Excluded(IntPtr h){
        uint affinity;
        if(GetWindowDisplayAffinity(h,out affinity)&&affinity==ExcludeFromCapture)return true;
        // Some launchers leave a transparent overlay covering the desktop.
        // A click-through window can still paint content, so check actual opacity.
        uint key,flags;byte alpha;
        if(GetLayeredWindowAttributes(h,out key,out alpha,out flags)&&(flags&2)!=0&&alpha==0)return true;
        if(Pid(h)!=self)return false;
        // The getter can fail on non-layered forms even when the setter succeeded.
        lock(excluded)return excluded.Contains(h);
    }
    static uint Pid(IntPtr h){uint id;return h!=IntPtr.Zero&&GetWindowThreadProcessId(h,out id)!=0?id:0;}
    static bool Cloaked(IntPtr h){int flags;return DwmGetWindowAttribute(h,14,out flags,4)==0&&flags!=0;}
    static Rectangle Client(IntPtr h){
        Rect r;Point p=Point.Empty;
        if(h==IntPtr.Zero||!GetClientRect(h,out r)||!ClientToScreen(h,ref p)||r.Right<=r.Left||r.Bottom<=r.Top)
            return Rectangle.Empty;
        return new Rectangle(p.X,p.Y,r.Right-r.Left,r.Bottom-r.Top);
    }
    static bool GameTitle(string title,string name){
        return title.StartsWith(name,StringComparison.OrdinalIgnoreCase)&&
            (title.Length==name.Length||" （([【-—_·:：vV".IndexOf(title[name.Length])>=0);
    }
    internal static bool Player(string cls,string title,string exe){
        bool unity=cls=="UnityWndClass";
        bool named=GameTitle(title.Trim(),"明日方舟")||GameTitle(title.Trim(),"Arknights");
        bool known=String.Equals(exe,"Arknights",StringComparison.OrdinalIgnoreCase)||exe=="明日方舟";
        // The real PC client has hidden Chromium and Qt taskbar/icon windows
        // in the same process. They can have the exact same title as the game.
        return unity&&(named||known);
    }
    static bool Player(IntPtr h){
        uint id=Pid(h);
        if(id==0||id==self)return false;
        var text=new StringBuilder(256);
        GetClassName(h,text,text.Capacity);string cls=text.ToString();
        text.Clear();GetWindowText(h,text,text.Capacity);string title=text.ToString();
        if(Player(cls,title,""))return true;
        try{using(var p=Process.GetProcessById((int)id))return Player(cls,title,p.ProcessName);}
        catch(ArgumentException){return false;}
        catch(InvalidOperationException){return false;}
        catch(System.ComponentModel.Win32Exception){return false;}
    }
    // Prefer an active player or the biggest visible client over a hidden SDK
    // window carrying the same title. Never inspect arbitrary desktop captions.
    internal static long Rank(bool visible,bool front,Rectangle r,bool minimized=false){
        long pixels=(long)r.Width*r.Height;
        if(!visible)return pixels;
        if(minimized)return pixels+(1L<<46);
        return pixels+(1L<<47)+(front&&r.Width>=640&&r.Height>=360?1L<<48:0);
    }
    static IntPtr Target(IntPtr front){
        lock(gate){
            long now=timer.ElapsedMilliseconds;
            if(now<expires&&lastFront==front&&(selected==IntPtr.Zero||Pid(selected)==owner))return selected;
            IntPtr best=IntPtr.Zero,h=IntPtr.Zero;long high=-1;
            for(int n=0;n<64;n++){
                h=FindWindowEx(IntPtr.Zero,h,"UnityWndClass",null);
                if(h==IntPtr.Zero)break;
                if(!Player(h))continue;
                long rank=Rank(IsWindowVisible(h)&&!Cloaked(h),h==front,Client(h),IsIconic(h));
                if(rank>high){high=rank;best=h;}
            }
            owner=Pid(best);expires=now+350;lastFront=front;
            return selected=owner==0?IntPtr.Zero:best;
        }
    }
    public static IntPtr Window {get{return Target(GetForegroundWindow());}}
    public static Rectangle Area(bool front) {
        var foreground=GetForegroundWindow();var h=Target(foreground);
        return h==IntPtr.Zero||IsIconic(h)||!IsWindowVisible(h)||(front&&h!=foreground)||Cloaked(h)
            ?Rectangle.Empty:Client(h);
    }
    static bool OnScreen(Rectangle r){
        long area=0;
        foreach(var screen in Screen.AllScreens){
            var overlap=Rectangle.Intersect(r,screen.Bounds);
            area+=(long)overlap.Width*overlap.Height;
        }
        return area>=(long)r.Width*r.Height;
    }
    // Check Z-order before and after the copy. A pinned sidebar or HUD is
    // harmless only when Windows actually excludes that window from capture.
    static bool Covered(IntPtr h,Rectangle client){
        const uint Previous=3;
        int remaining=512;
        for(IntPtr item=GetWindow(h,Previous);item!=IntPtr.Zero;item=GetWindow(item,Previous)){
            if(--remaining==0)return true;
            if(!IsWindowVisible(item)||IsIconic(item)||Cloaked(item))continue;
            Rect rc;
            if(DwmGetWindowAttribute(item,9,out rc,16)!=0&&!GetWindowRect(item,out rc))continue;
            if(rc.Left>=rc.Right||rc.Top>=rc.Bottom||
                !client.IntersectsWith(Rectangle.FromLTRB(rc.Left,rc.Top,rc.Right,rc.Bottom)))continue;
            if(Excluded(item))continue;
            return true;
        }
        return false;
    }
    public static GameState Probe(){return Probe(false);}
    static GameState Probe(bool screenOnly){
        var foreground=GetForegroundWindow();
        var h=Target(foreground);
        var s=new GameState{Handle=h,Front=h!=IntPtr.Zero&&foreground==h};
        if(!s.Found)return s;
        if(IsIconic(h))return s.State("minimized","游戏已最小化，没有新画面。恢复窗口后自动继续。");
        if(!IsWindowVisible(h)||Cloaked(h))return s.State("hidden","游戏窗口不可见，请切回游戏所在桌面。");
        s.Bounds=Client(h);
        bool window=!screenOnly&&timer.ElapsedMilliseconds>=Interlocked.Read(ref retryWindowAt);
        return CheckClient(s,Pid(foreground)==self,OnScreen,Covered,window);
    }
    internal static GameState CheckClient(GameState s,bool assistantFocused,
        Func<Rectangle,bool> onScreen,Func<IntPtr,Rectangle,bool> covered,bool window=false){
        Rectangle r=s.Bounds;
        if(r.Width<640||r.Height<360||(long)r.Width*r.Height>36000000)
            return s.State("size","请调整游戏窗口大小，建议 1920×1080。");
        // HWND capture does not read from the desktop. Visibility and focus
        // checks below are mandatory for the screen-copy fallback only.
        if(window)return s.State("ready","");
        if(!s.Front&&!assistantFocused)return s.State("background","窗口采集暂不可用，请将游戏切到前台。");
        if(!onScreen(r))return s.State("offscreen","请将整个游戏画面移入屏幕。");
        if(covered(s.Handle,r))return s.State("covered","游戏画面被遮挡，请移开上方窗口。");
        return s.State("ready","");
    }
    internal static bool Blank(Bitmap bmp){
        Color start=bmp.GetPixel(bmp.Width/2,bmp.Height/2);
        for(int y=1;y<24;y+=2)for(int x=1;x<40;x+=2){
            Color c=bmp.GetPixel(x*bmp.Width/40,y*bmp.Height/24);
            if(Math.Abs(start.R-c.R)>12||Math.Abs(start.G-c.G)>12||Math.Abs(start.B-c.B)>12)return false;
        }
        return true;
    }
    public static Bitmap Capture(Rectangle r){
        var before=Probe();
        if(!before.Ready)throw new InvalidOperationException(before.Reason);
        if(before.Bounds!=r)throw new InvalidOperationException("游戏窗口已移动，等待下帧。");
        Bitmap bmp=null;
        bool window=false;
        try{
            if(timer.ElapsedMilliseconds>=Interlocked.Read(ref retryWindowAt)){
                try{
                    bmp=WindowCapture.Take(before.Handle,r);
                    if(Blank(bmp))throw new InvalidOperationException("游戏窗口暂未渲染。");
                    window=true;
                }catch(OperationCanceledException){throw;}
                catch(Exception ex){
                    if(bmp!=null){bmp.Dispose();bmp=null;}
                    WindowCapture.Stop();
                    Debug.WriteLine(ex.GetBaseException().Message);
                    Interlocked.Exchange(ref retryWindowAt,timer.ElapsedMilliseconds+3000);
                }
            }
            if(!window){
                var screen=Probe(true);
                if(!screen.Ready)throw new InvalidOperationException(screen.Reason);
                if(screen.Handle!=before.Handle||screen.Bounds!=r)
                    throw new InvalidOperationException("窗口已变化，等待下一帧。");
                bmp=new Bitmap(r.Width,r.Height,System.Drawing.Imaging.PixelFormat.Format32bppRgb);
                using(var gfx=Graphics.FromImage(bmp))gfx.CopyFromScreen(r.Location,Point.Empty,r.Size);
                if(Blank(bmp))throw new InvalidOperationException("截到黑屏或纯色画面，若持续出现请使用窗口化或无边框模式。");
            }
            var after=Probe(!window);
            if(!after.Ready)throw new InvalidOperationException(after.Reason);
            if(after.Handle!=before.Handle||after.Bounds!=r)
                throw new InvalidOperationException("游戏窗口已变化，本次画面已丢弃。");
            captureMethod=window?"window":"screen";
            return bmp;
        }catch{captureMethod="";if(bmp!=null)bmp.Dispose();throw;}
    }
    public static void Capture(string path,Rectangle r){
        using(var bmp=Capture(r))bmp.Save(path,System.Drawing.Imaging.ImageFormat.Png);
    }
}
class Mark {
    public double x {get;set;}
    public double y {get;set;}
    public double w {get;set;}
    public double h {get;set;}
    public string text {get;set;}
    public bool key {get;set;}
}
class Point01 {public double x {get;set;} public double y {get;set;}}
class PaintData {
    public Mark[] boxes {get;set;}
    public Point01[][] paths {get;set;}
    public bool board {get;set;}
}
sealed class HUD:Form {
    PaintData data;
    DateTime expires;
    public HUD(){
        FormBorderStyle=FormBorderStyle.None;
        ShowInTaskbar=false;ShowIcon=false;TopMost=true;
        BackColor=Color.Magenta;TransparencyKey=BackColor;
        StartPosition=FormStartPosition.Manual;DoubleBuffered=true;
    }
    protected override bool ShowWithoutActivation {get{return true;}}
    protected override CreateParams CreateParams { get{var cp=base.CreateParams;cp.ExStyle|=0x080800a0;return cp;} }
    protected override void OnHandleCreated(EventArgs e){base.OnHandleCreated(e);Game.SetWindowDisplayAffinity(Handle,0x11);}
    public void UpdateData(PaintData next){
        data=next;
        expires=DateTime.UtcNow.AddSeconds(next.board?28:5);
        RefreshArea();Invalidate();
    }
    public void Clear(){data=null;Hide();}
    public void RefreshArea(){
        var r=Game.Area(true);
        if(data==null||DateTime.UtcNow>=expires||r.IsEmpty){if(Visible)Hide();return;}
        if(Bounds!=r)Bounds=r;
        if(!Visible)Show();
    }
    protected override void OnPaint(PaintEventArgs e){
        if(data==null)return;
        var g=e.Graphics;
        g.SmoothingMode=SmoothingMode.AntiAlias;
        float t=Math.Max(0.7f,ClientSize.Width/1800f);
        using(var b=new SolidBrush(Color.FromArgb(15,46,42)))
        using(var text=new Font("Microsoft YaHei UI",16*t,FontStyle.Bold,GraphicsUnit.Pixel))
        using(var line=new Pen(Color.FromArgb(255,202,82),3*t)){
            if(data.paths!=null)foreach(var path in data.paths){
                if(path==null||path.Length<2)continue;
                line.DashStyle=DashStyle.Dash;
                for(int i=1;i<path.Length;i++)
                    g.DrawLine(line,(float)path[i-1].x*Width,(float)path[i-1].y*Height,(float)path[i].x*Width,(float)path[i].y*Height);
            }
            line.DashStyle=DashStyle.Solid;
            if(data.boxes==null)return;
            foreach(var mark in data.boxes){
                float x=(float)mark.x*Width,y=(float)mark.y*Height,w=(float)mark.w*Width,h=(float)mark.h*Height;
                line.Color=mark.key?Color.FromArgb(255,196,69):Color.FromArgb(87,255,185);
                g.DrawRectangle(line,x,y,w,h);
                var size=g.MeasureString(mark.text,text);
                var rect=new RectangleF(x,Math.Max(0,y-size.Height-7),size.Width+12,size.Height+6);
                g.FillRectangle(b,rect);
                g.DrawString(mark.text,text,line.Brush,rect.X+6,rect.Y+3);
            }
        }
    }
}

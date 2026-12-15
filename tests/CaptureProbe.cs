// Build with src/Screen.cs and src/WindowCapture.cs. Pass a new local PNG path.
using System;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;

class CaptureProbe {
    [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr value);
    [DllImport("user32.dll")] static extern bool EnumWindows(Callback fn,IntPtr user);
    delegate bool Callback(IntPtr h,IntPtr user);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h,out uint id);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr h,StringBuilder text,int capacity);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
    [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr h,out System.Drawing.Rectangle r);
    [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h,int attribute,out int flags,int size);
    static void Windows(){
        foreach(var p in Process.GetProcessesByName("Arknights"))using(p){
            Console.WriteLine("Arknights main={0}",p.MainWindowHandle);
            EnumWindows((h,user)=>{
                uint id;GetWindowThreadProcessId(h,out id);
                if(id!=p.Id)return true;
                var cls=new StringBuilder(128);GetClassName(h,cls,cls.Capacity);
                int cloak;DwmGetWindowAttribute(h,14,out cloak,4);
                System.Drawing.Rectangle r;GetClientRect(h,out r);
                Console.WriteLine("hwnd={0} class={1} visible={2} minimized={3} cloak={4} client={5}x{6}",
                    h,cls,IsWindowVisible(h),IsIconic(h),cloak,r.Width,r.Height);
                return true;
            },IntPtr.Zero);
        }
    }
    [STAThread] static int Main(string[] args){
        try{
            try{SetProcessDpiAwarenessContext(new IntPtr(-4));}catch(EntryPointNotFoundException){}
            if(args.Length>1)throw new ArgumentException("Usage: CaptureProbe.exe [--windows | local.png]");
            bool inspect=args.Length==1&&args[0]=="--windows";
            if(inspect)Windows();
            var clock=Stopwatch.StartNew();
            var s=Game.Probe();
            Console.WriteLine("code={0} found={1} front={2} ready={3} client={4} detect={5}ms selected={6} {7}",
                s.Code,s.Found,s.Front,s.Ready,s.Bounds,clock.ElapsedMilliseconds,s.Handle,s.Reason);
            if(inspect)return 0;
            if(!s.Ready)return 2;
            if(args.Length==0)return 0;
            string dest=Path.GetFullPath(args[0]);
            if(!String.Equals(Path.GetExtension(dest),".png",StringComparison.OrdinalIgnoreCase)||
                new Uri(dest).IsUnc||File.Exists(dest))
                throw new ArgumentException("请使用新的本地 PNG 路径。");
            clock.Restart();
            using(var frame=Game.Capture(s.Bounds)){
                long ms=clock.ElapsedMilliseconds;
                using(var output=File.Open(dest,FileMode.CreateNew,FileAccess.Write))
                    frame.Save(output,System.Drawing.Imaging.ImageFormat.Png);
                Console.WriteLine("frame={0} capture={1}ms png={2}ms source={3}",s.SizeText,ms,clock.ElapsedMilliseconds-ms,Game.CaptureMethod);
            }
            return 0;
        }catch(Exception ex){Console.Error.WriteLine(ex.GetBaseException().Message);return 1;}
    }
}

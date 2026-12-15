using System;
using System.Windows.Forms;
using System.Runtime.InteropServices;
using System.Drawing;
using System.Threading.Tasks;
using System.Diagnostics;
// Compile with src/WindowCapture.cs. Only our own offscreen windows are used.
class WindowCaptureTest : Form {
    [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr value);
    protected override bool ShowWithoutActivation {get{return true;}}
    protected override CreateParams CreateParams {get{var p=base.CreateParams;p.ExStyle|=0x08080080;return p;}}

    [DllImport("gdi32.dll")] static extern IntPtr CreateCompatibleDC(IntPtr dc);
    [DllImport("gdi32.dll")] static extern IntPtr SelectObject(IntPtr dc,IntPtr bitmap);
    [DllImport("gdi32.dll")] static extern bool DeleteObject(IntPtr h);
    [DllImport("gdi32.dll")] static extern bool DeleteDC(IntPtr dc);
    [DllImport("user32.dll",SetLastError=true)] static extern bool UpdateLayeredWindow(IntPtr h,IntPtr dest,ref Point at,ref Size area,IntPtr source,ref Point origin,uint key,ref uint blend,uint flags);
    void DrawFrame(Color bg){
        using(var art=new Bitmap(Width,Height)){
            using(var g=Graphics.FromImage(art)){
                g.Clear(bg);g.FillRectangle(Brushes.Cyan,0,0,40,40);
            }
            IntPtr dc=CreateCompatibleDC(IntPtr.Zero),bmp=art.GetHbitmap(Color.Black),old=SelectObject(dc,bmp);
            var origin=Point.Empty;var at=Location;var area=Size;uint blend=0x01ff0000;
            try{
                if(!UpdateLayeredWindow(Handle,IntPtr.Zero,ref at,ref area,dc,ref origin,0,ref blend,2))
                    throw new System.ComponentModel.Win32Exception(Marshal.GetLastWin32Error());
            }finally{SelectObject(dc,old);DeleteObject(bmp);DeleteDC(dc);}
        }
    }
    static Exception failure;
    WindowCaptureTest(bool target){
        ShowInTaskbar=false;
        FormBorderStyle=FormBorderStyle.None;DoubleBuffered=true;
        ClientSize=new Size(1920,1080);
        StartPosition=FormStartPosition.Manual;
        Location=new Point(SystemInformation.VirtualScreen.Left-3600,SystemInformation.VirtualScreen.Top-3600);
        if(target)Shown+=Start;
    }
    async void Start(object sender,EventArgs args){
        try{
            var r=RectangleToScreen(ClientRectangle);
            if(SystemInformation.VirtualScreen.IntersectsWith(r))throw new Exception("Unexpected visible test.");
            var h=Handle;
            DrawFrame(Color.Fuchsia);
            // A same-sized bright green window covers the target throughout.
            using(var cover=new WindowCaptureTest(false)){
                cover.Show(this);cover.DrawFrame(Color.Lime);
                if(cover.Bounds!=Bounds)throw new Exception("Test window mismatch");
                await Task.Delay(120);
                for(int i=0;i<6;i++){
                    if(i==4)WindowCapture.Stop();
                    var expected=i%2==0?Color.Coral:Color.Orange;
                    // Emit more than one frame per recognition interval. The reader
                    // must get the last color, never a queued frame or the cover.
                    DrawFrame(Color.Navy);await Task.Delay(45);
                    DrawFrame(Color.Brown);await Task.Delay(45);
                    DrawFrame(expected);await Task.Delay(85);
                    var time=Stopwatch.StartNew();
                    using(var f=await Task.Run(()=>WindowCapture.Take(h,r))){
                        var actual=f.GetPixel(f.Width/2,f.Height/2);
                        if(actual.ToArgb()!=expected.ToArgb()||f.Size!=r.Size||f.GetPixel(2,2).ToArgb()!=Color.Cyan.ToArgb())
                            throw new Exception("Frame "+i+" expected "+expected+", got "+actual);
                        Console.WriteLine("Frame {0} ({1}x{2}) {3}ms",i,f.Width,f.Height,time.ElapsedMilliseconds);
                    }
                }
            }
        }catch(Exception ex){failure=ex;}
        finally{WindowCapture.Stop();Close();}
    }
    [STAThread] static int Main(){
        SetProcessDpiAwarenessContext(new IntPtr(-4));
        Application.EnableVisualStyles();
        using(var f=new WindowCaptureTest(true))Application.Run(f);
        if(failure!=null){Console.WriteLine(failure);return 1;}return 0;
    }
}

using System;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Imaging;
using System.Linq;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Threading;
using System.Threading.Tasks;

// A free-threaded, HWND-only Windows Graphics Capture session. Project WinRT
// types at runtime so a Windows SDK is not needed to build on .NET Framework.
sealed class WindowCapture:IDisposable {
    [ComImport,Guid("3628E81B-3CAC-4C60-B7F4-23CE0E0C3356"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface ItemInterop {
        [PreserveSig] int CreateForWindow(IntPtr window,ref Guid iid,out IntPtr result);
    }
    [DllImport("combase.dll",CharSet=CharSet.Unicode,ExactSpelling=true)] static extern int WindowsCreateString(string name,int length,out IntPtr text);
    [DllImport("combase.dll")] static extern int WindowsDeleteString(IntPtr text);
    [DllImport("combase.dll")] static extern int RoGetActivationFactory(IntPtr name,ref Guid iid,[MarshalAs(UnmanagedType.Interface)] out ItemInterop factory);
    [DllImport("d3d11.dll")] static extern int D3D11CreateDevice(IntPtr adapter,int driverType,IntPtr software,uint flags,IntPtr levels,uint count,int version,out IntPtr device,IntPtr level,IntPtr context);
    [DllImport("d3d11.dll")] static extern int CreateDirect3D11DeviceFromDXGIDevice(IntPtr dxgi,out IntPtr result);
    [StructLayout(LayoutKind.Sequential)] struct Rect {public int left,top,right,bottom;}
    [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr window,int attribute,out Rect rc,int size);
    [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr window,out Rect rc);
    static Type Win(string name){return Type.GetType("Windows.Graphics."+name+", Windows, ContentType=WindowsRuntime",true);}
    static Type Runtime(string name){return Type.GetType("System."+name+", System.Runtime.WindowsRuntime, Version=4.0.0.0, Culture=neutral, PublicKeyToken=b77a5c561934e089",true);}
    static object Get(object value,string prop){return value.GetType().GetProperty(prop).GetValue(value,null);}
    static Size SizeOf(object size){
        var t=size.GetType();return new Size((int)t.GetField("Width").GetValue(size),(int)t.GetField("Height").GetValue(size));
    }
    static object Item(IntPtr hwnd){
        const string name="Windows.Graphics.Capture.GraphicsCaptureItem";
        Guid iid=typeof(ItemInterop).GUID,itemId=new Guid("79c3f95b-31f7-4ec2-a464-632ef5d30760");
        IntPtr text=IntPtr.Zero,raw=IntPtr.Zero;ItemInterop factory=null;
        try{
            Marshal.ThrowExceptionForHR(WindowsCreateString(name,name.Length,out text));
            Marshal.ThrowExceptionForHR(RoGetActivationFactory(text,ref iid,out factory));
            Marshal.ThrowExceptionForHR(factory.CreateForWindow(hwnd,ref itemId,out raw));
            return Marshal.GetObjectForIUnknown(raw);
        }finally{
            if(raw!=IntPtr.Zero)Marshal.Release(raw);
            if(text!=IntPtr.Zero)WindowsDeleteString(text);
        }
    }
    static object Device(){
        IntPtr native=IntPtr.Zero,dxgi=IntPtr.Zero,wrapper=IntPtr.Zero;
        try{
            // D3D_DRIVER_TYPE_HARDWARE, BGRA_SUPPORT and D3D11_SDK_VERSION
            Marshal.ThrowExceptionForHR(D3D11CreateDevice(IntPtr.Zero,1,IntPtr.Zero,0x20,IntPtr.Zero,0,7,out native,IntPtr.Zero,IntPtr.Zero));
            var iid=new Guid("54ec77fa-1377-44e6-8c32-88fd5f44c84c");
            Marshal.ThrowExceptionForHR(Marshal.QueryInterface(native,ref iid,out dxgi));
            Marshal.ThrowExceptionForHR(CreateDirect3D11DeviceFromDXGIDevice(dxgi,out wrapper));
            return Marshal.GetObjectForIUnknown(wrapper);
        }finally{
            if(wrapper!=IntPtr.Zero)Marshal.Release(wrapper);
            if(dxgi!=IntPtr.Zero)Marshal.Release(dxgi);
            if(native!=IntPtr.Zero)Marshal.Release(native);
        }
    }

    readonly IntPtr handle;
    readonly Size size;
    object device,item,pool,session;
    readonly MethodInfo next,copy,asTask;
    readonly byte[] pixels;
    readonly object buffer;
    readonly object frames=new object();
    object latest,subscription;
    Exception frameError;
    bool closing;

    // The producer can run at 60+ fps while OCR is still reading one frame.
    // Drain the GPU pool promptly or it stalls with the first two stale frames.
    void Arrived<T>(T sender,object args){
        lock(frames){
            if(closing)return;
            try{
                var frame=next.Invoke(sender,null);
                if(frame==null)return;
                var old=latest;latest=frame;Close(old);
            }catch(Exception error){frameError=error;}
            Monitor.Pulse(frames);
        }
    }

    // One session per player window, shared by worker-pool reads. Disposal
    // must not block the UI timer or race an in-progress GPU readback.
    static readonly object sync=new object();
    static readonly Stopwatch clock=Stopwatch.StartNew();
    static readonly Timer idle=new Timer(_=>{
        lock(sync)if(clock.ElapsedMilliseconds-lastRead>=4000)Reset();
    },null,Timeout.Infinite,Timeout.Infinite);
    static WindowCapture active;
    static long lastRead;
    static int generation;
    static void Reset(){
        var previous=active;active=null;
        if(previous!=null)previous.Dispose();
    }
    internal static void Stop(){
        int ticket=Interlocked.Increment(ref generation);
        ThreadPool.QueueUserWorkItem(_=>{lock(sync)if(active!=null&&active.version!=generation&&ticket==generation)Reset();});
    }
    int version;
    internal static Bitmap Take(IntPtr target,Rectangle client){
        lock(sync){
            int ticket=Volatile.Read(ref generation);
            if(active!=null&&(active.handle!=target||active.version!=ticket||active.Crop(client).IsEmpty))Reset();
            bool first=active==null;
            try{
                if(first)active=new WindowCapture(target){version=ticket};
                var result=active.Read(client,first?600:120);
                if(ticket!=Volatile.Read(ref generation)){
                    result.Dispose();throw new OperationCanceledException("采集已停止。");
                }
                return result;
            }catch{Reset();throw;}
            finally{
                lastRead=clock.ElapsedMilliseconds;
                idle.Change(4500,Timeout.Infinite);
            }
        }
    }
    WindowCapture(IntPtr target){
        if(target==IntPtr.Zero)throw new ArgumentException("未找到游戏窗口。");
        handle=target;
        try{
            if(!(bool)Win("Capture.GraphicsCaptureSession").GetMethod("IsSupported").Invoke(null,null))
                throw new NotSupportedException("当前系统不支持窗口采集。");
            item=Item(handle);
            var extent=Get(item,"Size");
            size=SizeOf(extent);
            if(size.Width<=0||size.Height<=0||(long)size.Width*size.Height>40000000)throw new InvalidOperationException("窗口大小无效。");
            device=Device();
            var format=Enum.Parse(Win("DirectX.DirectXPixelFormat"),"B8G8R8A8UIntNormalized");
            var poolType=Win("Capture.Direct3D11CaptureFramePool");
            pool=poolType.GetMethod("CreateFreeThreaded").Invoke(null,new object[]{device,format,3,extent});
            session=poolType.GetMethod("CreateCaptureSession").Invoke(pool,new[]{item});
            var cursor=session.GetType().GetProperty("IsCursorCaptureEnabled");
            if(cursor!=null)cursor.SetValue(session,false,null);
            var secondary=session.GetType().GetProperty("IncludeSecondaryWindows");
            if(secondary!=null)secondary.SetValue(session,false,null);
            next=poolType.GetMethod("TryGetNextFrame");
            var subscribe=poolType.GetMethod("add_FrameArrived");
            var callback=GetType().GetMethod("Arrived",BindingFlags.Instance|BindingFlags.NonPublic).MakeGenericMethod(poolType);
            var handler=Delegate.CreateDelegate(subscribe.GetParameters()[0].ParameterType,this,callback);
            subscription=subscribe.Invoke(pool,new object[]{handler});
            var software=Win("Imaging.SoftwareBitmap");
            copy=software.GetMethods().First(m=>m.Name=="CreateCopyFromSurfaceAsync"&&m.GetParameters().Length==1);
            asTask=Runtime("WindowsRuntimeSystemExtensions").GetMethods()
                .First(m=>m.Name=="AsTask"&&m.GetGenericArguments().Length==1&&m.GetParameters().Length==1&&m.GetParameters()[0].ParameterType.Name=="IAsyncOperation`1")
                .MakeGenericMethod(software);
            pixels=new byte[size.Width*size.Height*4];
            buffer=Runtime("Runtime.InteropServices.WindowsRuntime.WindowsRuntimeBufferExtensions")
                .GetMethod("AsBuffer",new[]{typeof(byte[])}).Invoke(null,new object[]{pixels});
            session.GetType().GetMethod("StartCapture").Invoke(session,null);
        }catch{Dispose();throw;}
    }
    static void Close(object value){
        try{var d=value as IDisposable;if(d!=null)d.Dispose();}catch(COMException){}catch(ObjectDisposedException){}
    }
    public void Dispose(){
        lock(frames){closing=true;Close(latest);latest=null;}
        if(subscription!=null){
            try{pool.GetType().GetMethod("remove_FrameArrived").Invoke(pool,new[]{subscription});}
            catch(TargetInvocationException){}
            subscription=null;
        }
        Close(session);session=null;
        Close(pool);pool=null;
        Close(device);device=null;
        item=null;
    }

    internal static Rectangle Crop(Size frame,Rectangle client,Rectangle outer){
        if(frame==client.Size)return new Rectangle(Point.Empty,client.Size);
        var area=new Rectangle(client.X-outer.X,client.Y-outer.Y,client.Width,client.Height);
        if(Math.Abs(frame.Width-outer.Width)>2||Math.Abs(frame.Height-outer.Height)>2||
            !new Rectangle(Point.Empty,frame).Contains(area))return Rectangle.Empty;
        return area;
    }
    Rectangle Crop(Rectangle client){
        Rect frame;
        if(DwmGetWindowAttribute(handle,9,out frame,16)==0){
            var area=Crop(size,client,Rectangle.FromLTRB(frame.left,frame.top,frame.right,frame.bottom));
            if(!area.IsEmpty)return area;
        }
        if(GetWindowRect(handle,out frame))return Crop(size,client,Rectangle.FromLTRB(frame.left,frame.top,frame.right,frame.bottom));
        return Rectangle.Empty;
    }
    Bitmap Read(Rectangle client,int timeout){
        Rectangle area=Crop(client);
        if(area.IsEmpty)throw new InvalidOperationException("游戏窗口尺寸已变化。");
        object frame=null;
        try{
            lock(frames){
                if(latest==null&&frameError==null)Monitor.Wait(frames,timeout);
                if(frameError!=null)throw frameError;
                frame=latest;latest=null;
            }
            if(frame==null)throw new TimeoutException("游戏暂未送出新画面。");
            if(SizeOf(Get(frame,"ContentSize"))!=size)throw new InvalidOperationException("游戏窗口尺寸已变化。");
            var op=copy.Invoke(null,new[]{Get(frame,"Surface")});
            var task=(Task)asTask.Invoke(null,new[]{op});
            if(!task.Wait(600))throw new TimeoutException("游戏画面传输超时。");
            using(var image=(IDisposable)Get(task,"Result")){
                image.GetType().GetMethod("CopyToBuffer").Invoke(image,new[]{buffer});
            }
        }finally{Close(frame);}
        var bmp=new Bitmap(area.Width,area.Height,PixelFormat.Format32bppRgb);
        try{
            var data=bmp.LockBits(new Rectangle(Point.Empty,bmp.Size),ImageLockMode.WriteOnly,bmp.PixelFormat);
            try{
                int pitch=size.Width*4,offset=area.Y*pitch+area.X*4;
                if(data.Stride==pitch)Marshal.Copy(pixels,offset,data.Scan0,data.Stride*area.Height);
                else for(int y=0;y<area.Height;y++)Marshal.Copy(pixels,offset+y*pitch,IntPtr.Add(data.Scan0,y*data.Stride),area.Width*4);
            }finally{bmp.UnlockBits(data);}
            return bmp;
        }catch{bmp.Dispose();throw;}
    }
}

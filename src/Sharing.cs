using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Threading.Tasks;
using System.Windows.Forms;
using System.Runtime.InteropServices;

partial class ThornsWindow {
    Bitmap photograph;
    bool snapping,snapKey;
    int photoId;
    string portrait="";
    Icon currentIcon;
    [DllImport("user32.dll")] static extern bool DestroyIcon(IntPtr handle);
    void ThemeIcon(string name) {
        if(name==portrait)return;
        string file;
        switch(name) {
            case "thorns":file="assets/thorns.png";break;
            case "thorn2":case "hongxue":case "texas":case "yato":case "lappland":
                file="assets/themes/"+name+".png";break;
            default:return;
        }
        using(var original=Image.FromFile(Path.Combine(root,file)))
        using(var icon=new Bitmap(original,new Size(64,64))){
            var handle=icon.GetHicon();
            try{
                using(var borrowed=Icon.FromHandle(handle)){
                    Icon next=(Icon)borrowed.Clone();
                    Icon=next;
                    if(currentIcon!=null)currentIcon.Dispose();
                    currentIcon=next;portrait=name;
                }
            }finally{DestroyIcon(handle);}
        }
    }
    static string Preview(Bitmap bmp) {
        double scale=Math.Min(1,Math.Min(1080.0/bmp.Width,720.0/bmp.Height));
        using(var small=new Bitmap(bmp,new Size(Math.Max(1,(int)(bmp.Width*scale)),Math.Max(1,(int)(bmp.Height*scale)))))
        using(var stream=new MemoryStream()){
            small.Save(stream,ImageFormat.Jpeg);
            return "data:image/jpeg;base64,"+Convert.ToBase64String(stream.ToArray());
        }
    }
    void DropPhoto(){
        if(photograph!=null)photograph.Dispose();
        photograph=null;
    }
    async void Snapshot(){
        if(snapping)return;
        snapping=true;
        Bitmap next=null;
        try{
            var target=reviewing?null:Game.Probe();
            if(!reviewing&&!target.Ready)throw new InvalidOperationException(target.Reason);
            var preview=await Task.Run(()=>{
                next=reviewing?new Bitmap(Path.Combine(root,"data","opening.png")):Game.Capture(target.Bounds);
                return Preview(next);
            });
            if(IsDisposed)return;
            if(!reviewing&&Game.Window!=target.Handle)throw new InvalidOperationException("游戏窗口已变化，请重拍。");
            DropPhoto();photograph=next;next=null;
            if(WindowState==FormWindowState.Minimized)WindowState=FormWindowState.Normal;
            Emit("photo",new {id=++photoId,preview,width=photograph.Width,height=photograph.Height,
                time=DateTime.Now.ToString("HH:mm:ss")});
        }catch(Exception ex){Emit("error","截图失败。"+ex.GetBaseException().Message);}
        finally{
            if(next!=null)next.Dispose();
            snapping=false;
            if(!continuous&&!reviewing)Game.StopCapture();
        }
    }
    void PhotoAction(string action,int id){
        if(photograph==null||id!=photoId)return;
        if(action=="dropPhoto"){DropPhoto();return;}
        if(reviewing)return;
        if(action=="copyPhoto"){
            // Clipboard receives only the frozen, previewed frame.
            using(var copy=new Bitmap(photograph.Width,photograph.Height,PixelFormat.Format24bppRgb)){
                using(var g=Graphics.FromImage(copy))g.DrawImageUnscaled(photograph,0,0);
                var data=new DataObject();
                data.SetImage(copy);
                Clipboard.SetDataObject(data,true,5,60);
            }
            Emit("notice","图片已复制，可在聊天窗口按 Ctrl + V 粘贴。");
        }else if(action=="savePhoto"){
            using(var png=(Bitmap)photograph.Clone())
            using(var dlg=new SaveFileDialog{Filter="PNG 图片|*.png",DefaultExt="png",
                FileName="Thorns-"+DateTime.Now.ToString("yyyyMMdd-HHmmss")+".png"}){
                if(dlg.ShowDialog(this)==DialogResult.OK){
                    png.Save(dlg.FileName,ImageFormat.Png);
                    Emit("notice","已保存完整分辨率 PNG。");
                }
            }
        }
    }
}

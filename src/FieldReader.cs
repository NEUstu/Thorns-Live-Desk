using System;
using System.Linq;
using System.IO;
using System.Drawing;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;
using System.Web.Script.Serialization;
using System.Collections.Generic;
static class FieldReader {
    static Type T(string n){return Type.GetType("Windows.AI.MachineLearning."+n+", Windows, ContentType=WindowsRuntime",true);}
    static readonly string folder=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"vision");
    static readonly Lazy<string[]> labels=new Lazy<string[]>(()=>new JavaScriptSerializer().Deserialize<string[]>(File.ReadAllText(Path.Combine(folder,"sprite-model-classes.json"))));
    static readonly Lazy<object> session=new Lazy<object>(()=>{
        object model=T("LearningModel").GetMethod("LoadFromFilePath",new[]{typeof(string)}).Invoke(null,new[]{Path.Combine(folder,"sprite-model.onnx")});
        return Activator.CreateInstance(T("LearningModelSession"),model);
    });
    public static void WarmUp(){
        GC.KeepAlive(labels.Value);
        GC.KeepAlive(session.Value);
    }
    public static KeyValuePair<string,double> Infer(Bitmap pic,float x,float y,float w,float h) {
        var pixels=new byte[160*192*4];
        using(var window=new Bitmap(160,192)) {
            using(var g=Graphics.FromImage(window)){
                g.DrawImage(pic,new Rectangle(0,0,160,192),x,y,w,h,GraphicsUnit.Pixel);
            }
            var r=window.LockBits(new Rectangle(0,0,160,192),ImageLockMode.ReadOnly,PixelFormat.Format32bppArgb);
            Marshal.Copy(r.Scan0,pixels,0,pixels.Length);window.UnlockBits(r);
        }
        int n=160*192;
        var arr=new float[3*n];
        for(int i=0;i<n;i++)for(int k=0;k<3;k++)arr[i+n*k]=pixels[4*i+2-k]/255f;
        var input=T("TensorFloat").GetMethod("CreateFromArray").Invoke(null,new object[]{new long[]{1,3,192,160},arr});
        object binding=Activator.CreateInstance(T("LearningModelBinding"),session.Value);
        T("LearningModelBinding").GetMethod("Bind",new[]{typeof(string),typeof(object)}).Invoke(binding,new object[]{"image",input});
        var result=T("LearningModelSession").GetMethod("Evaluate").Invoke(session.Value,new[]{binding,""});
        var outputs=(IReadOnlyDictionary<string,object>)T("LearningModelEvaluationResult").GetProperty("Outputs").GetValue(result,null);
        var scores=((IEnumerable<float>)T("TensorFloat").GetMethod("GetAsVectorView").Invoke(outputs["logits"],null)).ToArray();
        double m=scores.Max(),p=1/scores.Sum(a=>Math.Exp(a-m));
        foreach(var resource in new object[]{input,outputs["logits"],binding,result}.OfType<IDisposable>())resource.Dispose();
        return new KeyValuePair<string,double>(labels.Value[Array.IndexOf(scores,(float)m)],p);
    }

    public class Seen {
        public string name {get;set;}
        public bool bench {get;set;}
        public int x {get;set;}
        public int y {get;set;}
        public int confidence {get;set;}
    }
    // Cache only results from the immediately preceding board. Hash the
    // entire larger classification crop, including the small crop inside it.
    // Detect positions on every pass and never reuse an absent tier marker.
    static volatile Dictionary<ulong,KeyValuePair<string,double>> previous =
        new Dictionary<ulong,KeyValuePair<string,double>>();
    static ulong Signature(int[] rgb,int width,int cx,int baseY) {
        ulong hash=14695981039346656037UL;
        int left=Math.Max(0,cx-77),right=Math.Min(width,cx+77);
        for(int y=Math.Max(0,baseY-175);y<Math.Min(1080,baseY+9);y++) {
            int end=y*width+right;
            for(int i=y*width+left;i<end;i++)
                hash=unchecked((hash^(uint)rgb[i])*1099511628211UL);
        }
        return hash;
    }
    public static List<Seen> Identify(Bitmap original,bool open){
        var found=new List<Seen>();
        int W=(int)Math.Round(original.Width*1080.0/original.Height);
        if(W<1500||W>2800)return found;
        var last=previous;
        var current=new Dictionary<ulong,KeyValuePair<string,double>>();
        using(var resized=original.Height==1080?null:new Bitmap(W,1080)){
            var pic=resized??original;
            if(resized!=null)using(var g=Graphics.FromImage(pic))g.DrawImage(original,new Rectangle(0,0,W,1080));
            var bits=pic.LockBits(new Rectangle(0,0,W,1080),ImageLockMode.ReadOnly,PixelFormat.Format32bppArgb);
            var rgb=new int[W*1080];
            try{
                if(bits.Stride==W*4)Marshal.Copy(bits.Scan0,rgb,0,rgb.Length);
                else for(int y=0;y<1080;y++)Marshal.Copy(IntPtr.Add(bits.Scan0,y*bits.Stride),rgb,y*W,W);
            }finally{pic.UnlockBits(bits);}
            var bright=new byte[rgb.Length];
            for(int i=80*W;i<(open?695:908)*W;i++)
                bright[i]=(byte)((((rgb[i]>>8)&255)*3+((rgb[i]>>16)&255))>>2);
            // Tier markers have a dark inner margin, a narrow outline and a light numeral.
            var choices=new List<Tuple<int,int,int,int>>();
            foreach(int r in new[]{18,20}){
                int a=r-5;
                for(int y=101;y<(open?675:888);y++)for(int x=W/2-840;x<W/2+640;x++){
                    if(x<=r+4)continue;
                    int i=y*W+x;
                    if(bright[i-a*W]>86||bright[i+a*W]>86||bright[i-a]>86||bright[i+a]>86)continue;
                    if(bright[i-r*W]<88||bright[i+r*W]<88||bright[i-r]<88||bright[i+r]<88)continue;
                    int edges=0,number=0,dark=0;
                    for(int j=-10;j<=10;j+=2){
                        if(bright[i-a*W+j]<90&&bright[i+a*W+j]<90&&bright[i-a+j*W]<90&&bright[i+a+j*W]<90)dark++;
                        if(bright[i-r*W+j]>98)edges++;
                        if(bright[i+r*W+j]>98)edges++;
                        if(bright[i-r+j*W]>98)edges++;
                        if(bright[i+r+j*W]>98)edges++;
                        if(bright[i+j]>110)number++;
                    }
                    if(dark>=8&&edges>=37&&number>=1)choices.Add(Tuple.Create(x,y,r,edges+dark*2+number));
                }
            }
            var taken=new List<Point>();
            foreach(var m in choices.OrderByDescending(i=>i.Item4)){
                int x=m.Item1,y=m.Item2,r=m.Item3;
                if(taken.Any(t=>Math.Abs(t.X-x)<24&&Math.Abs(t.Y-y)<24))continue;
                taken.Add(new Point(x,y));
                if(taken.Count>23)break;
                bool reserve=y>=(open?565:621);
                if(!open&&reserve&&y<700)continue;
                if(!reserve&&Math.Abs(x-W/2)>440)continue;
                int cx=x+(reserve?51:46),baseY=y+(reserve?154:148);
                ulong key=Signature(rgb,W,cx,baseY);
                KeyValuePair<string,double> hit;
                if(!last.TryGetValue(key,out hit)) {
                    hit=Infer(pic,cx-64,baseY-154,128,154);
                    if(hit.Value<.86){
                        var alt=Infer(pic,cx-75,baseY-173,150,180);
                        if(alt.Value>hit.Value)hit=alt;
                    }
                }
                current[key]=hit;
#if DIAGNOSTIC
                Console.WriteLine("mark {0},{1} {2} {3} {4:0.00}",x,y,r,hit.Key,hit.Value);
#endif
                if(hit.Value<.70)continue;
                int row=(int)Math.Round(open?(y+124-240)/85.5-.5:(y+131-306)/103.5-.5);
                row=Math.Min(3,Math.Max(0,row));
                double z=(row+.5)/4;
                double left=open?666-34*z:672-40.5*z;
                double span=open?579+88.5*z:685.5+105*z;
                int col=Math.Max(0,Math.Min(5,(int)Math.Round((cx-W/2+960-left)*6/span-.5)));
                found.Add(new Seen{name=hit.Key,bench=reserve,x=col,y=row,confidence=(int)Math.Round(100*hit.Value)});
            }
            previous=current;
            return found.OrderBy(v=>v.bench).ThenBy(v=>v.y).ThenBy(v=>v.x).ToList();
        }
    }
}

using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;
using System.Web.Script.Serialization;

// The HUD scales around the centre of the top edge. A crest is located by its
// circular blue rim, then identified by correlation with a 40x40 alpha mask.
public static class LayerReader {
    sealed class Digit {
        public string pixels {get;set;}
        public int digit {get;set;}
    }
    sealed class Book {
        public Dictionary<string,string> icons {get;set;}
        public Digit[] digits {get;set;}
        public Dictionary<string,double[]> normalized=new Dictionary<string,double[]>();
        public List<KeyValuePair<int,bool[]>> glyphs=new List<KeyValuePair<int,bool[]>>();
    }
    static Book Load() {
        string file=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"vision","layers.json");
        if(!File.Exists(file))file=Path.Combine("vision","layers.json");
        if(!File.Exists(file))return null;
        Book b=new JavaScriptSerializer().Deserialize<Book>(File.ReadAllText(file));
        foreach(var pair in b.icons) {
            byte[] mask=Convert.FromBase64String(pair.Value);
            double[] weights=new double[1600];
            for(int i=0;i<1600;i++)weights[i]=mask[i];
            Normalize(weights);
            b.normalized[pair.Key]=weights;
        }
        foreach(Digit d in b.digits) {
            bool[] grid=new bool[32*28];
            for(int i=0;i<grid.Length;i++)grid[i]=d.pixels[i]=='1';
            b.glyphs.Add(new KeyValuePair<int,bool[]>(d.digit,Shape(grid,32,28,0,31)));
        }
        return b;
    }
    static readonly Lazy<Book> library=new Lazy<Book>(Load);
    static bool Normalize(double[] v) {
        double sum=0,norm=0;
        foreach(double n in v)sum+=n;
        for(int i=0;i<v.Length;i++) {v[i]-=sum/v.Length;norm+=v[i]*v[i];}
        norm=Math.Sqrt(norm);
        if(norm<160)return false;
        for(int i=0;i<v.Length;i++)v[i]/=norm;
        return true;
    }
    static bool[] Shape(bool[] grid,int width,int height,int start,int end) {
        int l=end,r=start,t=height,b=-1;
        for(int y=0;y<height;y++)for(int x=start;x<=end;x++)if(grid[y*width+x]){
            l=Math.Min(l,x);r=Math.Max(r,x);t=Math.Min(t,y);b=Math.Max(b,y);
        }
        if(b-t<10 || r-l<2)return null;
        var binary=new bool[20*24];
        for(int y=0;y<24;y++)for(int x=0;x<20;x++)
            binary[y*20+x]=grid[(t+(2*y+1)*(b-t+1)/48)*width+l+(2*x+1)*(r-l+1)/40];
        return binary;
    }
    static int Match(bool[] input,int width) {
        if(input==null || width>18)return -1;
        double[] scores=new double[10];
        foreach(var d in library.Value.glyphs) {
            if((width<9)!=(d.Key==1))continue;
            int overlap=0,total=0;
            for(int i=0;i<input.Length;i++) {
                if(input[i])total++;
                if(d.Value[i]){total++;if(input[i])overlap++;}
            }
            scores[d.Key]=Math.Max(scores[d.Key],2.0*overlap/total);
        }
        int best=0;
        for(int i=1;i<10;i++)if(scores[i]>scores[best])best=i;
        for(int i=0;i<10;i++)if(i!=best&&scores[best]-scores[i]<.035)return -1;
        return scores[best]>=.65?best:-1;
    }
    static int ReadNumber(int[] rgb,int w,int cx) {
        const int W=72,H=19;
        int[] tone=new int[W*H];
        int peak=0;
        for(int y=0;y<H;y++)for(int x=0;x<W;x++) {
            int color=rgb[(151+y)*w+cx+x-W/2];
            int r=color>>16&255,g=color>>8&255,b=color&255;
            int lo=Math.Min(r,Math.Min(g,b)),hi=Math.Max(r,Math.Max(g,b));
            if(hi-lo>64)continue;
            tone[y*W+x]=lo;
            if(Math.Abs(x-W/2)<=12)peak=Math.Max(peak,lo);
        }
        if(peak<146)return -1;
        bool[] mask=new bool[W*H];
        int[] counts=new int[W];
        for(int i=0;i<mask.Length;i++)if(tone[i]>(peak>217?165:112)) {
            mask[i]=true;counts[i%W]++;
        }
        int value=0,first=-1,last=-1,digits=0;
        for(int x=0;x<W;x++) {
            if(counts[x]<2)continue;
            int a=x;
            while(x+1<W&&counts[x+1]>=2)x++;
            if(x-a<2)continue;
            int length=x-a+1,top=H,bottom=-1;
            for(int j=a;j<=x;j++)for(int y=0;y<H;y++)if(mask[y*W+j]) {
                top=Math.Min(top,y);bottom=Math.Max(bottom,y);
            }
            if(bottom-top<10)continue;
            if(top>4||bottom<13||(last!=-1&&a-last>7))return -1;
            int n=Match(Shape(mask,W,H,a,x),length);
            if(n<0||digits>4||(digits>0&&value==0))return -1;
            if(first<0)first=a;
            last=x;value=value*10+n;digits++;
        }
        return first<0||Math.Abs((first+last+1)-W)>7?-1:value;
    }
    static bool Blue(int c) {
        int b=c&255;
        return b>135&&b-(c>>16&255)>76&&b-(c>>8&255)>65;
    }
    static string Crest(int[] rgb,int w,int cx,out double best) {
        best=0;
        string name=null;
        double second=0;
        double[] v=new double[1600];
        for(int y=0;y<40;y++)for(int x=0;x<40;x++)v[y*40+x]=(rgb[(112+y)*w+cx+x-20]>>8)&255;
        if(!Normalize(v))return null;
        foreach(var it in library.Value.normalized) {
            double s=0;
            for(int i=0;i<v.Length;i++)s+=v[i]*it.Value[i];
            if(s>best){second=best;best=s;name=it.Key;}
            else if(s>second)second=s;
        }
        return best>.56&&best-second>.12?name:null;
    }
    static Dictionary<string,int> Scan(Bitmap full,double scale,out double quality,List<string> visible) {
        quality=0;
        var found=new Dictionary<string,int>();
        int w=1920;
        int[] rgb=new int[w*172];
        using(var top=new Bitmap(w,172,PixelFormat.Format32bppRgb)) {
            using(var g=Graphics.FromImage(top)) {
                g.InterpolationMode=InterpolationMode.HighQualityBilinear;
                g.PixelOffsetMode=PixelOffsetMode.Half;
                float ratio=(float)(full.Height*scale/1080);
                g.DrawImage(full,new RectangleF(0,0,w,172),new RectangleF((full.Width-w*ratio)/2,0,w*ratio,172*ratio),GraphicsUnit.Pixel);
            }
            var bits=top.LockBits(new Rectangle(0,0,w,172),ImageLockMode.ReadOnly,PixelFormat.Format32bppRgb);
            try{Marshal.Copy(bits.Scan0,rgb,0,rgb.Length);}finally{top.UnlockBits(bits);}
        }
        for(int x=190;x<1730;x++) {
            if(!Blue(rgb[132*w+x-36])||!Blue(rgb[107*w+x-25]))continue;
            string chosen=null;int center=0;
            double confidence=0;
            for(int dx=-2;dx<=4;dx++) {
                double score;
                string id=Crest(rgb,w,x+dx,out score);
                if(id!=null&&score>confidence){chosen=id;center=x+dx;confidence=score;}
            }
            if(chosen==null)continue;
            // A visible crest can lack a numeric stack counter. Never
            // translate an absent counter into zero layers.
            if(!visible.Contains(chosen))visible.Add(chosen);
            int count=ReadNumber(rgb,w,center);
            if(count>=0&&!found.ContainsKey(chosen)){found.Add(chosen,count);quality+=confidence;}
            x=center+65;
        }
        return found;
    }
    // Cheaply reject scales with no blue rim. The full-quality resampler
    // used in Scan otherwise runs seven times on an empty top bar.
    static bool Possible(int[] strip,int width,int y0,double ratio) {
        int row=(int)Math.Round(132*ratio)-y0;
        int first=Math.Max(0,(int)(width*.5-808*ratio));
        int last=Math.Min(width,(int)(width*.5+737*ratio));
        int hits=0;
        for(int y=row-2;y<=row+2;y++) {
            if(y<0||y*width+last>strip.Length)continue;
            for(int x=first;x<last;x++){
                int c=strip[y*width+x],b=c&255;
                if(b>114&&b-(c>>16&255)>56&&b-(c>>8&255)>45&&++hits>=3)return true;
            }
        }
        return false;
    }
    public static Dictionary<string,int> Identify(Bitmap full) {
        string[] visible;
        return Identify(full,out visible);
    }
    public static Dictionary<string,int> Identify(Bitmap full,out string[] visible) {
        visible=new string[0];
        var result=new Dictionary<string,int>();
        if(full==null||full.Height<480||full.Width<720||library.Value==null)return result;
        double best=0;
        int width=full.Width,top=full.Height*100/1080-3,end=full.Height*150/1080+4;
        var strip=new int[width*(end-top)];
        var bits=full.LockBits(new Rectangle(0,top,width,end-top),ImageLockMode.ReadOnly,PixelFormat.Format32bppRgb);
        try{
            if(bits.Stride==width*4)Marshal.Copy(bits.Scan0,strip,0,strip.Length);
            else for(int row=0;row<end-top;row++)
                Marshal.Copy(IntPtr.Add(bits.Scan0,row*bits.Stride),strip,row*width,width);
        } finally {full.UnlockBits(bits);}
        foreach(double factor in new[]{1.0,.9,.85,.95,.8,1.05,1.1}) {
            if(!Possible(strip,width,top,full.Height*factor/1080))continue;
            double q;
            var crests=new List<string>();
            var matches=Scan(full,factor,out q,crests);
            if(q>best || (q==best && crests.Count>visible.Length)){
                best=q;result=matches;visible=crests.ToArray();
            }
            if(q>1.45)break;
        }
        return result;
    }
}

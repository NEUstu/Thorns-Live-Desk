using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;
using System.Web.Script.Serialization;

// Features only are from vision/maps.json. Screen projection, matching, and
// rejection thresholds are independent and calibrated against the local tests.
public static class MapReader
{
    const int W = 960, H = 540, N = 90;
    sealed class Reference
    {
        public Dictionary<string,double[][]> cameras {get;set;}
        public Dictionary<string,Dictionary<string,int[][]>> maps {get;set;}
    }
    static readonly Lazy<Reference> data = new Lazy<Reference>(delegate {
        var file = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "vision", "maps.json");
        return new JavaScriptSerializer().Deserialize<Reference>(File.ReadAllText(file));
    });

    // Use the spacing of the two outer rows to recover perspective along y.
    // Two diagonal patches in a cell are less likely to both hit an operator.
    static int[,] Sample(int[] pixels, double[][] p, double kx, double ky)
    {
        double top=p[1][0]-p[0][0], bottom=p[3][0]-p[2][0];
        int rx=Math.Max(2,(int)Math.Round(5*kx)), ry=Math.Max(2,(int)Math.Round(5*ky));
        int area=(2*rx+1)*(2*ry+1);
        int[,] result=new int[N,3];
        for(int i=0; i<N; i++){
            double row=i/18+((i&1)==0?.70:.31), col=(i/2)%9-1+((i&1)==0?.315:.705);
            double t=row*top/(4*bottom+row*(top-bottom));
            double u=p[0][0]+t*(p[2][0]-p[0][0])+col*(top+t*(bottom-top))/6;
            double v=p[0][1]+t*(p[2][1]-p[0][1]);
            int x=(int)Math.Floor(W*(.5+(u-.5)*kx)), y=(int)Math.Floor(H*(.5+(v-.5)*ky));
            if(x<rx||y<ry||x+rx>=W||y+ry>=H)return null;
            int r=0,g=0,b=0;
            for(int j=y-ry;j<=y+ry;j++){
                int end=j*W+x+rx;
                for(int pos=j*W+x-rx;pos<=end;pos++){
                    int a=pixels[pos];
                    r+=(a>>16)&255;g+=(a>>8)&255;b+=a&255;
                }
            }
            result[i,0]=(r+area/2)/area;
            result[i,1]=(g+area/2)/area;
            result[i,2]=(b+area/2)/area;
        }
        return result;
    }

    // Compensate for the dimmed "ready" overlay. Cap each sample loss so a
    // group of portraits or a tooltip cannot overwhelm the visible terrain.
    static readonly int[] gains = {100,133,95,105,113,122,140};
    static double Loss(int[,] a,int[][] b)
    {
        double best=24;
        foreach(int gain in gains){
            int sum=0,hits=0,coverage=0,block=0;
            for(int i=0;i<N;i++){
                int err=0;
                for(int c=0;c<3;c++)err+=Math.Abs((a[i,c]*gain+50)/100-b[i][c]);
                sum+=Math.Min(72,err);
                if(err<=36){hits++;block++;}
                if(i%18==17){if(block>=5)coverage++;block=0;}
            }
            if(hits>=43&&coverage>=4)best=Math.Min(best,(double)sum/(3*N));
        }
        return best;
    }

    static void Score(int[] pixels,double kx,double ky,Dictionary<string,double> scores)
    {
        foreach(var camera in data.Value.cameras){
            int[,] observed=Sample(pixels,camera.Value,kx,ky);
            if(observed==null)continue;
            foreach(var kv in data.Value.maps){
                int[][] reference;
                bool measured=kv.Value.TryGetValue(camera.Key,out reference);
                // m01 has no collapsed reference. Compare the same cells from
                // the other camera with a penalty to avoid a confident m02 hit.
                if(!measured&&!kv.Value.TryGetValue("expanded",out reference))continue;
                double err=Loss(observed,reference)+(measured?0:1.3);
                double old;
                if(!scores.TryGetValue(kv.Key,out old)||err<old)scores[kv.Key]=err;
            }
        }
    }

    public static string Identify(Bitmap full)
    {
        if(full==null||full.Width<320||full.Height<180)return "";
        try{
            int[] pixels=new int[W*H];
            using(var small=new Bitmap(W,H,PixelFormat.Format32bppArgb)){
                using(var graph=Graphics.FromImage(small)){
                    graph.InterpolationMode=InterpolationMode.Bilinear;
                    graph.DrawImage(full,new Rectangle(0,0,W,H),0,0,full.Width,full.Height,GraphicsUnit.Pixel);
                }
                var locked=small.LockBits(new Rectangle(0,0,W,H),ImageLockMode.ReadOnly,PixelFormat.Format32bppArgb);
                try{Marshal.Copy(locked.Scan0,pixels,0,pixels.Length);}
                finally{small.UnlockBits(locked);}
            }
            var scores=new Dictionary<string,double>();
            double ratio=(double)full.Width*H/(full.Height*W);
            Score(pixels,1,1,scores);
            // A full 16:9 viewport can be centered in a wider display, fitted
            // vertically, or cropped. Try both centered frames as needed.
            if(Math.Abs(ratio-1)>.005){
                Score(pixels,1/ratio,1,scores);
                Score(pixels,1,ratio,scores);
            }
            double first=24,second=24;
            string label="";
            foreach(var s in scores){
                if(s.Value<first){second=first;first=s.Value;label=s.Key;}
                else if(s.Value<second)second=s.Value;
            }
            return first<=11.8&&second-first>=1.7?label:"";
        }
        catch(IOException){return "";}
        catch(UnauthorizedAccessException){return "";}
        catch(ExternalException){return "";}
        catch(InvalidOperationException){return "";}
        catch(ArgumentException){return "";}
    }
}

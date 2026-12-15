using System;
using System.IO;
using System.Drawing;
using System.Collections.Generic;

class MapTest
{
    static int cases;
    static void Check(Bitmap image,string expected,string name){
        string actual=MapReader.Identify(image);
        if(expected!=actual)throw new Exception(name+" expected "+expected+", got "+actual);
        cases++;
    }
    public static int Main(string[] args){
        var root=AppDomain.CurrentDomain.BaseDirectory;
        if(!Directory.Exists(Path.Combine(root,"vision"))){
            var setup=new AppDomainSetup { ApplicationBase=Path.GetFullPath(Path.Combine(root,"..")),PrivateBinPath="tests" };
            return AppDomain.CreateDomain("MapRunner",null,setup).ExecuteAssembly(typeof(MapTest).Assembly.Location,args);
        }
        var expected=new Dictionary<string,string>{
            {"Vision-field-411-m06-duplicates","m06"}, {"Vision-prep-ready-1920x1080","m05"},
            {"Vision-shop-terminal-ui100-2000x1125","m01"}, {"Vision-shop-ursus-ui100-2000x1125","m01"},
            {"Vision-shop-ui100-2000x1125","m01"}, {"Vision-info-420-85",""},
            {"Vision-shop-frontier-tier4-gray-glow",""}, {"Vision-shop-terminal-tier2-duplicates",""},
            {"Vision-shop-tier6-frozen",""}, {"Vision-user-ban-1-1920x1080",""}, {"Vision-user-ban-4-1920x1080",""}
        };
        foreach(var sample in expected){
            string file=Path.Combine(root,"tests",sample.Key+".png");
            using(var original=new Bitmap(file)){
                Check(original,sample.Value,sample.Key);
                foreach(Size size in new[]{new Size(1280,720),new Size(1024,768),new Size(1680,720),new Size(854,480)}){
                    using(var resized=new Bitmap(original,size))Check(resized,sample.Value,sample.Key+" stretched "+size);
                    if(size.Width==1280||size.Width==854)continue;
                    using(var padded=new Bitmap(size.Width,size.Height)){
                        using(var g=Graphics.FromImage(padded)){
                            int w=Math.Min(size.Width,size.Height*16/9),h=w*9/16;
                            g.DrawImage(original,(size.Width-w)/2,(size.Height-h)/2,w,h);
                        }
                        Check(padded,sample.Value,sample.Key+" padded "+size);
                    }
                }
            }
            Console.WriteLine("{0} => {1}",sample.Key,sample.Value==""?"(reject)":sample.Value);
        }
        Check(null,"","null");
        using(var flat=new Bitmap(1280,720)){
            using(var g=Graphics.FromImage(flat)){
                foreach(var c in new[]{Color.Black,Color.White,Color.Gray,Color.FromArgb(192,156,111),Color.FromArgb(92,84,70)}){
                    g.Clear(c);Check(flat,"","flat");
                }
            }
        }
        Console.WriteLine("Passed {0} map identification checks",cases);
        return 0;
    }
}

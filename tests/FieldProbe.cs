using System;
using System.Drawing;
using System.Diagnostics;
using System.IO;
using System.Web.Script.Serialization;
class Probe{
    public static void Main(){
        foreach(string file in Directory.GetFiles("tests","Vision-*.png")){
            if(!(file.Contains("-field")||file.Contains("-prep")||file.Contains("2000")))continue;
            var t=Stopwatch.StartNew();
            using(var bmp=new Bitmap(file)){
                var results=FieldReader.Identify(bmp,!file.Contains("prep"));
                Console.WriteLine("{0} {1}ms {2}",file,t.ElapsedMilliseconds,new JavaScriptSerializer().Serialize(results));
            }
        }
    }
}

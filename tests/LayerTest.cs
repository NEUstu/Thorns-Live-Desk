using System;
using System.Drawing;
using System.IO;
using System.Web.Script.Serialization;
class LayerTest {
    static int Main(){
        var json=new JavaScriptSerializer();
        int errors=0;
        foreach(var file in Directory.GetFiles("tests","Vision-*.png"))using(var frame=new Bitmap(file)){
            string[] icons;
            var values=LayerReader.Identify(frame,out icons);
            Console.WriteLine(file+" "+json.Serialize(values));
            if(file.Contains("-field-")||file.Contains("-prep-"))foreach(int h in new[]{720,900,1440})using(var scaled=new Bitmap(frame,h*16/9,h)){
                string[] resized;
                var changed=LayerReader.Identify(scaled,out resized);
                if(String.Join(",",icons)!=String.Join(",",resized))errors++;
                Console.WriteLine(h+" "+json.Serialize(changed));
                if(values.Count!=changed.Count)errors++;
                foreach(var pair in changed) if(!values.ContainsKey(pair.Key)||pair.Value!=values[pair.Key])errors++;
            }
            if(file.Contains("-field-")) {
                if(String.Join(",",icons)!="坚守,绝技,助力,不屈,伊比利亚,迅捷,聚合"||values.ContainsKey("绝技"))errors++;
                if(values.Count!=6||values["坚守"]!=10||values["助力"]!=5||values["不屈"]!=4||values["伊比利亚"]!=0||values["迅捷"]!=0||values["聚合"]!=0)errors++;
            } else if(file.Contains("-prep-")) {
                if(String.Join(",",icons)!="灵巧,奇迹,不屈,乌萨斯,协防干员,绝技,聚合"||values.ContainsKey("协防干员"))errors++;
                if(values.Count!=5||values["灵巧"]!=17||values["奇迹"]!=12||values["不屈"]!=0||values["乌萨斯"]!=0||values["聚合"]!=0)errors++;
            } else if(values.Count>0||icons.Length>0)errors++;
        }
        return errors;
    }
}

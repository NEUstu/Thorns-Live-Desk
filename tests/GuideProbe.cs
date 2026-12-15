using System;
using System.Web.Script.Serialization;
using System.Collections.Generic;

class GuideProbe {
    static void Main(string[] args) {
        string sample="https://game.skland.com/arknights/stronghold-guide/detail?header=0&guideId=2120392178422509756";
        if(Guide.Id("公开分享："+sample)!="2120392178422509756")throw new Exception("Wrong id");
        foreach(string bad in new[]{sample.Replace("game.skland.com","game.skland.com.example.org"),
            sample.Replace("https://","http://"),sample.Replace("game.skland.com","user@game.skland.com"),
            sample+"&guideId=2",sample+"%26",sample+" "+sample}){
            try {Guide.Id(bad);throw new Exception("Invalid URL accepted");}catch(FormatException){}
        }
        if(args.Length>0 && args[0]=="--live"){
            string raw=Guide.Fetch(sample);
            var obj=(Dictionary<string,object>)new JavaScriptSerializer().DeserializeObject(raw);
            if(obj.ContainsKey("userId")||!obj.ContainsKey("tabs"))throw new Exception("Unexpected guide shape");
            Console.WriteLine("PASS public guide / tabs="+((object[])obj["tabs"]).Length);
        }
        Console.WriteLine("PASS URL restrictions");
    }
}

using System;
using System.Collections.Generic;
using System.IO;
using System.Net;
using System.Text;
using System.Text.RegularExpressions;
using System.Web.Script.Serialization;

// Anonymous, read-only transport. No browser profile, cookies, redirects or user URLs.
static class Guide {
    const string Api = "https://zonai.skland.com/web/v1/game/garrison/guide/info?guideId=";
    static readonly Regex Link = new Regex(
        @"(?<![A-Za-z0-9_/?=.@%-])https://game\.skland\.com/arknights/stronghold-guide/detail\?([A-Za-z0-9_~.=&%+-]+)",
        RegexOptions.IgnoreCase | RegexOptions.CultureInvariant, TimeSpan.FromMilliseconds(200));

    public static string Id(string text) {
        if (String.IsNullOrWhiteSpace(text) || text.Length > 16384)
            throw new FormatException("请粘贴一条森空岛公开攻略链接。");
        var links = Link.Matches(text);
        if (links.Count != 1) throw new FormatException("需要一条 game.skland.com 的卫戍攻略详情链接。");
        string id = null;
        foreach (string pair in links[0].Groups[1].Value.Split('&')) {
            if (!pair.StartsWith("guideId=", StringComparison.Ordinal)) continue;
            string value = pair.Substring(8);
            if (id != null || !Regex.IsMatch(value, @"^[1-9][0-9]{0,21}$"))
                throw new FormatException("攻略编号无效或重复。");
            id = value;
        }
        if (id == null) throw new FormatException("链接缺少 guideId。");
        return id;
    }
    public static string Fetch(string text) {
        string id = Id(text);
        var req = (HttpWebRequest)WebRequest.Create(Api + id + "&hostNeedEditing=true");
        req.Method = "GET";
        req.Accept = "application/json";
        req.Referer = "https://game.skland.com/";
        req.Headers["Origin"] = "https://game.skland.com";
        req.AutomaticDecompression = DecompressionMethods.GZip | DecompressionMethods.Deflate;
        req.AllowAutoRedirect = false;
        req.UseDefaultCredentials = false;
        req.CookieContainer = null;
        req.Timeout = 12000;
        req.ReadWriteTimeout = 12000;
        try {
            using (var response = (HttpWebResponse)req.GetResponse()) {
                if (response.StatusCode != HttpStatusCode.OK)
                    throw new InvalidDataException("公开攻略未返回内容，请粘贴攻略正文。");
                using (var stream = response.GetResponseStream())
                using (var buffer = new MemoryStream()) {
                    byte[] block = new byte[8192];
                    int n;
                    while ((n = stream.Read(block, 0, block.Length)) != 0) {
                        if (buffer.Length + n > 2097152) throw new InvalidDataException("攻略返回内容过大。");
                        buffer.Write(block, 0, n);
                    }
                    return SelectGuide(Encoding.UTF8.GetString(buffer.ToArray()), id);
                }
            }
        } catch (WebException) {
            throw new IOException("森空岛公开攻略暂时无法读取，请稍后重试或粘贴攻略正文。");
        }
    }

    static object Get(object row, string key) {
        var dict = row as Dictionary<string, object>;
        object value;
        return dict != null && dict.TryGetValue(key, out value) ? value : null;
    }
    static string SelectGuide(string text, string id) {
        var json = new JavaScriptSerializer { MaxJsonLength = 2097152, RecursionLimit = 64 };
        object result;
        try { result = json.DeserializeObject(text); }
        catch (ArgumentException) { throw new InvalidDataException("未取得有效攻略，请粘贴正文。"); }
        object guide = Get(Get(Get(result, "data"), "guide"), "guide");
        if (Convert.ToString(Get(result, "code")) != "0" || Convert.ToString(Get(guide,"guideId")) != id || Get(guide,"tabs") == null)
            throw new InvalidDataException("该攻略暂时不可公开读取，请改用攻略 JSON 或正文。");
        var selected = new Dictionary<string,object>();
        foreach (var field in new[]{"title","strategyIds","tabs","seasonId","versionId"})
            selected[field]=Get(guide,field);
        return json.Serialize(selected);
    }
}

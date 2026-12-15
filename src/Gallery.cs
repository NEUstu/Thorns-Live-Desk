using System;
using System.IO;
using System.IO.Compression;
using System.Text.RegularExpressions;

// The GitHub Windows archive stores the gallery in the same packs as the source.
// Local builds and unpacked portable copies can already contain the WebP files.
static class Gallery {
    static readonly Regex Picture = new Regex(
        @"\A(bosses|enemies|equipment|operators|skins|strategies)/([^/\\:]+\.webp)\z");

    internal static void Restore(string root) {
        string packs = Path.Combine(root, "resources");
        string art = Path.Combine(root, "assets");
        if (Directory.Exists(packs)) {
            long bytes = 0;
            int count = 0;
            foreach (var file in Directory.GetFiles(packs, "gallery-*.zip")) {
                using (var zip = ZipFile.OpenRead(file)) {
                    foreach (var entry in zip.Entries) {
                        var match = Picture.Match(entry.FullName);
                        if (!match.Success || match.Groups[2].Value.IndexOfAny(Path.GetInvalidFileNameChars()) >= 0 ||
                            entry.Length <= 0 || entry.Length > 4194304 || ++count > 10000 ||
                            (bytes += entry.Length) > 268435456)
                            throw new InvalidDataException("图鉴包内容异常，请重新完整解压便携包。");
                        string dir = Path.Combine(art, match.Groups[1].Value);
                        string dest = Path.Combine(dir, match.Groups[2].Value);
                        if (File.Exists(dest)) continue;
                        Directory.CreateDirectory(dir);
                        if ((File.GetAttributes(dir) & FileAttributes.ReparsePoint) != 0 ||
                            (File.GetAttributes(art) & FileAttributes.ReparsePoint) != 0)
                            throw new IOException("请将便携包解压到普通文件夹。");
                        // An interrupted first launch must never leave a partial image.
                        string temp = Path.Combine(dir, Path.GetRandomFileName());
                        try {
                            entry.ExtractToFile(temp, false);
                            File.Move(temp, dest);
                        } finally {
                            if (File.Exists(temp)) File.Delete(temp);
                        }
                    }
                }
            }
            if (count != 1402)
                throw new InvalidDataException("图鉴包不完整，请重新解压整个下载文件。");
        }
        if (!File.Exists(Path.Combine(art, "operators", "棘刺.webp")))
            throw new FileNotFoundException("未找到图鉴，请先将便携包完整解压到可写文件夹。");
    }
}

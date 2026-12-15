"""Build size-reduced vision references from local game data and portraits (development only)."""
import json
from pathlib import Path
from PIL import Image
import base64

base = Path(__file__).resolve().parents[1]
out = base / "vision"
out.mkdir(exist_ok=True)
code = (base / "web/db.js").read_text(encoding="utf8")
db = json.loads(code[code.index("{"):].strip().rstrip(";"))
maps = json.loads((base / "data/maps.json").read_text(encoding="utf8"))["boards"]
cost = {k["name"]: k.get("price") for k in db["ops"]}
cost.update({k["name"]: k.get("price", {}).get("normal") for k in db["gear"]})
names = {
    "ops": [x["name"] for x in db["ops"]],
    "gear": [x["name"] for x in db["gear"]],
    "covenants": [x["name"] for x in db["pacts"]],
    "bosses": [x["name"] for x in db["bosses"]],
    "enemies": "特异 飞行 频次 元素 持续 隐匿 折射 致命 复苏".split(),
    "maps": [x["name"] for x in maps],
    "cost": cost
}
portraits = {}
def signature(name, path):
    if not path.is_file(): return
    with Image.open(path) as src:
        image = src.convert("RGBA")
        rgb = Image.new("RGB",image.size,"white")
        rgb.paste(image,mask=image.getchannel("A"))
        raw = rgb.resize((16,16),Image.Resampling.BOX).tobytes()
        portraits.setdefault(name, set()).add(base64.b64encode(raw).decode("ascii"))

for op in db["ops"]:
    signature(op["name"], base / "assets/operators" / (op["name"] + ".webp"))
    for skin in op.get("skins", []):
        signature(op["name"], base / "assets/skins" / (skin["id"] + ".webp"))
for boss in db["bosses"]:
    signature(boss["name"], base / "assets/bosses" / (boss["enemyId"] + ".webp"))
print(len(portraits), sum(map(len,portraits.values())))
for file, data in (("names", names), ("portraits", {k:sorted(v) for k,v in portraits.items()})):
    (out / (file+".json")).write_text(json.dumps(data, ensure_ascii=False, separators=(",",":")),encoding="utf8")

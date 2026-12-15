"""Extract the reference alpha planes and digit masks. No game process is needed."""
from pathlib import Path
from base64 import b64encode
import json
from PIL import Image

root = Path(__file__).resolve().parents[1]
assets = root.parent / "Garrison/modules/stronghold"
def read(name):
    return json.loads((assets / "data" / name).read_text(encoding="utf8"))

icons = {}
for name, file in read("covenant_ids.json").items():
    with Image.open(assets / "ui/assets/game/bond" / (file + ".png")) as image:
        # Crests share one physical scale, including the extra-wide ones.
        size = (2 * round(image.width / 5), 2 * round(image.height / 5))
        symbol = image.getchannel("A").resize(size, Image.Resampling.LANCZOS)
        alpha = Image.new("L", (40, 40))
        alpha.paste(symbol, (20 - symbol.width // 2, 20 - symbol.height // 2))
        icons[name] = b64encode(alpha.tobytes()).decode("ascii")
digits = read("covenant_bar_digits.json")
assert all(len(t["pixels"]) == 32 * 28 for t in digits)
out = root / "vision/layers.json"
out.write_text(json.dumps(dict(icons=icons, digits=digits), ensure_ascii=False, separators=(",", ":")), encoding="utf8")

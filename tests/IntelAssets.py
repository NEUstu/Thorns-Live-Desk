"""Extract 16 x 16 luminance features from the project's 61 strategy badges."""
import base64
import json
from pathlib import Path

from PIL import Image

root = Path(__file__).resolve().parents[1]
script = (root / "web/db.js").read_text(encoding="utf8")
db = json.loads(script[script.index("{"):].strip().rstrip(";"))

def features(strategy):
    with Image.open(root / "assets/strategies" / (strategy + ".webp")) as badge:
        assert badge.mode == "RGBA" and badge.size == (96, 96)
        sums = [0] * 256
        for y in range(96):
            for x in range(96):
                r, g, b, alpha = badge.getpixel((x, y))
                # Under transparent strokes the HUD button is dark teal.
                sums[(y // 6) * 16 + x // 6] += alpha * (r + 2 * g + b) + (255 - alpha) * 210
    data = bytes(round(v / (4 * 255 * 36)) for v in sums)
    return base64.b64encode(data).decode("ascii")

out = {
    "strategies": [
        {"id": s["id"], "name": s["name"], "pixels": features(s["id"])}
        for s in db["strategies"]
    ],
    "enemies": list(dict.fromkeys(e["name"] for e in db["enemies"])),
}
(root / "vision/intel.json").write_text(
    json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf8"
)
print(len(out["strategies"]), "strategies,", len(out["enemies"]), "unique enemies")

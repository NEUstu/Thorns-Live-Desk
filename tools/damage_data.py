"""Extract only game records from the user's existing offline season snapshot.

Never evaluates JavaScript. Combat algorithms and UI are authored in web/damage.js.
"""
from pathlib import Path
import hashlib
import json
import re
import sys

ROOT = Path(__file__).resolve().parents[1]


def pick(record, fields):
    return {field: record[field] for field in fields.split() if field in record}


def operator(row):
    item = pick(row, "id charId tier name profession branch position category trust tokens replacementFor")
    names = {"char_618_acrbot": "暴躁铁皮", "char_1037_amiya3": "阿米娅", "char_616_pithst": "Pith（优等生）"}
    item["name"] = names.get(row["id"], row["name"].replace("（卫戍协议）", ""))
    item["modules"] = []
    for mod in row["modules"]:
        levels = [{"stats": level["stats"], "effects": [
            pick(e, "slot potential description params") for e in level["effects"]]}
                  for level in mod["levels"]]
        item["modules"].append(dict(id=mod["id"], name=mod["name"], levels=levels))
    item["potentials"] = [
        {"text": pot["text"], "bonus": {a["attributeType"]: a["value"]
         for a in (pot.get("params") or {}).get("attributeModifiers", [])}}
        for pot in row["potentials"]
    ]
    item["forms"] = []
    for form in row["states"].values():
        snapshot = pick(form, "panel slots defaultSkill moduleLevel module phase actualLevel bonds")
        snapshot["skills"] = [pick(skill, "index name level description activation recovery spCost initialSp duration params")
                              for skill in form["skills"]]
        snapshot["talents"] = []
        for group in form["talents"]:
            options = [t for t in group if int(t["condition"]["phase"].split("_")[-1]) < form["phase"]
                       or (int(t["condition"]["phase"].split("_")[-1]) == form["phase"]
                           and t["condition"]["level"] <= form["actualLevel"])]
            snapshot["talents"].append([pick(t, "potential description name params") for t in options])
        item["forms"].append(snapshot)
    return item


def build(input_file, table_path):
    html = input_file.read_bytes()
    data = json.loads(re.search(rb'<script type="application/json" id="season-data">(.*?)</script>', html, re.S)[1])
    table = json.loads(table_path.read_bytes())["activity"]["AUTOCHESS"]
    version = data["meta"]["id"]
    season = table[data["meta"]["season"]][version]
    if set(season["trapChessDataDict"]) != {g["id"] for g in data["equipment"]}:
        raise ValueError("装备状态与活动表不匹配")
    if set(season["bandDataListDict"]) != {g["id"] for g in data["strategies"]}:
        raise ValueError("策略与活动表不匹配")
    db = {
        "version": version, "asOf": data["meta"]["date"],
        "source": {
            "activity": "https://github.com/Kengxxiao/ArknightsGameData/blob/master/zh_CN/gamedata/excel/activity_table.json",
            "records": "https://github.com/han-homo/Arknights-Covenant-Calculator/tree/0e07cdda9417ba82b0240e33a727789db17c03d7",
            "snapshotSha256": hashlib.sha256(html).hexdigest(),
        },
        "ops": [operator(row) for row in data["operators"] + data["customCandidates"]],
        "enemies": [pick(row, "id name level group boss hpByMode panel airborne elite") for row in data["enemies"]],
        "gear": [pick(row, "id name description quality consumable upgrade fuseWith fuseResult grantsBond effects")
                 for row in data["equipment"]],
        "bonds": [pick(row, "id name category minimum condition stackable description effects") for row in data["bonds"]],
        "strategies": [pick(row, "id name description unavailableModes") for row in data["strategies"]],
        "tokens": [pick(row, "id name trait phases panels offenseData") for row in data["tokens"].values()],
        "modes": [pick(row, "id name inactiveBonds") for row in data["modes"]],
        "cultivation": data["cultivation"],
    }
    dest = ROOT / "data" / "damage.json"
    dest.parent.mkdir(exist_ok=True)
    dest.write_text(json.dumps(db, ensure_ascii=False, separators=(",", ":"), allow_nan=False), encoding="utf-8")
    print(dest, dest.stat().st_size, {k: len(v) for k, v in db.items() if isinstance(v, list)})


if __name__ == "__main__":
    local = ROOT.parent / "Garrison"
    build(Path(sys.argv[1]) if len(sys.argv) > 1 else local / "modules/dps/index.html",
          Path(sys.argv[2]) if len(sys.argv) > 2 else local / "cache/activity_table.json")

"""Build the board's local game data. Reads only public JSON data, no upstream code."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT.parent / "Garrison/modules/stronghold/data"


def read(name):
    return json.loads((SRC / (name + ".json")).read_bytes())


def paths(routes):
    return [{"kind": "boss" if r["boss"] else r["motion"], "approx": r["approx"],
             "lines": [[[p["col"], p["row"]] for p in line] for line in r["segments"]]}
            for r in routes]


def build():
    terrain = read("garrison_maps")
    encounters = read("garrison_spawns")
    stages = read("garrison_routes")
    units = read("operator_profiles")
    deployment = read("operator_deployment")["entries"]
    tokens = read("summons")["summons"]
    gear = read("equipment_effects")
    boards = []
    for board in terrain["maps"]:
        levels = stages["maps"][board["id"]]["levels"]
        boards.append({**board, "paths": {k: paths(v["routes"]) for k, v in levels.items()}})
    data = {
        "season": units["season"],
        "source": ["Kengxxiao/ArknightsGameData", "LBEILC/StrongholdAssistant v1.4.1",
                   "https://www.lubiao.wiki/tools/garrison-spawn-preview"],
        "notice": [encounters["_notice"], encounters["_modificationNotice"],
                   "Thorns 将静态游戏数据重新整理为棋盘、路线、敌人和干员范围索引。"],
        "boards": boards,
        "equipment": {name: {k: value for k, value in e["normal"].items()
                            if k in ("atk", "def", "hp", "aspd", "extraArts", "extraTrue", "regenFlat")}
                      for name, e in gear.items()},
        "summons": [{k: v[k] for k in ("owners", "name", "baseBlock", "dynamicBlock",
                                         "hp", "defense", "resistance")} for v in tokens],
        "units": {k: {"normal": v["normalRange"], "elite": v["eliteRange"],
                      "cost": [deployment[k][form]["cost"][0] for form in ("normal","elite")]
                              if k in deployment else [None, None],
                      "block": v["blockCount"], "position": v["position"], "class": v["profession"]}
                  for k, v in units["operators"].items()},
        "ranges": units["ranges"],
        "battles": stages["battles"],
        **{k: encounters[k] for k in ["modes", "inactive", "rounds", "endgame", "enemies", "buffs"]},
    }
    target = ROOT / "data/maps.json"
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf8")
    print(len(boards), "maps,", len(data["units"]), "unit ranges,", target.stat().st_size, "bytes")


if __name__ == "__main__":
    build()

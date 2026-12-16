"""Optional second-source audit. Input: PKHeX.Core/Resources/text at REV."""
import argparse
from collections import defaultdict
import json
import re
from pathlib import Path

from build import DATA, export, multilingual, norm, unpack
from fetch import CACHE, checked, read_lock, write

REV = "95a9d43196354e62679eab04b0ae37ea67dfb9be"
URL = f"https://github.com/kwsch/PKHeX/tree/{REV}/PKHeX.Core/Resources/text"
GAMES = {"1": "gg hgss rsefrlg", "2": "hgss gsc", "3": "rsefrlg xy", "4": "bdsp hgss",
         "5": "bw2", "6": "xy", "7": "sm", "8": "swsh", "9": "la", "10": "sv"}
LANGS = ["en", "zh-Hans", "zh-Hant", "ja"]


def load(path, name):
    columns = []
    for lang in LANGS:
        filename = f"text_{name}_{lang}.txt"
        file, = path.rglob(filename)
        columns.append(file.read_text("utf-8-sig").splitlines())
    result = defaultdict(list)
    for line, names in enumerate(zip(*columns, strict=True)):
        if names[0] and names[1]:
            result[norm(names[0])].append((line, *names[1:]))
    return result


def place_matches(games, region, name):
    # The gen 6 list switches from Kalos to Hoenn at Littleroot Town (zero-based 170).
    if not name or name == "???":
        return
    sea = re.fullmatch(r"Sea Route (\d+)", name)
    key = norm(name[4:] if sea else name)
    for game in GAMES.get(region, "").split():
        if game == "xy" and region == "3" and games["rsefrlg"].get(key):
            # Original Hoenn labels already cover this name. Remakes add suffixes.
            continue
        for candidate in games[game].get(key, []):
            if game == "xy" and (region == "3") != (candidate[0] >= 170):
                continue
            # In this revision the Kalos label for Pokémon League says 宝可梦乐园.
            if game == "xy" and key == "pokémon league" and candidate[1] != "宝可梦联盟":
                continue
            if sea and norm(candidate[1]) != sea[1] + "号水路":
                continue
            yield game, *candidate


def compare(path):
    lock = read_lock()
    def raw(k):
        return unpack(checked(CACHE / (k + ".csv"), lock[k]))
    games = {g: load(path, g + "_00000") for g in sorted(set(" ".join(GAMES.values()).split()))}
    if games["xy"]["littleroot town"][0][0] != 170:
        raise ValueError("请重新核对第六世代地区分界")
    regions = {r["id"]: r["region_id"] for r in raw("locations")}
    places = []
    for key, row in multilingual(raw("location_names")):
        region = regions[key]
        if not row["en"] or row["zh"]:
            continue
        candidates = list(place_matches(games, region, row["en"]))
        if len({norm(c[2]) for c in candidates}) != 1:
            continue
        game, line, zh, hant, ja = candidates[0]
        places.append(dict(id=key, region_id=region, en=row["en"], zh=zh, zh_hant=hant,
                           ja=ja, game=game, line=line+1))
    matches = {"source": URL, "base": lock, "matched": {}, "conflicts": [], "missing": []}
    for table, kind in (("moves","move"), ("abilities","ability"), ("items","item"), ("natures","nature")):
        lookup = load(path, table.title())
        ids = []
        for key, row in multilingual(raw(kind+"_names")):
            entries = lookup.get(norm(row["en"]), [])
            values = {norm(c[1]) for c in entries}
            if not row["zh"] and len({c[1:] for c in entries}) == 1:
                matches["missing"].append([table, key, row["en"], *entries[0]])
            if not values or not row["zh"]:
                continue
            if norm(row["zh"]) in values:
                ids.append(int(key))
            else:
                matches["conflicts"].append([table, key, row["en"], row["zh"], sorted(values)])
        matches["matched"][table] = sorted(ids)
    print("地点补充",len(places), "中英组合命中", {k:len(v) for k,v in matches["matched"].items()}, matches["conflicts"])
    write(DATA / "locations.csv", export(places))
    write(DATA / "matches.json", (json.dumps(matches, ensure_ascii=False) + "\n").encode())


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("path", type=Path)
    compare(parser.parse_args().path)

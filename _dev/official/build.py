"""Build reproducible UTF-8 CSV files from pinned data, no network access."""
import argparse
import csv
import io
import json
import unicodedata
from collections import Counter, defaultdict
from fetch import HERE, TABLES, CACHE, checked, digest, read_lock, write

DATA = HERE / "evidence"
FIELDS = ["id", "en", "zh", "zh_hant", "ja", "status", "source"]
LANGS = {"en": "9", "zh": "12", "zh_hant": "4", "ja": "11"}


def norm(word):
    return " ".join(unicodedata.normalize("NFKC", word).casefold().replace("’", "'").split())


def unpack(raw):
    return list(csv.DictReader(io.StringIO(raw.decode("utf-8-sig"))))


def export(rows):
    stream = io.StringIO()
    writer = csv.DictWriter(stream, list(rows[0]), lineterminator="\n")
    writer.writeheader()
    writer.writerows(rows)
    return stream.getvalue().encode("utf-8")


def multilingual(rows, column="name"):
    lookup = defaultdict(dict)
    for row in rows:
        key = next(iter(row.values()))
        lang = row["local_language_id"]
        if lang in lookup[key]:
            raise ValueError(f"duplicate {key}/{lang}")
        lookup[key][lang] = row[column].strip()
    for key, words in lookup.items():
        if not words.get("11"):
            words["11"] = words.get("1", "")
        yield key, {k: words.get(v, "") for k, v in LANGS.items()}


def record(key, names, **extra):
    return dict(id=key, **names, status="第三方" if names["zh"] else "缺简中",
                source="PokeAPI", **extra)


def verify(row, name, url):
    if not name or norm(row["zh"]) != norm(name):
        raise ValueError(f"官网名称冲突 {row} / {name}")
    row.update(zh=name, status="官网核对", source="PokeAPI " + url)


def dex_url(num):
    return f"https://dex.pokemon.cn/play/pokedex/{int(num):04d}"


def build():
    lock = read_lock()
    raw = {k: unpack(checked(CACHE / (k + ".csv"), v)) for k, v in lock.items()}
    languages = {r["id"]: r["identifier"] for r in raw["languages"]}
    assert [languages[i] for i in ("9","12","4","11","1")] == ["en","zh-hans","zh-hant","ja","ja-hrkt"]
    dex = unpack((DATA / "dex.csv").read_bytes())
    base = {x["species_id"]: x for x in dex if x["sub_id"] == "0"}
    types = {v for x in dex for v in x["types"].split(",")}
    output = {}
    for table, kind in TABLES.items():
        source = raw[kind + "_names"]
        names = dict(multilingual(source))
        details = {x["id"]: x for x in raw[table]} if table in ("items", "locations") else {}
        subtitles = {(x["location_id"], x["local_language_id"]): x["subtitle"]
                     for x in source if table == "locations"}
        rows = []
        for key in sorted(names, key=int):
            row = record(key, names[key])
            if table == "pokemon":
                verify(row, base[key]["zh"], dex_url(key))
            elif table == "types" and row["zh"] in types:
                match = next(x for x in dex if row["zh"] in x["types"].split(","))
                verify(row, row["zh"], dex_url(match["species_id"]))
            elif table in ("items", "locations"):
                row["slug"] = details[key]["identifier"]
                if table == "locations":
                    row["region_id"] = details[key]["region_id"]
                    row["subtitle_en"] = subtitles.get((key, "9"), "")
                    row["subtitle_zh"] = subtitles.get((key, "12"), "")
            rows.append(row)
        output[table] = rows
    if set(base) != {x["id"] for x in output["pokemon"]}:
        raise ValueError("图鉴编号范围有变化，请核对")
    species = {x["id"]: x for x in output["pokemon"]}
    output["forms"] = build_forms(raw, species, dex)
    supplement(output)
    output["items"].extend(unpack((DATA / "items.csv").read_bytes()))
    output["terms"].extend(unpack((DATA / "terms.csv").read_bytes()))
    evidence = unpack((DATA / "verified.csv").read_bytes())
    for i, stat in enumerate(("HP", "攻击", "防御", "特攻", "特防", "速度")):
        verify(output["terms"][i], stat, dex_url("100"))
    for entry in evidence:
        row, = (r for r in output[entry["table"]] if r["id"] == entry["id"])
        if row["en"] != entry["en"] or norm(row["zh"]) != norm(entry["zh"]):
            raise ValueError(f"证据与底表冲突 {entry}")
        row.update(zh=entry["zh"], status=entry["status"], source="PokeAPI " + entry["url"])
    apply_review(output)
    return output


def apply_review(output):
    """Apply the fixed review list, requiring an explicit decision for each original key."""
    def read(name):
        return unpack((DATA / ("review-" + name + ".csv")).read_bytes())
    rows = {(t, r["id"]): r for t, group in output.items() for r in group}
    original = read("base")
    remaining = {(x["table"], x["id"]) for x in original}
    if len(remaining) != 432 or len(original) != len(remaining):
        raise ValueError("首版复核名单应有 432 个不同编号")
    for ref in original:
        row = rows[ref["table"], ref["id"]]
        if any(row.get(k, "") != ref[k] for k in ("en", "zh", "slug", "status")):
            raise ValueError(f"底表变化，请核实旧裁定 {ref}")
    for table in ("forms", "locations", "abilities", "items", "regions"):
        for row in output[table]:
            row["note"] = ""
    for block in ("places-items", "forms", "abilities"):
        for ref in read(block):
            key = (ref["table"], ref["id"])
            if key not in remaining or not ref["source"] or not ref["note"]:
                raise ValueError(f"复核对象重复、超出范围或缺少依据 {key}")
            remaining.remove(key)
            row = rows[key]
            for col in LANGS:
                if ref[col] and row[col] and norm(ref[col]) != norm(row[col]):
                    raise ValueError(f"原名与补录不一致 {key} {col}")
                row[col] = row[col] or ref[col]
            row.update(status=ref["status"], source=ref["source"], note=ref["note"])
    if remaining:
        raise ValueError(f"尚未覆盖的首版记录 {sorted(remaining)}")


def supplement(output):
    audit = json.loads((DATA / "matches.json").read_text("utf8"))
    if audit["base"] != read_lock():
        raise ValueError("多语底表已经变化，须先重新执行 compare.py")
    for table, ids in audit["matched"].items():
        keys = set(ids)
        for row in output[table]:
            if int(row["id"]) in keys:
                row.update(status="双源一致", source="PokeAPI PKHeX")
    for table, key, en, zh, alternatives in audit["conflicts"]:
        row, = (r for r in output[table] if r["id"] == key)
        if (en, zh) != (row["en"], row["zh"]):
            raise ValueError(f"请重新核对冲突 {row}")
        row.update(status="有分歧", source="PokeAPI PKHeX=" + "/".join(alternatives))
    for table, key, en, index, zh, hant, ja in audit["missing"]:
        row, = (r for r in output[table] if r["id"] == key)
        if row["en"] != en or row["zh"]:
            raise ValueError(f"补录项与底表不符 {row}")
        row.update(zh=zh, zh_hant=row["zh_hant"] or hant, ja=row["ja"] or ja,
                   status="第三方补录", source=f"PokeAPI PKHeX/{table.title()}:{index + 1}")
    places = {r["id"]: r for r in output["locations"]}
    for entry in unpack((DATA / "locations.csv").read_bytes()):
        row = places[entry["id"]]
        if row["zh"] or any(row[k] != entry[k] for k in ("region_id", "en")):
            raise ValueError(f"地点映射发生变化 {entry}")
        for k in ("zh", "zh_hant", "ja"):
            row[k] = row[k] or entry[k]
        row.update(status="地点补录", source=f"PokeAPI PKHeX/{entry['game']}:{entry['line']}")


def build_forms(raw, species, dex):
    # The official dex sub-id and the PokeAPI form id are different numbering systems.
    lookup = {p["id"]: p["species_id"] for p in raw["pokemon"]}
    full = dict(multilingual(raw["pokemon_form_names"], "pokemon_name"))
    labels = dict(multilingual(raw["pokemon_form_names"], "form_name"))
    by_label = defaultdict(list)
    for entry in dex:
        if entry["label"] or entry["sub_id"] != "0":
            by_label[entry["species_id"], norm(entry["label"] or entry["zh"])].append(entry)
    result = []
    # Regional/compound names sometimes share a form label in PokeAPI.
    aliases = {
        "darmanitan-galar-zen": "伽勒尔的样子/达摩模式",
        "toxtricity-amped-gmax": "高调的样子/超极巨化的样子",
        "toxtricity-low-key-gmax": "低调的样子/超极巨化的样子",
        "urshifu-single-strike-gmax": "一击流／超极巨化的样子",
        "urshifu-rapid-strike-gmax": "连击流／超极巨化的样子",
        "kyogre-primal": "原始盖欧卡", "groudon-primal": "原始固拉多",
        "tauros-paldea-combat-breed": "帕底亚的样子／斗战种",
        "tauros-paldea-blaze-breed": "帕底亚的样子／火炽种",
        "tauros-paldea-aqua-breed": "帕底亚的样子／水澜种",
    }
    for form in sorted(raw["pokemon_forms"], key=lambda r: int(r["id"])):
        key = form["id"]
        if key not in labels and not form["form_identifier"]:
            continue
        sid = lookup[form["pokemon_id"]]
        words = {k: full.get(key, {}).get(k) or labels.get(key, {}).get(k, "") for k in LANGS}
        row = record(key, words, species_id=sid, slug=form["identifier"],
                     species_en=species[sid]["en"], species_zh=species[sid]["zh"], dex_sub_id="")
        slug = row["slug"]
        if slug in aliases or (slug.endswith("-gmax") and (sid, "超极巨化的样子") in by_label):
            row["zh"] = aliases.get(slug, "超极巨化的样子")
        matches = by_label[sid, norm(row["zh"])]
        if slug in aliases and len(matches) != 1:
            raise ValueError(f"无法核对形态 {slug}")
        if len(matches) == 1:
            x = matches[0]
            verify(row, x["label"] or x["zh"], dex_url(sid))
            row["dex_sub_id"] = x["sub_id"]
        result.append(row)
    # Missing from the PokeAPI forms table; do not invent a numeric form id.
    for x in dex:
        if x["sub_id"] == "0" or any((r["species_id"], r["dex_sub_id"]) ==
                                    (x["species_id"], x["sub_id"]) for r in result):
            continue
        sid = x["species_id"]
        result.append(dict(id=f"dex-{sid}-{x['sub_id']}", en="", zh=x["label"] or x["zh"],
                           zh_hant="", ja="", status="官网核对", source=dex_url(sid),
                           species_id=sid, slug="", species_en=species[sid]["en"],
                           species_zh=species[sid]["zh"], dex_sub_id=x["sub_id"]))
    return result


def save_tables(output, directory, check=False):
    files = {}
    for table, rows in output.items():
        if not rows or len({x["id"] for x in rows}) != len(rows):
            raise ValueError(f"编号重复或空表 {table}")
        files[table + ".csv"] = export(rows)
    # Publish the checksums last, so readers can detect a partially updated set.
    hashes = {table: digest(files[table + ".csv"]) for table in output}
    files["generated.json"] = (json.dumps(hashes, indent=2) + "\n").encode("utf8")
    for name, data in files.items():
        path = directory / name
        if check:
            if not path.exists() or path.read_bytes().replace(b"\r\n", b"\n") != data:
                raise ValueError(f"重新生成的内容不同 {path.name}")
        else:
            write(path, data)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="compare without writing")
    args = parser.parse_args()
    output = build()
    save_tables(output, HERE, args.check)
    for table, rows in output.items():
        print(table, len(rows), dict(Counter(x["status"] for x in rows)))


if __name__ == "__main__":
    main()

"""Read-only lookup and QA for the translation team. Run check.py -h for options."""
import argparse
from collections import Counter, defaultdict
import csv
import json
import re
from pathlib import Path

from build import FIELDS, norm, unpack
from fetch import HERE, TABLES, digest

ROOT = HERE.parent.parent
TABLE_NAMES = [*TABLES, "forms", "characters"]
PROJECT = {"机制", "角色", "合并", "设定"}
PENDING = {"缺简中", "有分歧", "待核实", "内部标识"}
REFERENCE = {"外传参考", "百科参考", "来源标签", "组合标签", "形态标签", "旧作参考"}


def glossary_pairs(path):
    """Index only labelled Chinese/English pairs, including multi-column tables."""
    header, section = [], ""
    for n, line in enumerate(path.read_text("utf-8-sig").splitlines(), 1):
        if line.startswith("#"):
            section = line.lstrip("# ").strip()
        if not line.startswith("|"):
            header = []
            continue
        cells = [x.strip().replace("**", "").strip("`") for x in line.strip("|").split("|")]
        if cells[:2] == ["中文", "英文"] or cells == ["旧译", "现用（官中）", "英文"]:
            header = cells
            continue
        if not header or re.fullmatch("[-: ]+", cells[0]):
            continue
        for j in range(min(len(header), len(cells)) - 1):
            if header[j:j+2] not in (["中文", "英文"], ["现用（官中）", "英文"]):
                continue
            zh, en = cells[j:j+2]
            if not zh or not en or en.startswith("—"):
                continue
            note = "　".join(x for k,x in zip(header, cells)
                              if k in ("说明", "用途", "出处", "核对依据", "类型", "效果") and x)
            if header[0] == "旧译":
                note = f"旧译「{cells[0]}」已停用。"
            yield dict(id=f"L{n}-{j//2+1}", zh=zh, en=en, status="项目术语",
                       source=f"{path.name} 第 {n} 行", area=section, note=note,
                       zh_hant="", ja="")


def decisions():
    path = HERE.parent / "译名例外表.md"
    for i, line in enumerate(path.read_text("utf8").splitlines(), 1):
        if not line.startswith("|") or line.startswith(("| 类别", "|---")):
            continue
        kind, en, zh, status, note = [s.strip() for s in line.strip("|").split("|")]
        if kind not in {*TABLE_NAMES, *PROJECT} or not all([en, zh, status, note]):
            raise ValueError(f"{path}:{i} 例外条目格式不正确")
        yield dict(table=kind, en=en, zh=zh, status=status, note=note)


class Database:
    def __init__(self):
        self.tables = {}
        self.index = defaultdict(list)
        hashes = json.loads((HERE / "generated.json").read_text("utf8"))
        if set(hashes) != set(TABLE_NAMES) - {"characters"}:
            raise ValueError("生成表清单有变化，请重新执行 build.py")
        for table in TABLE_NAMES:
            path = HERE / (table + ".csv")
            if not path.exists():
                raise ValueError(f"未找到 {path.name}，请恢复文件")
            data = path.read_bytes().replace(b"\r\n", b"\n")
            if table in hashes and digest(data) != hashes[table]:
                raise ValueError(f"{path.name} 内容不完整或有改动，请先检查差异，再执行 build.py")
            rows = unpack(data)
            if not rows:
                raise ValueError(f"{table} 空表")
            self.tables[table] = rows
            seen = set()
            for r in rows:
                if (not set(FIELDS).issubset(r) or None in r or None in r.values()
                        or r["id"] in seen or not r["id"] or not r["source"] or not r["status"]
                        or (not r["zh"]) != (r["status"] in {"缺简中","内部标识","待核实"})):
                    raise ValueError(f"{table} 数据异常 {r}")
                seen.add(r["id"])
                if table == "characters" and (r.get("kind") not in {"人物", "组织"} or not r.get("area")):
                    raise ValueError(f"缺少人物或组织范围 {r['id']}")
                if r["en"]:
                    self.index[table, norm(r["en"])].append(r)
        self.glossary = list(glossary_pairs(HERE.parent / "术语表.md"))
        for r in self.glossary:
            self.index["glossary", norm(r["en"])].append(r)
        self.decisions = list(decisions())
        seen = set()
        for r in self.decisions:
            t, en = r["table"], norm(r["en"])
            if (t, en) in seen:
                raise ValueError(f"例外表同类重复 {t} {en}")
            seen.add((t, en))
            if t in {"机制","角色"} and not any(s["zh"] == r["zh"] for s in self.index["glossary", en]):
                raise ValueError(f"术语表缺少例外表的中英组合 {r}")
            if t in PROJECT:
                self.index[t, en].append(r)
            elif not any(x["zh"] == r["zh"] for x in self.index[t, en]):
                raise ValueError(f"项目裁定与专名库冲突 {r}")

    def compare(self, table, en, zh, record_id=""):
        candidates = self.index.get((table, norm(en)), [])
        if not candidates:
            return "待核", "未收录该英文或类别"
        if record_id:
            key = norm(record_id)
            if key.isdecimal():
                key = key.lstrip("0") or "0"
            candidates = [r for r in candidates if norm(r.get("id", "")) == key]
            if not candidates:
                return "待核", "表内编号与英文不匹配"
        valid = [r for r in candidates if r["status"] not in PENDING | {"暂用"}]
        if not valid:
            return "待核", " / ".join(r["status"] + " " + r["zh"] + " " + r.get("note", "") for r in candidates)
        options = {norm(r["zh"]) for r in valid}
        if len(options) > 1 or len(valid) != len(candidates):
            return "待核", "多义或缺译，请指定 id：" + " / ".join(
                f"{r.get('id', '')} {r['zh'] or r['status']}" for r in candidates)
        target = valid[0]["zh"]
        if any(r["status"] in REFERENCE for r in valid):
            return "仅参考", target
        return ("一致" if norm(zh) == norm(target) else "差异"), target

    def find(self, text, table):
        query = norm(text)
        found = []
        for t, rows in {**self.tables, "glossary":self.glossary}.items():
            if table and t != table:
                continue
            for r in rows:
                words = [norm(r.get(k, "")) for k in ("en", "zh", "zh_hant", "ja", "slug", "area", "kind")]
                if t == "forms":
                    words.extend([norm(r["species_zh"] + r["zh"]), norm(r["species_en"] + " " + r["en"])])
                if query == norm(r["id"]) or (query.isdecimal() and (query.lstrip("0") or "0") == r["id"]):
                    score = 0
                elif query in words:
                    score = 1
                elif any(query in w for w in words) or (
                        (r["status"] == "有分歧" or t == "glossary" and r["note"].startswith("旧译"))
                        and query in norm(r["note"])):
                    score = 2
                else:
                    continue
                extra = " ".join(["",r.get("kind",""), r.get("area","")]).rstrip()
                if t == "forms":
                    extra = f" #{r['species_id']} {r['species_zh']} {r['slug']}"
                if t == "locations":
                    extra = f" 地区 {r['region_id']} {r['slug']}"
                found.append((score, f"{t} {r['id']}{extra} | " +
                              " | ".join(r[k] or "—" for k in FIELDS[1:]) + " " + r.get("note", "")))
        for r in self.decisions:
            if (not table or r["table"] == table) and query in (norm(r["zh"]), norm(r["en"])):
                print("项目", *r.values())
        for _, line in sorted(found, key=lambda x: x[0]):
            print(line)
        if not found and not any(query in (norm(r["zh"]), norm(r["en"])) and
                                 (not table or table == r["table"]) for r in self.decisions):
            print("未收录。请核对类别、拼写和原书语境。")
            return 1
        return 0


def pairs(db, file):
    bad = total = 0
    with file.open(encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f)
        if not {"table", "en", "zh"} <= set(reader.fieldnames or []):
            raise ValueError("需要 table,en,zh 三列")
        for r in reader:
            total += 1
            if None in r or any(not (r[k] or "").strip() for k in ("table", "en", "zh")):
                print(f"{file.name}:{reader.line_num} 待核 列数不符或缺少类别、英文、简中")
                bad += 1
                continue
            status, target = db.compare(r["table"].strip(), r["en"], r["zh"], (r.get("id") or "").strip())
            bad += status != "一致"
            print(f"{file.name}:{reader.line_num}", status, r["table"], r["en"], r["zh"], "→", target)
        if total == 0:
            print(f"{file.name} 没有数据行")
            return 1
    return int(bad > 0)


# Glossary pairs with specific meanings unrelated to the homonymous game entry.
CONTEXT = {
    "生存类": {("Stealth", "潜行")}, "社交类": {("Charm", "取悦")},
    "等级": {("Champion", "冠军级")}, "角色创建": {("Pokédex", "图鉴")},
    "派生数值": {("Accuracy", "命中（值）"), ("Evasion", "闪避（值）")},
    "异常状态": {("Confusion", "混乱"), ("Poison", "中毒")},
}
# A valid alternative elsewhere in the book must not hide a swapped meaning.
SENSES = {
    "生存类": {"nature": "机制", "stealth": "机制"},
    "角色创建": {"nature": "角色"},
    "组织与设施": {"champion": "角色"},
    "等级": {"champion": "机制"},
    "属性": {"poison": "types"},
    "异常状态": {"poison": "机制", "confusion": "机制"},
}
OLD = re.compile("比雕|疯狂乱抓|空气斩|空氣斬|漂浮特性|剩饭|万能药|使用携带道具|机会骰|非反应类技能|自然技能|意志掷骰")
ICON = re.compile(r'<img [^>]*src="assets/img/((?:item|ball)-[\w-]+)\.webp"[^>]*>')


def site(db):
    issues, review = [], []
    icons, shared = {}, {}
    count = Counter()
    sources = sorted(ROOT.glob("[0-9][0-9]-*.md")) + [
        ROOT / (p + ".md") for p in ("itemprice","icons","typechart","gm-screen","dice","appendix-glossary")
    ]
    glossary = HERE.parent / "术语表.md"
    names = {r["slug"]: r for r in db.tables["items"]}
    by_id = {r["id"]: r for r in names.values()}
    mapped = unpack((HERE / "icon-map.csv").read_bytes())
    aliases = {r["icon"]: r for r in mapped}
    if len(aliases) != len(mapped):
        raise ValueError("图标别名重复")
    # Explicit pair anchors avoid treating the correct Blissey or Mirror Coat as an error.
    contexts = {
        "01-marvelous-world": [("pokemon","Chansey","医疗室，{}")],
        "02-system-explained": [("pokemon","Blissey","就像{}一样"), ("pokemon","Voltorb","即将爆炸的{}")],
        "04-pokemon-battles": [
            ("moves","Mirror Move","大比鸟的{}"), ("pokemon","Pidgeot","{}的鹦鹉学舌"),
            ("moves","Morning Sun","日光束、{}"), ("moves","Air Slash","非反应类招式“{}”"),
            ("abilities","Levitate","具备{}特性"), ("moves","Fury Swipes","喵喵的{}"),
            ("items","Revive","{}可使昏厥者"), ("items","Full Heal","仅{}、"),
            ("terms","Held Item","使用{}"), ("items","Leftovers","树果或「{}」")],
    }
    for p in sources + [glossary]:
        text = p.read_text("utf-8-sig")
        heading = ""
        for t, en, template in contexts.get(p.stem, []):
            expected = db.index[t, norm(en)][0]["zh"]
            if template.format(expected) not in text:
                issues.append(f"{p.name} 请复核 {en} 示例或更新定位句 {template.format(expected)}")
            count["原书示例"] += 1
        for i, line in enumerate(text.splitlines(), 1):
            where = f"{p.name}:{i}"
            if line.startswith("#"):
                heading = line
            if p != glossary and (m := OLD.search(line)):
                review.append(f"{where} 检查旧称 {m[0]}")
            if p.stem == "03-character-creation" and (m := re.match(r"^### (\S+) ([A-Za-z]+)$", line)):
                if ("natures", norm(m[2])) in db.index:
                    count["性格"] += 1
                    status, target = db.compare("natures", m[2], m[1])
                    if status != "一致":
                        issues.append(f"{where} {m[2]} {m[1]} → {target}")
            if p in (glossary, ROOT/"appendix-glossary.md") and line.startswith("|"):
                cells = [s.strip().strip("*") for s in line.strip("|").split("|")]
                if len(cells) < 2:
                    continue
                for j in ([0, 2] if "属性" in heading and len(cells) == 4 else [0]):
                    zh, en = cells[j:j+2]
                    scope = next((m[norm(en)] for k,m in SENSES.items()
                                  if k in heading and norm(en) in m), None)
                    if scope:
                        count["指定语境"] += 1
                        status, target = db.compare(scope, en, zh)
                        if status != "一致":
                            issues.append(f"{where} {heading} {en} {zh} → {target}")
                        continue
                    tables = [t for t in TABLE_NAMES if t not in ("forms","locations")
                              and (t, norm(en)) in db.index]
                    if not tables:
                        continue
                    count["对照候选"] += 1
                    if any(k in heading and (en, zh) in v for k, v in CONTEXT.items()):
                        continue
                    if any(r["en"] == en and r["zh"] == zh for r in db.decisions):
                        continue
                    choices = [db.compare(t, en, zh) for t in tables]
                    if not any(status == "一致" or (status == "仅参考" and norm(zh)==norm(target))
                               for status, target in choices):
                        review.append(f"{where} 核对语境 {en} / {zh}，可查 {'、'.join(tables)}")
            if p.stem not in ("itemprice", "07-items"):
                continue
            for m in ICON.finditer(line):
                if not line.startswith("|"):
                    continue
                slug = m[1]
                alt = re.search(r'\balt="([^"]+)"', m[0])
                if not alt:
                    issues.append(f"{where} {slug} 缺少图标替代文字")
                    continue
                zh = alt[1]
                cell = re.sub(r"[*_]", "", line[m.end():].split("|")[0]).strip()
                if cell != zh and not cell.startswith((zh + "（", zh + "<br")):
                    issues.append(f"{where} 图标文字 {zh} 与正文 {cell} 不同")
                if icons.setdefault(slug, zh) != zh:
                    issues.append(f"{where} {slug} 名称与其他表不同")
                shared.setdefault(slug, set()).add(p.stem)
                alias = aliases.get(slug)
                key = slug[5:] + ("-ball" if slug.startswith("ball-") else "")
                if alias and not alias["item_id"]:
                    expected = alias["project_zh"]
                else:
                    item = by_id[alias["item_id"]] if alias else names.get(key)
                    if not item or item["status"] in PENDING | REFERENCE:
                        review.append(f"{where} 核对新图标或缺译 {slug} {zh}")
                        continue
                    expected = item["zh"]
                if norm(expected) != norm(zh):
                    issues.append(f"{where} {slug} {zh} / {expected}")
    if count["性格"] != len(db.tables["natures"]) or not icons:
        issues.append("性格或道具提取不足，请核对页面结构")
    for slug, pages in shared.items():
        if "07-items" in pages and "itemprice" not in pages:
            review.append(f"第七章图标 {slug} 未在价目表中找到")
    print(f"检查 {len(sources)} 页及内部术语表，{len(icons)} 个图标，其中 {sum(len(v)>1 for v in shared.values())} 个共用。", dict(count))
    print("需复查",len(review),"处，明确差异或定位失效",len(issues),"处")
    for item in issues:
        print(item)
    return issues, review


def review_rows(db):
    rows = {(t, r["id"]): r for t, records in db.tables.items() for r in records}
    for old in unpack((HERE / "evidence/review-base.csv").read_bytes()):
        yield old, rows[old["table"], old["id"]]


def export_review(db, path):
    with path.open("w", encoding="utf-8-sig", newline="") as f:
        out = csv.writer(f)
        out.writerow(["类别", "编号", "物种", "标识", "首版英文", "本轮英文", "首版简中", "本轮简中",
                      "首版状态", "核验状态", "依据与限制", "来源"])
        for old, r in review_rows(db):
            out.writerow([old["table"], old["id"], r.get("species_zh", ""), old["slug"],
                          old["en"], r["en"], old["zh"], r["zh"], old["status"],
                          r["status"], r["note"], r["source"]])


def needs_review(r):
    return r["status"] != "内部标识" and (r["status"] in PENDING or not r["en"])


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    action = ap.add_mutually_exclusive_group()
    action.add_argument("--find", help="名称或分类内编号")
    action.add_argument("--pairs", type=Path, help="中英核对 CSV")
    ap.add_argument("--table", choices=TABLE_NAMES + ["glossary"] + sorted(PROJECT))
    ap.add_argument("--report", type=Path, help="输出待复核 Markdown")
    args = ap.parse_args()
    db = Database()
    if args.find:
        return db.find(args.find, args.table)
    if args.pairs:
        return pairs(db, args.pairs)
    all_rows = [(t,r) for t,rows in db.tables.items() for r in rows]
    pending = [(t,r) for t,r in all_rows if needs_review(r)]
    internal = [(t,r) for t,r in all_rows if r["status"] == "内部标识"]
    refs = sum(r["status"] in REFERENCE for t,r in all_rows)
    print(len(db.tables), "张表", len(all_rows), "条记录", len(db.glossary), "条术语对照",
          len(db.decisions), "项例外与裁定")
    conflicts = sum(r["status"] == "有分歧" for t,r in pending)
    summary = (f"专名库待核 {len(pending)} 条，其中来源分歧 {conflicts} 条。"
               f"另有 {len(internal)} 条内部标识，无需补译。仅供参考的名称与标签共 {refs} 条。")
    print(summary, dict(Counter(t for t,r in pending)))
    issues, review = site(db)
    if args.report:
        args.report.parent.mkdir(exist_ok=True, parents=True)
        export_review(db, args.report.with_name("432条复核.csv"))
        lines = ["# 专名库核对结果", summary, "[首版 432 条复核明细](432条复核.csv)",
                 "## 差异或定位失效", *(issues or ["无"]),
                 "## 语境、扩充条目与图标待核", *(review or ["无"]),
                 "## 数据缺口与来源分歧", "这部分是数据库本身的待核记录，无需批量替换正文。"]
        for t,r in pending:
            lines.append(f"- **{r['en'] or r.get('slug','')}** （{t} {r['id']}）"
                         f"　{r['zh'] or '缺简中'}　{r.get('note','')}　{r['source']}")
        lines.append("## 项目暂用词")
        lines.extend(f"- {r['en']}　{r['zh']}　{r['note']}" for r in db.decisions if r["status"] == "暂用")
        lines.append("## 无独立译名的内部标识")
        for t,r in internal:
            lines.append(f"- {t} {r['id']}　{r.get('species_zh','')} {r['en'] or r.get('slug','')}　{r['note']}")
        args.report.write_text("\n\n".join(lines)+"\n", encoding="utf8")
    return int(bool(issues))


if __name__ == "__main__":
    raise SystemExit(main())

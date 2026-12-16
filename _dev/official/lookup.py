"""Build a self-contained, local reference without including it in site assets."""
import json
from check import Database, needs_review, review_rows
from fetch import HERE, write

TITLES = dict(pokemon="宝可梦", forms="形态", moves="招式", abilities="特性", items="道具",
              natures="性格", types="属性", regions="地区", locations="地点", characters="人物与组织",
              terms="通用词", glossary="项目术语", project="例外与裁定")


def main():
    db = Database()
    reviewed = {(old["table"], old["id"]) for old, _ in review_rows(db)}
    rows = [{**r, "table": t, "reviewed": (t, r["id"]) in reviewed, "pending": needs_review(r)}
            for t, records in db.tables.items() for r in records]
    rows.extend({**r, "table": "glossary"} for r in db.glossary)
    for r in db.decisions:
        rows.append({**r, "id": r["table"], "table": "project", "source": "译名例外表.md"})
    target = HERE.parent / "tmp" / "official" / "查词.html"
    target.parent.mkdir(parents=True, exist_ok=True)
    template = (HERE / "lookup.html").read_text("utf8")
    data = json.dumps([TITLES, rows], ensure_ascii=False, separators=(",",":")).replace("<", "\\u003c")
    write(target, template.replace("/*DATA*/", data).encode("utf8"))
    print(target)


if __name__ == "__main__":
    main()

"""Offline tests. No writes to chapters or the real source cache."""
import io
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import fetch
import build
import check
from build import save_tables, unpack
from check import Database, pairs, site


class NameTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.db = Database()

    def test_senses(self):
        for t, en, zh in [("pokemon","Chansey","吉利蛋"), ("pokemon","Blissey","幸福蛋"),
                          ("items","Revival Herb","复活草"), ("items","Revive","活力碎片"),
                          ("moves","Strength","怪力"), ("机制","Strength","力量"),
                          ("types","Psychic","超能力"), ("moves","Psychic","精神强念"),
                          ("items","Heavy Ball","沉重球"), ("moves","Mirror Coat","镜面反射"),
                          ("locations","Pallet Town","真新镇"), ("characters","Team Rocket","火箭队")]:
            self.assertEqual(self.db.compare(t, en, zh)[0], "一致", (t, en))

    def test_misidentifications(self):
        for t, en, zh in [("pokemon","Chansey","幸福蛋"), ("pokemon","Voltorb","顽皮雷弹"),
                          ("moves","Mirror Move","镜面反射"), ("items","Revive","复活草"),
                          ("items","Leftovers","剩饭"), ("moves","Air Slash","空氣斬")]:
            self.assertEqual(self.db.compare(t, en, zh)[0], "差异")

    def test_uncertainty(self):
        for t, en in [("设定","Dynamax Ball"), ("items","Exercise Ball"),
                      ("forms","Pikachu Rock Star"), ("moves","Unknown Move")]:
            self.assertEqual(self.db.compare(t, en, "")[0], "待核")
        self.assertEqual(self.db.compare("items","Grass Mail",""), ("仅参考","青草邮件"))

    def test_review(self):
        rows = list(check.review_rows(self.db))
        self.assertEqual(len({(old["table"], old["id"]) for old,r in rows}), 432)
        self.assertEqual(len(rows), 432)
        for old, r in rows:
            self.assertTrue(r["note"] and r["source"])
            if r["status"] == "内部标识":
                self.assertFalse(r["zh"] or check.needs_review(r))
            elif not check.needs_review(r):
                self.assertTrue(r["en"] and r["zh"])
        self.assertEqual(self.db.compare("forms","Female","雌性的样子","dex-521-1")[0],"一致")

    def test_glossary(self):
        self.assertEqual(self.db.compare("glossary","Nature","性格")[0], "待核")
        for t,en,zh in [("机制","Nature","生存"), ("角色","Nature","性格"),
                        ("机制","Stealth","潜行"), ("机制","Poison","中毒")]:
            self.assertEqual(self.db.compare(t,en,zh)[0], "一致")
        self.assertEqual(self.db.compare("abilities","Stealth","潜行"), ("仅参考","隐形"))
        self.assertEqual({r["zh"] for r in self.db.index["glossary","poison"]},{"中毒","毒"})
        self.assertEqual(self.db.compare("glossary","Lucky Punch","幸运拳套"), ("差异","吉利拳"))

    def test_characters(self):
        self.assertEqual(self.db.compare("characters","Mani","岛木")[0], "待核")
        for region,zh in [("hisui","岛木"), ("kalos","玛迷")]:
            self.assertEqual(self.db.compare("characters","Mani","",f"person-{region}-mani"),("仅参考",zh))
        self.assertEqual({r["en"] for r in self.db.tables["characters"] if r["zh"]=="银河队"},
                         {"Team Galactic", "Galaxy Expedition Team"})

    def test_wrong_context(self):
        original = Path.read_text
        def read(path, *args, **kwargs):
            text = original(path, *args, **kwargs)
            if path.name == "appendix-glossary.md":
                text = text.replace("| 生存 | Nature |", "| 性格 | Nature |")
            return text
        with patch.object(Path, "read_text", read), patch("builtins.print"):
            self.assertTrue(any("Nature" in s for s in site(self.db)[0]))

    def test_disambiguation(self):
        self.assertEqual(self.db.compare("locations", "Route 1", "1号道路")[0], "一致")
        self.assertEqual(self.db.compare("items", "Contest Costume", "演出礼服")[0], "待核")
        self.assertEqual(self.db.compare("items", "Contest Costume", "演出礼服", "780")[0], "一致")
        self.assertEqual(self.db.compare("items", "Contest Costume", "演出礼服", "934")[0], "差异")
        self.assertEqual(self.db.compare("pokemon", "Chansey", "吉利蛋", "0242")[0], "待核")

    def test_batch(self):
        with tempfile.TemporaryDirectory() as tmp, patch("builtins.print"):
            path = Path(tmp) / "input.csv"
            for data, code in [("pokemon,Chansey,吉利蛋,0113", 0),
                               ("items,Contest Costume,演出礼裙,934", 0),
                               ("moves,Mirror Move,镜面反射,", 1),
                               ("items,Revive", 1), ("", 1)]:
                path.write_text("table,en,zh,id\n" + data + "\n", encoding="utf-8-sig")
                self.assertEqual(pairs(self.db, path), code)

    def test_place_and_ability_supplements(self):
        for t, en, zh in [("locations", "Sea Route 220", "220号水路"),
                          ("locations", "Sea Mauville", "海紫堇"),
                          ("abilities", "Special Order", "特级")]:
            self.assertEqual(self.db.compare(t, en, zh)[0], "一致")
        kalos = next(x for x in self.db.tables["locations"] if x["id"] == "658")
        self.assertNotEqual(kalos["zh"], "宝可梦乐园")

    def test_interrupted_build(self):
        # Work only in the temporary directory. No network or raw cache needed.
        tables = {k:v for k,v in self.db.tables.items() if k != "characters"}
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp) / "official"
            root.mkdir()
            (root / "characters.csv").write_bytes((fetch.HERE / "characters.csv").read_bytes())
            for name in ("译名例外表.md", "术语表.md"):
                (root.parent / name).write_bytes((fetch.HERE.parent / name).read_bytes())
            save_tables(tables, root)
            before = {p.name: p.read_bytes() for p in root.iterdir()}
            def interrupt(path, data):
                if path.name == "moves.csv":
                    raise InterruptedError
                fetch.write(path, data)
            partial = dict(tables, pokemon=tables["pokemon"][:-1])
            with patch.object(build, "write", interrupt), self.assertRaises(InterruptedError):
                save_tables(partial, root)
            with patch.object(check, "HERE", root):
                with self.assertRaisesRegex(ValueError, "pokemon.csv"):
                    Database()
                save_tables(tables, root)
                save_tables(tables, root, check=True)
                self.assertEqual(Database().tables, self.db.tables)
            self.assertEqual({p.name: p.read_bytes() for p in root.iterdir()}, before)

    def test_dex(self):
        dex = unpack((fetch.HERE/"evidence/dex.csv").read_bytes())
        by_id = {r["id"]: r for r in self.db.tables["pokemon"]}
        forms = {(r["species_id"], r["dex_sub_id"]) for r in self.db.tables["forms"]}
        for entry in dex:
            sid = entry["species_id"]
            if entry["sub_id"] == "0":
                self.assertEqual(by_id[sid]["zh"], entry["zh"])
            else:
                self.assertIn((sid, entry["sub_id"]), forms)
        self.assertEqual(self.db.compare("pokemon","Porygon2","多边兽２型")[0], "一致")

    def test_wrong_icon(self):
        original = Path.read_text
        def read(path, *args, **kwargs):
            text = original(path, *args, **kwargs)
            if path.name == "itemprice.md":
                text = text.replace('alt="吃剩的东西">吃剩的东西', 'alt="剩饭">剩饭')
            return text
        with patch.object(Path, "read_text", read), patch("builtins.print"):
            self.assertTrue(any("leftovers" in s for s in site(self.db)[0]))

    def test_resume(self):
        content = b"id,name\n1,A\n"
        expected = fetch.digest(content)
        with tempfile.TemporaryDirectory() as temp, patch.object(fetch, "CACHE", Path(temp)), \
                patch("fetch.urlopen") as get, patch("fetch.time.sleep"), patch("builtins.print"):
            p = Path(temp)/"part.csv"
            p.write_bytes(content)
            fetch.fetch("part", expected)
            get.assert_not_called()
            p.write_bytes(b"id,")
            get.side_effect = [TimeoutError(), io.BytesIO(content)]
            fetch.fetch("part", expected)
            self.assertEqual(p.read_bytes(), content)
            get.side_effect = [io.BytesIO(b"id,name\n1,B\n") for _ in range(3)]
            with self.assertRaises(ValueError):
                fetch.fetch("part", fetch.digest(b"new"))
            self.assertEqual(p.read_bytes(), content)


if __name__ == "__main__":
    unittest.main()

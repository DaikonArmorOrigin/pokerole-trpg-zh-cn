"""只在临时目录更改测试数据。"""
from contextlib import closing
import csv
from pathlib import Path
import sqlite3
import tempfile
import unittest

from build import render
from catalog import Catalog, FIELDS, HERE, READY, read_csv


class CatalogTest(unittest.TestCase):
    def setUp(self):
        work = tempfile.TemporaryDirectory()
        self.addCleanup(work.cleanup)
        self.folder = Path(work.name)
        self.rows = {t: list(read_csv(HERE / (t + '.csv'))) for t in FIELDS}
        self.cards = {r['id']: r for rows in self.rows.values() for r in rows if 'id' in r}

    def load(self):
        for table, rows in self.rows.items():
            with (self.folder / (table + '.csv')).open('w', encoding='utf8', newline='') as out:
                writer = csv.DictWriter(out, FIELDS[table].split())
                writer.writeheader()
                writer.writerows(rows)
        return Catalog(self.folder)

    def test_storage_and_variants(self):
        db = self.load()
        path = self.folder / 'test.db'
        db.database(path)
        with closing(sqlite3.connect(path)) as sql:
            self.assertEqual(sql.execute('PRAGMA integrity_check').fetchone(), ('ok',))
            self.assertFalse(sql.execute('PRAGMA foreign_key_check').fetchall())
            self.assertEqual(sql.execute("SELECT count(*) FROM moves WHERE official_id='174'").fetchone(), (2,))
            self.assertEqual(sql.execute("SELECT count(*) FROM pokedex WHERE species_id='1024'").fetchone(), (3,))
            self.assertEqual(sql.execute("SELECT count(*) FROM entries").fetchone(), (2387,))

    def test_bug_sample(self):
        db = self.load()
        cards = [r for r in db.tables['moves'] if r['group_en'] == 'Bug']
        self.assertEqual([sum(r['page'] == str(p) for r in cards) for p in range(440, 444)], [8, 10, 10, 3])
        self.assertEqual(len(cards), 31)
        self.assertEqual(self.cards['s440-L1']['status'], READY)
        for row in cards:
            self.assertEqual(row['status'], READY, row['id'])
            self.assertEqual(row['name_zh'], db.hints[row['id']]['zh'], row['id'])
        pollen = self.cards['m441-R1']
        self.assertEqual((pollen['power'], pollen['damage']), ('3*', '特攻 + 3'))
        self.assertIn('*治愈2', pollen['icons'].split('|'))
        self.assertIn('mv-ranged', self.cards['m441-L5']['icons'].split('|'))
        render(db, self.folder)
        sample = (self.folder / 'bug.html').read_text('utf8')
        self.assertEqual(sample.count('<article '), 32)
        self.assertIn('id="m443-L3"', sample)
        self.assertNotIn('id="s443-L4"', sample)
        self.assertNotIn(pollen['note'], sample)
        self.assertIn('aria-label="中毒2"', sample)
        self.assertIn('aria-label="敏捷↓2"', sample)

    def test_typeless_and_reference_tables(self):
        db = self.load()
        cards = [r for r in db.tables['moves'] if r['group_en'] == 'Typeless']
        self.assertEqual(len(cards), 9)
        self.assertTrue(all(r['status'] == READY for r in cards))
        self.assertEqual(self.cards['m529-L4']['power'], '0')
        self.assertEqual(self.cards['m529-L4']['category'], 'Physical/Special')
        for key, length in [('s530-L1', 4), ('s530-L4', 11), ('s530-R3', 17),
                            ('s532-R1', 10), ('s532-R3', 10)]:
            self.assertEqual(len(db.children[key]), length)
            self.assertEqual(self.cards[key]['status'], READY)
        for key in ('s532-R1', 's532-R3'):
            self.assertEqual([int(r['cell1']) for r in db.children[key]], list(range(1, 11)))
        self.assertEqual(db.children['s532-R1'][-1]['cell2'], '1500磅／680千克')
        self.assertEqual(db.children['s532-R3'][5]['cell2'], '每小时31英里／60公里')
        self.assertEqual(db.children['s532-R3'][-1]['cell2'], '每小时99英里／160公里')
        render(db, self.folder)
        html = (self.folder / 'typeless.html').read_text('utf8')
        self.assertEqual(html.count('<article '), 24)
        self.assertNotIn('id="m528-L3"', html)
        self.assertIn('id="s528-L4"', html)
        self.assertNotIn('换算不一致', html)
        self.assertNotIn('待填', html)
        self.assertIn('替身 · 断尾', html)

    def test_bad_link(self):
        self.rows['learnset'][0]['move_id'] = 'a536-1'
        with self.assertRaisesRegex(ValueError, '引用无效'):
            self.load()

    def test_missing_icon_description(self):
        self.cards['m440-L3']['icons'] = 'ball-poke'
        with self.assertRaisesRegex(ValueError, '缺少图标说明'):
            self.load()

    def test_missing_card(self):
        self.rows['moves'].pop()
        with self.assertRaisesRegex(ValueError, '卡位'):
            self.load()

    def test_incomplete_translation(self):
        self.cards['a536-1'].update(status=READY, name_zh='测试')
        with self.assertRaisesRegex(ValueError, 'description'):
            self.load()

    def test_export(self):
        # 模拟少量定稿。正文不得带入待译字段、未审文字、预览按钮或内部备注。
        for r in self.cards.values():
            r.update(status='已定名', name_zh='测试' + r['id'], note='内部备注')
        self.cards['a536-1'].update(status=READY, description='<script>测试</script>', effect='效果')
        self.cards['a536-2'].update(status='翻译中', description='未审文字')
        self.cards['m440-L3'].update(status=READY, accuracy='命中', damage='伤害', target='目标',
                                      effect='效果', description='描述')
        self.cards['s532-R1'].update(status=READY, header1='甲', header2='乙', body='说明')
        for row in self.rows['table_rows']:
            if row['section_id'] == 's532-R1':
                row.update(cell1='一', cell2='二')
        self.cards['d134-1'].update(status=READY, classification='分类', stage='阶段', description='描述')
        render(self.load(), self.folder)
        md = ''.join(p.read_text('utf8') for p in self.folder.glob('*.md'))
        self.assertEqual(md.count('### '), 4)
        self.assertIn('测试m503-R3', md)
        self.assertIn('&lt;script&gt;', md)
        self.assertIn('<th scope="col">乙</th>', md)
        self.assertIn('aria-label="远程招式"', md)
        self.assertIn('data-icon-tip="不产生物理接触', md)
        self.assertIn('type-item type-grass', md)
        self.assertIn('aria-label="新手级"', md)
        for token in ('<button', '内部备注', '未审文字', '待填', '<script>'):
            self.assertNotIn(token, md)


if __name__ == '__main__':
    unittest.main()

"""只在临时目录更改测试数据。"""
from contextlib import closing
import csv
from pathlib import Path
import sqlite3
import tempfile
import unittest
import pokedex_batch as dex

from ability_batch import batch, check, export
from build import ability_groups, card, render, sync_abilities, sync_moves, sync_pokedex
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

    def test_move_chapter(self):
        db = self.load()
        moves = [r for r in db.tables['moves'] if r['group_en'] != 'Typeless']
        self.assertEqual(len(moves), 844)
        self.assertEqual({r['group_en'] for r in moves}, set(db.types))
        for r in moves:
            self.assertEqual(r['status'], READY, r['id'])
            self.assertEqual(r['name_zh'], db.hints[r['id']]['zh'], r['id'])
            self.assertNotRegex(r['accuracy'], r'([一-龥]{2})/\1')
        self.assertEqual(db.cards['m456-R2']['accuracy'], '洞察 + 取悦/表演')
        self.assertEqual(db.cards['m488-L1']['accuracy'], '强壮 + 表演')
        self.assertIn('灼伤2级，3枚概率骰', card(db, db.cards['m464-R5']))
        self.assertIn('cat-opponent', card(db, db.cards['m459-R1']))
        self.assertNotIn('使用者自己也算一个目标', card(db, db.cards['m459-R3']))
        self.assertIn('持续1轮', db.cards['m491-L5']['icons'])
        self.assertIn('中毒5', db.cards['m508-L1']['icons'])
        render(db, self.folder)
        target = self.folder / 'chapter.md'
        target.write_text('前言<!-- moves:start -->旧稿<!-- moves:end -->后记', encoding='utf8')
        sync_moves(db, self.folder, target)
        result = target.read_text('utf8')
        self.assertEqual(result.count('data-entry="'), 886)
        self.assertTrue(result.startswith('前言') and result.endswith('后记'))
        self.assertNotIn('旧稿', result)
        sync_moves(db, self.folder, target)
        self.assertEqual(result, target.read_text('utf8'))
        db.cards['m528-L3']['status'] = '翻译中'
        with self.assertRaisesRegex(ValueError, '尚未全部校对'):
            sync_moves(db, self.folder, target)
        self.assertEqual(result, target.read_text('utf8'))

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

    def test_ability_template(self):
        db = self.load()
        first = batch(db, 536, 536)
        self.assertEqual(len(first), 7)
        self.assertEqual(len(batch(db, 537, 579)), 298)
        self.assertEqual(len(batch(db, 579, 579)), 4)
        self.assertIn('每轮结束时', db.icons['mv-ongoing'][1])
        for r in first:
            self.assertEqual(r['status'], READY)
            self.assertEqual(r['name_zh'], db.hints[r['id']]['zh'])
        self.assertIn('伤害骰+1', card(db, first[0]))
        self.assertIn('type-flying', card(db, first[1]))
        self.assertIn('class="damage"', card(db, first[2]))
        self.assertIn('专属特性无法被复制或替换', card(db, first[3]))
        self.assertEqual(card(db, first[-1]).count('class="buff"'), 5)
        with self.assertRaisesRegex(ValueError, '图标属性未知'):
            db.check_icons(dict(first[1], icons='属性Unknown'))
        with self.assertRaisesRegex(ValueError, '转换箭头'):
            db.check_icons(dict(first[1], icons='属性Normal|→|tgt-self'))

    def test_ability_chapter(self):
        db = self.load()
        rows = db.tables['abilities']
        self.assertEqual(len(rows), 305)
        self.assertEqual(len(ability_groups(db)), 24)
        self.assertEqual(len({r['name_zh'] for r in rows}), 305)
        self.assertEqual(sum(r['banner'] == 'star' for r in rows), 49)
        for r in rows:
            self.assertEqual(r['status'], READY)
            self.assertEqual(r['name_zh'], db.hints[r['id']]['zh'])
            self.assertTrue(r['icons'] or r['summary'])
            self.assertNotRegex(card(db, r), r'XXX|\?\?\?|待填|待主校')
        self.assertIn('伤害骰+1', db.cards['a564-5']['icons'])
        for key in ('a548-4', 'a552-3', 'a564-6'):
            self.assertIn('掷2颗伤害骰', card(db, db.cards[key]))
            self.assertNotIn('伤害2', db.cards[key]['icons'])
        self.assertIn('每隔一个回合', db.cards['a576-1']['effect'])
        self.assertIn('每轮结束时', db.cards['a556-4']['effect'])
        render(db, self.folder)
        target = self.folder / 'chapter.md'
        target.write_text('前言<!-- abilities:start -->旧稿<!-- abilities:end -->后记', encoding='utf8')
        sync_abilities(db, self.folder, target)
        result = target.read_text('utf8')
        self.assertEqual(result.count('data-entry="'), 306)
        self.assertIn('id=ＡＲ系统', result)
        self.assertIn('同伴抵达时间', result)
        self.assertIn('特性图鉴结语', result)
        self.assertTrue(result.startswith('前言') and result.endswith('后记'))
        self.assertNotIn('旧稿', result)
        sync_abilities(db, self.folder, target)
        self.assertEqual(target.read_text('utf8'), result)
        db.cards['s579-5']['status'] = '待译'
        with self.assertRaisesRegex(ValueError, '尚未全部校对'):
            sync_abilities(db, self.folder, target)
        self.assertEqual(target.read_text('utf8'), result)

    def test_ability_handoff(self):
        db = self.load()
        source = batch(db, 537, 537)
        # 模拟分组交稿，不依赖后续各页的翻译进度。
        source = [dict(r, status='待译', note='') for r in source]
        draft = [dict(r, status='翻译中', name_zh=db.hints[r['id']]['zh'],
                      description='测试', effect='说明', summary='图示') for r in source]
        path = export(draft, self.folder / 'batch')
        self.assertEqual(check(db, source, path), draft)
        with self.assertRaisesRegex(ValueError, '已有译稿'):
            export(source, path.parent)
        swapped = export(draft[::-1], self.folder / 'swapped')
        with self.assertRaisesRegex(ValueError, '固定字段'):
            check(db, source, swapped)
        missing = export(draft[1:], self.folder / 'missing')
        with self.assertRaisesRegex(ValueError, '本组应有'):
            check(db, source, missing)

    def test_pokedex(self):
        db = self.load()
        page = dex.batch(db, 134, 134)
        self.assertEqual(len(page['learnset']), 90)
        self.assertEqual(len(dex.batch(db, 432, 432)['pokedex']), 2)
        self.assertEqual([m['dex_id'] for m in self.rows['learnset'] if not m['move_id']], ['d184-2'])
        self.assertEqual(db.hints['d134-4']['zh'], '超级妙蛙花')
        render(db, self.folder)
        html = (self.folder / 'pokedex.html').read_text('utf8')
        self.assertEqual(html.count('<article '), 4)
        self.assertEqual(html.count('id="ref-m472-R3"'), 1)
        self.assertIn('aria-label="最初的伙伴"', html)
        md = (self.folder / '08-pokedex.md').read_text('utf8')
        for href in ('09-moves?id=咒术（非幽灵使用者）', '10-abilities?id=茂盛', '08-pokedex?id=妙蛙草'):
            self.assertIn('href="#/' + href + '"', md)
        self.assertNotIn('data-ref=', md)
        self.assertNotIn('待填', md)

    def test_pokedex_chapter(self):
        db = self.load()
        rows = db.tables['pokedex']
        self.assertEqual({int(r['species_id']) for r in rows}, set(range(1, 1026)))
        self.assertEqual(len({r['name_zh'] for r in rows}), 1194)
        self.assertEqual(len({r['image'] for r in rows}), 1194)
        for r in rows:
            self.assertIn(db.official['pokemon'][r['species_id']]['zh'], r['name_zh'])
            self.assertEqual(r['status'], READY)
        self.assertEqual(db.cards['d144-1']['evolution_time'], '使用月之石')
        self.assertEqual(db.cards['d192-2']['form_id'], '10145')
        self.assertEqual(db.cards['d283-4']['insight'], '12/12')
        self.assertEqual([m['dex_id'] for m in db.tables['learnset'] if m['rank'] == '-'],
                         ['d192-3', 'd212-2', 'd374-2', 'd430-2'])
        render(db, self.folder)
        path = self.folder / 'chapter.md'
        path.write_text('简介<!-- pokedex:start -->旧稿<!-- pokedex:end -->后记', encoding='utf8')
        sync_pokedex(db, self.folder, path)
        result = path.read_text('utf8')
        self.assertTrue(result.startswith('简介') and result.endswith('后记'))
        self.assertEqual(result.count('data-learnset="'), 1194)
        self.assertEqual(result.count('id="dex-cells"'), 1)
        self.assertIn('## 城都图鉴\n\n### 菊草叶', result)
        self.assertIn('Huntail', result)
        self.assertIn('任意招式', result)
        self.assertIn('data-entry="s432-3"', result)
        self.assertNotRegex(result, '旧稿|#000 Name|【总校】|预填|待填')
        sync_pokedex(db, self.folder, path)
        self.assertEqual(path.read_text('utf8'), result)
        db.cards['s432-3']['status'] = '翻译中'
        with self.assertRaisesRegex(ValueError, '尚未全部校对'):
            sync_pokedex(db, self.folder, path)
        self.assertEqual(path.read_text('utf8'), result)

    def test_pokedex_batch(self):
        db = self.load()
        source = dex.batch(db, 134, 134)
        folder = self.folder / 'batch'
        dex.export(db, source, folder)
        with self.assertRaisesRegex(ValueError, '已有译稿'):
            dex.export(db, source, folder)
        dex.check(db, source, folder)
        path = folder / 'pokedex.csv'
        data = path.read_text('utf-8-sig')
        path.write_text(data.replace('妙蛙种子', '未审'), encoding='utf8')
        with self.assertRaisesRegex(ValueError, '已有校对稿'):
            dex.check(db, source, folder)
        # 同一进化链整批交稿，避免已校对卡引用尚未定名的目标。
        for r in source['pokedex']:
            r.update(status='待译', name_zh='', initial='')
        data = data.replace(READY, '翻译中')
        path.write_text(data, encoding='utf8')
        staged, _ = dex.check(db, source, folder)
        self.assertEqual(staged.cards['d134-1']['name_zh'], '妙蛙种子')
        self.assertEqual(db.cards['d134-1']['name_zh'], '')
        path.write_text(data.replace('d134-1|d134-2', 'd134-2', 1), encoding='utf8')
        with self.assertRaisesRegex(ValueError, '进化链'):
            dex.check(db, source, folder)
        path.write_text(data, encoding='utf8')
        path = folder / 'learnset.csv'
        data = path.read_text('utf-8-sig')
        path.write_text(data.replace('Tackle', 'Growl', 1), encoding='utf8')
        with self.assertRaisesRegex(ValueError, 'source_en'):
            dex.check(db, source, folder)
        path.write_text(data.rsplit('\n', 2)[0], encoding='utf8')
        with self.assertRaisesRegex(ValueError, '应有 90 行'):
            dex.check(db, source, folder)

    def test_pokedex_variants(self):
        self.cards['d134-4']['form_id'] = '10134'
        with self.assertRaisesRegex(ValueError, '形态与物种'):
            self.load()
        self.cards['d134-4']['form_id'] = '10133'
        next(m for m in self.rows['learnset'] if m['source_en'] == 'Curse')['move_id'] = 'm472-R2'
        with self.assertRaisesRegex(ValueError, '咒术版本'):
            self.load()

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
        self.cards['a536-1'].update(status=READY, name_zh='测试', description='')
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

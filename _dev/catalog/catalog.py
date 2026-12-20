"""3.0 列表校验。CSV 是唯一编辑入口，SQLite、预览和站点片段均可删除重建。"""
from collections import defaultdict
from contextlib import closing
import csv
from pathlib import Path
import re
import sqlite3

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
OUT = HERE.parent / 'tmp' / 'catalog'
BASE = 'id page slot title_en '
FIELDS = {
    'pokedex': BASE + 'species_id form_id region_en type1 type2 base_hp rank ability_en ability_ids '
               'status name_zh classification height weight strength dexterity vitality special insight '
               'stage evolution_time evolution_ids description image note initial legend_rank special_icon',
    'moves': BASE + 'official_id group_en category power status name_zh accuracy damage target effect description icons note',
    'abilities': BASE + 'official_id banner status name_zh description effect icons summary note',
    'sections': BASE + 'kind group_en move_ids columns row_count status name_zh body strong weak immune '
                'header1 header2 header3 afterword note',
    'learnset': 'dex_id position rank move_id type_override source_en label_zh',
    'table_rows': 'section_id position cell1 cell2 cell3',
}
CARDS = {'pokedex': 'd', 'moves': 'm', 'abilities': 'a', 'sections': 's'}
RANKS = dict(zip('Starter Rookie Standard Advanced Expert Ace Master Champion'.split(),
                 '入门级 新手级 正式级 资深级 专家级 精英级 大师级 冠军级'.split()))
STATS = dict(strength='力量', dexterity='敏捷', vitality='耐力', special='特攻', insight='洞察')
CATEGORIES = dict(Physical='物理', Special='特殊', Support='变化')
CHAPTERS = {
    '08-pokedex': (138, 447, '_reference/版本核对/output/pdf/新版/08b-pokedex-138-447.pdf'),
    '09-moves': (456, 548, '_reference/版本核对/output/pdf/新版/09b-moves-456-543.pdf'),
    '10-abilities': (552, 596, '_reference/版本核对/output/pdf/新版/10b-abilities-552-596.pdf'),
}
LEGENDS = {'英雄级': 'hero', '守护者级': 'guardian', '半神级': 'demigod', '神明级': 'god',
           '初生级': 'firstborn', '原初存在': 'original'}
BLANK_DEX_ABILITIES = {'d657-36': '10526', 'd657-41': '10544'}
READY = '已校对'
DEX_REQUIRED = 'name_zh species_id classification height weight ability_ids stage evolution_ids description initial ' + ' '.join(STATS)


def curse_id(row):
    return 'm472-R2' if 'Ghost' in (row['type1'], row['type2']) else 'm472-R3'


def read_csv(path, fields=None):
    with path.open(encoding='utf-8-sig', newline='') as src:
        reader = csv.DictReader(src, strict=True)
        if fields and reader.fieldnames != fields.split():
            raise ValueError(f'{path.name} 表头应为 {fields}')
        for row in reader:
            if None in row or None in row.values():
                raise ValueError(f'{path.name} 第 {reader.line_num} 行列数错误')
            yield {k: v.strip() for k, v in row.items()}


def parts(cell):
    return cell.split('|') if cell else []


def require(ok, context, message):
    if not ok:
        raise ValueError(f'{context} · {message}')


def required(row, fields):
    missing = [k for k in fields.split() if not row[k]]
    require(not missing, row['id'], '缺少 ' + ', '.join(missing))


def check_image(stem, key):
    require(re.fullmatch('[a-z0-9_-]+', stem) and (ROOT / 'assets/img' / (stem + '.webp')).is_file(),
            key, f'无效图片 {stem}')


BADGES = {'混乱': 'confuse', '中毒': 'poison', '畏缩': 'flinch', '治愈': 'heal',
          '麻痹': 'paralysis', '着迷': 'love', '睡眠': 'sleep', '冰冻': 'frozen',
          '剧毒': 'poison2', '灼伤': 'burn', '伤害': 'damage', '闪避': 'buff',
          '命中': 'accuracy', '反应': 'reaction'}
LABEL_BADGES = {'变更属性', '追加属性', '变更特性', '特性无效', '免疫地面', '永久持续',
                '体重减半', '敌我皆可', '治愈异常', '能力不降', '禁止反应', '无法闪避',
                '体重增加', '体重降低', '物防不降', '力量不降', '命中不降', '能力不变',
                '能力降低', '能力反转', '重置能力', '复制提高', '睡眠减半', '无视变化',
                '效果绝佳', '高威力', '持有物', '免疫替换', '满血', '不扣命中', '必定要害'}
BADGE_PATTERN = re.compile(
    r'(?:自身|己方|敌方)?(?:力量|敏捷|耐力|特攻|洞察|物防|特防|能力)[↑↓][1-9]\d?'
    r'|(?:命中|反应)[↑↓][1-9]\d?|反应[↑↓]×|意志\+1'
    r'|(?:混乱|中毒|畏缩|麻痹|着迷|睡眠|冰冻|剧毒|灼伤)(?:[1-9]\d?|✓|×)'
    r'|灼伤[123]级(?:[1-9]|✓|×)|(?:异常|治愈|禁用)(?:✓|×)|异常3|威力0|减伤[1-3]|随机↑1|意志↓[3½]'
    r'|掷伤害骰[1-9]|伤害(?:0|X|\+[12])|要害(?:×|\+1)|禁用3'
    r'|敌方命中↓[1-9]|命中骰\+[1-9]|(?:伤害骰[+-]|伤害|闪避|治愈|概率骰[+-]?)[1-9]\d?'
    r'|持续[1-9]\d?轮|完整场景|封锁|替换使用者|替换对手')


def icon_guide():
    """沿用正文的图标说明和等级表。没有收入速查表的图标在此补充。"""
    tips = {
        'mv-copy': ('拷贝招式', '复制其他招式。专属招式和已复制的招式不能再次复制。'),
        'mv-hazard': ('入场陷阱', '布置在场地上，宝可梦入场时触发。'),
        'mv-field': ('力场护盾', '为己方场地减免伤害，同类效果不能叠加。'),
    }
    for line in (ROOT / 'icons.md').read_text('utf8').splitlines():
        m = re.match(r'^\| <poke-icon class="([\w-]+) ([\w-]+)"></poke-icon> \| (.+?) \| (.+?) \|$', line)
        if m:
            tips[f'{m[1]}-{m[2]}'] = (m[3], m[4].replace('**', ''))
    # 保护的减伤量以各卡为准。
    tips['mv-shield'] = ('保护类招式', '格挡来袭攻击，减伤量见招式说明。连续使用会叠加命中惩罚。')
    for line in (ROOT / '02-system-explained.md').read_text('utf8').splitlines():
        if 'class="rank-icon"' not in line:
            continue
        cells = [c.strip() for c in line.strip('|').split('|')]
        if len(cells) == 7 and cells[0].isdigit():
            rank = cells[1].split()[-1]
            stem = re.search(r'assets/img/([\w-]+)\.webp', cells[1])
            if rank in RANKS and stem:
                tips[rank] = (stem[1], f'第 {cells[0]} 级 · 技能极限 {cells[5]} · 目标数 {cells[6]}')
    for rank in RANKS:
        require(rank in tips, rank, '请检查第二章等级表')
        check_image(tips[rank][0], rank)
    for category in CATEGORIES:
        stem = 'cat-' + category.lower()
        check_image(stem, category)
        require(stem in tips, category, '请检查图标速查')
    return tips


class Catalog:
    def __init__(self, folder=HERE, *, tables=None):
        self.tables = tables if tables is not None else {
            t: list(read_csv(folder / (t + '.csv'), fields)) for t, fields in FIELDS.items()}
        self.official = {t: {r['id']: r for r in read_csv(HERE.parent / 'official' / (t + '.csv'))}
                         for t in ('pokemon', 'forms', 'moves', 'abilities', 'types')}
        self.types = {r['en']: r['zh'] for r in self.official['types'].values() if int(r['id']) <= 18}
        self.regions = {r['en']: r['zh'] for r in read_csv(HERE.parent / 'official/regions.csv')}
        self.regions['Kitakami'] = '北上乡'
        self.icons = icon_guide()
        self.cards = {}
        self.hints = {}
        self.links = []
        self.children = defaultdict(list)
        self.validate()

    def validate(self):
        slots = set()
        for table, prefix in CARDS.items():
            for row in self.tables[table]:
                key = row['id']
                required(row, 'id page slot title_en status')
                require(key not in self.cards, key, '编号重复')
                # 657 页版重新排版，原 ID 继续供图鉴和书签引用。
                if table == 'pokedex':
                    require(key.startswith('d'), key, '图鉴编号无效')
                elif table == 'abilities':
                    require(key.startswith('a'), key, '特性编号无效')
                elif table == 'moves':
                    require(key.startswith('m'), key, '招式编号无效')
                elif table == 'sections' and key != 's579-5':
                    require(key == f"s{int(row['page']) - 16}-{row['slot']}", key, '招式小节位置错误')
                elif key == 's579-5':
                    require(table == 'sections' and (row['page'], row['slot']) == ('596', '6')
                            and row['kind'] == 'closing', key, '特性结语位置错误')
                else:
                    require(key == f"{prefix}{row['page']}-{row['slot']}", key, '编号与页码或卡位不符')
                pos = (int(row['page']), row['slot'])
                require(pos not in slots, key, '卡位重复')
                slots.add(pos)
                require(row['status'] in ('待译', '已定名', '翻译中', READY), key, '未知状态')
                self.cards[key] = row
                if table != 'sections':
                    source = 'pokemon' if table == 'pokedex' else table
                    oid = row.get('species_id', row.get('official_id'))
                    if oid:
                        require(oid in self.official[source], key, f'{source} 缺少编号 {oid}')
                        self.hints[key] = self.official[source][oid]
                if row.get('image'):
                    check_image(row['image'], key)
                self.check_icons(row)
        self.check_layout()
        for table, parent, prefix in [('learnset', 'dex_id', 'd'), ('table_rows', 'section_id', 's')]:
            for row in self.tables[table]:
                key = row[parent]
                require(key.startswith(prefix) and key in self.cards, table, f'找不到 {key}')
                require(row['position'].isdigit(), key, 'position 必须为正整数')
                self.children[key].append(row)
                if table == 'learnset':
                    require(row['rank'] in RANKS or row['rank'] == '-', key, '招式等级无效')
                    require(row['type_override'] in ('', '???') or row['type_override'] in self.types, key, '招式属性无效')
                    if row['move_id']:
                        require(not row['label_zh'], key, '已关联招式，不应另填名称')
                        self.link(key, 'learnset', row['move_id'], 'm', int(row['position']))
                        if row['source_en'] == 'Curse':
                            require(row['move_id'] == curse_id(self.cards[key]), key, '咒术版本与使用者属性不符')
                        require(row['source_en'] != 'Any Move', key, '任意招式不能绑定具体招式')
                    else:
                        require(row['type_override'] and row['source_en'], key, '未关联的招式须保留原名和属性')
                        if self.cards[key]['status'] == READY:
                            require(row['label_zh'] == '任意招式' and row['source_en'] == 'Any Move' and row['type_override'] == '???', key,
                                    f"招式尚未关联 {row['source_en']}")
                else:
                    require(self.cards[key]['kind'] == 'table', key, '该小节没有表格')
        for key, rows in self.children.items():
            rows.sort(key=lambda r: int(r['position']))
            require(all(str(i) == r['position'] for i, r in enumerate(rows, 1)), key, 'position 应从 1 连续排列')
        for key in sorted(self.cards):
            self.check_card(self.cards[key])

    def check_icons(self, row):
        key = row['id']
        tokens = parts(row.get('icons'))
        for i, token in enumerate(tokens):
            if token.startswith('属性'):
                require(token[2:] in self.types, key, f'图标属性未知 {token}')
                continue
            if token == '→':
                require(0 < i < len(tokens)-1 and tokens[i-1].startswith('属性')
                        and tokens[i+1].startswith('属性'), key, '转换箭头两侧必须是属性')
                continue
            stem = token.removeprefix('*')
            if stem in LABEL_BADGES or BADGE_PATTERN.fullmatch(stem):
                continue
            check_image(stem, key)
            require(stem in self.icons, key, f'{stem} 缺少图标说明')

    def check_layout(self):
        # 旧卡号保持不变。新版属性导言和空格整体后移 16 页，部分招式另有重排。
        expected = {f'd{p}-{i}' for p in range(134, 433) for i in range(1, 3 if p == 432 else 5)}
        old_dex = sorted(expected)
        new_dex = [f'd657-{i}' for i in range(1, 47)]
        expected.update(new_dex)
        dex = self.tables['pokedex']
        positions = [(str(p), str(i)) for p in range(138, 448) for i in range(1, 5)]
        require([(r['page'], r['slot']) for r in dex] == positions, 'pokedex', '新版图鉴卡位不完整或顺序错误')
        require([r['id'] for r in dex if r['id'].startswith('d657-')] == new_dex,
                'pokedex', '新增图鉴卡号顺序错误')
        require([r['id'] for r in dex if not r['id'].startswith('d657-')] == old_dex,
                'pokedex', '原图鉴卡号顺序错误')
        expected.update(f'a{p}-{i}' for p in range(536, 580) for i in range(1, 5 if p == 579 else 8))
        expected.update(f'a657-{i}' for i in range(1, 9))
        positions = [(str(p), str(i)) for p in range(552, 597) for i in range(1, 6 if p == 596 else 8)]
        require([(r['page'], r['slot']) for r in self.tables['abilities']] == positions,
                'abilities', '新版特性卡位不完整或顺序错误')
        moves = {f'm{p}-{c}{i}' for p in range(440, 529) for c in 'LR' for i in range(1, 6)}
        moves.update(f'm529-L{i}' for i in range(1, 5))
        moves.difference_update({'m468-R5', 'm480-R5', 'm506-L5'})
        groups = []
        for row in sorted(self.tables['sections'], key=lambda r: r['id']):
            if row['kind'] in ('type', 'maneuvers'):
                key = row['id']
                groups.append(row['group_en'])
                for i in range(2):
                    slot = 'm' + key[1:-1] + str(int(key[-1]) + i)
                    require(slot in moves, key, '属性导言位置错误')
                    moves.remove(slot)
                expected.add(key)
        require(len(groups) == 19 and set(groups) == {*self.types, 'Typeless'}, 'sections', '属性导言不完整')
        expected.update(moves)
        positions = sorted((str(int(k[1:4]) + 16), k[5:]) for k in moves)
        require([(r['page'], r['slot']) for r in self.tables['moves']] == positions,
                'moves', '新版招式卡位不完整或顺序错误')
        expected.update('s529-L5 s529-R1 s529-R2 s530-L1 s530-L3 s530-L4 s530-R3 '
                        's531-L1 s531-L3 s531-R2 s532-L1 s532-L4 s532-R1 s532-R3 s579-5'.split())
        diff = expected.symmetric_difference(self.cards)
        require(not diff, '3.0', f'缺失或多出的原书卡位 {sorted(diff)[:10]}')
        group = ''
        for r in sorted(self.cards.values(), key=lambda r: (r['page'], r['slot'])):
            if r.get('kind') in ('type', 'maneuvers'):
                group = r['group_en']
            if r['id'].startswith('m'):
                require(r['group_en'] == group, r['id'], '与当前属性导言不符')

    def link(self, key, kind, dest, prefix, position):
        require(dest.startswith(prefix) and dest in self.cards, key, f'{kind} 引用无效 {dest}')
        if self.cards[key]['status'] == READY:
            require(self.cards[dest]['status'] in ('已定名', READY), key, f'引用 {dest} 尚未定名')
        self.links.append((key, kind, position, dest))

    def check_card(self, r):
        key = r['id']
        ready = r['status'] == READY
        for field, prefix in [('ability_ids', 'a'), ('evolution_ids', 'd'), ('move_ids', 'm')]:
            for i, dest in enumerate(parts(r.get(field)), 1):
                self.link(key, field, dest, prefix, i)
        if ready or r['status'] == '已定名':
            required(r, 'name_zh')
            require('\n' not in r['name_zh'] and '\r' not in r['name_zh'], key, '标题不能换行')
        if key.startswith('d'):
            required(r, 'type1 base_hp rank')
            require(r['initial'] in ('', '0', '1'), key, '最初的伙伴标记应为 0 或 1')
            chain = parts(r['evolution_ids'])
            if chain:
                require(key in chain and len(chain) == len(set(chain)), key, '进化链应包含本卡且不重复')
            require(r['type1'] in self.types and (not r['type2'] or r['type2'] in self.types), key, '属性无效')
            require(r['rank'] in RANKS and r['base_hp'].isdigit() and int(r['base_hp']) > 0, key, '等级或 HP 无效')
            if r['form_id']:
                form = self.official['forms'].get(r['form_id'])
                require(form and form['species_id'] == r['species_id'], key, '形态与物种不符')
                self.hints[key] = form
            for k in STATS:
                if r[k]:
                    m = re.fullmatch(r'(\d+)/(\d+)', r[k])
                    require(m and int(m[1]) <= int(m[2]), key, f'{k} 应为初值/上限')
            if ready:
                require(not r['legend_rank'] or r['legend_rank'] in LEGENDS, key, '传说等级无效')
                require(r['special_icon'] == ('问号图标' if key == 'd251-3' else '') and
                        not (r['special_icon'] and r['legend_rank']), key, '特殊图标有误')
                if key in BLANK_DEX_ABILITIES:
                    require(r['form_id'] == BLANK_DEX_ABILITIES[key] and not r['ability_ids'] and
                            not r['ability_en'], key, '该形态原书特性栏留白')
                    required(r, DEX_REQUIRED.replace('ability_ids ', ''))
                else:
                    required(r, DEX_REQUIRED)
                require(self.children[key], key, '尚未填写招式表')
        elif key.startswith('m'):
            required(r, 'category power')
            require(re.fullmatch(r'(?:-|\*|\d+\*?)', r['power']), key, '威力格式错误')
            require(all(c in CATEGORIES for c in r['category'].split('/')), key, '分类无效')
            if ready:
                required(r, 'accuracy damage target effect description')
        elif key.startswith('a'):
            require(r['banner'] in ('plain', 'star'), key, '特性标题样式无效')
            if ready:
                required(r, 'description effect')
        else:
            require(r['kind'] in ('type', 'maneuvers', 'rule', 'table', 'examples', 'closing'), key, '小节类型无效')
            if ready:
                required(r, 'body')
            if r['kind'] == 'type' and ready:
                required(r, 'strong weak immune')
            if r['kind'] == 'table':
                require(r['columns'] in ('2', '3') and r['row_count'].isdigit()
                        and len(self.children[key]) == int(r['row_count']) > 0, key, '表格行列数错误')
                for i in range(1, int(r['columns']) + 1):
                    if ready:
                        required(r, f'header{i}')
                        require(all(c[f'cell{i}'] for c in self.children[key]), key, f'第 {i} 列有空单元格')

    def database(self, target):
        with closing(sqlite3.connect(target)) as db, db:
            db.execute('PRAGMA foreign_keys = ON')
            db.execute('CREATE TABLE entries (id TEXT PRIMARY KEY, title_en TEXT, hint_zh TEXT, source_status TEXT)')
            db.executemany('INSERT INTO entries VALUES(?,?,?,?)', (
                (k, r['title_en'], self.hints.get(k, {}).get('zh'), self.hints.get(k, {}).get('status'))
                for k, r in self.cards.items()))
            for table, fields in FIELDS.items():
                cols = fields.split()
                definitions = [f'"{c}" ' + ('INTEGER' if c in ('page', 'position') else 'TEXT') for c in cols]
                if table in CARDS:
                    definitions += ['PRIMARY KEY(id)', 'FOREIGN KEY(id) REFERENCES entries(id)']
                else:
                    definitions.append(f'PRIMARY KEY({cols[0]}, position)')
                db.execute(f'CREATE TABLE {table} ({", ".join(definitions)})')
                db.executemany(f'INSERT INTO {table} VALUES ({", ".join(":"+c for c in cols)})', self.tables[table])
            db.execute('CREATE TABLE links (src TEXT REFERENCES entries(id), kind TEXT, position INTEGER, '
                       'dest TEXT REFERENCES entries(id), PRIMARY KEY(src, kind, position))')
            db.executemany('INSERT INTO links VALUES(?,?,?,?)', self.links)
            db.execute('CREATE INDEX reverse_lookup ON links(dest)')

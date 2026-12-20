"""按原书页码拆出图鉴和招式池。预览与交稿检查均不回写总表。"""
import argparse
from collections import defaultdict
import csv

from build import sample_preview
from catalog import Catalog, DEX_REQUIRED, FIELDS, HERE, READY, STATS, parts, read_csv, require, required

DRAFTS = HERE.parent / 'tmp' / 'translation' / 'pokedex'
LOCKED = ('id', 'page', 'slot', 'title_en', 'region_en', 'species_id', 'ability_en', 'legend_rank', 'special_icon')
VERIFY = ('type1', 'type2', 'base_hp', 'rank', 'ability_ids', 'height', 'weight', *STATS)


def batch(db, first, last):
    require(138 <= first <= last <= 447, '页码', '范围应在原书 138–447 页内')
    dex = [r for r in db.tables['pokedex'] if first <= int(r['page']) <= last]
    return {'pokedex': dex, 'learnset': [m for r in dex for m in db.children[r['id']]]}


def references(db, rows):
    forms = defaultdict(list)
    for form in db.official['forms'].values():
        forms[form['species_id']].append(form)
    yield ['图鉴卡', '项目', '编号', '英文', '中文参考', '等级', '说明']
    for r in rows:
        key = r['id']
        species = db.official['pokemon'][r['species_id']]
        info = ' · '.join(filter(None, (species['status'], r['note'])))
        yield [key, '物种', species['id'], r['title_en'], species['zh'], '', info]
        for form in forms[species['id']]:
            yield [key, '候选形态', form['id'], form['en'], form['zh'], '', form['status']]
        for dest in parts(r['ability_ids']):
            a = db.cards[dest]
            yield [key, '特性', dest, a['title_en'], a['name_zh'], '', r['ability_en']]
        for m in db.children[key]:
            dest = m['move_id']
            move = db.cards.get(dest, {})
            kind = m['type_override'] or move['group_en']
            notes = [db.types.get(kind, kind)]
            if m['source_en'] == 'Curse':
                notes.append('幽灵使用者' if dest == 'm472-R2' else '非幽灵使用者')
            elif dest and move['title_en'] != m['source_en']:
                notes.append('招式表写作 ' + move['title_en'])
            if dest and kind != move['group_en']:
                notes.append('招式表属性为 ' + move['group_en'])
            if m['rank'] == '-':
                notes.append('核对缺失球标')
            yield [key, '招式 ' + m['position'], dest, m['source_en'], move.get('name_zh', m['label_zh']),
                   m['rank'], ' · '.join(notes)]


def export(db, source, folder):
    folder.mkdir(parents=True, exist_ok=True)
    for table in (*source, 'references'):
        require(not (folder / (table + '.csv')).exists(), folder, '已有译稿，导出不会覆盖原文件')
    for table, rows in source.items():
        with (folder / (table + '.csv')).open('x', encoding='utf-8-sig', newline='') as out:
            writer = csv.DictWriter(out, FIELDS[table].split(), lineterminator='\n')
            writer.writeheader()
            writer.writerows(rows)
    with (folder / 'references.csv').open('x', encoding='utf-8-sig', newline='') as out:
        csv.writer(out, lineterminator='\n').writerows(references(db, source['pokedex']))


def check(db, source, folder, *, complete=True):
    draft = {}
    for table in source:
        draft[table] = list(read_csv(folder / (table + '.csv'), FIELDS[table]))
        require(len(draft[table]) == len(source[table]), table, f'本组应有 {len(source[table])} 行')
    cards = {}
    for old, r in zip(source['pokedex'], draft['pokedex']):
        key = old['id']
        for field in LOCKED:
            require(old[field] == r[field], key, f'顺序或固定字段 {field} 发生改变')
        cards[key] = r
        if old['status'] == READY:
            require(old == r, key, '已有校对稿，请单独报告修正建议')
            continue
        require(r['status'] != READY, key, '译稿不可自行标记已校对')
        require(old['note'] in r['note'], key, '请保留原备注')
        if old['status'] == '已定名':
            require(r['status'] == '已定名' and r['name_zh'] == old['name_zh'], key, '请保留已有定名')
        if complete:
            if old['status'] != '已定名':
                require(r['status'] == '翻译中', key, '交稿请标为翻译中')
            required(r, DEX_REQUIRED)
            require(len(r['name_zh'].splitlines()) == 1, key, '标题不能换行')
            if any(old[f] != r[f] for f in VERIFY):
                require(r['note'] != old['note'], key, '修改预填数据须补充备注')
    moves = {}
    for old, m in zip(source['learnset'], draft['learnset']):
        key = old['dex_id']
        for field in ('dex_id', 'position', 'source_en'):
            require(old[field] == m[field], key, f'招式顺序或固定字段 {field} 发生改变')
        moves[key, m['position']] = m
        if old != m:
            require(db.cards[key]['status'] != READY, key, '不可更改校对稿的招式池')
            if complete:
                require(cards[key]['note'] != db.cards[key]['note'], key, '修改招式池须补充备注')
        if complete:
            if m['source_en'] == 'Any Move':
                require(m['label_zh'] == '任意招式' and m['type_override'] == '???', key, '请保留任意招式')
            else:
                require(m['move_id'], key, f'招式尚未关联 {m["source_en"]}')
    # 临时替换本批行，让跨批进化、形态和招式引用走全库的同一套校验。
    tables = dict(db.tables)
    tables['pokedex'] = [cards.get(r['id'], r) for r in tables['pokedex']]
    tables['learnset'] = [moves.get((r['dex_id'], r['position']), r) for r in tables['learnset']]
    staged = Catalog(tables=tables)
    if complete:
        for key, r in cards.items():
            if r['status'] != READY and r['name_zh'] != staged.hints[key]['zh']:
                require(r['note'] != db.cards[key]['note'], key, '名称与专名库不同，请核对形态并补充备注')
    return staged, draft['pokedex']


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('command', choices=('export', 'preview', 'check'))
    parser.add_argument('first', type=int, help='原书起页')
    parser.add_argument('last', type=int, help='原书末页，含本页')
    args = parser.parse_args()
    try:
        db = Catalog()
        source = batch(db, args.first, args.last)
        folder = DRAFTS / f'{args.first}-{args.last}'
        print(f'{len(source["pokedex"])} 张图鉴卡，{len(source["learnset"])} 行招式')
        if args.command == 'export':
            export(db, source, folder)
            print(folder)
        else:
            complete = args.command == 'check'
            staged, rows = check(db, source, folder, complete=complete)
            path = folder / 'preview.html'
            sample_preview(staged, rows, path, '图鉴译稿校对')
            print('交稿结构检查通过，请对照原书复核内容。' if complete else '草稿预览，尚未检查完整性。')
            print(path)
    except (ValueError, OSError, csv.Error) as exc:
        parser.error(str(exc))


if __name__ == '__main__':
    main()

"""按原书页码生成独立的特性译稿，检查和预览时不会回写总表。"""
import argparse
import csv

from build import sample_preview
from catalog import Catalog, FIELDS, HERE, READY, read_csv, require, required

DRAFTS = HERE.parent / 'tmp' / 'translation' / 'abilities'
LOCKED = ('id', 'page', 'slot', 'title_en', 'official_id', 'banner')


def batch(db, first, last):
    require(552 <= first <= last <= 596, '页码', '范围应在原书 552–596 页内')
    return [r for r in db.tables['abilities'] if first <= int(r['page']) <= last]


def export(rows, folder):
    folder.mkdir(parents=True, exist_ok=True)
    path = folder / 'abilities.csv'
    require(not path.exists(), path, '已有译稿，请继续编辑，导出不会覆盖原文件')
    with path.open('x', encoding='utf-8-sig', newline='') as out:
        writer = csv.DictWriter(out, FIELDS['abilities'].split(), lineterminator='\n')
        writer.writeheader()
        writer.writerows(rows)
    return path


def check(db, source, path):
    draft = list(read_csv(path, FIELDS['abilities']))
    require(len(draft) == len(source), path, f'本组应有 {len(source)} 条，实际 {len(draft)} 条')
    for old, r in zip(source, draft):
        key = old['id']
        for field in LOCKED:
            require(r[field] == old[field], key, f'顺序或固定字段 {field} 发生改变')
        if old['status'] == READY:
            require(r == old, key, '已有校对稿，请单独报告修正建议')
            continue
        status = '已定名' if old['status'] == '已定名' else '翻译中'
        require(r['status'] == status, key, f'交稿状态应为「{status}」')
        required(r, 'name_zh description effect')
        if old['status'] == '已定名':
            require(r['name_zh'] == old['name_zh'], key, '已有定名，改名建议请写入备注')
        if old['note']:
            require(old['note'] in r['note'], key, '请保留原备注')
        if r['name_zh'] != db.hints[key]['zh']:
            require(r['note'] and r['note'] != old['note'], key, '与专名库不一致，请写明依据')
        if not r['icons']:
            required(r, 'summary')
        db.check_icons(r)
        db.check_card(r)
    return draft


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('command', choices=('export', 'check'))
    parser.add_argument('first', type=int, help='原书起页')
    parser.add_argument('last', type=int, help='原书末页，含本页')
    args = parser.parse_args()
    try:
        db = Catalog()
        rows = batch(db, args.first, args.last)
        folder = DRAFTS / '657' / f'{args.first}-{args.last}'
        print(f'{len(rows)} 张卡，{rows[0]["id"]} 至 {rows[-1]["id"]}')
        if args.command == 'export':
            print(export(rows, folder))
        else:
            draft = check(db, rows, folder / 'abilities.csv')
            path = folder / 'preview.html'
            sample_preview(db, draft, path, '特性译稿校对')
            print('结构检查通过。请对照原书复核内容。')
            print(path)
    except (ValueError, OSError, csv.Error) as exc:
        parser.error(str(exc))


if __name__ == '__main__':
    main()

"""新版核对批次。仅处理本机 _reference 内的工作文件，不写网站和源表。"""
from pathlib import Path
import argparse
import csv
from collections import Counter

ROOT = Path(__file__).resolve().parents[2]
BASE = ROOT / '_reference' / '版本核对'
WORK = BASE / '独立复核'
GROUPS = [('A', '特性', 552, 596, 5, 313), ('M', '招式', 456, 545, 6, 853),
          ('D', '图鉴', 138, 447, 10, 1240)]
COLUMNS = ['批次', '核查键', '现有ID', '中文名', '旧页', '旧格', '旧标题', '新页', '新格',
           '新标题', '旧分册', '新分册']
NOTES = ['结论', '核查字段', '旧值', '新值', '原图证据', '中文影响', '疑点']
RESULTS = {'一致', '排版', '文字', '规则', '新增', '疑义'}


def read(path):
    with path.open(encoding='utf-8-sig', newline='') as stream:
        return list(csv.DictReader(stream))


def write(path, rows, mode='w'):
    with path.open(mode, encoding='utf-8-sig', newline='') as stream:
        csv.writer(stream).writerows(rows)


def batches():
    source = read(BASE / '卡片定位.csv')
    names = {r['id']: r['name_zh'] for file in ['pokedex', 'moves', 'abilities']
             for r in read(ROOT / '_dev' / 'catalog' / (file + '.csv'))}
    keys, seen = set(), set()
    for prefix, category, first, end, size, total in GROUPS:
        count = 0
        for i, start in enumerate(range(first, end + 1, size), 1):
            task = f'{prefix}{i:02d}'
            last = min(start + size - 1, end)
            rows = []
            for r in source:
                if r['类别'] != category or not start <= int(r['新页']) <= last:
                    continue
                uid = r['现有ID']
                key = f"{prefix}{r['新页']}-{r['新格']}"
                if key in keys or (uid and (uid in seen or uid not in names)):
                    raise ValueError(f'卡号重复或不属于现行源表 {uid} {key}')
                keys.add(key)
                if uid:
                    seen.add(uid)
                rows.append([task, key, uid, names.get(uid, '')] + [r[k] for k in COLUMNS[4:]])
            count += len(rows)
            yield task, category, start, last, rows
        if count != total:
            raise ValueError(f'{category} 覆盖异常 {count}/{total}')
    # 分派表冻结在 641 页版。已入库的新增特性仍保留原交稿的空旧 ID。
    added = {f'a657-{n}' for n in range(1, 9)}
    if seen != set(names) - added or len(keys) != len(source):
        raise ValueError('旧卡或新卡覆盖不全，请查定位表与源表')


def prepare(plan):
    WORK.mkdir(exist_ok=True)
    index = [['批次', '类别', '新版起页', '新版末页', '卡数', '未配旧卡', '直接转发']]
    for task, category, start, last, rows in plan:
        folder = WORK / task
        folder.mkdir(exist_ok=True)
        sheet = folder / '复核.csv'
        if not sheet.exists():
            write(sheet, [COLUMNS + NOTES] + [row + [''] * len(NOTES) for row in rows], 'x')
        message = (f'请按项目根目录《新旧改动核查.md》独立复核 {task}，'
                   f'新版{category} p.{start}–{last} 共 {len(rows)} 卡。只写本批次目录，'
                   f'逐卡看新旧原图并记录结果，运行 python -X utf8 _dev/revision/review.py check {task}，'
                   '汇报覆盖数、重要改动和疑点，不修改站点或源表。')
        index.append([task, category, start, last, len(rows), sum(not r[2] for r in rows), message])
    write(WORK / '派工表.csv', index)
    print(f'{len(plan)} 批，{sum(len(t[-1]) for t in plan)} 卡，已有复核表保留。')


def check(task, expected):
    sheet = WORK / task / '复核.csv'
    if not sheet.is_file():
        return [], [f'{task} 缺表']
    rows = read(sheet)
    if not rows or list(rows[0]) != COLUMNS + NOTES:
        return [], [f'{task} 表头已变或文件为空']
    lookup = {r[1]:r for r in expected}
    errors, reviewed, seen = [], [], set()
    for row in rows:
        key = row['核查键']
        if key not in lookup or key in seen or None in row or None in row.values():
            errors.append(f'{task} 重号、越界或列数异常 {key}')
            continue
        seen.add(key)
        if [row[c] for c in COLUMNS] != lookup[key]:
            errors.append(f'{task} 定位列已变 {key}')
            continue
        result = row['结论'].strip()
        if not result:
            continue
        required = ['核查字段', '原图证据', '中文影响']
        if result != '一致':
            required.extend(['旧值', '新值'])
        if result == '疑义':
            required.append('疑点')
        if result not in RESULTS or any(not row[c].strip() for c in required):
            errors.append(f'{task} 缺结论依据或结论无效 {key}')
        elif (not row['现有ID'] and result not in {'新增','疑义'}) or (row['现有ID'] and result == '新增'):
            errors.append(f'{task} 新旧对应待查，请标疑义 {key}')
        else:
            reviewed.append([row[c] for c in COLUMNS + NOTES])
    if missing := set(lookup) - seen:
        errors.append(f'{task} 缺 {len(missing)} 行')
    return reviewed, errors


def compare(combined, plan):
    """主核文件可选。独立交稿按新卡定位，分歧只供复看，保留原始结论。"""
    folder = BASE / '全书核查'
    files = [folder / '招式特性全表.csv', folder / '图鉴全表.csv']
    if not all(file.is_file() for file in files):
        print('本机缺少主核全表，跳过交叉对照。')
        return
    baseline = {}
    for file in files:
        for row in read(file):
            key = row['核查键']
            if key in baseline:
                raise ValueError(f'主核重复 {key}')
            baseline[key] = row
    if {k: r['现有ID'] for k, r in baseline.items()} != {
            row[1]: row[2] for *_, batch in plan for row in batch}:
        raise ValueError('主核与分批定位不匹配，请核查版本。')
    rows = [['复看提示', '主核分类', '主核记录'] + COLUMNS + NOTES]
    for submission in combined:
        key, result = submission[1], submission[len(COLUMNS)]
        entry = baseline[key]
        note = entry.get('主核摘要') or entry['主核说明']
        kind = entry.get('分类', '图鉴')
        quiet = kind == '初筛一致' or note.startswith('所查主要字段未见改动')
        if result == '疑义':
            flag = '疑义待裁定'
        elif result == '新增':
            flag = '查新增字段'
        elif quiet and result != '一致':
            flag = '独立复核发现差异'
        elif not quiet and result == '一致':
            flag = '主核有记录，复核一致'
        elif quiet:
            flag = '一致抽查'
        else:
            flag = '逐项对读'
        rows.append([flag, kind, note] + submission)
    write(WORK / '交叉对照.csv', rows)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action', choices=['prepare','check','summary'])
    parser.add_argument('task', nargs='?')
    args = parser.parse_args()
    plan = list(batches())
    if args.action == 'prepare':
        return prepare(plan)
    if args.action == 'check' and args.task not in {t[0] for t in plan}:
        parser.error('请指定有效批次，如 A01')
    report, combined, issues = [], [], []
    for task, category, start, last, rows in plan:
        if args.action == 'check' and args.task != task:
            continue
        reviewed, errors = check(task, rows)
        counts = Counter(row[len(COLUMNS)] for row in reviewed)
        summary = [task, len(rows), len(reviewed), len(rows)-len(reviewed), len(errors)]
        report.append(summary + [counts[k] for k in sorted(RESULTS)])
        issues.extend(errors)
        combined.extend(reviewed)
        if args.action == 'check':
            print(f'{task} 合格 {len(reviewed)}/{len(rows)}，待核 {summary[3]}，错误 {summary[4]}',dict(counts))
    if args.action == 'summary':
        write(WORK/'进度.csv', [['批次','应核','合格','待核','错误']+sorted(RESULTS)] + report)
        write(WORK/'独立结果.csv', [COLUMNS+NOTES]+combined)
        compare(combined, plan)
        print(f'已收 {len(combined)}/{sum(len(t[-1]) for t in plan)} 卡，错误 {len(issues)}')
    for problem in issues[:25]:
        print(problem)
    if issues or (args.action == 'check' and report[0][3]):
        raise SystemExit(1)


if __name__ == '__main__':
    main()

"""站点片段与本机检索共用卡片排版。译稿只作纯文本处理。"""
import argparse
import csv
from html import escape
from pathlib import Path
import sqlite3
import tempfile
import json
import os
import re
from catalog import BADGES, LABEL_BADGES, Catalog, OUT, HERE, ROOT, READY, CHAPTERS, STATS, RANKS, CATEGORIES, parts


def text(value):
    return escape(value).replace('\n', '<br>')


def fields(*pairs):
    return '<dl>' + ''.join(f'<dt>{label}</dt><dd>{value}</dd>' for label, value in pairs if value) + '</dl>'


def table(headers, rows):
    head = ''.join(f'<th scope="col">{h}</th>' for h in headers)
    body = ''.join('<tr>' + ''.join(f'<td>{v}</td>' for v in row) + '</tr>' for row in rows)
    return f'<table><thead><tr>{head}</tr></thead><tbody>{body}</tbody></table>'


def tooltip(name, detail, content, conditional=False):
    css = 'cat-symbol cat-conditional' if conditional else 'cat-symbol'
    return (f'<span class="{css}" role="button" tabindex="0" aria-label="{escape(name)}" '
            f'data-icon-tip="{escape(detail)}">{content}</span>')


def symbol(stem, name, detail, caption='', conditional=False):
    image = f'<img src="assets/img/{stem}.webp" data-no-zoom loading="lazy" alt="">'
    return tooltip(name, detail, image + text(caption), conditional)


def effect_icon(db, token, effect, *, ability=False, own=False):
    """参数徽章使用本站组件。星号标记的图示在浮窗中保留完整触发条件。"""
    stem = token.removeprefix('*')
    conditional = stem != token
    if stem in db.icons:
        name, tip = db.icons[stem]
        if effect and (conditional or stem == 'mv-shield' or ability):
            tip = effect
        if ability and stem.startswith('tgt-'):
            # 特性中的目标图也可指触发者，不能套用招式的选人规则。
            name = {'tgt-ally-all': '范围内友方', 'tgt-foe': '对手', 'tgt-ally': '友方',
                    'tgt-foe-random': '一名对手', 'tgt-self': '自身'}.get(stem, name)
        return symbol(stem, name, tip, conditional=conditional)
    if stem in LABEL_BADGES:
        content = f'<span class="cat-label">{text(stem)}</span>'
    elif stem == '封锁':
        # 旧素材 mv-blocking 实际为绿色自身目标图标。
        content = '<span class="cat-block"></span>'
    elif stem == '替换使用者':
        content = '<span class="cat-switch"></span>'
    elif stem == '替换对手':
        content = '<span class="cat-switch cat-opponent"></span>'
    elif stem == '完整场景':
        content = '<span class="clock scene"></span>'
    elif stem.startswith('持续'):
        content = f'<span class="clock" data-n="{stem[2:-1]}"></span>'
    elif stem.startswith('掷伤害骰'):
        amount = stem[4:]
        stem = f'掷{amount}颗伤害骰'
        content = f'<icon-frame class="damage"><b>伤害骰</b><span>{amount}</span></icon-frame>'
    elif stem.startswith(('伤害骰', '命中骰', '概率骰+', '概率骰-')):
        label, amount = stem[:3], stem[3:]
        cls = 'debuff' if amount.startswith('-') else 'buff'
        content = f'<icon-frame class="{cls}"><b>{label}</b><span>{amount}</span></icon-frame>'
    elif stem.startswith('概率骰'):
        content = f'<span class="dice-pool" data-n="{stem[3:]}"></span>'
    else:
        side, label, amount = re.fullmatch(r'(自身|己方|敌方)?(.+?)([↑↓+]?(?:\d+|✓|×|½|X))', stem).groups()
        blue = side in ('自身', '己方') if side else (own if ability else amount.startswith('↑'))
        style = BADGES.get(label, 'buff' if blue else 'debuff')
        if label.startswith('灼伤') and label.endswith('级'):
            grade = label[2]
            style = 'burn' if grade == '1' else 'burn' + grade
            label = '灼伤' + grade
            stem = '灼伤' + grade + '级' + ('，' + amount + '枚概率骰' if amount.isdigit() else amount)
        elif side and label == '命中':
            style = 'debuff'
        elif label in ('异常', '禁用', '威力', '减伤'):
            style = {'异常': 'flinch', '禁用': 'disabled', '威力': 'power', '减伤': 'buff'}[label]
        if amount in ('✓', '×'):
            mark = 'always' if amount == '✓' else 'never'
            number = f'<span class="{mark}"></span>'
        else:
            number = f'<span>{amount}</span>'
        content = f'<icon-frame class="{style}"><b>{label}</b>{number}</icon-frame>'
    return tooltip(stem, effect or '请对照原书核对效果。', content, conditional)


def stat(label, score):
    dots = ''
    if score:
        base, limit = map(int, score.split('/'))
        dots = f'<span class="cat-dots" aria-hidden="true">{"●" * base}{"○" * (limit-base)}</span>'
    return f'<div>{label}<b>{score or "—"}</b>{dots}</div>'


def card(db, r, preview=False):
    key = r['id']
    children = db.children.get(key, [])

    def value(field):
        if r[field]:
            return text(r[field])
        return '<span class="cat-blank">待填</span>' if preview else ''

    def ref(dest):
        other = db.cards[dest]
        label = text(other['name_zh'] or other['title_en'])
        return f'<button data-ref="{dest}">{label}</button>' if preview else label

    def refs(field):
        return ' · '.join(map(ref, parts(r[field])))

    def type_tag(kind):
        label = '无属性' if kind == 'Typeless' else db.types.get(kind, '???')
        if kind not in db.types:
            return f'<span class="cat-tag">{label}</span>'
        slug = 'fight' if kind == 'Fighting' else kind.lower()
        return (f'<span class="cat-tag type-item type-{slug}" role="button" tabindex="0" '
                f'aria-label="{label}属性，查看克制关系"><span class="zh">{label}</span></span>')

    def rank_tag(rank):
        if rank == '-':
            return '—'
        stem, detail = db.icons[rank]
        return symbol(stem, RANKS[rank], detail, RANKS[rank])

    def type_list(cell):
        names = {name: kind for kind, name in db.types.items()}
        return ' '.join(type_tag(names[t]) if t in names else text(t) for t in cell.split('、'))

    def types_in(field):
        return type_list(r[field]) if r[field] else value(field)

    def table_cell(row, i):
        cell = row[f'cell{i}']
        if i == 2 and key in ('s530-L4', 's530-R3'):
            return type_list(cell) or '—'
        if i == 1 and key in ('s532-R1', 's532-R3') and cell == row['position']:
            n = int(cell)
            dots = '●' * n + '○' * (10 - n)
            return f'<b>{n}</b><span class="cat-scale" aria-hidden="true">{dots}</span>'
        return text(cell) or '—'

    def paragraph(field):
        return f'<p>{text(r[field])}</p>' if r[field] else ''

    foot = ''
    if key.startswith('d'):
        tags = ''.join(type_tag(t) for t in (r['type1'], r['type2']) if t)
        number = f'#{int(r["species_id"]):03d} ' if r['species_id'] else ''
        header = f'{number}{tags} <b>基础 HP {text(r["base_hp"])}</b> 建议等级 {rank_tag(r["rank"])}'
        stats = ''.join(stat(label, r[k]) for k, label in STATS.items())
        body = f'<div class="cat-stats">{stats}</div>'
        if r['image']:
            body += f'<div class="cat-art"><img src="assets/img/{r["image"]}.webp" loading="lazy" alt=""></div>'
        body += fields(('分类', value('classification')), ('身高', value('height')), ('体重', value('weight')),
                       ('特性', refs('ability_ids')), ('进化阶段', value('stage')),
                       ('进化条件', text(r['evolution_time'])), ('进化链', refs('evolution_ids')))
        body += paragraph('description')
        if children:
            rows = []
            for c in children:
                move = c['move_id']
                kind = c['type_override'] or db.cards[move]['group_en']
                label = ref(move) if move else text(c['label_zh'] or c['source_en'])
                if preview and not move and not c['label_zh']:
                    label += '（待核）'
                rows.append((rank_tag(c['rank']), type_tag(kind), label))
            body += '<details><summary>可学招式 · ' + str(len(rows)) + '</summary>'
            body += table(('等级', '属性', '招式'), rows) + '</details>'
        elif preview:
            body += '<p class="cat-blank">可学招式待录入</p>'
    elif key.startswith('m'):
        def category_icon(c):
            stem = 'cat-' + c.lower()
            name, tip = db.icons[stem]
            if r['group_en'] == 'Typeless':
                name = CATEGORIES[c] + '战技'
                tip = {'Physical': '以物防抵抗，造成无属性伤害。',
                       'Special': '以特防抵抗，造成无属性伤害。',
                       'Support': '不直接造成伤害，具体效果见战技说明。'}[c]
            elif key == 'm510-R5':
                tip = '原书将食梦列为变化招式，但印有特殊图标和伤害池。请参阅卡片说明。'
            return symbol(stem, name, tip, CATEGORIES[c])
        category = ' / '.join(category_icon(c) for c in r['category'].split('/'))
        header = f'{type_tag(r["group_en"])} {category} <b>威力 {value("power")}</b>'
        if not preview:
            header += f' <span lang="en">{text(r["title_en"])}</span>'
        body = fields(('命中', value('accuracy')), ('伤害池', value('damage')),
                      ('目标', value('target')), ('附加效果', value('effect')))
        foot = paragraph('description')
    elif key.startswith('a'):
        header = (symbol('mv-unique', '专属特性', '专属特性无法被复制或替换，与普通特性冲突时优先。', '专属特性')
                  if r['banner'] == 'star' else '普通特性')
        if not preview:
            header += f' <span lang="en">{text(r["title_en"])}</span>'
        body = fields(('描述', value('description')), ('效果', value('effect')))
    else:
        header = {'type': '属性导言', 'maneuvers': '战技', 'rule': '补充规则', 'examples': '示例',
                  'table': '速查表', 'closing': '结语'}[r['kind']]
        body = ''
        if r['kind'] == 'type':
            header += ' ' + type_tag(r['group_en'])
            body += fields(('效果绝佳', types_in('strong')), ('效果不好', types_in('weak')), ('没有效果', types_in('immune')))
        if r['move_ids']:
            body += fields(('相关招式', refs('move_ids')))
        body += ''.join(f'<p>{p}</p>' for p in value('body').split('<br><br>'))
        if children:
            cols = range(1, int(r['columns']) + 1)
            headers = [value(f'header{i}') for i in cols]
            rows = [[table_cell(c, i) for i in cols] for c in children]
            body += table(headers, rows)
        body += paragraph('afterword')
    if r.get('icons') or (key.startswith('a') and r['summary']):
        tokens = parts(r['icons'])
        icons = []
        for token in tokens:
            if token == 'tgt-ally-all' and key == 'm459-R3':
                icons.append(symbol(token, '范围内所有友方', r['target']))
            elif token.startswith('属性'):
                icons.append(type_tag(token[2:]))
            elif token == '→':
                icons.append('<span aria-label="转为">→</span>')
            else:
                own = any(t in tokens for t in ('tgt-self', 'tgt-ally-all', 'tgt-ally'))
                icons.append(effect_icon(db, token, r['effect'], ability=key.startswith('a'), own=own))
        legend = paragraph('summary') if key.startswith('a') else ''
        if key == 'a565-7' and r['summary']:
            times = [line.split('　', 1) for line in r['summary'].splitlines()]
            if all(len(pair) == 2 for pair in times):
                legend = table(('地点', '同伴抵达时间'), [[text(cell) for cell in pair] for pair in times])
        body = (f'<div class="cat-content"><div>{body}</div>'
                f'<div class="cat-icons">{"".join(icons)}{legend}</div></div>')
    banner = ' cat-star' if r.get('banner') == 'star' else ''
    return (f'<div class="book-catalog cat-{key[0]}{banner}" data-entry="{key}">'
            f'<div class="cat-band">{header}<small>p.{r["page"]}</small></div>{body}{foot}</div>')


def ability_preview(db, rows, path, title, *, base=None):
    """样板和分组译稿共用同一套渲染逻辑，不写入章节。"""
    sample = (HERE / 'sample.html').read_text('utf8')
    base = base or (Path(os.path.relpath(HERE.parent.parent, path.parent)).as_posix() + '/')
    sample = sample.replace('<base href="../../../">', f'<base href="{base}">')
    pages = '–'.join(dict.fromkeys((rows[0]['page'], rows[-1]['page'])))
    sample = sample.replace('<!--TITLE-->', title).replace('<!--PAGES-->', pages)
    cards = []
    for r in rows:
        zh = r['name_zh'] or db.hints.get(r['id'], {}).get('zh', '待定名')
        cards.append(f'<article id="{r["id"]}"><h2>{text(zh)} <small lang="en">{text(r["title_en"])}</small></h2>'
                     f'{card(db, r, preview=True)}</article>')
    path.write_text(sample.replace('<!--CARDS-->', '\n'.join(cards)), encoding='utf8')


def ability_groups(db):
    groups = {}
    for row in db.tables['abilities']:
        if row['status'] == READY:
            groups.setdefault(row['title_en'][0].upper(), []).append(row)
    return groups


def render(db, folder):
    index = []
    samples = {'bug': [], 'typeless': []}
    groups = ability_groups(db)
    for chapter, (first, last, pdf) in CHAPTERS.items():
        snippets = []
        for key, r in sorted(db.cards.items(), key=lambda pair: (pair[1]['page'], pair[1]['slot'])):
            page = int(r['page'])
            if not first <= page <= last:
                continue
            if r['status'] == READY:
                if key.startswith('a'):
                    letter = r['title_en'][0].upper()
                    if key == groups[letter][0]['id']:
                        # Docsify 只将 ASCII 大写字母转成小写。保留「ＡＲ系统」的全角大写。
                        links = ''.join(f'<a href="#/10-abilities?id={text(item["name_zh"])}">'
                                        f'{text(item["name_zh"])}</a>' for item in groups[letter])
                        snippets.append(f'## {letter}\n\n<nav class="ability-names" aria-label="{letter} 组特性">{links}</nav>\n')
                content = card(db, r)
                heading = '##' if r.get('kind') in ('type', 'maneuvers') or key in ('s529-R1', 's531-R2', 's579-5') else '###'
                name = text(r['name_zh'])
                if key == 'm472-R3':
                    name += '（非幽灵使用者）'
                if key in ('s529-R2', 's530-L1', 's530-L3', 's530-R3', 's531-L1'):
                    name += '（补充规则）'
                snippets.append(f'{heading} {name}\n\n{content}\n')
                group = r.get('group_en')
                if group in ('Bug', 'Typeless') or (key.startswith('s') and 529 <= page <= 532):
                    sample = samples['bug' if group == 'Bug' else 'typeless']
                    sample.append(f'<article id="{key}"><h2>{text(r["name_zh"])} '
                                  f'<small lang="en">{text(r["title_en"])}</small></h2>{content}</article>')
            hint = db.hints.get(key)
            info = f'{hint["zh"]} · {hint["status"]}' if hint else ''
            group = r.get('group_en') or r.get('region_en') or ''
            note = r['note']
            if key.startswith('d'):
                issues = [c['source_en'] for c in db.children[key] if
                          (not c['move_id'] and not c['label_zh']) or c['rank'] == '-' or
                          (c['move_id'] and c['type_override'] and c['type_override'] != db.cards[c['move_id']]['group_en'])]
                if issues:
                    note = ' · '.join(filter(None, [note, '招式表待核 ' + '、'.join(issues)]))
            index.append(dict(id=key, title=r['title_en'], zh=r['name_zh'], hint=info,
                              status=r['status'], note=note, page=page, group=group,
                              pdf=f'{pdf}#page={page-first+1}', html=card(db, r, preview=True)))
        (folder / (chapter + '.md')).write_text('\n'.join(snippets), encoding='utf8')
    source = (HERE / 'preview.html').read_text('utf8')
    payload = json.dumps(index, ensure_ascii=False, separators=(',', ':')).replace('<', '\\u003c')
    (folder / 'index.html').write_text(source.replace('/*ENTRIES*/', payload), encoding='utf8')
    sample_html = (HERE / 'sample.html').read_text('utf8')
    ability_preview(db, [r for r in db.tables['abilities'] if r['page'] == '536'],
                    folder / 'abilities.html', '特性翻译样板', base='../../../')
    for slug, title, pages in [('bug', '虫属性招式', '440–443'), ('typeless', '无属性战技与招式补充规则', '528–532')]:
        html = sample_html.replace('<!--TITLE-->', title).replace('<!--PAGES-->', pages)
        html = html.replace('<!--CARDS-->', '\n'.join(samples[slug]))
        (folder / (slug + '.html')).write_text(html, encoding='utf8')


def sync_chapter(db, folder, target, chapter, count, title, menu):
    """只替换指定章节的标记区，保留简介和后记。"""
    first, last, _ = CHAPTERS[chapter]
    rows = [r for r in db.cards.values() if first <= int(r['page']) <= last]
    if len(rows) != count or any(r['status'] != READY for r in rows):
        raise ValueError(f'{title}尚未全部校对')
    marker = chapter.split('-', 1)[1]
    start, end = f'<!-- {marker}:start -->', f'<!-- {marker}:end -->'
    source = target.read_text('utf8')
    if source.count(start) != 1 or source.count(end) != 1 or source.index(start) >= source.index(end):
        raise ValueError(f'请检查{title}起止标记')
    intro, tail = source.split(start)
    suffix = tail.split(end)[1]
    body = (folder / (chapter + '.md')).read_text('utf8')
    if body.count('data-entry="') != count:
        raise ValueError(f'{title}片段不完整')
    output = f'{intro}{start}\n\n## {title}\n\n{menu}\n\n{body}\n{end}{suffix}'
    target.write_text(output, encoding='utf8', newline='\n')


def sync_moves(db, folder, target):
    links = []
    for r in db.tables['sections']:
        if r.get('kind') == 'type' or r['id'] in ('s528-L4', 's529-R1', 's531-R2', 's532-R1', 's532-R3'):
            title = text(r['name_zh'])
            label = title.removesuffix('属性招式')
            links.append(f'<a href="#/09-moves?id={title}">{label}</a>')
    menu = '<nav class="move-links" aria-label="招式分类">' + ''.join(links) + '</nav>'
    sync_chapter(db, folder, target, '09-moves', 886, '招式列表', menu)


def sync_abilities(db, folder, target):
    links = ''.join(f'<a href="#/10-abilities?id={letter.lower()}">{letter}</a>'
                    for letter in ability_groups(db))
    menu = ('按英文名首字母跳转，或用站内搜索查找中英文特性名。\n\n'
            f'<nav class="move-links ability-letters" aria-label="特性首字母">{links}</nav>')
    sync_chapter(db, folder, target, '10-abilities', 306, '特性列表', menu)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--build', action='store_true', help='校验后生成本机数据库、预览和已校对的 Markdown 片段')
    parser.add_argument('--sync-moves', action='store_true', help='同时更新站点第九章的招式列表')
    parser.add_argument('--sync-abilities', action='store_true', help='同时更新站点第十章的特性列表')
    args = parser.parse_args()
    try:
        catalog = Catalog()
        print(' · '.join(f'{k} {len(v)}' for k, v in catalog.tables.items()))
        print(f'关联 {len(catalog.links)} · 已校对 {sum(r["status"] == READY for r in catalog.cards.values())}')
        if args.build or args.sync_moves or args.sync_abilities:
            OUT.mkdir(parents=True, exist_ok=True)
            with tempfile.TemporaryDirectory(dir=OUT) as work:
                stage = Path(work)
                catalog.database(stage / 'catalog.sqlite3')
                render(catalog, stage)
                if args.sync_moves:
                    sync_moves(catalog, stage, ROOT / '09-moves.md')
                if args.sync_abilities:
                    sync_abilities(catalog, stage, ROOT / '10-abilities.md')
                for child in stage.iterdir():
                    child.replace(OUT / child.name)
            print(OUT / 'index.html')
    except (ValueError, OSError, csv.Error, sqlite3.Error) as exc:
        parser.error(str(exc))


if __name__ == '__main__':
    main()

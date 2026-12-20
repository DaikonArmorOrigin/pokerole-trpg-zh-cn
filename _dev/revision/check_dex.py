"""只读检查图鉴分段验收稿，使用本机两份核查结果，不写入正式目录库。"""
import csv
import hashlib
import re
import sqlite3
import sys
from collections import defaultdict
from contextlib import closing
from pathlib import Path
from tempfile import TemporaryDirectory

from PIL import Image

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
CAT = HERE.parent / 'catalog'
SOURCE = ROOT / '_reference/版本核对'
BASELINE = SOURCE / '图鉴旧表'
MOVE_ALIASES = {'Sabbiardente': 'Scorching Sands', 'Lanciafiamme': 'Flamethrower',
                'Eterelama': 'Air Slash', 'Sintesi': 'Synthesis',
                'Zap Canon': 'Zap Cannon', 'Extraensory': 'Extrasensory', 'Blizard': 'Blizzard',
                'Vice Grip': 'Vise Grip', 'Mud Slap': 'Mud-Slap', 'Mud slap': 'Mud-Slap',
                'Baby-Doll-Eyes': 'Baby-Doll Eyes', 'High Horse Power': 'High Horsepower',
                'Double Edge': 'Double-Edge', 'PsychicTerrain': 'Psychic Terrain',
                'Liquiation': 'Liquidation', 'Make it Rain': 'Make It Rain'}
TYPE_ALIASES = {'Fight': 'Fighting', 'Elettro': 'Electric', 'Agua': 'Water'}
UNOVA_OVERRIDES = {
    ('D301-3', 8): ('Sandstorm', 'Ground'), ('D301-4', 8): ('Sandstorm', 'Ground'),
    ('D302-1', 8): ('Sandstorm', 'Ground'), ('D310-4', 17): ('Spikes', 'Rock'),
    ('D314-1', 20): ('Rollout', 'Ground'),
}
METAL_CLAW_SLOTS = {('D147-3', 8), ('D148-1', 7), ('D154-3', 1), ('D155-1', 1), ('D155-4', 6)}
BLANK_ABILITIES = {'D360-1': '10526', 'D386-4': '10544'}
UB_CODES = {
    'D382-1': '793', 'D382-2': '794', 'D382-3': '795', 'D382-4': '796',
    'D383-1': '797', 'D383-2': '798', 'D383-3': '799',
    'D385-3': '803', 'D385-4': '804', 'D386-1': '805', 'D386-2': '806',
}
MEGA_PARENTS = {'D344-4': 'd657-29', 'D360-1': 'd347-1'}
ALOLA_MOVES = {('D361-1', 25): 'm445-R1', ('D374-2', 15): 'm510-L4', ('D379-4', 14): 'm508-R1'}
# 新版两张武道熊师互换了主图。按解码后的 RGBA 像素校验，避免同物种的插图错位。
UPDATED_ART = {
    'D403-2': '43a7dacfc8b13be4', 'D404-1': '45cc8ac8a4c86713',
    'D405-1': '4d08fed03206a10a', 'D405-2': '02aa558315fa8213',
    'D409-2': '04e304b95bcb8e6b', 'D410-1': 'e9dd6429d07cbf85', 'D410-2': '5a0b8423c3aafe4c',
    'D427-1': '9044e9436bc803f6', 'D432-1': 'a1b1268034f4f6a6', 'D433-1': 'c7f63a822f7d1e57',
    'D433-2': '6e7e966ef66fa772', 'D433-3': 'c2b08642de8487b1', 'D433-4': 'bd6856574aba5974',
    'D434-2': '40c420ad7c2350c8', 'D434-4': '420340dd8a6c3c88', 'D437-4': 'd1f14afae76ee2f2',
    'D439-3': '2e7080b0a9f43427',
}
PALDEA_MOVES = {
    ('D437-4', 21): 'm493-L2', ('D441-1', 23): 'm446-R4',
    ('D443-1', 20): 'm449-L2', ('D443-1', 23): 'm476-R2',
    ('D446-2', 20): 'm454-R5', ('D446-3', 23): 'm515-L2',
}


def read(path):
    with path.open(encoding='utf-8-sig', newline='') as stream:
        return list(csv.DictReader(stream))


def index(path, field='id'):
    rows = read(path)
    result = {r[field]: r for r in rows}
    if len(result) != len(rows):
        raise ValueError(f'{path} 的 {field} 重复')
    return result


def check(segment, staged_cards=None):
    match = re.fullmatch(r'D(\d\d)-D(\d\d)', segment)
    if not match:
        raise ValueError('请指定批次范围，如 D01-D02')
    start, end = map(int, match.groups())
    if not 1 <= start <= end <= 31:
        raise ValueError('批次应在 D01 至 D31 之间')
    folder = HERE / 'dex' / segment
    original = index(BASELINE / 'pokedex.csv')
    cards = index(folder / 'pokedex.csv')
    decisions = index(folder / '逐卡验收.csv', '核查键')
    independent = index(SOURCE / '独立复核/独立结果.csv', '核查键')
    primary = index(SOURCE / '全书核查/图鉴全表.csv', '核查键')
    keys = [f'D{page}-{pos}' for page in range(138, 448) for pos in range(1, 5)]
    new = [k for k in keys if not independent[k]['现有ID']]
    ids = {k: independent[k]['现有ID'] or f'd657-{new.index(k) + 1}' for k in keys}
    if len(new) != 46 or len(set(ids.values())) != 1240 or set(keys) != set(primary):
        raise ValueError('全书核查键或新旧 ID 覆盖异常')
    keys = keys[40 * (start - 1):40 * end]
    if list(decisions) != keys or list(cards) != [ids[k] for k in keys]:
        raise ValueError('验收表或候选表缺卡、卡号冲突或顺序有误')
    forms = index(CAT.parent / 'official/forms.csv')
    moves = index(CAT / 'moves.csv')
    abilities = index(CAT / 'abilities.csv')
    pool = defaultdict(dict)
    for row in read(SOURCE / '全书核查/招式池全表.csv'):
        k, pos = row['核查键'], row['新位置']
        if k in decisions and pos:
            if pos in pool[k]:
                raise ValueError(f'{k} 新位置 {pos} 重复')
            pool[k][pos] = row
    learn = defaultdict(list)
    for row in read(folder / 'learnset.csv'):
        learn[row['dex_id']].append(row)
    if list(learn) != list(cards):
        raise ValueError('候选图鉴与招式池的卡号或顺序不符')
    changes = {}
    for row in read(folder / '招式位裁定.csv'):
        pair = row['卡号'], row['位置']
        if pair in changes or not row['裁定']:
            raise ValueError(f'{pair} 裁定重复或空白')
        changes[pair] = row
    old_pool = {(r['dex_id'], r['position']): r for r in read(BASELINE / 'learnset.csv')}
    all_cards = original | (staged_cards or {}) | cards
    for k in keys:
        decision, report, ref = decisions[k], independent[k], primary[k]
        key = ids[k]
        card = cards[key]

        def same(field, actual, expected):
            if actual != expected:
                raise ValueError(f'{k} {key} {field} 取得 {actual!r}，预期 {expected!r}')

        same('表头', list(card), list(next(iter(original.values()))))
        same('位置', f"D{card['page']}-{card['slot']}", k)
        same('交稿', (decision['批次'], decision['交稿判定'], decision['原ID']),
             (report['批次'], report['结论'], report['现有ID']))
        same('卡号', (decision['入库ID'], decision['中文名']), (key, card['name_zh']))
        same('主核旧卡号', ref['现有ID'], report['现有ID'])
        same('招式位数', (decision['旧招式数'], decision['新招式数']), (ref['旧招式数'], ref['新招式数']))
        # 超级烈空坐的黑底问号两版都存在，不能作为传说等级入库。
        special = k == 'D258-2'
        same('特殊图标', decision.get('特殊图标', ''), '问号图标' if special else '')
        same('传说等级', decision.get('传说等级', ''), '' if special else ref['新徽记'])
        if special:
            same('问号原印', ref['新徽记'], '问号图标')
        same('状态', card['status'], '已校对')
        if 188 <= int(card['page']) <= 217:
            same('地区页眉', card['region_en'], 'Kanto' if int(card['page']) < 190 else 'Johto')
        elif 218 <= int(card['page']) <= 258:
            same('地区页眉', card['region_en'], 'Johto & Hoenn' if card['page'] == '218' else 'Hoenn')
        elif 259 <= int(card['page']) <= 291:
            same('地区页眉', card['region_en'], 'Hoenn & Sinnoh' if card['page'] == '259' else 'Sinnoh')
        elif 292 <= int(card['page']) <= 337:
            same('地区页眉', card['region_en'], 'Sinnoh & Unova' if card['page'] == '292' else 'Unova')
        elif 338 <= int(card['page']) <= 357:
            same('地区页眉', card['region_en'], 'Kalos')
            same('正文不重复分类', card['description'].startswith(card['classification'] + '。'), False)
            if key in original:
                same('旧卡可见点数', ref['新五维'], ref['旧五维'])
                same('旧卡进化条件', card['evolution_time'], original[key]['evolution_time'])
            elif k == 'D344-3':
                same('永恒之花', (card['form_id'], card['stage'], card['evolution_time'], card['evolution_ids'],
                              decision['传说等级']), ('10163', '二阶', '不再进化', 'd333-1|d657-29', '英雄级'))
                same('永恒之花招式', [x['move_id'] for x in learn[key]],
                     [x['move_id'] for x in learn['d333-2'][:14]] + ['m457-L5', 'm491-L4', 'm499-R5', 'm513-R1'])
            else:
                same('新增超级形态', card['stage'], '超级进化')
                same('形态英文名', forms[card['form_id']]['en'], card['title_en'].replace('Mega-', 'Mega '))
                if k == 'D347-1':
                    same('超级超能妙喵雄性', forms[card['form_id']]['slug'], 'meowstic-male-mega')
        elif 358 <= int(card['page']) <= 387:
            region = {'361': 'Kalos & Alola', '387': 'Alola & Galar'}.get(
                card['page'], 'Kalos' if int(card['page']) < 361 else 'Alola')
            same('地区页眉', card['region_en'], region)
            if key not in original:
                same('新增超级形态', card['stage'], '超级进化')
                # 老翁龙标题漏 r，玛机雅娜的主图和进化缩略图均为红金配色。
                form_name = {'D378-4': 'Mega Drampa', 'D385-1': 'Mega Original Magearna'}.get(
                    k, card['title_en'].replace('Mega-', 'Mega '))
                same('形态英文名', forms[card['form_id']]['en'], form_name)
            else:
                same('旧卡进化条件', card['evolution_time'], original[key]['evolution_time'])
                same('旧卡插图更新', '插图' in decision['验收处理'].split('、'), k in ('D365-2', 'D365-3'))
                if k == 'D376-1':
                    same('拳海参标题', card['title_en'], '#771 Pyukumuku')
        elif 388 <= int(card['page']) <= 417:
            page = int(card['page'])
            region = {388: 'Alola', 389: 'Alola & Galar', 412: 'Galar & Hisui'}.get(
                page, 'Galar' if page < 412 else 'Hisui' if page < 415 else 'Paldea')
            same('地区页眉', card['region_en'], region)
            if k == 'D403-2':
                same('超级列阵兵', (card['form_id'], card['stage'], card['evolution_time'], card['ability_ids']),
                     ('10528', '超级进化', '', 'a542-6'))
            else:
                old = original[key]
                same('旧卡插图更新', '插图' in decision['验收处理'].split('、'), k in UPDATED_ART)
                same('进化条件', card['evolution_time'], '使用不同的苹果' if k == 'D395-1' else old['evolution_time'])
                same('标题', card['title_en'], '#912 Quaxly' if k == 'D416-3' else old['title_en'])
                for field in ('image', 'evolution_ids', 'ability_ids', 'stage'):
                    same(field, card[field], old[field])
        elif 418 <= int(card['page']) <= 447:
            same('地区页眉', card['region_en'], 'Kitakami' if 443 <= int(card['page']) <= 445 else 'Paldea')
            if key in original:
                old = original[key]
                same('旧卡插图更新', '插图' in decision['验收处理'].split('、'), k in UPDATED_ART)
                same('标题', card['title_en'], '#1020 Gouging Fire' if k == 'D446-1' else old['title_en'])
                same('阶段', card['stage'], {'D443-1': '二阶', 'D443-4': '未知'}.get(k, old['stage']))
                same('进化条件', card['evolution_time'], '掌握龙声鼓舞' if k == 'D445-4' else old['evolution_time'])
                for field in ('image', 'evolution_ids', 'ability_ids', 'type1'):
                    same(field, card[field], old[field])
                same('第二属性', card['type2'], 'Fire' if k == 'D444-4' else old['type2'])
                same('建议等级', card['rank'], 'Standard' if k == 'D438-4' else old['rank'])
            else:
                same('新增超级形态', (card['stage'], card['evolution_time']), ('超级进化', ''))
                if k != 'D434-2':
                    same('形态英文名', forms[card['form_id']]['en'], card['title_en'].replace('Mega-', 'Mega '))
        if k == 'D197-4':
            same('茸茸羊标题', card['title_en'], '#180 Flaaffy')
        elif k == 'D227-2':
            same('奇鲁莉安两条进化条件', card['evolution_time'], '中速进化为沙奈朵，使用觉醒之石进化为艾路雷朵')
        elif k in ('D236-1', 'D244-2'):
            same('新版标题', card['title_en'], ('#340 ' if k == 'D244-2' else '') + ref['新标题'])
        elif k == 'D250-4':
            same('冰鬼护阶段', card['stage'], '最终阶')
        elif k == 'D252-2':
            same('猎斑鱼标题', card['title_en'], '#367 Huntail')
        elif k == 'D254-2':
            same('铁哑铃标题', card['title_en'], '#374 Beldum')
        elif k == 'D272-1':
            same('东施喵标题', card['title_en'], '#432 Purugly')
        elif k == 'D284-1':
            same('艾路雷朵进化条件', card['evolution_time'], '使用觉醒之石')
        elif k in ('D298-2', 'D305-4', 'D326-3'):
            same('合众标题', card['title_en'], '#' + card['species_id'] + ' ' + ref['新标题'])
        elif k == 'D307-3':
            same('洗翠裙儿小姐分类', card['classification'], '旋转宝可梦')
        elif k == 'D310-2':
            same('伽勒尔达摩模式分类', card['classification'], '不倒翁宝可梦')
        elif k == 'D312-3':
            same('伽勒尔哭哭面具公制重量', card['weight'], '1 kg')
        elif k in ('D249-2', 'D250-1', 'D262-4', 'D275-4', 'D277-1', 'D285-2',
                   'D289-2', 'D291-2', 'D294-1', 'D302-1', 'D306-2', 'D311-4',
                   'D323-4', 'D325-2', 'D329-2'):
            same('新增超级形态', card['stage'], '超级进化')
            same('形态英文名', forms[card['form_id']]['en'], card['title_en'].replace('Mega-', 'Mega '))
        if key in original:
            same('原物种', card['species_id'], original[key]['species_id'])
            same('原形态', card['form_id'], original[key]['form_id'])
        elif k == 'D434-2':
            # 三种姿势同卡。形态库中的三个编号各自只表示一种姿势。
            same('超级米立龙合卡', (card['species_id'], card['form_id'], card['title_en'], card['name_zh']),
                 ('978', '', 'Mega-Tatsugiri', '超级米立龙'))
            same('三种姿势', {(forms[f]['species_id'], forms[f]['zh']) for f in ('10547', '10548', '10549')},
                 {('978', card['name_zh'])})
        else:
            form = forms[card['form_id']]
            label = f"{form['species_zh']}（{form['zh']}）" if k == 'D344-3' else form['zh']
            same('新增形态', (card['species_id'], card['name_zh']), (form['species_id'], label))
            same('标题', card['title_en'], ('#670 ' if k == 'D344-3' else '') + ref['新标题'])
        same('五维', ' '.join(card[s] for s in 'strength dexterity vitality special insight'.split()), ref['新五维'])
        for dest, src in [('base_hp', '新HP'), ('rank', '新建议等级'), ('initial', '新初始'), ('ability_en', '新特性')]:
            same(dest, card[dest], ref[src])
        if k in BLANK_ABILITIES:
            same('特性栏原印留白', (card['form_id'], card['ability_en'], card['ability_ids']),
                 (BLANK_ABILITIES[k], '', ''))
        else:
            ability_ids = card['ability_ids'].split('|')
            for ability_id in ability_ids:
                if ability_id not in abilities:
                    raise ValueError(f'{k} {key} 特性引用 ability_ids 缺失或无效，取得 {ability_id!r}')
            printed_ability = card['ability_en']
            if k in ('D395-1', 'D395-2', 'D395-3'):
                same('熟成原印及引用', (printed_ability.split(' & ')[0], ability_ids[0]), ('Rippen', 'a564-1'))
                printed_ability = printed_ability.replace('Rippen', 'Ripen', 1)
            elif k == 'D440-2':
                same('赛富豪特性原印', (printed_ability, ability_ids), ('Good as Gold', ['a547-4']))
                printed_ability = 'Good As Gold'
            same('特性', ' & '.join(abilities[i]['title_en'] for i in ability_ids), printed_ability)
        types = [TYPE_ALIASES.get(v, v) for v in ref['新属性文字层'].split()]
        if k == 'D142-2':  # 铁壳蛹的文字层次序与色块相反
            types = ['Bug', 'Poison']
        elif k == 'D203-1':  # 呆呆王保留水属性底色，但漏印了 Water。
            same('缺字前后', (ref['旧属性文字层'], types), ('Water Psychic', ['Psychic']))
            types = ['Water', 'Psychic']
        elif k == 'D207-3':  # 壶壶第二格仍为岩石色，详见第三段裁定。
            same('图文冲突', (ref['旧属性文字层'], types), ('Bug Rock', ['Bug', 'Ground']))
            types = ['Bug', 'Rock']
        elif k == 'D340-4':  # 文字层将标题后半段并入了属性。
            same('牵绊变身标题', (card['title_en'], types),
                 ('Greninja Battle Bond', ['Battle', 'Bond', 'Water', 'Dark']))
            types = types[2:]
        elif k in ('D359-1', 'D359-3', 'D359-4'):
            percent = {'D359-1': '50%', 'D359-3': '10%', 'D359-4': '100%'}[k]
            same('基格尔德标题百分比', (card['title_en'], types[-1]), ('#718 Zygarde ' + percent, percent))
            types = types[:-1]
        elif k in ('D416-1', 'D417-1'):
            same('属性文字层多字', types, ['Fire', 'n'] if k == 'D416-1' else ['Water', 'Fighting', 'Dark'])
            types = types[:-1]
        elif k in ('D429-1', 'D430-1', 'D430-2', 'D433-3'):
            same('无色块的隐藏文字', types[-1], 'Dark')
            types = types[:-1]
        same('属性', list(filter(None, [card['type1'], card['type2']])), types)
        measures = ref['新身高体重'].replace(' Ton', ' t')
        if k == 'D435-4':
            same('雄伟牙体重误印', ('320ks' in measures, card['weight']), (True, '320 kg'))
            measures = measures.replace('320ks', '320kg')
        for field in ('height', 'weight'):
            same(field, card[field].replace(' ', '') in measures.replace(' ', ''), True)
        chain = card['evolution_ids'].split('|')
        chain_numbers = list(map(int, re.findall(r'#(\d+)', ref['新进化编号'])))
        if k == 'D204-1':
            same('果然翁末格编号误印', (chain_numbers, card['species_id']), ([360, 201], '202'))
            chain_numbers[-1] = 202
        elif k == 'D231-3':
            # 铁掌力士下方只有两个缩略图，文字层混入朝北鼻一系。
            same('铁掌力士文字层', chain_numbers, [296, 297, 299, 476])
            chain_numbers = [296, 297]
        elif k == 'D233-1':
            same('超级勾魂眼编号误印', (chain_numbers, card['species_id']), ([303, 303], '302'))
            chain_numbers = [302, 302]
        elif k == 'D248-4':
            same('热带龙编号误印', (chain_numbers, card['species_id']), ([350], '357'))
            chain_numbers = [357]
        elif k == 'D252-2':
            same('猎斑鱼末格误印', chain_numbers, [366, 367, 358])
            chain_numbers[-1] = 368  # 末格画的是樱花鱼
        elif k == 'D269-4':
            same('双尾怪手末格误印', (chain_numbers, card['species_id']), ([190, 429], '424'))
            chain_numbers[-1] = 424
        elif k == 'D287-1':
            # 卡面仅画基础洛托姆，项目按形态关系另列图鉴自身。
            same('洛托姆图鉴原印与关联', (chain_numbers, chain), ([479], ['d277-4', 'd279-2']))
            chain_numbers = [479, 479]
        elif k == 'D297-1':
            same('花椰猴首格误印', (chain_numbers, card['species_id']), ([5111, 512], '511'))
            chain_numbers[0] = 511
        elif k in ('D309-4', 'D310-2'):
            # 缩略图只到普通模式，另列本地区的达摩模式自身。
            expected = ['d300-1', 'd300-3', 'd300-4'] if k == 'D309-4' else ['d300-2', 'd301-1', 'd301-2']
            same('达摩模式原印与关联', (chain_numbers, chain), ([554, 555], expected))
            chain_numbers.append(555)
        elif k == 'D360-3':
            same('超级蒂安希缩略图编号未提取', (chain_numbers, chain), ([], ['d347-2', 'd347-3']))
            chain_numbers = [719, 719]
        elif k in UB_CODES:
            # 这 11 张卡只画自身，缩略图下为 UB 代号，不能当作全国图鉴编号。
            same('究极异兽代号与物种', (chain_numbers, chain, card['species_id']), ([], [key], UB_CODES[k]))
            chain_numbers = [int(UB_CODES[k])]
        elif k == 'D384-3':
            same('究极奈克洛兹玛编号误印', (chain_numbers, chain), ([801], ['d370-4']))
            chain_numbers = [800]
        elif k in ('D410-1', 'D410-2'):
            same('武道熊师缩略图误印', (chain_numbers, chain), ([83, 865], ['d395-2', key]))
            same('流派与专属招式', (card['form_id'], learn[key][0]['move_id']),
                 ('892', 'm448-L2') if k == 'D410-1' else ('10360', 'm527-L2'))
            chain_numbers = [891, 892]
        elif k in ('D446-1', 'D446-2', 'D446-4'):
            printed, number = {'D446-1': ('#1021', 1020), 'D446-2': ('#1022', 1021),
                               'D446-4': ('#???', 1023)}[k]
            same('缩略图原印与标题', (ref['新进化编号'], chain, card['title_en'].split()[0]),
                 (printed, [key], f'#{number}'))
            chain_numbers = [number]
        same('进化链', [int(all_cards[x]['species_id']) for x in chain], chain_numbers)
        for target in chain:
            if target in original:
                same(f'{target} 关联形态', all_cards[target]['form_id'], original[target]['form_id'])
        same('含自身', key in chain, True)
        # 同一物种的地区形态共享编号，仅比较 # 编号无法发现误连。
        if key in original and 'evolution_ids' not in decision['验收处理'].split('、'):
            same('沿用进化链形态', card['evolution_ids'], original[key]['evolution_ids'])
        if card['stage'] == '超级进化':
            # 超级花叶蒂和超级基格尔德的左格分别指向永恒之花和完全体。
            parent = MEGA_PARENTS.get(k) or next(
                d for d in original if original[d]['species_id'] == card['species_id'] and not original[d]['form_id'])
            same('超级进化', chain, [parent, key])
            if key not in original and 268 <= int(card['page']) <= 447:
                expected_pool = [dict(row, dex_id=key) for row in learn[parent]]
                if k == 'D344-4':
                    expected_pool[14:14] = [
                        dict(dex_id=key, move_id=mid, source_en=moves[mid]['title_en'], rank='Expert',
                             type_override='', label_zh='')
                        for mid in ('m456-L5', 'm513-L1', 'm473-R3', 'm494-R2')]
                elif k == 'D350-3':
                    for pos, mid in ((8, 'm462-L3'), (13, 'm459-L4'), (20, 'm459-R2')):
                        expected_pool[pos - 1].update(move_id=mid, source_en=moves[mid]['title_en'])
                elif k == 'D375-2':
                    expected_pool[22].update(move_id='m522-L3', source_en='Metal Burst')
                for pos, row in enumerate(expected_pool, 1):
                    row['position'] = str(pos)
                same('新增形态招式池', learn[key], expected_pool)
        image = card['image'] + '.webp'
        staged = key not in original or '插图' in decision['验收处理'].split('、')
        same('分段插图', (folder / image).is_file(), staged)
        path = folder / image if staged else ROOT / 'assets/img' / image
        with Image.open(path) as art:
            art.load()
            if staged:
                same('插图透明通道', art.mode, 'RGBA')
                same('插图可见', art.getchannel('A').getextrema(), (0, 255))
                if k in UPDATED_ART:
                    same('新版主图', hashlib.sha256(art.tobytes()).hexdigest()[:16], UPDATED_ART[k])
        same('招式位', len(learn[key]), int(ref['新招式数']))
        same('原图位置数', len(pool[k]), len(learn[key]))
        for i, entry in enumerate(learn[key], 1):
            pos = str(i)
            src = pool[k][pos]
            name = entry['source_en']
            printed = src['新名称']
            if (k, i, printed) == ('D168-3', 18, 'Cle ar Smog'):
                printed = 'Clear Smog'  # 阿罗拉臭泥，两版原图均连写 Clear
            same(f'第{i}位', (entry['position'], name, entry['rank']), (pos, printed, src['新等级']))
            if (key, i) == ('d184-2', 16):
                same('梦幻任意招式', (name, src['新属性'], entry['rank'], entry['type_override'],
                                  entry['move_id'], entry['label_zh']),
                     ('Any Move', '???', 'Ace', '???', '', '任意招式'))
                continue
            same(f'第{i}位引用', entry['move_id'] in moves and not entry['label_zh'], True)
            move = moves[entry['move_id']]
            same(f'第{i}位属性', entry['type_override'] or move['group_en'],
                 TYPE_ALIASES.get(src['新属性'], src['新属性']))
            if 248 <= int(card['page']) <= 297:
                same(f'第{i}位属性覆盖', entry['type_override'],
                     'Dragon' if k in ('D258-1', 'D258-2') and i == 15 else '')
            elif 298 <= int(card['page']) <= 337:
                same(f'第{i}位属性覆盖', (name, entry['type_override']), UNOVA_OVERRIDES.get((k, i), (name, '')))
                if key in original:
                    same(f'第{i}位原招式', entry['move_id'], old_pool[key, pos]['move_id'])
            elif 338 <= int(card['page']) <= 357:
                same(f'第{i}位属性覆盖', entry['type_override'], '')
                if key in original:
                    same(f'第{i}位仅更新英文拼写', entry, dict(old_pool[key, pos], source_en=name))
            elif 358 <= int(card['page']) <= 387:
                override = {('D382-2', 20): 'Rock', ('D385-4', 9): 'Poison'}.get((k, i), '')
                same(f'第{i}位属性覆盖', entry['type_override'], override)
                if key in original:
                    old = old_pool.get((key, pos), {})
                    same(f'第{i}位招式', entry['move_id'], ALOLA_MOVES.get((k, i), old.get('move_id')))
                    rank = 'Advanced' if k == 'D359-3' and i <= 13 else old.get('rank', 'Master')
                    same(f'第{i}位学习等级', entry['rank'], rank)
            elif 388 <= int(card['page']) <= 417:
                same(f'第{i}位属性覆盖', entry['type_override'], 'Ground' if (k, i) == ('D402-2', 11) else '')
                if key in original:
                    expected = dict(old_pool[key, pos], source_en=name)
                    if (k, i) == ('D388-3', 9):
                        same('蓄能焰袭旧版缺球', (expected['move_id'], expected['rank']), ('m466-L5', '-'))
                        expected['rank'] = 'Advanced'
                    same(f'第{i}位原招式与等级', entry, expected)
            elif 418 <= int(card['page']) <= 447:
                same(f'第{i}位属性覆盖', entry['type_override'], 'Ground' if (k, i) == ('D431-2', 12) else '')
                if key in original:
                    old = old_pool[key, '20' if (k, i) == ('D443-1', 23) else pos]
                    same(f'第{i}位招式', entry['move_id'], PALDEA_MOVES.get((k, i), old['move_id']))
                    same(f'第{i}位等级', entry['rank'], 'Expert' if (k, i) == ('D443-1', 20) else old['rank'])
                if (k, i) == ('D445-4', 2):
                    same('蜜集大蛇惊吓缺球', (name, entry['rank']), ('Astonish', '-'))
            if name == 'Curse':
                same('咒术', entry['move_id'], 'm472-R2' if 'Ghost' in types else 'm472-R3')
            elif (k, i) in {('D176-3', 9), ('D216-1', 9)}:
                # 吉利蛋与幸福蛋原图为 Soft Boiled，招式章为 Soft-Boiled。
                same('生蛋', (name, move['title_en']), ('Soft Boiled', 'Soft-Boiled'))
            elif (k, i) in METAL_CLAW_SLOTS:
                same('钢属性误印裁定', (name, src['新属性'], move['title_en']), ('Night Slash', 'Steel', 'Metal Claw'))
            elif k in ('D256-1', 'D256-2') and i == 7:
                same('辅助力量漏字', (name, move['title_en'], move['id']),
                     ('Store Power', 'Stored Power', 'm515-R1'))
            elif k in ('D353-1', 'D353-2') and i == 12:
                same('冰雪龙一系冷冻干燥', (name, move['title_en']), ('Freeze Dry', 'Freeze-Dry'))
            elif k == 'D362-2' and i == 12:
                same('三连箭', (name, move['title_en'], move['id']), ('Triple Arrow', 'Triple Arrows', 'm463-R2'))
            else:
                same(f'第{i}位招式标题', move['title_en'], MOVE_ALIASES.get(name, name))
            pair = key, pos
            if key in original and (old_pool.get(pair) != entry or src['新属性'] in ('Elettro', 'Agua')):
                change = changes.pop(pair)
                same('裁定表中文名', change['中文名'], card['name_zh'])
                same('逐格裁定', [change[f] for f in ('核查键', '旧印', '新印', '关联', '译名', '等级', '属性')],
                     [k, old_pool.get(pair, {}).get('source_en', ''), name, move['id'], move['name_zh'], src['新等级'], src['新属性']])
    if changes:
        raise ValueError(f'裁定表有多余条目 {list(changes)}')
    print(f'{segment} 通过，{len(cards)} 张，新增 {len(set(cards) - set(original))} 张，'
          f'{sum(map(len, learn.values()))} 个招式位')


def check_complete(segments, cards):
    """复核正式源表、插图和 SQLite 导出与验收稿一致。"""
    sys.path.insert(0, str(CAT))
    try:
        from catalog import Catalog, parts
    finally:
        sys.path.pop(0)
    catalog = Catalog()
    old_ids = set(index(BASELINE / 'pokedex.csv'))
    if set(cards) != old_ids | {f'd657-{i}' for i in range(1, 47)}:
        raise ValueError('未覆盖旧版全部卡号与 46 张新增卡')
    if {r['species_id'] for r in cards.values()} != {str(i) for i in range(1, 1026)}:
        raise ValueError('未覆盖全国图鉴 #001 至 #1025')
    for field in ('name_zh', 'image', 'form_id'):
        values = [r[field] for r in cards.values() if r[field]]
        if len(values) != len(set(values)):
            raise ValueError(f'全章 {field} 有重复')
    folders = [HERE / 'dex' / segment for segment in sorted(segments)]
    learn = [row for f in folders for row in read(f / 'learnset.csv')]
    log = [row for f in folders for row in read(f / '逐卡验收.csv')]
    if len(learn) != 26419 or [r['入库ID'] for r in log] != list(cards):
        raise ValueError('全章招式位数或逐卡验收顺序错误')
    for row in log:
        key = row['入库ID']
        expected = dict(cards[key], legend_rank=row.get('传说等级', ''), special_icon=row.get('特殊图标', ''))
        if expected != catalog.cards[key]:
            raise ValueError(f'{key} 正式图鉴与验收表不一致')
    if learn != catalog.tables['learnset']:
        raise ValueError('正式招式池与验收表不一致')
    for folder in folders:
        for path in folder.glob('*.webp'):
            if path.read_bytes() != (ROOT / 'assets/img' / path.name).read_bytes():
                raise ValueError(f'{path.name} 发布插图与验收稿不一致')
    links = {(key, field, i, target) for key, row in cards.items()
             for field in ('ability_ids', 'evolution_ids')
             for i, target in enumerate(parts(row[field]), 1)}
    links.update((r['dex_id'], 'learnset', int(r['position']), r['move_id']) for r in learn if r['move_id'])
    with TemporaryDirectory() as tmp:
        path = Path(tmp) / 'trial.sqlite'
        catalog.database(path)
        with closing(sqlite3.connect(path)) as db, db:
            db.execute('PRAGMA foreign_keys = ON')
            if set(db.execute("SELECT src, kind, position, dest FROM links WHERE src LIKE 'd%'")) != links:
                raise ValueError('SQLite 图鉴关联与验收表不一致')
            counts = db.execute("SELECT count(*), sum(legend_rank<>''), sum(special_icon<>'') FROM pokedex").fetchone()
            if counts != (1240, 118, 1):
                raise ValueError(f'全章卡数或徽记数错误 {counts}')
            if db.execute('PRAGMA foreign_key_check').fetchall() or db.execute('PRAGMA integrity_check').fetchall() != [('ok',)]:
                raise ValueError('正式源表导出库外键或完整性检查失败')
    print(f'全章入库复验通过，{len(cards)} 张卡，{len(learn)} 个招式位，{len(links)} 条引用，'
          f'{counts[1]} 枚传说徽记，{counts[2]} 枚特殊图标')


if __name__ == '__main__':
    segments = sys.argv[1:] or sorted(p.name for p in (HERE / 'dex').glob('D??-D??') if p.is_dir())
    combined = {}
    for name in segments:
        if not re.fullmatch(r'D\d\d-D\d\d', name):
            raise ValueError('请指定批次范围，如 D01-D02')
        rows = index(HERE / 'dex' / name / 'pokedex.csv')
        duplicates = combined.keys() & rows.keys()
        if duplicates:
            raise ValueError(f'{name} 跨段卡号重复 {sorted(duplicates)}')
        combined.update(rows)
    for name in segments:
        check(name, combined)
    if not sys.argv[1:]:
        check_complete(segments, combined)

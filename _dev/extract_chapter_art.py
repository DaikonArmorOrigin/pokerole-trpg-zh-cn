"""从 3.0 分册的原始图层导出引言、前六章和第十二章的插画。

在仓库根目录运行 python _dev/extract_chapter_art.py，依赖 PyMuPDF、Pillow。
仅在内存中选择 PDF 绘图对象，原书保持只读。坐标单位为 PDF 点，原点在左上。
"""
from io import BytesIO
from pathlib import Path
import re

import pymupdf as pdf
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
DEST = ROOT / 'assets' / 'img'

# 页码、PDF Form XObject 编号、场景上沿。98–99 为跨页图，各取本页的部分。
SCENES = {
    9: (0, 738, 'scene-lab'), 14: (3, 742, 'scene-market'),
    15: (2, 752, 'scene-gym'), 17: (3, 729, 'scene-rocket'),
    18: (2, 757, 'scene-street'), 19: (5, 743, 'scene-journey'),
    40: (2, 765, 'scene-town'), 41: (4, 771, 'scene-forest'),
    60: (3, 743, 'battle-cyndaquil'), 61: (5, 743, 'battle-charizard'),
    96: (3, 814, 'catch-cave'), 97: (4, 807, 'catch-variants'),
    98: (12, 755, 'catch-balls'), 99: (12, 763, 'catch-river'),
    101: (5, 857, 'catch-trade'),
    104: (24, 808, 'train-park'), 105: (6, 808, 'train-race'),
    106: (8, 788, 'train-rest'), 107: (28, 797, 'train-weights'),
    108: (14, 789, 'train-evolve'), 109: (21, 823, 'train-moves'),
    110: (10, 811, 'train-practice'), 111: (16, 841, 'train-beam'),
    112: (21, 856, 'train-fence'), 113: (3, 697, 'train-daycare'),
}


def contents(page, data):
    doc = page.parent
    ref = doc.get_new_xref()
    doc.update_object(ref, '<<>>')
    doc.update_stream(ref, data)
    page.set_contents(ref)


def select(page, *numbers):
    contents(page, b'\n'.join(f'q /Fm{num} Do Q'.encode() for num in numbers))


def form(page, num, extract):
    ref = next(x for x, name, parent, _ in page.get_xobjects()
               if not parent and name == f'Fm{num}')
    doc = page.parent
    original = doc.xref_stream(ref)
    selected = extract(original)
    if not selected or selected == original:
        raise ValueError(f'未找到预期图层 Fm{num}，请检查分册版本')
    doc.update_stream(ref, selected)


def export(page, name, bounds, scale=3, alpha=True):
    pix = page.get_pixmap(matrix=pdf.Matrix(scale, scale), clip=pdf.Rect(bounds), alpha=alpha)
    save_webp(pix, name)


def save_webp(pix, name, lossless=True):
    # 通过 PNG 传递非预乘 alpha，保留半透明抗锯齿边缘。
    target = DEST / (name + '.webp')
    with Image.open(BytesIO(pix.tobytes('png'))) as image:
        if pix.alpha and image.getextrema()[3] != (0, 255):
            raise ValueError('请检查透明通道 ' + name)
        image.save(target, lossless=lossless, quality=80 if lossless else 92, method=5)
    print(name, pix.width, pix.height, target.stat().st_size)


def guide(page):
    # 仅去掉整页纸纹，保留横幅的棋盘和字标。
    contents(page, re.sub(rb'/(?:Im0|Fm0) Do', b'', page.read_contents()))
    export(page, 'catch-guide', (0, 0, 612, 150))
    select(page, 5, 6)
    export(page, 'catch-step1', (18, 203, 303, 355))
    form(page, 7, lambda s: s.replace(b'0.291 442.222 612 212.769 re\nf', b''))
    select(page, 7)
    export(page, 'catch-step2', (18, 414, 303, 570))
    select(page, 14)
    export(page, 'catch-step3', (25, 622, 265, 768))
    # 原稿在球和星星下面另放了白底的拼合阴影，矢量主体可独立显示。
    form(page, 18, lambda s: re.sub(rb'/Im\d+ Do', b'', s))
    select(page, 18)
    export(page, 'catch-step4', (348, 892, 538, 973))


RECAPS = {
    # 前缀、Form 编号、上下两组插图的边界。保留原稿的上下留白，不带页码。
    37: ('system', 2, (15, 11, 583, 221), (15, 817, 583, 982)),
    50: ('character', 1, (34, 19, 605, 173), (305, 681, 605, 934)),
    93: ('battle', 1, (13, 0, 574, 161), (12, 789, 331, 994)),
    102: ('catch', 1, (0, 0, 612, 202), (96, 824, 493, 998)),
    114: ('train', 1, (0, 0, 612, 202), (96, 824, 493, 998)),
}


def recap(page, prefix, index, top, bottom):
    # 回顾的上下两组角色与整块正文底色在同一 Form 内。
    def characters(data):
        return re.sub(rb'q 1 0 0 1 [\d.]+ [\d.]+ cm\n0 0 m\n-6.627 0 -12 -5.373 -12 -12 c\n'
                      rb'-12 -[78]\d\d\.[\d]+ l\n.*?\nQ\n', b'', data, count=1, flags=re.S)

    form(page, index, characters)
    select(page, index)
    export(page, prefix + '-recap', top)
    export(page, prefix + '-finale', bottom)


def artwork_layers(page, index, count, layers):
    """按原稿绘制顺序分离相互重叠的角色。仅跳过绘制，保留变换和颜色状态。"""
    doc = page.parent
    ref = next(x for x, name, parent, _ in page.get_xobjects()
               if not parent and name == f'Fm{index}')
    source = doc.xref_stream(ref)
    operations = re.compile(rb'(?m)^(?:f|S|0 TL/Fm\d+ Do)$')
    if len(operations.findall(source)) != count:
        raise ValueError(f'第 {page.number + 52} 页矢量图层顺序有变，请核对原稿')
    select(page, index)
    for name, bounds, *ranges in layers:
        keep = {i for start, stop in ranges for i in range(start, stop)}
        positions = iter(range(count))

        def draw(match):
            if next(positions) in keep:
                return match[0]
            return b'' if match[0].endswith(b'Do') else b'n'

        doc.update_stream(ref, operations.sub(draw, source))
        export(page, name, bounds, 4)


def battle_art(page, num):
    if num == 53:
        # 只保留五个头像。属性与名称由中文正文展示。
        data = re.sub(rb'/Fm\d+ Do', b'', page.read_contents())
        data = re.sub(rb'[\d.]+ [\d.]+ -40\.209 14\.482 re\nf\n', b'', data)
        contents(page, data.replace(b'BT\n', b'BT\n3 Tr\n'))
        export(page, 'battle-matchup', (34, 799, 582, 890), 2)
    elif num == 54:
        # 第一幅伊布尚未出招，第二幅带有撞击时的速度线。
        artwork_layers(page, 2, 68, [('battle-initiative', (301, 229, 568, 314), (1, 42))])
        artwork_layers(page, 1, 186, [('battle-duo', (8, 435, 264, 521), (41, 92))])
    elif num == 58:
        data = re.sub(rb'/Fm\d+ Do', b'', page.read_contents())
        data, count = re.subn(rb'q 1 0 0 1 (?:85\.5769 448\.9864|141\.1335 448\.8319) cm\n.*?\nQ\n',
                              b'', data, flags=re.S)
        if count != 4:
            raise ValueError('第 58 页回合条底板有变')
        contents(page, data.replace(b'BT\n', b'BT\n3 Tr\n'))
        export(page, 'head-eevee', (51, 515, 82, 540), 7)
        export(page, 'head-pikachu', (105, 516, 136, 541), 7)
    elif num == 70:
        artwork_layers(page, 1, 124, [('mv-clash', (55, 514, 237, 617), (1, 124))])
        artwork_layers(page, 0, 127, [('mv-evade', (327, 505, 574, 611), (1, 127))])
    elif num == 71:
        artwork_layers(page, 0, 245, [
            ('battle-heatwave', (150, 142, 485, 380), (1, 41), (162, 198)),
            ('hw-zorua', (45, 362, 188, 453), (119, 151), (198, 202)),
            ('hw-swablu', (165, 369, 316, 501), (202, 223), (227, 245)),
            ('hw-rockruff', (320, 369, 428, 491), (82, 119), (151, 162)),
            ('hw-sprigatito', (461, 368, 575, 449), (41, 82), (223, 227)),
        ])


def examples(page, num):
    # 示例页的底板、纸纹和表格是独立 Form，角色和点数直接在页面上绘制。
    data = re.sub(rb'/(?:Fm\d+|Im0) Do', b'', page.read_contents())
    if num != 112:
        data = data.replace(b'BT\n', b'BT\n3 Tr\n')  # 隐藏英文正文，保留图形颜色状态
    contents(page, data)
    if num == 105:
        export(page, 'train-glaceon', (410, 148, 512, 245), 5)
    elif num == 108:
        for row, (top, bottom) in enumerate([(400, 473), (528, 600), (668, 767)], 1):
            export(page, f'train-stages{row}', (311, top, 584, bottom), 4)
    elif num == 112:
        export(page, 'train-evie-before', (321, 179, 566, 408), 5)
        export(page, 'train-evie-after', (321, 447, 566, 675), 5)


def autumn_spread(doc):
    # 中央的树跨过装订线。把两页按原坐标放在同一画布上，再一次性导出。
    with pdf.open() as spread:
        page = spread.new_page(width=1224, height=276)
        for col, (i, index) in enumerate([(9, 3), (10, 2)]):
            select(doc[i], index)
            page.show_pdf_page(pdf.Rect(col * 612, 0, (col + 1) * 612, 276), doc, i,
                               clip=pdf.Rect(0, 732, 612, 1008))
        export(page, 'scene-autumn', page.rect, 2)


def spirit_art():
    # 根目录分册跳过整页插图 p.625。连续版从 p.622 开始，保留画面两侧的光焰。
    source = ROOT / '_reference/原书/12-spirit-622-629.pdf'
    if source.exists():
        with pdf.open(source) as full:
            pix = full[3].get_pixmap(matrix=pdf.Matrix(2, 2), clip=pdf.Rect(0, 88, 612, 975))
            save_webp(pix, 'spirit-champion', lossless=False)
    else:
        print('缺少连续版，跳过第625页', source)

    with pdf.open(ROOT / '3.0冠军精神（624-629）.pdf') as doc:
        pages = {}
        for page in doc:
            words = page.get_text().split()
            if words:
                pages[int(words[0])] = page
        for num, name in [(626, 'spirit-beasts'), (627, 'spirit-titans')]:
            # 原图和软蒙版配对，保留伸出画框的角色，排除纸纹、页码和文字。
            (image,) = [im for im in pages[num].get_images() if im[1]]
            pix = pdf.Pixmap(pdf.Pixmap(doc, image[0]), pdf.Pixmap(doc, image[1]))
            save_webp(pix, name, lossless=False)

        # 隐藏紧贴图标的英文标题，保留白色矢量徽记及其底色。
        for page in (pages[628], pages[629]):
            contents(page, page.read_contents().replace(b'BT\n', b'BT\n3 Tr\n'))
        for num, name, x, y in [
            (628, 'hero', 368, 127), (629, 'guardian', 82, 128),
            (629, 'demigod', 372, 126), (629, 'god', 370, 238),
            (629, 'firstborn', 365, 365), (629, 'original', 373, 508),
        ]:
            export(pages[num], 'spirit-rank-' + name, (x-24, y-24, x+24, y+24), 4, alpha=False)


def main(only=None):
    if only is None or 624 in only:
        spirit_art()
    for filename, first, pages in [
        ('3.0介绍+世界观（1-19）.pdf', 1, [9, 10, 14, 15, 17, 18, 19]),
        ('3.0系统详解（22-37）.pdf', 22, [37]),
        ('3.0创建角色（40-50）.pdf', 40, [40, 41, 45, 50]),
        ('3.0战斗（52-93）.pdf', 52, [53, 54, 58, 60, 61, 70, 71, 93]),
        ('3.0捕捉（96-102）.pdf', 96, range(96, 103)),
        ('3.0训练（104-114）.pdf', 104, range(104, 115)),
    ]:
        if only is not None and first not in only:
            continue
        with pdf.open(ROOT / filename) as doc:
            for num in pages:
                page = doc[num - first]
                if num in (105, 108, 112):
                    examples(page, num)
                if num == 109:
                    select(page, 3)
                    export(page, 'train-thunderstone', (91, 638, 232, 695), 5)
                if num in SCENES:
                    index, top, name = SCENES[num]
                    if num == 9:
                        # 木牌和印刷页码位于第一个文字对象之前及其中。
                        form(page, 0, lambda s: b'/CS0 cs /GS0 gs\n' + s.split(b'\nET\n', 1)[1])
                    select(page, index)
                    export(page, name, (0, top, 612, 1008))
                elif num == 10:
                    autumn_spread(doc)
                elif num == 100:
                    guide(page)
                elif num in RECAPS:
                    recap(page, *RECAPS[num])
                elif num == 45:
                    # 和同页其他三张编号示意图一样保留原稿底色，包含第 13 栏 MOVES。
                    export(page, 'pokemon-quickref', (365, 417, 589, 594), 2, alpha=False)
                elif first == 52:
                    battle_art(page, num)


if __name__ == '__main__':
    main()

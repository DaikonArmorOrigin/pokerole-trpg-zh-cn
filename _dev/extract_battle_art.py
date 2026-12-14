#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""第 56 页场地图和第 77、78 页图标。对战插图和头像交给统一提取器。"""

from extract_chapter_art import main as extract_chapters
import io
import os

import pymupdf
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'assets', 'img')
SRC = os.path.join(ROOT, '3.0战斗（52-93）.pdf')

# 页面尺寸 612 × 1008 pt，本册从原书 p.52 起
DPI = 220
ICON_DPI = 400

# 图标：原书标题下那枚小方块，统一归一化到 128×128、内容 112px
# (页码, clip, 输出名, 说明, 是否要把页底泛洪掉)
ICONS = [
    (77, (143, 139, 182, 190), 'mv-copy', '拷贝招式', True),
    (77, (429, 579, 471, 623), 'mv-hazard', '对入场宝可梦有效的招式', False),
    (78, (139, 139, 179, 180), 'mv-field', '力场护盾', False),
]


def blank_png():
    buf = io.BytesIO()
    Image.new('RGBA', (1, 1), (0, 0, 0, 0)).save(buf, 'PNG')
    return buf.getvalue()


def page_of(doc, page_no):
    """取页面，并把整页纸纹换成透明，让矢量图自带透明底。
    注意：同一个 doc 里一页只能换一次（换完再找「最大图」会找到那张 1×1），
    所以每次渲染都重开文档。"""
    page = doc[page_no - 52]
    best, best_area = None, 0
    for im in page.get_images(full=True):
        xref = im[0]
        try:
            info = doc.extract_image(xref)
        except Exception:
            continue
        area = info['width'] * info['height']
        if area > best_area:
            best_area, best = area, xref
    if best:
        page.replace_image(best, stream=blank_png())
    return page


def render(page_no, box, dpi):
    doc = pymupdf.open(SRC)
    page = page_of(doc, page_no)
    pix = page.get_pixmap(dpi=dpi, clip=pymupdf.Rect(*box), alpha=True)
    return Image.frombytes('RGBA', (pix.width, pix.height), pix.samples)


def key_out(img, thresh=18):
    """从四角泛洪，把和页面同色的那一片清成透明"""
    w, h = img.size
    work = img.convert('RGB')
    sentinel = (255, 0, 255)
    for c in [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)]:
        try:
            ImageDraw.floodfill(work, c, sentinel, thresh=thresh)
        except Exception:
            pass
    src, dst = work.load(), img.load()
    for y in range(h):
        for x in range(w):
            if src[x, y] == sentinel:
                dst[x, y] = (0, 0, 0, 0)
    return img


def key_color(img, rgb, tol=26):
    """把某个颜色整片清成透明（不分连通块）。
    头像那种「灰色散在耳朵缝里」的情况，四角泛洪够不着，只能用这个。"""
    w, h = img.size
    px = img.load()
    tr, tg, tb = rgb
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a and abs(r - tr) <= tol and abs(g - tg) <= tol and abs(b - tb) <= tol:
                px[x, y] = (0, 0, 0, 0)
    return img


def trim(img, pad=2):
    bb = img.getbbox()
    if not bb:
        return img
    x0, y0, x1, y1 = bb
    return img.crop((max(0, x0 - pad), max(0, y0 - pad),
                     min(img.width, x1 + pad), min(img.height, y1 + pad)))


def normalize(img, canvas=128, content=112):
    """和 assets/img 里其他图标一套规格：128 画布、内容长边 112"""
    img = trim(img, 0)
    scale = content / max(img.width, img.height)
    w, h = max(1, round(img.width * scale)), max(1, round(img.height * scale))
    img = img.resize((w, h), Image.LANCZOS)
    out = Image.new('RGBA', (canvas, canvas), (0, 0, 0, 0))
    out.paste(img, ((canvas - w) // 2, (canvas - h) // 2), img)
    return out


def save(img, name, note):
    path = os.path.join(OUT, name + '.webp')
    img.save(path, 'WEBP', quality=90, method=6)
    print('%-22s %-24s %4dx%-4d %4d KB' % (name + '.webp', note, img.width, img.height,
                                           os.path.getsize(path) // 1024))


def main():
    extract_chapters({52})
    field = render(56, (372.5, 511, 524.5, 623), DPI)
    save(trim(key_color(field, (197, 197, 197), 20)), 'battle-field', '己方与敌方半场')

    for page_no, box, name, note, key in ICONS:
        img = render(page_no, box, ICON_DPI)
        if key:
            img = key_out(img)
        save(normalize(img), name, note)


if __name__ == '__main__':
    main()

# -*- coding: utf-8 -*-
"""
fetch_cooking_items_52poke.py —— 烹饪系统核心食材、调味料与野餐用品图标

按项目既有口径从 52poke 取官方背包图 → 96 画布 / 内容 84px → assets/img/item-<slug>.webp。
取图优先级 SV > SWSH > ZA > BDSP > LA > Dream > 无后缀；首选小于 100px 就换大的。

用法：
    python _dev/fetch_cooking_items_52poke.py [--force]
"""

import io
import json
import os
import sys
import time
import urllib.parse
import urllib.request

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IMG = os.path.join(ROOT, "assets", "img")

API = "https://wiki.52poke.com/api.php"
HDR = {
    "User-Agent": ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
                   "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"),
    "Referer": "https://wiki.52poke.com/",
}

CANVAS = 96
CONTENT = 84
GAMES = ["SV", "SWSH", "ZA", "BDSP", "LA", "Dream"]

ITEMS = [
    # —— 野餐与基底（2）——
    ("野餐组合", "picnic-set"),
    ("长棍面包", "baguette"),
    # —— 秘传调味料（5）——
    ("秘传：甜味料", "sweet-herba-mystica"),
    ("秘传：咸味料", "salty-herba-mystica"),
    ("秘传：酸味料", "sour-herba-mystica"),
    ("秘传：苦味料", "bitter-herba-mystica"),
    ("秘传：辣味料", "spicy-herba-mystica"),
    # —— 精选普通调味料（9）——
    ("盐", "salt"),
    ("胡椒", "pepper"),
    ("橄榄油", "olive-oil"),
    ("蛋黄酱", "mayonnaise"),
    ("番茄酱", "ketchup"),
    ("黄油", "butter"),
    ("莓果酱", "jam"),
    ("辣酱", "chili-sauce"),
    ("咖喱粉", "curry-powder"),
    # —— 18 属性三明治代表食材（18）——
    ("豆腐", "tofu"),
    ("酸黄瓜片", "pickle"),
    ("生火腿", "prosciutto"),
    ("青椒片", "green-bell-pepper"),
    ("火腿片", "ham"),
    ("煎培根", "bacon"),
    ("小番茄块", "cherry-tomatoes"),
    ("红洋葱", "red-onion"),
    ("汉堡排", "hamburger"),
    ("红椒片", "red-bell-pepper"),
    ("小黄瓜片", "cucumber"),
    ("生菜", "lettuce"),
    ("黄椒片", "yellow-bell-pepper"),
    ("洋葱片", "onion"),
    ("毛崖蟹棒", "klawf-stick"),
    ("牛油果", "avocado"),
    ("烟熏鱼片", "smoked-fillet"),
    ("番茄片", "tomato"),
    # —— 精选咖喱代表主材（10）——
    ("即食咖喱", "packaged-curry"),
    ("粗绞肉香肠", "sausages"),
    ("袋装蔬菜", "mixed-veggies"),
    ("袋装蕈菇", "mixed-mushrooms"),
    ("哞哞乳酪", "moomoo-cheese"),
    ("特选苹果", "fancy-apple"),
    ("粗枝大葱", "large-leek"),
    ("烟熏尾巴", "smoke-poke-tail"),
    ("香料组合", "spice-mix"),
    ("超极粉", "gigantamix"),
]


def api(params, retry=5):
    params.setdefault("format", "json")
    url = API + "?" + urllib.parse.urlencode(params)
    for i in range(retry):
        try:
            raw = urllib.request.urlopen(urllib.request.Request(url, headers=HDR),
                                         timeout=40).read()
            return json.loads(raw.decode("utf-8"))
        except Exception:
            if i == retry - 1:
                raise
            time.sleep(3 * (i + 1))


def candidates(zh):
    variants = [zh]
    if "：" in zh:
        variants.append(zh.replace("：", "_"))
        variants.append(zh.replace("：", ""))
    out = []
    for v in variants:
        for g in GAMES:
            out.append("Bag_%s_%s_Sprite.png" % (v, g))
        out.append("Bag_%s_Sprite.png" % v)
    return out


def pick(cand):
    best = None
    for fname, (url, w) in cand.items():
        for rank, g in enumerate(GAMES):
            if "_%s_" % g in fname:
                style = rank
                break
        else:
            style = len(GAMES)
        score = (1 if w >= 100 else 0, -style, w)
        if best is None or score > best[0]:
            best = (score, fname, url)
    return best


def normalize(im):
    bbox = im.split()[-1].getbbox()
    if bbox:
        im = im.crop(bbox)
    w, h = im.size
    scale = CONTENT / max(w, h)
    im = im.resize((max(1, round(w * scale)), max(1, round(h * scale))), Image.LANCZOS)
    out = Image.new("RGBA", (CANVAS, CANVAS), (0, 0, 0, 0))
    out.paste(im, ((CANVAS - im.width) // 2, (CANVAS - im.height) // 2), im)
    return out


def fetch_bytes(url, retry=5):
    for i in range(retry):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers=HDR), timeout=30).read()
        except Exception:
            if i == retry - 1:
                raise
            time.sleep(2 * (i + 1))


def main():
    all_names = []
    for zh, _ in ITEMS:
        all_names.extend(candidates(zh))

    info = {}
    for i in range(0, len(all_names), 40):
        d = api({"action": "query",
                 "titles": "|".join("File:" + n for n in all_names[i:i + 40]),
                 "prop": "imageinfo", "iiprop": "url|size"})
        for p in d.get("query", {}).get("pages", {}).values():
            ii = p.get("imageinfo")
            if ii:
                key = p["title"].replace("File:", "").replace(" ", "_")
                info[key] = (ii[0]["url"], ii[0]["width"])
        time.sleep(0.5)

    miss = []
    for zh, slug in ITEMS:
        dst = os.path.join(IMG, "item-%s.webp" % slug)
        if os.path.exists(dst) and os.path.getsize(dst) > 500 and "--force" not in sys.argv:
            print("%-8s [已存在] %s" % (zh, os.path.basename(dst)))
            continue
        cand = {n: info[n] for n in candidates(zh) if n in info}
        if not cand:
            miss.append(zh)
            continue
        _, fname, url = pick(cand)
        data = fetch_bytes(url)
        im = Image.open(io.BytesIO(data)).convert("RGBA")
        normalize(im).save(dst, "WEBP", quality=92, method=6)
        print("%-8s %-30s %5dB" % (zh, fname, os.path.getsize(dst)))
        time.sleep(0.35)

    print("没拿到图：", miss if miss else "无")


if __name__ == "__main__":
    main()

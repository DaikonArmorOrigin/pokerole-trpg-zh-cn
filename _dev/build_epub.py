"""将站点已发布章节打包为可重排的 EPUB 3 电子书。"""
from datetime import datetime, timezone
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
import re
import subprocess
import tempfile
from urllib.parse import unquote
import xml.etree.ElementTree as ET
from zipfile import ZipFile, ZIP_STORED, ZIP_DEFLATED

from cache_manifest import ROOT, book_files, edition_hash

TOOLS = ROOT / '_dev/epub'
OUTPUT = ROOT / 'output/epub/pokerole-zh.epub'
EDITION = ROOT / 'assets/epub.js'
PREFIX = 'window.bookEpub = '
SITE = 'https://daikonarmororigin.github.io/pokerole-trpg-zh-cn/'
TITLE = '宝可梦 TRPG 规则书 · Pokérole 3.0 简体中文版'
DIY = {'cooking.md', 'garden.md', 'balls.md', 'fishing.md', 'mine.md', 'research.md', 'workshop.md', 'egg.md', 'camp.md', 'jobs.md', 'careers.md'}
EXTRAS = {'itemprice.md', *DIY, 'icons.md', 'appendix-glossary.md'}
MIME = {'.xhtml': 'application/xhtml+xml', '.css': 'text/css', '.jpg': 'image/jpeg', '.png': 'image/png'}
XML = b'<?xml version="1.0" encoding="UTF-8"?>\n'


def source_hash(files, chapters):
    return edition_hash(files, chapters, ['_dev/build_epub.py', '_dev/epub/render.cjs', '_dev/epub/book.css'])


def image_data(name):
    # EPUB 阅读器普遍支持 JPEG 和 PNG。透明图保留透明通道。
    from PIL import Image
    stream = BytesIO()
    with Image.open(ROOT / name) as im:
        if im.mode == 'RGBA':
            if Path(name).stem.startswith('dex-d') and max(im.size) <= 260:
                im = im.quantize(colors=256)
            im.save(stream, 'PNG')
            return '.png', stream.getvalue()
        im.convert('RGB').save(stream, 'JPEG', quality=88)
        return '.jpg', stream.getvalue()


def label(node):
    return ''.join(node.itertext()).strip()


def link(parent, target, text):
    a = ET.SubElement(parent, 'a', href=target)
    a.text = text
    return a


def xhtml(title, body):
    root = ET.Element('html', {'xmlns':'http://www.w3.org/1999/xhtml', 'xmlns:epub':'http://www.idpf.org/2007/ops',
                               'lang':'zh-CN', 'xml:lang':'zh-CN'})
    head = ET.SubElement(root, 'head')
    ET.SubElement(head, 'title').text = title
    ET.SubElement(head, 'link', rel='stylesheet', href='book.css', type='text/css')
    root.append(body)
    return XML + ET.tostring(root, encoding='utf-8')


def sections(folder, chapters):
    pages, targets = {}, {}
    front = ET.Element('body')
    title = ET.SubElement(front, 'div', {'class':'title'})
    ET.SubElement(title, 'small').text = 'POKÉROLE  3.0　/　简体中文版'
    heading = ET.SubElement(title, 'h1')
    heading.text = '宝可梦'
    ET.SubElement(heading, 'br').tail = 'TRPG 规则书'
    ET.SubElement(ET.SubElement(title, 'p'), 'img', src='assets/img/scene-town.webp', alt='小镇')
    link(ET.SubElement(title, 'p'), 'nav.xhtml', '章节目录')
    ET.SubElement(title, 'p').text = '图鉴中的招式、特性和进化形态可点按查阅。用阅读器的返回功能回到原处。'
    link(ET.SubElement(title, 'p'), SITE, '在线工具与翻译计划')
    pages['title.xhtml'] = (TITLE, front)
    toc = ET.Element('body')
    nav = ET.SubElement(toc, 'nav', {'epub:type':'toc'})
    ET.SubElement(nav, 'h1').text = '章节目录'
    contents = ET.SubElement(nav, 'ol')
    pages['nav.xhtml'] = ('章节目录', toc)
    for file in chapters:
        slug = Path(file).stem
        body = ET.parse(folder / (slug + '.xml')).getroot()
        heading = body.find('h1')
        if file in EXTRAS:
            text = re.sub(r'^\W+','', label(heading))
            heading.clear()
            heading.text = text + ('（DIY）' if file in DIY else '')
        name = ('附录 · ' if file in EXTRAS else slug[:2] + '　') + label(heading)
        item = ET.SubElement(contents, 'li')
        first = slug + '-1.xhtml'
        link(item, first, name)
        targets['#/' + slug] = first
        subs = index = None
        number = count = serial = 0
        # 图鉴、招式、特性按小节和条目拆分，避免阅读器一次排版整章。
        for child in body:
            if not number or (slug[:2] in ('08','09','10') and
                              (child.tag == 'h2' or (child.tag == 'h3' and count >= 32))):
                number += 1
                count = 0
                path = f'{slug}-{number}.xhtml'
                part = ET.Element('body')
                pages[path] = (name + (' · ' + label(child) if number > 1 else ''), part)
            part.append(child)
            for h in child.iter():
                if not re.fullmatch('h[1-6]', h.tag):
                    continue
                old = h.get('id')
                serial += 1
                key = 'h' + str(serial)
                h.set('id', key)
                target = path + '#' + key
                for alias in [old, label(h)]:
                    if alias:
                        targets.setdefault('#/' + slug + '?id=' + alias, target)
                if h.tag == 'h2':
                    if subs is None:
                        subs = ET.SubElement(item, 'ol')
                    link(ET.SubElement(subs, 'li'), target, label(h))
                    section, index = h, None
                if h.tag == 'h3':
                    count += 1
                    if child is h and slug[:2] in ('08','09','10') and subs is not None:
                        if index is None:
                            index = ET.Element('p', {'class':'index'})
                            section_page = pages[section_path][1]
                            section_page.insert(list(section_page).index(section)+1, index)
                        link(index, target, label(h)).tail = '　'
            if child.tag == 'h2':
                section_path = path
        for n in range(1, number+1):
            part = pages[f'{slug}-{n}.xhtml'][1]
            back = ET.SubElement(part, 'p', {'class':'back'})
            link(back, 'nav.xhtml', '章节目录')
            if n > 1:
                back[0].tail = '　'
                link(back, first, name)
    for _, part in pages.values():
        for a in part.iter('a'):
            href = unquote(a.get('href'))
            if href.startswith('#/typechart'):
                a.set('href', SITE + a.get('href'))
                a.append(ET.Element('small'))
                a[-1].text = '（在线）'
            elif href.startswith('#/'):
                if href not in targets:
                    raise ValueError('缺少书内目标 ' + href)
                a.set('href', targets[href])
    return pages


def write_book(folder, files, chapters):
    pages = sections(folder, chapters)
    result = folder / OUTPUT.name
    package = ET.Element('package', {'xmlns':'http://www.idpf.org/2007/opf', 'xmlns:dc':'http://purl.org/dc/elements/1.1/',
                                     'version':'3.0', 'unique-identifier':'bookid'})
    meta = ET.SubElement(package, 'metadata')
    ET.SubElement(meta, 'dc:identifier', id='bookid').text = SITE + 'pokerole-3.0-zh'
    ET.SubElement(meta, 'dc:title').text = TITLE
    ET.SubElement(meta, 'dc:language').text = 'zh-CN'
    ET.SubElement(meta, 'dc:creator').text = '宝可梦 TRPG 中文粉丝翻译计划'
    ET.SubElement(meta, 'meta', property='dcterms:modified').text = datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
    manifest = ET.SubElement(package, 'manifest')
    spine = ET.SubElement(package, 'spine')
    images = {}
    with ZipFile(result, 'w', compression=ZIP_DEFLATED) as book:
        book.writestr('mimetype', 'application/epub+zip', compress_type=ZIP_STORED)
        book.writestr('META-INF/container.xml', XML + b'<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="EPUB/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>')

        def add(path, data):
            key = 'r' + str(len(manifest))
            item = ET.SubElement(manifest, 'item', {'href':path, 'id':key, 'media-type':MIME[Path(path).suffix]})
            if path == 'nav.xhtml':
                item.set('properties', 'nav')
            if path.endswith('.xhtml'):
                ET.SubElement(spine, 'itemref', idref=key)
            book.writestr('EPUB/' + path, data)

        add('book.css', (TOOLS / 'book.css').read_bytes())
        for path, (title, body) in pages.items():
            for img in body.iter('img'):
                name = img.get('src').lstrip('/')
                if name not in images:
                    if name not in files or not name.startswith('assets/img/'):
                        raise ValueError('图片不在站点清单中 ' + name)
                    ext, data = image_data(name)
                    images[name] = 'img/' + Path(name).stem + ext
                    add(images[name], data)
                img.set('src', images[name])
            add(path, xhtml(title, body))
        book.writestr('EPUB/content.opf', XML + ET.tostring(package, encoding='utf-8'))
    return result


def check_book(path, chapters):
    if path.stat().st_size >= 100 * 1024**2:
        raise ValueError('EPUB 超出发布大小限制')
    with ZipFile(path) as book:
        first = book.infolist()[0]
        if first.filename != 'mimetype' or first.compress_type != ZIP_STORED or book.read(first) != b'application/epub+zip':
            raise ValueError('EPUB 类型声明错误')
        opf = ET.fromstring(book.read('EPUB/content.opf'))
        items = {item.get('id'): item.get('href') for item in opf.findall('.//{*}item')}
        if set('EPUB/' + f for f in items.values()) != set(book.namelist()) - {'mimetype','META-INF/container.xml','EPUB/content.opf'}:
            raise ValueError('EPUB 文件与资源清单不一致')
        spine = [items[item.get('idref')] for item in opf.findall('.//{*}itemref')]
        targets = set(items.values())
        links = set()
        counts = dict.fromkeys(['cat-d', 'cat-m', 'cat-a', 'learnset'], 0)
        for name in spine:
            data = book.read('EPUB/' + name)
            if len(data) > 256 * 1024:
                raise ValueError('阅读器分页过大，请拆分 ' + name)
            for el in ET.fromstring(data).iter():
                if el.get('id'):
                    key = name + '#' + el.get('id')
                    if key in targets:
                        raise ValueError('重复锚点 ' + key)
                    targets.add(key)
                if el.get('class') in counts:
                    counts[el.get('class')] += 1
                href = el.get('src') or el.get('href')
                if href and not (el.tag.endswith('}a') and href.startswith(SITE)):
                    links.add(href)
        if links - targets:
            raise ValueError('失效链接 ' + next(iter(links - targets)))
        if [name for name in spine if name.endswith('-1.xhtml')] != [Path(c).stem + '-1.xhtml' for c in chapters]:
            raise ValueError('章节顺序不匹配')
        if counts['cat-d'] != counts['learnset'] or not all(counts.values()):
            raise ValueError('图鉴、招式或特性缺失')
        print(f'  EPUB 已检查 {len(spine)} 个文档、{len(links)} 个链接目标和 {counts["learnset"]} 份招式池')


def sync_epub():
    files = book_files(ROOT)
    chapters = [f for f in files if re.fullmatch(r'\d\d-[\w-]+\.md', f) or f in EXTRAS]
    fingerprint = source_hash(files, chapters)
    if OUTPUT.exists() and EDITION.exists():
        info = json.loads(EDITION.read_text('utf8').strip().removeprefix(PREFIX).removesuffix(';'))
        if info and info['source'] == fingerprint and sha256(OUTPUT.read_bytes()).hexdigest() == info['sha256']:
            print('  EPUB 已是最新版本')
            return
    print('  正在生成 EPUB…', flush=True)
    scratch = ROOT / '_dev/tmp'
    scratch.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=scratch) as work:
        folder = Path(work)
        (folder / 'files.json').write_text(json.dumps(files), 'utf8')
        subprocess.run(['node', TOOLS / 'render.cjs', folder, *chapters], check=True, cwd=ROOT)
        result = write_book(folder, files, chapters)
        check_book(result, chapters)
        if book_files(ROOT) != files or source_hash(files, chapters) != fingerprint:
            raise ValueError('构建期间站点文件已更改，请重新生成 EPUB')
        info = dict(source=fingerprint, sha256=sha256(result.read_bytes()).hexdigest(), bytes=result.stat().st_size)
        OUTPUT.parent.mkdir(parents=True, exist_ok=True)
        result.replace(OUTPUT)
        EDITION.write_text(PREFIX + json.dumps(info) + ';\n', 'utf8')
        print(f'  EPUB 已生成，{info["bytes"] / 1048576:.1f} MB')


if __name__ == '__main__':
    sync_epub()

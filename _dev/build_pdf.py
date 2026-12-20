"""从侧栏已上线的正文章节构建读者版 PDF，不读取原书或翻译工作稿。"""
import hashlib
import json
from pathlib import Path
import re
import subprocess
import tempfile
from urllib.parse import unquote

from cache_manifest import ROOT, book_files

TOOLS = ROOT / '_dev/pdf'
OUTPUT = ROOT / 'output/pdf/pokerole-zh.pdf'
EDITION = ROOT / 'assets/edition.js'
SITE = 'https://daikonarmororigin.github.io/pokerole-trpg-zh-cn/#/'
PREFIX = 'window.bookEdition = '


def source_hash(files, chapters):
    inputs = [f for f in files if f.startswith(('assets/', 'vendor/')) and f != 'assets/edition.js']
    inputs += ['index.html', *chapters, '_dev/build_pdf.py', '_dev/pdf/book.css',
               '_dev/pdf/render.cjs', '_dev/pdf/cover.html']
    digest = hashlib.sha256()
    for name in inputs:
        data = (ROOT / name).read_bytes()
        if not name.endswith(('.png', '.webp')):
            data = data.replace(b'\r\n', b'\n')
        digest.update(name.encode() + b'\0' + hashlib.sha256(data).digest())
    return digest.hexdigest()


def compress_art(doc, pdf):
    # 只对大幅 RGB 插图重新编码，保留透明蒙版、矢量图形和可搜索文字。
    seen = set()
    for page in doc:
        for xref, _, w, h, bits, _, _, _, encoding in page.get_images():
            if xref in seen or w * h < 12000 or bits != 8 or encoding != 'FlateDecode':
                continue
            seen.add(xref)
            pix = pdf.Pixmap(doc, xref)
            if pix.n != 3 or pix.alpha:
                continue
            data = pix.tobytes('jpeg', jpg_quality=84)
            if len(data) < len(doc.xref_stream_raw(xref)):
                doc.update_stream(xref, data, compress=False)
                doc.xref_set_key(xref, 'Filter', '/DCTDecode')
                doc.xref_set_key(xref, 'DecodeParms', 'null')


def assemble(folder, chapters):
    import pymupdf as pdf
    doc = pdf.open()
    outline = [[1, '章节目录', 1]]
    contents = []
    targets = {}
    for chapter in chapters:
        slug = Path(chapter).stem
        with pdf.open(folder / (slug + '.pdf')) as part:
            headings = part.get_toc(simple=False)
            if not headings or headings[0][0] != 1:
                raise ValueError('章节缺少书签 ' + slug)
            title = headings[0][1]
            offset = len(doc) + 1
            contents.append([slug, title, offset + 1])
            targets[SITE + slug] = (offset, 0)
            anchors = json.loads((folder / (slug + '.json')).read_text('utf8'))
            by_title = {title: key for key, title in anchors}
            for level, text, page, dest in headings:
                if text not in by_title and text == text[:len(text)//2] * 2 and text[:len(text)//2] in by_title:
                    text = text[:len(text)//2]
                y = max(0, dest['to'].y - 16)
                outline.append([level, text, page + offset, y])
                targets.setdefault(SITE + slug + '?id=' + text, (page + offset - 1, y))
                if text in by_title:
                    targets.setdefault(SITE + slug + '?id=' + by_title[text], (page + offset - 1, y))
            doc.insert_pdf(part)
    (folder / 'contents.json').write_text(json.dumps(contents), 'utf8')
    subprocess.run(['node', TOOLS / 'render.cjs', folder], check=True, cwd=ROOT)
    with pdf.open(folder / 'cover.pdf') as cover:
        if len(cover) != 1:
            raise ValueError('目录超出首页，请调整排版')
        doc.insert_pdf(cover, start_at=0)
    doc.set_toc(outline, collapse=1)
    doc.set_metadata({'title': '宝可梦 TRPG 规则书 · Pokérole 3.0 简体中文版', 'author': '宝可梦 TRPG 中文粉丝翻译计划'})
    for i, page in enumerate(doc):
        for link in page.get_links():
            uri = unquote(link.get('uri', ''))
            if uri in targets:
                number, y = targets[uri]
                page.update_link(dict(link, kind=pdf.LINK_GOTO, page=number, to=pdf.Point(0, y)))
            elif '127.0.0.1:' in uri:
                raise ValueError('发现本地链接 ' + uri)
        if i:
            color = (.18, .35, .3)
            page.insert_text((40, 817), 'POKEROLE   /   3.0', fontsize=8, color=color)
            page.insert_link({'kind': pdf.LINK_GOTO, 'from': pdf.Rect(38, 804, 132, 827),
                              'page': 0, 'to': pdf.Point(0, 0)})
            page.insert_textbox(pdf.Rect(465, 807, 555, 833), f'{i+1}  /  {len(doc)}',
                                fontsize=9, align=2, color=color)
    compress_art(doc, pdf)
    result = folder / 'book.pdf'
    doc.save(result, garbage=3, deflate=True, use_objstms=1)
    doc.close()
    with pdf.open(result) as check:
        links = [link['page'] for link in check[0].get_links() if link['kind'] == pdf.LINK_GOTO]
        if len(check.get_toc()) != len(outline) or links != [number - 1 for _, _, number in contents]:
            raise ValueError('目录或书签缺失')
        if result.stat().st_size >= 100 * 1024**2:
            raise ValueError('PDF 超出发布大小限制')
        return result, len(check)


def sync_pdf():
    files = book_files(ROOT)
    chapters = [f for f in files if re.fullmatch(r'\d\d-[\w-]+\.md', f)]
    if not chapters:
        raise ValueError('未找到正文章节')
    fingerprint = source_hash(files, chapters)
    if OUTPUT.exists() and EDITION.exists():
        info = json.loads(EDITION.read_text('utf8').strip().removeprefix(PREFIX).removesuffix(';'))
        if info and info['source'] == fingerprint and hashlib.sha256(OUTPUT.read_bytes()).hexdigest() == info['sha256']:
            print('  PDF 已是最新版本')
            return
    print('  正在生成 PDF，首次构建约需几分钟…', flush=True)
    import pymupdf  # 先检查合并依赖，避免渲染后才发现缺失。
    scratch = ROOT / 'tmp/pdfs'
    scratch.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=scratch) as work:
        folder = Path(work)
        (folder / 'files.json').write_text(json.dumps(files), 'utf8')
        subprocess.run(['node', TOOLS / 'render.cjs', folder, *chapters], check=True, cwd=ROOT)
        result, pages = assemble(folder, chapters)
        if book_files(ROOT) != files or source_hash(files, chapters) != fingerprint:
            raise ValueError('构建期间站点文件已更改，请重新生成 PDF')
        info = dict(source=fingerprint, sha256=hashlib.sha256(result.read_bytes()).hexdigest(),
                    bytes=result.stat().st_size, pages=pages)
        OUTPUT.parent.mkdir(parents=True, exist_ok=True)
        result.replace(OUTPUT)
        EDITION.write_text(PREFIX + json.dumps(info) + ';\n', 'utf8')
        print(f'  PDF 已生成，共 {pages} 页，{info["bytes"] / 1048576:.1f} MB')


if __name__ == '__main__':
    sync_pdf()

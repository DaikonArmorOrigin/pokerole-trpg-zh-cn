"""检查发布用的离线清单。仅 --write 或一键发布时更新插图尺寸和 sw.js。"""
import argparse
import hashlib
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parent.parent
START, END = '// BEGIN GENERATED', '// END GENERATED'


def book_files(root):
    shell = {'index.html', 'sheets.html', 'manifest.webmanifest'}
    for page in ('index.html', 'sheets.html'):
        html = (root / page).read_text('utf8')
        shell.update(re.findall(r'(?:src|href)="((?:assets|vendor)/[\w./-]+)', html))
    manifest = json.loads((root / 'manifest.webmanifest').read_text('utf8'))
    shell.update(icon['src'] for icon in manifest['icons'])

    # 只从目录取已发布页面，切勿把根目录中的审阅稿、PDF 等一起打包。
    sidebar = re.sub(r'<!--.*?-->', '', (root / '_sidebar.md').read_text('utf8'), flags=re.S)
    links = re.findall(r'\]\(([\w-]+\.md)\)', sidebar)
    if not links or len(set(links)) != len(links):
        raise ValueError('请检查 _sidebar.md，正文链接为空或重复')
    pages = ['_sidebar.md', 'README.md', 'not-found.md', *links]
    # JS 会按招式、地区、天气等拼接文件名，因此包含整个站点图标库。
    images = sorted(p.relative_to(root).as_posix() for p in (root / 'assets/img').glob('*.webp'))
    paths = list(dict.fromkeys([*sorted(shell), *pages, *images]))
    for path in paths:
        if not re.fullmatch(r'[\w./-]+', path) or '..' in path or not (root / path).is_file():
            raise ValueError('缺少或无效的站点资源 ' + path)
        if path.endswith(('.md', '.css', '.html')):
            source = (root / path).read_text('utf8')
            source = re.sub(r'<!--.*?-->|/\*.*?\*/', '', source, flags=re.S)
            for image in re.findall(r'(?:assets/)?img/([\w-]+\.webp)', source):
                if 'assets/img/' + image not in images:
                    raise ValueError(f'{path} 引用了不存在的图片 {image}')
    return paths


def edition_hash(files, chapters, tools):
    """两个下载版本共用站点输入，排除各自生成的下载信息以免循环重建。"""
    inputs = [f for f in files if f.startswith(('assets/', 'vendor/')) and f not in ('assets/edition.js', 'assets/epub.js')]
    inputs += ['index.html', *chapters, '_dev/cache_manifest.py', '_dev/render_book.cjs', *tools]
    digest = hashlib.sha256()
    for name in inputs:
        data = (ROOT / name).read_bytes()
        if not name.endswith(('.png', '.webp')):
            data = data.replace(b'\r\n', b'\n')
        digest.update(name.encode() + b'\0' + hashlib.sha256(data).digest())
    return digest.hexdigest()


def webp_size(path):
    """只读 WebP 文件头。让一键发布保持只依赖标准库。"""
    with path.open('rb') as src:
        header = src.read(30)
    if header[:4] == b'RIFF' and header[8:12] == b'WEBP':
        kind = header[12:16]
        if kind == b'VP8X' and len(header) >= 30:
            return tuple(1 + int.from_bytes(header[i:i+3], 'little') for i in (24, 27))
        if kind == b'VP8L' and len(header) >= 25 and header[20] == 0x2f:
            bits = int.from_bytes(header[21:25], 'little')
            return (bits & 16383) + 1, ((bits >> 14) & 16383) + 1
        if kind == b'VP8 ' and len(header) >= 30 and header[23:26] == b'\x9d\x01\x2a':
            return tuple(int.from_bytes(header[i:i+2], 'little') & 16383 for i in (26, 28))
    raise ValueError('无法读取 WebP 尺寸 ' + path.name)


def sync_art_sizes(root, write):
    sizes = {}
    for image in sorted((root / 'assets/img').glob('*.webp')):
        size = webp_size(image)
        if max(size) >= 240 or image.stem.startswith('dex-d'):
            sizes[image.stem] = size
    source = ('// 由 _dev/cache_manifest.py 生成，提前为正文插图预留版面。\n'
              'window.Book.artSizes = ' + json.dumps(sizes, indent=4) + ';\n')
    source = re.sub(r'\[\s+(\d+),\s+(\d+)\s+\]', r'[\1, \2]', source)
    output = root / 'assets/art-sizes.js'
    if not output.exists() or output.read_text('utf8') != source:
        if not write:
            raise ValueError('插图尺寸已改变，请运行 python _dev/cache_manifest.py --write')
        with output.open('w', encoding='utf8', newline='\n') as out:
            out.write(source)


def sync_cache(root=ROOT, write=False):
    sync_art_sizes(root, write)
    paths = book_files(root)
    sw = root / 'sw.js'
    text = sw.read_text('utf8')
    head, generated, rest = text.partition(START)
    _, end, tail = rest.partition(END)
    if not generated or not end:
        raise ValueError('sw.js 缺少清单生成标记')
    # 提交及跨系统检出可能转换换行符，对文本采用同一套摘要。
    digest = hashlib.sha256((head + tail).encode('utf8'))
    file_hashes = []
    for path in paths:
        data = (root / path).read_bytes()
        if not path.endswith(('.png', '.webp')):
            data = data.replace(b'\r\n', b'\n')
        content = hashlib.sha256(data)
        # 每个文件带上内容摘要：Service Worker 按「地址?v=摘要」缓存，
        # 更新时只下载摘要变了的文件，未改动的直接复用旧副本。
        file_hashes.append((path, content.hexdigest()[:16]))
        digest.update(path.encode('utf8') + b'\0' + content.digest())
    version = digest.hexdigest()[:16]
    lines = [START, f"const RELEASE = '{version}';", 'const FILES = [']
    lines.extend(f"    ['{path}', '{file_hash}']," for path, file_hash in file_hashes)
    source = head + '\n'.join([*lines, '];', END]) + tail
    if source != text:
        if not write:
            raise ValueError('站点已改变，请运行 python _dev/cache_manifest.py --write')
        with sw.open('w', encoding='utf8', newline='\n') as out:
            out.write(source)
    print(f'  离线清单已校验，共 {len(paths)} 个文件，版本 {version}')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--write', action='store_true', help='更新清单和内容版本号')
    args = parser.parse_args()
    try:
        sync_cache(write=args.write)
    except (OSError, ValueError, KeyError) as exc:
        parser.error(str(exc))

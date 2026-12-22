const fs = require('node:fs');
const path = require('node:path');
const renderBook = require('../render_book.cjs');

async function prepare(site) {
    const article = document.querySelector('.content .markdown-section');
    document.body.append(article);
    article.querySelectorAll('.chapter-scene,.move-query,.move-filter,.move-links,.dex-panel,.custom-nav,.custom-footer').forEach(el => el.remove());
    for (const h of article.querySelectorAll('h2')) {
        if (h.textContent.trim() === '野生宝可梦产生器') h.remove();
        if (h.textContent.trim() === '图鉴查询') h.textContent = '图鉴列表';
    }
    // 直接使用模板中的等级、属性、招式三元组。按等级分组，避免打印两万多行表格。
    const cells = Array.from(document.getElementById('dex-cells')?.content.children || [], c => c.textContent.trim());
    for (const details of article.querySelectorAll('details[data-learnset]')) {
        const list = document.createElement('div');
        list.className = 'learnset';
        const ids = details.dataset.learnset.split(' ');
        let last;
        for (let i = 0; i < ids.length; i += 3) {
            const [rank, type, move] = ids.slice(i, i + 3).map(id => cells[id]);
            if (!rank || !type || !move) throw Error('图鉴招式数据不完整 ' + ids.slice(i, i + 3));
            if (rank !== last) {
                const label = document.createElement('b');
                label.textContent = rank;
                list.append(label);
                last = rank;
            }
            const item = document.createElement('span');
            item.textContent = move + '·' + type;
            list.append(item);
        }
        details.replaceWith(list);
    }
    for (const d of article.querySelectorAll('details')) d.open = true;
    const headings = Array.from(article.querySelectorAll('h1,h2,h3,h4,h5,h6'), h => [h.id, h.textContent.trim()]);
    for (const card of article.querySelectorAll('.cat-d,.cat-m,.cat-a')) {
        const heading = card.previousElementSibling;
        if (heading?.matches('h3')) card.querySelector('.cat-band').prepend(heading);
    }
    for (const a of article.querySelectorAll('a')) {
        if (a.classList.contains('anchor')) a.removeAttribute('href');
        else if (a.hash.startsWith('#/')) a.href = site + a.hash;
    }
    await Promise.all(Array.from(article.querySelectorAll('img'), img => {
        img.loading = 'eager';
        return img.decode().catch(() => { throw Error(img.src); });
    }));
    await document.fonts.ready;
    return {headings, title: article.querySelector('h1').textContent.trim(),
        cards:article.querySelectorAll('.cat-m,.cat-d,.cat-a').length};
}

async function save(page, out, slug, info) {
    fs.writeFileSync(path.join(out, slug + '.json'), JSON.stringify(info.headings));
    const pdf = await page.pdf({path:path.join(out, slug + '.pdf'), printBackground:true,
        preferCSSPageSize:true, tagged:true, outline:true, timeout:180000});
    console.log(slug, info.title, info.cards, (pdf.length / 1048576).toFixed(1) + ' MB');
}

async function cover(page, out, site, read) {
    const entries = JSON.parse(fs.readFileSync(path.join(out, 'contents.json')));
    await page.setContent(fs.readFileSync(path.join(__dirname, 'cover.html'), 'utf8')
        .replace('ARTWORK', read('assets/img/scene-town.webp').toString('base64')));
    await page.evaluate(({entries, site}) => {
        for (const [slug, title, number] of entries) {
            const link = document.createElement('a');
            link.href = site + '#/' + slug;
            const part = document.createElement('b');
            part.textContent = slug.slice(0, 2);
            const end = document.createElement('span');
            end.textContent = number;
            link.append(part, title, end);
            document.querySelector('nav').append(link);
        }
    }, {entries, site});
    await page.pdf({path:path.join(out, 'cover.pdf'), printBackground:true, preferCSSPageSize:true});
}

renderBook(prepare, save, cover, path.join(__dirname, 'book.css'))
    .catch(e => {console.error(e); process.exitCode=1;});

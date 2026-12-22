/* 仅保留静态阅读所需的结构。交互控件、网页样式和脚本不进入电子书。 */
const fs = require('node:fs');
const path = require('node:path');
const renderBook = require('../render_book.cjs');

function prepare() {
    const article = document.querySelector('.content .markdown-section');
    article.querySelectorAll('.chapter-scene,.move-query,.move-filter,.dex-panel,.custom-nav,.custom-footer,.item-filter,.cat-dots,svg').forEach(el => el.remove());
    for (const range of article.querySelectorAll('.intro-range')) range.textContent = range.textContent.split('·')[0].trim();
    for (const h of article.querySelectorAll('h2')) {
        if (h.textContent.trim() === '野生宝可梦产生器') h.remove();
        if (h.textContent.trim() === '图鉴查询') h.textContent = '图鉴列表';
        if (h.textContent.trim() === '特性列表' && h.nextElementSibling?.matches('p'))
            h.nextElementSibling.textContent = '按英文名首字母跳转，也可以用阅读器搜索中英文特性名。';
    }

    // 展开原站按需加载的招式池，保留招式条目的链接。
    const cells = Array.from(document.getElementById('dex-cells')?.content.children || []);
    for (const details of article.querySelectorAll('details[data-learnset]')) {
        const list = document.createElement('div');
        list.className = 'learnset';
        list.append(details.querySelector('summary'));
        const ids = details.dataset.learnset.split(' ');
        let last, row;
        for (let i = 0; i < ids.length; i += 3) {
            const [rank, type, move] = ids.slice(i, i+3).map(id => cells[id]);
            if (!rank || !type || !move) throw Error('图鉴招式数据缺失');
            if (rank !== last) {
                row = document.createElement('p');
                const label = document.createElement('b');
                label.textContent = rank.textContent + '　';
                row.append(label);
                list.append(row);
                last = rank;
            } else row.append('、');
            row.append(move.cloneNode(true), '（' + type.textContent + '）');
        }
        details.replaceWith(list);
    }

    // 表头和各行对应，避免在手机上横向滚动。
    for (const table of article.querySelectorAll('table')) {
        const [header, ...rows] = table.rows;
        if (header.cells.length <= 3) continue;
        const list = document.createElement('div');
        for (const row of rows) {
            if (row.cells.length !== header.cells.length) throw Error('宽表列数不匹配');
            const entry = document.createElement('div');
            entry.className = 'record';
            Array.from(row.cells).forEach((cell,i) => {
                const field = document.createElement('p');
                const label = document.createElement('b');
                label.textContent = header.cells[i].textContent.trim();
                if (label.textContent) field.append(label, '　');
                field.append(...cell.childNodes);
                entry.append(field);
            });
            list.append(entry);
        }
        table.replaceWith(list);
    }

    for (const icon of article.querySelectorAll('poke-icon')) {
        const url = getComputedStyle(icon).backgroundImage.match(/assets\/img\/[\w-]+\.webp/);
        if (!url) throw Error('图标缺失 ' + icon.className);
        const img = document.createElement('img');
        img.src = url[0];
        icon.replaceWith(img);
    }
    for (const el of article.querySelectorAll('[data-n],.clock.scene')) {
        const n = el.dataset.n;
        if (el.matches('.act-tracker')) el.textContent = el.dataset.label + ' ' + n + '/5　';
        if (el.matches('.clock')) el.textContent = n ? n + ' 轮' : '整个场景';
        if (el.matches('.die')) el.textContent = String.fromCodePoint(0x267f + Number(n)) + '（' + n + '）';
        if (el.matches('.dice-pool')) el.textContent = '【' + n + ' 颗骰子】';
    }
    for (const el of article.querySelectorAll('.attr-available')) el.textContent = '◐';
    for (const el of article.querySelectorAll('icon-frame .always,icon-frame .never'))
        el.textContent = el.matches('.always') ? '✔' : '✖';
    for (const el of article.querySelectorAll('.cat-band > *, .cat-stats > div, .move-links > a, icon-frame')) el.after(' ');
    for (const el of article.querySelectorAll('.cat-symbol, .intro-icon')) {
        if (!el.textContent.trim() && el.getAttribute('aria-label')) el.append(el.getAttribute('aria-label') + ' ');
    }
    for (const dl of article.querySelectorAll('.book-catalog dl')) {
        const fields = document.createElement('div');
        fields.className = 'fields';
        for (const dt of dl.querySelectorAll('dt')) {
            const value = dt.nextElementSibling;
            if (!value?.matches('dd')) throw Error('图鉴字段缺少对应值');
            const field = document.createElement('p');
            const name = document.createElement('b');
            name.textContent = dt.textContent;
            field.append(name, '　', ...value.childNodes);
            fields.append(field);
        }
        dl.replaceWith(fields);
    }
    const xml = document.implementation.createDocument(null, 'body');
    const tags = new Set('h1 h2 h3 h4 h5 h6 div span p a img strong b em i sup small code figure figcaption br hr dl dt dd ul ol li blockquote table thead tbody tr td th'.split(' '));
    function copy(node, parent) {
        if (node.nodeType === 3) return parent.append(node.data);
        if (node.nodeType !== 1 || node.matches('template,script,style,form,input')) return;
        let tag = node.localName;
        if (node.matches('a.anchor')) tag = 'span';
        if (node.matches('details,section,nav')) tag = 'div';
        if (node.matches('summary')) tag = 'p';
        if (node.matches('.cat-stats > div,button,icon-frame')) tag = 'span';
        if (!tags.has(tag)) throw Error('未处理标签 ' + tag);
        const out = xml.createElement(tag);
        const cls = node.matches('summary') ? 'summary' :
            node.matches('.cat-d,.cat-m,.cat-a') ? node.classList[1] : node.className.split(' ')[0];
        if (cls) out.setAttribute('class', cls);
        if (/^h[1-6]$/.test(tag)) out.setAttribute('id', node.id);
        if (tag === 'a') out.setAttribute('href', node.getAttribute('href'));
        if (tag === 'img') {
            out.setAttribute('src', node.getAttribute('src'));
            out.setAttribute('alt', node.alt);
        }
        if (tag === 'ol' && node.hasAttribute('start')) out.setAttribute('start', node.start);
        for (const child of node.childNodes) copy(child, out);
        parent.append(out);
    }
    for (const node of article.childNodes) copy(node, xml.documentElement);
    return {cards:article.querySelectorAll('.cat-m,.cat-d,.cat-a').length, xml:new XMLSerializer().serializeToString(xml)};
}

renderBook(prepare, (page, out, slug, info) => {
    fs.writeFileSync(path.join(out, slug + '.xml'), info.xml);
    console.log(slug, info.cards);
}).catch(e => {console.error(e); process.exitCode=1;});

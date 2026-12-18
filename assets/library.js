/* 阅读工具。复用站点目录和术语表，不单独维护章节、译文或锚点。 */
window.Book.library = (function () {
    'use strict';
    const { $, $$, storage, navigation } = window.Book;
    const dialog = $('#bookDialog');
    const panel = $('.dialog-body', dialog);
    const saved = storage('bookmarks');
    const preferences = storage('reading-options');
    const options = [
        ['size', '字号', ['小', '标准', '大', '特大'], [15, 16, 18, 20]],
        ['spacing', '行距', ['紧凑', '标准', '宽松'], [1.6, 1.85, 2.1]],
        ['width', '页宽', ['窄', '标准', '宽'], [720, 862, 1040]]
    ];
    function settings(raw = preferences.read()) {
        const prefs = { terms: raw?.terms !== false };
        for (const [key,,,values] of options) prefs[key] = values.includes(raw?.[key]) ? raw[key] : values[1];
        return prefs;
    }
    let prefs = settings();
    let currentPath = '';
    const node = (tag, cls, text) => {
        const el = document.createElement(tag);
        if (cls) el.className = cls;
        if (text !== undefined) el.textContent = text;
        return el;
    };
    function button(label, cls, handler) {
        const el = node('button', cls, label);
        el.type = 'button';
        el.onclick = handler;
        return el;
    }
    function project(cover, about) {
        const chapters = navigation.getSidebarLinks().filter(ch => !ch.quickRef);
        const pending = $$('.pending-chapters span');
        const total = chapters.length + pending.length;
        if (!total) return;
        const section = node('section', 'project-progress');
        section.setAttribute('aria-label', '翻译进度');
        const title = node('div', 'label', '翻译进度');
        const intros = chapters.filter(ch => ch.element.dataset.status === '仅简介').length;
        title.append(node('span', '', '含引言 · 已上线 ' + chapters.length + ' / ' + total + ' 章' +
            (intros ? '（含 ' + intros + ' 章简介）' : '')));
        const track = node('div', 'chapter-track');
        const list = node('details', 'chapter-breakdown');
        let art = 0;
        for (const chapter of chapters) {
            const status = chapter.element.dataset.status;
            if (status === '待补图') art++;
            const link = node('a', status ? 'art-pending' : 'published');
            link.href = '#/' + chapter.href;
            link.title = chapter.text + ' · ' + (status || '已上线');
            link.setAttribute('aria-label', link.title);
            track.append(link);
            const row = node('a');
            row.href = link.href;
            const ball = $('img', chapter.element);
            if (ball) row.append(ball.cloneNode());
            row.append(chapter.text, node('small', '', status || '已上线'));
            list.append(row);
        }
        for (const label of pending) {
            const block = node('span');
            block.title = label.textContent + ' · 待上线';
            track.append(block);
            const row = node('div');
            row.append(label.textContent, node('small', '', '待上线'));
            list.append(row);
        }
        const detail = art ? '其中 ' + art + ' 章待补图' : '查看章节明细';
        list.prepend(node('summary', '', detail + (pending.length ? ' · 另有 ' + pending.length + ' 章待上线' : '')));
        section.append(title, track, list);
        const news = $$('li', about).map(li => li.textContent.trim()).filter(t => /^\d{4}\.\d\d\.\d\d/.test(t)).sort().pop();
        if (news) section.append(node('p', 'latest-news', '最近公告　' + news.replace(/·\s*/, '　')));
        const info = node('div', 'project-links');
        info.append(node('strong', '', 'PokeRole 3.0 中文翻译计划'));
        for (const a of $$('a[href^="https://"]', about)) {
            const link = a.cloneNode(true);
            link.textContent = a.textContent.replace(/^[^a-zA-Z\u4e00-\u9fa5]+/, '') + ' ↗';
            link.rel = 'noopener noreferrer';
            info.append(link);
        }
        section.append(info);
        cover.append(section);
    }

    function bookmarks() {
        const list = saved.read();
        return Array.isArray(list) ? list.filter(item => item && /^[a-z0-9-]+$/.test(item.path) &&
            ['path','id','chapter','title'].every(k => typeof item[k] === 'string')).map(item => {
            const id = navigation.currentHeading(item.path, item.id);
            return id === item.id ? item : { ...item, id, title: id };
        }) : [];
    }
    function same(a, b) { return a?.path === b.path && a.id === b.id; }
    function position() {
        if (!navigation.getSidebarLinks().some(ch => ch.href === currentPath)) return null;
        const chapter = $('.content .markdown-section h1')?.textContent.trim();
        if (!chapter) return null;
        let current;
        for (const link of $$('#pageToc:not([hidden]) a[data-target]')) {
            const heading = document.getElementById(link.dataset.target);
            if (!heading) continue;
            if (heading.getBoundingClientRect().top > 110) break;
            current = link;
        }
        return { path: currentPath, chapter, id: current?.dataset.target || '', title: current?.textContent || chapter };
    }
    function openBookmark(item) {
        dialog.close();
        const hash = '#/' + item.path + (item.id ? '?id=' + encodeURIComponent(item.id) : '');
        if (currentPath !== item.path) { location.hash = hash; return; }
        $('#clearItems')?.click();
        if (location.hash !== hash) history.pushState(null, '', hash);
        if (item.id && document.getElementById(item.id)) navigation.anchorSettle(item.id);
        else navigation.backToTop();
    }
    function showLibrary() {
        const here = position();
        window.bookReader.showPanel('规则收藏与阅读设置');
        const wrap = node('div', 'reading-library');
        const status = node('p', 'reading-status');
        status.setAttribute('role', 'status');
        const current = node('div', 'reading-current');
        const entries = node('div', 'reading-marks');
        const count = node('h3');
        function refresh() {
            const list = bookmarks();
            count.textContent = '我的收藏 · ' + list.length;
            current.replaceChildren();
            if (here) {
                const label = node('div');
                label.append(node('small', '', here.id ? here.chapter : '当前页面'), node('strong','',here.title));
                const active = list.some(item => same(here, item));
                const toggle = button(active ? '取消收藏' : '收藏当前位置', 'save-here', () => {
                    const result = active ? list.filter(item => !same(here, item)) : [here, ...list];
                    update(result, active ? '已取消收藏' : '已收藏');
                    $('.save-here', current).focus({preventScroll:true});
                });
                toggle.setAttribute('aria-pressed', String(active));
                current.append(label, toggle);
            }
            entries.replaceChildren();
            if (!list.length) entries.append(node('p', '', '在正文打开此面板，即可收藏正在阅读的小节。'));
            list.forEach((item, index) => {
                const row = node('div');
                const jump = button(item.title, 'jump-mark', () => openBookmark(item));
                if (item.id) jump.prepend(node('small','',item.chapter));
                const remove = button('移除', 'remove-mark', () => {
                    update(list.filter(x => !same(x, item)), '已移除「' + item.title + '」');
                    const buttons = $$('.remove-mark', entries);
                    (buttons[Math.min(index, buttons.length - 1)] || $('#dialogClose')).focus({preventScroll:true});
                });
                remove.setAttribute('aria-label', '移除收藏 ' + item.title);
                row.append(jump, remove);
                entries.append(row);
            });
        }
        function update(list, message) {
            status.textContent = saved.write(list) ? message : '浏览器存储不可用，变更仅在本页有效。';
            refresh();
        }
        const settingsBox = node('div', 'reader-options');
        const preview = node('div', 'reading-preview', '翻开规则书，和伙伴们一起踏上旅程。');
        const termSwitch = node('input');
        termSwitch.type = 'checkbox';
        termSwitch.checked = prefs.terms;
        termSwitch.onchange = () => { prefs.terms = termSwitch.checked; change(); };
        const label = node('label', 'term-switch');
        label.append(termSwitch, '标出正文中的术语解释');
        function change() {
            const root = $('.content .markdown-section');
            const anchor = here?.id ? document.getElementById(here.id) : null;
            const offset = anchor?.getBoundingClientRect().top;
            applyOptions();
            if (anchor) scrollBy(0, anchor.getBoundingClientRect().top - offset);
            if (root) linkTerms(root);
            status.textContent = preferences.write(prefs) ? '' : '浏览器存储不可用，设置仅在本页有效。';
            showOptions();
        }
        function showOptions() {
            for (const el of $$('[data-pref]', settingsBox)) {
                el.setAttribute('aria-pressed', String(prefs[el.dataset.pref] === Number(el.value)));
            }
            termSwitch.checked = prefs.terms;
        }
        for (const [key, title, labels, values] of options) {
            const group = node('div', 'reading-group');
            group.setAttribute('role', 'group');
            group.setAttribute('aria-label', title);
            group.append(node('span','',title));
            labels.forEach((text, i) => {
                const choice = button(text, '', () => { prefs[key] = values[i]; change(); });
                choice.dataset.pref = key;
                choice.value = values[i];
                group.append(choice);
            });
            settingsBox.append(group);
        }
        const heading = node('h3','','阅读设置');
        heading.append(button('恢复默认', 'reset-reading', () => {
            prefs = settings(null);
            change();
        }));
        wrap.append(current, status, heading, settingsBox, preview, label,
            node('p','reading-help','字号和行距用于章节正文，页宽受可用空间限制。偏好与收藏仅保存在本机。'), count, entries);
        panel.append(wrap);
        showOptions();
        refresh();
    }
    function applyOptions() {
        const style = document.body.style;
        style.setProperty('--reading-size', prefs.size + 'px');
        style.setProperty('--reading-spacing', prefs.spacing);
        style.setProperty('--reading-width', prefs.width + 'px');
    }

    // 只链接术语表中已有释义的词。优先匹配长词，每个二级小节只标出首次出现。
    let dictionary;
    function getTerms() {
        if (dictionary) return dictionary;
        dictionary = fetch('appendix-glossary.md').then(async response => {
            if (!response.ok) throw new Error('术语表读取失败');
            const glossary = new Map();
            let section;
            for (const token of window.marked.lexer(await response.text())) {
                if (token.type === 'heading') section = token.text;
                if (token.type !== 'table') continue;
                const plain = cell => (typeof cell === 'string' ? cell : cell?.text || '').replace(/\*\*/g, '').trim();
                if (!['说明','用途','效果'].includes(plain(token.header[2]))) continue;
                for (const row of token.cells || token.rows) {
                    const [term, english, note] = row.map(plain);
                    if (term.length < 2 || !note || glossary.has(term)) continue;
                    glossary.set(term, { english, note, section });
                }
            }
            const terms = [...glossary.keys()].sort((a,b) => b.length - a.length);
            if (!terms.length) throw new Error('术语表暂无说明');
            const pattern = new RegExp(terms.map(t => t.replace(/[.*+?^$\{\}()|[\]\\]/g, '\\$&')).join('|'), 'g');
            return { glossary, pattern };
        }).catch(err => {
            console.warn('本页术语解释暂不可用', err);
            dictionary = null;
            return null;
        });
        return dictionary;
    }
    function explain(term, entry) {
        window.bookReader.showPanel('术语解释');
        const wrap = node('div', 'term-info');
        const link = node('a', '', '查看术语表 · ' + entry.section + ' ›');
        link.href = '#/appendix-glossary?id=' + encodeURIComponent(entry.section);
        link.onclick = () => dialog.close();
        wrap.append(node('strong','',term), node('small','',entry.english), node('p','',entry.note), link);
        panel.append(wrap);
    }
    async function linkTerms(root) {
        if (!prefs.terms) {
            const marked = $$('button.book-term', root);
            for (const el of marked) el.replaceWith(el.textContent);
            if (marked.length) root.normalize();
            return;
        }
        if (!/^\d\d-/.test(currentPath) || $('.book-term', root)) return;
        const title = $('h1', root);
        const data = await getTerms();
        if (!data || !prefs.terms || !title?.isConnected || $('.book-term', root)) return;
        const seen = new Set();
        for (const el of $$('h2, p, li', root)) {
            if (el.tagName === 'H2') { seen.clear(); continue; }
            if (el.closest('table, details, .type-grid, .link-card, .formula-line')) continue;
            const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
            const nodes = [];
            while (walker.nextNode()) {
                const text = walker.currentNode;
                if (text.parentElement.closest('a, button, code, kbd, label, icon-frame, .type-item, [contenteditable]')) continue;
                if (text.parentElement.closest('p, li') === el) nodes.push(text);
            }
            for (const text of nodes) {
                let start = 0;
                const frag = document.createDocumentFragment();
                for (const match of text.data.matchAll(data.pattern)) {
                    const term = match[0];
                    if (seen.has(term)) continue;
                    seen.add(term);
                    const mark = button(term, 'book-term', () => explain(term, data.glossary.get(term)));
                    mark.setAttribute('aria-haspopup', 'dialog');
                    mark.title = '查看「' + term + '」的解释';
                    frag.append(text.data.slice(start, match.index), mark);
                    start = match.index + term.length;
                }
                if (start) {
                    frag.append(text.data.slice(start));
                    text.replaceWith(frag);
                }
            }
        }
    }
    function render(root, path) {
        currentPath = path;
        document.body.classList.toggle('reading-chapter', /^\d\d-/.test(path));
        applyOptions();
        if (prefs.terms) linkTerms(root);
    }
    $('#libraryButton').onclick = showLibrary;
    return { project, render };
})();

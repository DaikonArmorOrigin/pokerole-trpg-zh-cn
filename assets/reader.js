/* 规则书导航、章节工具与离线状态。正文仍由 Docsify 渲染。 */
window.bookReader = (function () {
    'use strict';
    const q = (s, root = document) => root.querySelector(s);
    const all = (s, root = document) => Array.from(root.querySelectorAll(s));
    const dialog = q('#bookDialog');
    const panel = q('.dialog-body', dialog);
    const tools = [
        ['gm-screen', 'book', '开团速查', '判定与伤害'],
        ['dice', 'dice', '快速掷骰', '计算成功数'],
        ['typechart', 'type', '属性相克', '检查队伍弱点'],
        ['sheets.html', 'card', '角色卡', '填写与导出']
    ];
    const icons = Object.fromEntries(tools.map(([path, name]) => [path, name]));
    Object.assign(icons, { itemprice: 'bag', cooking: 'cook', icons: 'find', 'appendix-glossary': 'book' });
    const icon = k => '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + ({
        find:'<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>',
        go:'<path d="M3 12h17m-7-7 7 7-7 7"/>',
        download:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',
        arr:'<path d="m9 6 6 6-6 6"/>',
        dice:'<rect x="3" y="3" width="18" height="18" rx="4"/><path stroke-width="3" d="M8 8h.01M16 8h.01M8 16h.01M16 16h.01M12 12h.01"/>',
        book:'<path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14"/>',
        type:'<circle cx="12" cy="12" r="9"/><path d="m14 6-7 7h5l-2 5 7-7h-5z"/>',
        card:'<rect x="2" y="4" width="20" height="16" rx="3"/><circle cx="8" cy="10" r="2"/><path d="M5 16q3-5 6 0m3-7h5m-5 5h3"/>',
        bag:'<path d="M5 20H3V10a9 9 0 0 1 18 0v10H5zm2 0v-8h10v8M9 7h6"/>',
        cook:'<path d="M4 11h16v2a6 6 0 0 1-6 6h-4a6 6 0 0 1-6-6v-2zm-2 0h20M9 7V5m3 2V4m3 3V5"/>',
        menu:'<path d="M8 6h13M8 12h13M8 18h13M3 6h.1M3 12h.1M3 18h.1"/>'
    })[k]+'</svg>';

    function decorateNav() {
        for (const link of all('.sidebar-nav a')) {
            const path = link.getAttribute('href').replace(/^#\//, '');
            if (icons[path] && !q('svg', link)) link.insertAdjacentHTML('afterbegin', icon(icons[path]));
            const status = q('img[data-status]', link)?.dataset.status;
            if (status) link.dataset.status = status;
            if (link.classList.contains('active')) link.setAttribute('aria-current', 'page');
            else link.removeAttribute('aria-current');
        }
    }

    const lastKey = 'poketrpg.reading.v1';
    const returnKey = 'poketrpg.return.v1';
    function readingPosition() {
        const hash = location.hash.split('?')[0];
        const active = q('#pageToc:not([hidden]) .active');
        return { hash, id: active?.dataset.target || '', top: Math.round(scrollY),
            title: q('.markdown-section h1')?.textContent.trim() || '', width: innerWidth };
    }

    function remember() {
        if (!/^#\/\d\d-/.test(location.hash)) return;
        try { localStorage.setItem(lastKey, JSON.stringify(readingPosition())); } catch {}
    }

    function cover(root) {
        const intro = document.createElement('div');
        intro.className = 'cover';
        const tips = ['认识宝可梦、地区与联盟', '了解能力、技能与掷骰判定', '创建训练家，选择最初的伙伴', '查看先攻、伤害与异常状态'];
        const chapters = all('.sidebar-nav a').filter(a => /^#\/0[1-4]-/.test(a.getAttribute('href')));
        intro.innerHTML = `
            <div class="scene">
                <div class="eyebrow">POKÉROLE 3.0　 /　简体中文版</div>
                <div class="title">宝可梦 TRPG 规则书</div>
                <div class="desc">召集 2～6 名伙伴，准备好六面骰，开始冒险。</div>
                <div class="start-links"><a class="go" href="#/00-introduction">从引言开始 ${icon('go')}</a></div>
            </div>
            <div class="label">跑团工具<a href="#/09-moves?id=招式列表">招式查询器 ›</a><a href="#/itemprice">道具查价 ›</a></div>
            <div class="tools">${tools.map(([path, glyph, title, sub]) =>
                '<a href="' + (path === 'sheets.html' ? path : '#/' + path) + '"><i>' + icon(glyph) + '</i><span>' + title + '<small>' + sub + '</small></span></a>').join('')}</div>
            <div class="label">第一次跑团<span>阅读顺序</span></div>
            <div class="new"></div>`;
        const edition = window.bookEdition;
        if (edition) {
            const link = document.createElement('a');
            link.className = 'pdf-download';
            link.href = 'output/pdf/pokerole-zh.pdf?v=' + edition.sha256.slice(0, 16);
            link.download = '宝可梦TRPG规则书-3.0-简体中文.pdf';
            link.title = '下载已上线的正文章节，含图鉴、招式与特性';
            link.innerHTML = icon('download') + '下载 PDF <small>' +
                (edition.bytes / 1048576).toFixed(1) + ' MB</small>';
            q('.start-links', intro).append(link);
        }
        chapters.forEach((chapter, i) => {
            const link = chapter.cloneNode(true);
            link.className = '';
            link.removeAttribute('aria-current');
            const title = link.textContent;
            link.replaceChildren(q('img', link));
            const caption = document.createElement('span');
            caption.textContent = title;
            caption.insertAdjacentHTML('beforeend', '<small>' + tips[i] + '</small>');
            link.append(caption);
            link.insertAdjacentHTML('beforeend', icon('arr'));
            q('.new', intro).append(link);
        });
        try {
            const last = JSON.parse(localStorage.getItem(lastKey));
            if (last && /^#\/\d\d-[a-z-]+$/.test(last.hash)) {
                const resume = document.createElement('a');
                resume.className = 'resume';
                resume.href = last.hash + (last.id ? '?id=' + encodeURIComponent(last.id) : '');
                resume.textContent = '继续阅读 · ' + last.title;
                q('.start-links', intro).append(resume);
            }
        } catch {}
        root.prepend(intro);
        const title = q('h1', root);
        if (title) {
            title.className = 'title';
            title.textContent = q('.title', intro).textContent;
            q('.title', intro).replaceWith(title);
        }
        const about = document.createElement('details');
        about.className = 'book-about';
        about.innerHTML = '<summary>项目介绍、阅读说明与历次公告</summary>';
        while (intro.nextSibling) about.append(intro.nextSibling);
        root.append(about);
        window.Book.library.project(intro, about);
    }

    // 分类、目录和结果数均取自价目表正文，不再维护第二份道具数据。
    function filterItems(root, rebuild) {
        const categories = {
            '旅途装备': ['旅途', 'item-big-camping-tent'],
            '治愈道具': ['治愈', 'item-potion'],
            '精灵球': ['精灵球', 'ball-poke'],
            '宝可梦养护': ['养护', 'item-gourmet-food'],
            '进化道具': ['进化', 'item-fire-stone'],
            '招式学习器与记录': ['学习器', 'item-tm-basic-move'],
            '持有物': ['持有物', 'item-leftovers'],
            '战斗道具': ['战斗', 'item-x-attack'],
            '换金道具': ['换金', 'item-nugget']
        };
        const title = q('h1', root);
        const label = q('.anchor span', title);
        if (label) label.textContent = label.textContent.replace(/^💊\s*/, '');
        const guide = document.createElement('details');
        guide.className = 'item-guide';
        guide.innerHTML = '<summary>查价说明与使用规则</summary>';
        while (title.nextElementSibling?.matches('.tip-card,.rule-card')) {
            guide.append(title.nextElementSibling);
        }
        const bar = document.createElement('div');
        bar.className = 'item-filter';
        bar.innerHTML = `<div class="item-search">${icon('find')}
            <input type="search" placeholder="搜道具名、价格或效果" aria-label="筛选道具" autocomplete="off">
            <span role="status"></span><button type="button" id="clearItems">重置</button>
            </div><div class="item-categories" role="group" aria-label="按类别筛选"></div>
            <div class="item-empty" hidden>没有找到匹配的道具，试试其他关键词或切换到全部分类。</div>`;
        title.after(bar, guide);
        const input = q('input', bar);
        const menu = q('.item-categories', bar);
        const reset = q('#clearItems', bar);
        const sections = [], rows = [], groups = [];
        let category = null;
        function addCategory(heading) {
            const name = heading?.textContent.split('（')[0].trim() || '全部';
            const [short, image] = categories[name] || [name];
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.title = name;
            btn.setAttribute('aria-label', name);
            btn.innerHTML = image ? `<img loading="lazy" alt="" width="32" height="32" src="assets/img/${image}.webp" data-no-zoom>` : icon('bag');
            btn.append(short);
            btn.onclick = () => { category = heading; apply(); };
            menu.append(btn);
            return { btn, heading };
        }
        const choices = [addCategory(null)];
        const normalize = value => value.normalize('NFKC').toLowerCase().replace(/[,₽]/g, '');
        for (const el of Array.from(root.children)) {
            if (el === bar || el === guide || el === title) continue;
            if (el.tagName === 'H2') choices.push(addCategory(el));
            if (/^H[234]$/.test(el.tagName)) {
                while (sections.length && sections.at(-1).tagName >= el.tagName) sections.pop();
                sections.push(el);
            }
            // 搜索时折起小节规则，手机上也能先看到命中的道具。
            let rule;
            if (el.matches('.rule-card')) {
                rule = document.createElement('details');
                rule.className = 'item-rule';
                const summary = document.createElement('summary');
                summary.textContent = q('.rule-title', el)?.textContent || '使用规则';
                el.before(rule);
                rule.append(summary, el);
            }
            groups.push({ el: rule || el, rule, parent: sections[0], section: sections.at(-1) });
            if (el.tagName !== 'TABLE') continue;
            const context = [...sections, el];
            const names = sections.map(h => h.textContent).join(' ');
            const headers = [...el.rows[0].cells].map(c => c.textContent.trim());
            el.classList.add('item-table');
            if (headers[0] === '精灵球') el.classList.add('item-balls');
            for (const row of el.rows) {
                [...row.cells].forEach((cell, i) => {
                    const field = headers[i];
                    if (/价格|售价|购买价/.test(field)) {
                        cell.classList.add('item-price');
                        if (/^[\d,]+$/.test(cell.textContent.trim())) cell.classList.add('item-money');
                    } else if (field === '效果' || field === '说明') {
                        cell.classList.add('item-description');
                        if (cell.textContent.trim() === '——') cell.classList.add('item-blank');
                    } else if (i) {
                        cell.classList.add('item-meta');
                        cell.dataset.field = field;
                        if (field === '稀有度') cell.dataset.rarity = cell.textContent.trim();
                    }
                });
            }
            for (const row of all('tbody tr', el)) {
                const text = [...row.cells].map(c => c.textContent).join(' ');
                rows.push({ row, context, text: normalize(names + ' ' + text) });
            }
        }
        function apply() {
            const terms = normalize(input.value).trim().split(/\s+/).filter(Boolean);
            const visible = new Set();
            let count = 0;
            for (const item of rows) {
                const match = (!category || category === item.context[0]) &&
                    terms.every(term => item.text.includes(term));
                item.row.hidden = !match;
                if (match) {
                    count++;
                    item.context.forEach(el => visible.add(el));
                }
            }
            for (const { el, rule, parent, section } of groups) {
                if (rule) rule.open = !terms.length;
                el.hidden = terms.length ? !visible.has(rule ? section : el) : !!category && category !== parent;
            }
            for (const { btn, heading } of choices) btn.setAttribute('aria-pressed', heading === category);
            q('[role=status]', bar).textContent = count + ' 项';
            q('.item-empty', bar).hidden = count > 0;
            reset.disabled = !category && !input.value;
            rebuild();
            refreshTocButton();
        }
        input.addEventListener('input', apply);
        reset.onclick = () => { category = null; input.value = ''; apply(); input.focus(); };
        apply();
    }

    function showPanel(title) {
        panel.replaceChildren();
        q('#dialogLabel').textContent = title;
        q('#tocTop').hidden = title !== '本页目录';
        dialog.showModal();
        panel.scrollTop = 0;
    }

    function refreshTocButton() {
        q('#tocButton').hidden = !q('#pageToc:not([hidden]) a');
    }

    function showToc() {
        showPanel('本页目录');
        let group;
        for (const link of all('#pageToc a')) {
            if (link.parentElement.classList.contains('toc-l2')) {
                group = document.createElement('details');
                const summary = document.createElement('summary');
                summary.textContent = link.textContent;
                group.append(summary);
                panel.append(group);
            }
            const jump = link.cloneNode(true);
            jump.removeAttribute('aria-expanded');
            if (group && group.children.length === 1) jump.textContent = '前往本节';
            if (group && jump.classList.contains('active')) group.open = true;
            jump.onclick = e => {
                e.preventDefault();
                dialog.close();
                window.Book.navigation.jumpToHeading(link);
                const target = document.getElementById(link.dataset.target);
                if (target) {
                    target.tabIndex = -1;
                    target.focus({ preventScroll: true });
                }
            };
            (group || panel).append(jump);
        }
        for (const details of all('details', panel)) {
            if (details.children.length !== 2) continue;
            details.lastChild.textContent = details.firstChild.textContent;
            details.replaceWith(details.lastChild);
        }
        q('.active', panel)?.scrollIntoView({ block: 'nearest' });
    }

    async function showDice(initDiceRoller) {
        const current = q('.markdown-section #diceRoller');
        if (current) { current.scrollIntoView({ block: 'center' }); return; }
        showPanel('快速掷骰');
        panel.textContent = '正在载入…';
        try {
            // 复用速查页的同一份控件和掷骰记录。
            const response = await fetch('dice.md');
            const node = new DOMParser().parseFromString(await response.text(), 'text/html').getElementById('diceRoller');
            if (!node) throw new Error();
            if (!dialog.open || q('#dialogLabel').textContent !== '快速掷骰') return;
            const wrapper = document.createElement('div');
            wrapper.className = 'markdown-section';
            wrapper.append(node);
            panel.replaceChildren(wrapper);
            initDiceRoller(panel);
        } catch {
            if (dialog.open && q('#dialogLabel').textContent === '快速掷骰') panel.textContent = '掷骰工具暂时无法加载，请联网后重试。';
        }
    }

    function bind(initDiceRoller) {
        all('[data-icon]').forEach(el => el.insertAdjacentHTML('afterbegin', icon(el.dataset.icon)));
        if (/Mac/.test(navigator.platform)) q('#dexFab kbd').textContent = '⌘ K';
        q('#tocButton').onclick = showToc;
        q('#quickDice').onclick = () => showDice(initDiceRoller);
        q('#dialogClose').onclick = () => dialog.close();
        q('#tocTop').onclick = () => {
            dialog.close();
            window.Book.navigation.backToTop();
        };
        dialog.addEventListener('close', () => { if (!dialog.open) panel.replaceChildren(); });
        dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
        document.addEventListener('click', e => {
            const link = e.target.closest('a[href]');
            if (!link) return;
            if (link.getAttribute('href') === 'sheets.html') {
                try { sessionStorage.setItem(returnKey, JSON.stringify(readingPosition())); } catch {}
            }
            if (link.hash && link.hash !== location.hash) remember();
        }, true);
        let persist;
        addEventListener('scroll', () => {
            progress();
            clearTimeout(persist);
            persist = setTimeout(remember, 350);
        }, { passive: true });
        addEventListener('pagehide', remember);
        addEventListener('resize', progress);
    }

    function progress() {
        const range = document.documentElement.scrollHeight - innerHeight;
        q('#readingProgress').style.transform = 'scaleX(' + (range > 0 ? Math.min(1, Math.max(0, scrollY / range)) : 0) + ')';
    }

    function render(path, rebuild) {
        if (dialog.open) dialog.close();
        const root = q('.content .markdown-section');
        const home = !path || /^readme$/i.test(path);
        document.body.classList.toggle('book-home', home);
        document.body.classList.toggle('book-items', path === 'itemprice');
        decorateNav();
        if (home && !q('.cover', root)) cover(root);
        if (path === 'cooking') {
            for (const table of all('table', root)) {
                const labels = Array.from(table.tHead.rows[0].cells, cell => cell.textContent.trim());
                table.classList.add('cooking-table');
                table.classList.toggle('paired-flavors', labels[0] === labels[2]);
                for (const row of table.tBodies[0].rows) {
                    for (const cell of row.cells) cell.dataset.label = labels[cell.cellIndex];
                }
            }
        }
        if (path === 'itemprice' && !q('.item-filter', root)) filterItems(root, rebuild);
        if (path === '08-pokedex') window.Book.initDex(root);
        if (path === '09-moves') window.Book.initMoveQuery(root, () => { rebuild(); progress(); });
        refreshTocButton();
        window.Book.library.render(root, path);
        try {
            const back = JSON.parse(sessionStorage.getItem(returnKey));
            if (back?.restore && back.hash === location.hash.split('?')[0]) {
                sessionStorage.removeItem(returnKey);
                if (back.width === innerWidth && !location.hash.includes('?')) {
                    requestAnimationFrame(() => scrollTo(0, back.top));
                }
            }
        } catch {}
        requestAnimationFrame(progress);
    }

    function installOffline() {
        const sw = navigator.serviceWorker;
        let hadController = !!sw.controller;
        let updatePending = false;
        const notice = q('#bookNotice');
        let timeout;
        function announce(text, update) {
            clearTimeout(timeout);
            notice.textContent = text;
            notice.hidden = false;
            if (update) {
                const refresh = document.createElement('button');
                refresh.textContent = '刷新';
                refresh.onclick = () => location.reload();
                notice.append(refresh);
            }
            const close = document.createElement('button');
            close.textContent = '关闭';
            close.onclick = () => { notice.hidden = true; };
            notice.append(close);
            if (!update) timeout = setTimeout(close.onclick, 7000);
        }
        // 新版本接管时，读者还没开始读（在顶部、没开弹窗、没在输入）就直接重载成新版，
        // 不需要手动清缓存；正在阅读时只提示，等翻到别的章节再自动切到新版。
        function canReloadNow() {
            return scrollY < 120 &&
                !q('dialog[open]') &&
                !q('input:focus, textarea:focus, select:focus');
        }
        let lastPath = location.hash.split('?')[0];
        addEventListener('hashchange', () => {
            const path = location.hash.split('?')[0];
            if (updatePending && path !== lastPath) location.reload();
            lastPath = path;
        });
        sw.addEventListener('controllerchange', () => {
            // controllerchange 可能早于 activate 完成，等清理旧缓存并接管页面后再提示。
            const worker = sw.controller;
            if (!worker) return;
            function ready() {
                if (worker.state === 'activated' && worker === sw.controller) {
                    if (hadController) {
                        updatePending = true;
                        if (canReloadNow()) {
                            location.reload();
                            return;
                        }
                        announce('新版规则书已就绪', true);
                    } else {
                        announce('离线准备完成，规则和配图已保存');
                    }
                    hadController = true;
                }
            }
            if (worker.state === 'activated') ready();
            else {
                const onChange = () => {
                    if (worker.state === 'activated') {
                        worker.removeEventListener('statechange', onChange);
                        ready();
                    } else if (worker.state === 'redundant') {
                        worker.removeEventListener('statechange', onChange);
                    }
                };
                worker.addEventListener('statechange', onChange);
            }
        });
        // updateViaCache: 'none' 让浏览器检查 sw.js 时不走 HTTP 缓存（GitHub Pages 有 10 分钟缓存）。
        sw.register('sw.js', { updateViaCache: 'none' }).then(reg => {
            function track() {
                const worker = reg.installing;
                if (!worker) return;
                if (!hadController) announce('正在下载离线规则书，请保持联网');
                worker.addEventListener('statechange', () => {
                    if (worker.state === 'redundant') announce('离线更新未完成，联网后请刷新重试');
                });
            }
            reg.addEventListener('updatefound', track);
            track();
        }).catch(() => announce('无法启用离线阅读'));
    }
    return { bind, render, installOffline, showPanel };
})();

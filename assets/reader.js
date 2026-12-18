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
    Object.assign(icons, { itemprice: 'bag', icons: 'find', 'appendix-glossary': 'book' });
    const icon = k => '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + ({
        find:'<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>',
        go:'<path d="M3 12h17m-7-7 7 7-7 7"/>',
        arr:'<path d="m9 6 6 6-6 6"/>',
        dice:'<rect x="3" y="3" width="18" height="18" rx="4"/><path stroke-width="3" d="M8 8h.01M16 8h.01M8 16h.01M16 16h.01M12 12h.01"/>',
        book:'<path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14"/>',
        type:'<circle cx="12" cy="12" r="9"/><path d="m14 6-7 7h5l-2 5 7-7h-5z"/>',
        card:'<rect x="2" y="4" width="20" height="16" rx="3"/><circle cx="8" cy="10" r="2"/><path d="M5 16q3-5 6 0m3-7h5m-5 5h3"/>',
        bag:'<path d="M5 20H3V10a9 9 0 0 1 18 0v10H5zm2 0v-8h10v8M9 7h6"/>',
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
            <div class="label">跑团工具<a href="#/itemprice">道具查价 ›</a></div>
            <div class="tools">${tools.map(([path, glyph, title, sub]) =>
                '<a href="' + (path === 'sheets.html' ? path : '#/' + path) + '"><i>' + icon(glyph) + '</i><span>' + title + '<small>' + sub + '</small></span></a>').join('')}</div>
            <div class="label">第一次跑团<span>阅读顺序</span></div>
            <div class="new"></div>`;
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

    function filterItems(root, rebuild) {
        const bar = document.createElement('div');
        bar.className = 'item-filter';
        bar.innerHTML = '<input type="search" placeholder="筛选道具、价格或效果" aria-label="筛选道具"><span role="status"></span><button type="button" id="clearItems">清空</button>';
        q('h1', root).after(bar);
        const input = q('input', bar);
        const sections = [];
        const rows = [];
        const groups = [];
        // 保留命中行的全部上级标题，尤其是汉化组 DIY 的来源说明。
        for (const el of Array.from(root.children)) {
            if (/^H[234]$/.test(el.tagName)) {
                while (sections.length && sections.at(-1).tagName >= el.tagName) sections.pop();
                sections.push(el);
            }
            if (el === bar || el.tagName === 'H1') continue;
            groups.push(el);
            if (el.tagName !== 'TABLE') continue;
            if (el.rows[0]?.cells.length <= 3) el.classList.add('short-table');
            const context = [...sections, el];
            const names = sections.map(h => h.textContent).join(' ');
            for (const row of all('tbody tr', el)) {
                rows.push({ row, context, text: (names + ' ' + row.textContent).toLowerCase() });
            }
        }
        function apply() {
            const terms = input.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
            const visible = new Set();
            let count = 0;
            for (const item of rows) {
                const match = terms.every(term => item.text.includes(term));
                item.row.hidden = !match;
                if (match) {
                    count++;
                    item.context.forEach(el => visible.add(el));
                }
            }
            groups.forEach(el => { el.hidden = !!terms.length && !visible.has(el); });
            q('span', bar).textContent = count ? count + ' 项' : '没有匹配项';
            q('button', bar).disabled = !terms.length;
            rebuild();
            refreshTocButton();
        }
        input.addEventListener('input', apply);
        q('button', bar).onclick = () => { input.value = ''; apply(); input.focus(); };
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
            if (group && group.children.length === 1) jump.textContent = '前往本节';
            if (group && jump.classList.contains('active')) group.open = true;
            jump.onclick = e => {
                e.preventDefault();
                dialog.close();
                link.click();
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
        if (path === 'itemprice' && !q('.item-filter', root)) filterItems(root, rebuild);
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

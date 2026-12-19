/* 侧栏、章节翻页、面包屑、目录与锚点定位。 */
window.Book.navigation = (function () {
    'use strict';
    const { $, $$, isMobile, normalizePath } = window.Book;

    /* ==========================================================
     * 3. 侧边栏（移动端抽屉）
     * ========================================================== */
    function openSidebar() {
        var sidebar = $('.sidebar');
        var overlay = $('#sidebarOverlay');
        if (!sidebar) return;
        sidebar.inert = false;
        sidebar.classList.add('open');
        $('.content').inert = true;
        var first = $('button, a[href]', sidebar);
        if (first) first.focus({ preventScroll: true });
        if (overlay) overlay.classList.add('active');
        document.body.classList.add('sidebar-open');
        var btn = $('#menuToggle');
        if (btn) { btn.setAttribute('aria-expanded', 'true'); btn.setAttribute('aria-label', '关闭目录'); }
    }

    function closeSidebar() {
        var sidebar = $('.sidebar');
        var overlay = $('#sidebarOverlay');
        if (sidebar) {
            if (sidebar.contains(document.activeElement) && isMobile()) $('#menuToggle').focus({ preventScroll: true });
            sidebar.inert = isMobile();
            sidebar.classList.remove('open');
        }
        var content = $('.content');
        if (content) content.inert = false;
        if (overlay) overlay.classList.remove('active');
        document.body.classList.remove('sidebar-open');
        var btn = $('#menuToggle');
        if (btn) { btn.setAttribute('aria-expanded', 'false'); btn.setAttribute('aria-label', '打开目录'); }
    }

    function toggleSidebar() {
        var sidebar = $('.sidebar');
        if (!sidebar) return;
        if (sidebar.classList.contains('open')) closeSidebar();
        else openSidebar();
    }

    function bindSidebar() {
        var btn = $('#menuToggle');
        if (btn) btn.addEventListener('click', toggleSidebar);

        var overlay = $('#sidebarOverlay');
        if (overlay) overlay.addEventListener('click', closeSidebar);

        // 手机上点目录项后自动收起
        document.addEventListener('click', function (e) {
            if (!isMobile()) return;
            var sidebar = $('.sidebar');
            if (sidebar && sidebar.classList.contains('open') &&
                e.target.closest('.sidebar-nav a')) {
                closeSidebar();
            }
        });

        // 从手机宽度拉宽到桌面时，清掉抽屉状态
        var lastWidth = window.innerWidth;
        window.addEventListener('resize', function () {
            var w = window.innerWidth;
            if ((w > 768) !== (lastWidth > 768)) closeSidebar();
            lastWidth = w;
        });
    }

    /* ==========================================================
     * 4. 面包屑 + 上一节 / 下一节
     *
     * 侧栏现在一章只放一条链接，所以这里的顺序就是书的顺序。
     * 「快速参考」那一组是工具页，不算正文章节，翻页时会跳过它们，
     * 免得读者从「术语表」点下一节又绕回「引言」。
     * ========================================================== */
    function getCurrentPath() {
        return normalizePath(window.location.hash) || 'readme';
    }

    function getSidebarLinks() {
        return $$('.sidebar-nav a').filter(function (a) {
            // 排除 docsify 自动生成的页内小标题（现在已关闭，留作保险）
            return !a.closest('.app-sub-sidebar');
        }).map(function (a) {
            var group = getGroupLabel(a);
            // 章节图标现在是一张位图（原书目录的球），不是 emoji，
            // 所以单独把 src 带出来，面包屑才能复用同一枚图标。
            var img = a.querySelector('img');
            return {
                href: normalizePath(a.getAttribute('href')),
                text: a.textContent.trim(),
                iconSrc: img ? (img.getAttribute('src') || '') : '',
                group: group,
                quickRef: !!group,
                element: a
            };
        }).filter(function (item) { return !!item.href; });
    }

    // 取侧栏里"这一组"的标题原文（含 emoji）
    function normLabel(s) {
        // 去掉 emoji、空格与标点，便于比较"组名"和"页名"是否其实是同一个
        return String(s || '').replace(/[^\u4e00-\u9fa5a-zA-Z0-9]/g, '');
    }

    // 把 "🏛️ 引言" 拆成 { icon: '🏛️', name: '引言' }
    // 用 Unicode 属性做匹配；老浏览器不支持 \p{...} 时退回"开头非文字字符"规则
    var ICON_RE;
    try {
        ICON_RE = new RegExp('^([\\p{Extended_Pictographic}\\uFE0F\\u200D]+)\\s*', 'u');
    } catch (e) {
        ICON_RE = /^([^\u4e00-\u9fa5a-zA-Z0-9]+)\s*/;
    }

    function splitLabel(text) {
        var s = String(text || '').trim();
        var m = ICON_RE.exec(s);
        if (m && m[1]) {
            return { icon: m[1], name: s.slice(m[0].length).trim() };
        }
        return { icon: '', name: s };
    }

    // 侧栏只给已发布页面提供链接，编号开头的才参与章节翻页。
    function getGroupLabel(linkEl) {
        return /^\d\d-/.test(normalizePath(linkEl.getAttribute('href'))) ? '' : '快速参考';
    }

    function findCurrentIndex(links, currentPath) {
        var cur = normalizePath(currentPath);
        var exact = -1;
        links.forEach(function (link, idx) {
            if (exact === -1 && link.href === cur) exact = idx;
        });
        return exact;
    }

    var ARROW_LEFT = '<svg fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">' +
        '<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7"/></svg>';
    var ARROW_RIGHT = '<svg fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">' +
        '<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"/></svg>';

    // 面包屑：图标统一取"章节自己的 emoji"，保证侧栏和面包屑对得上
    function buildBreadcrumbHTML(link, currentPath) {
        if (!link) {
            var isHome = !currentPath || /^readme$/i.test(normalizePath(currentPath));
            return isHome
                ? '<span class="bc-icon" aria-hidden="true">🏠</span><span class="current">首页</span>'
                : '<span class="bc-icon" aria-hidden="true">🔍</span><span class="current">页面未找到</span>';
        }

        var group = splitLabel(link.group);
        var page = splitLabel(link.text);
        // 章节图标优先用侧栏那张位图，没有才退回 emoji
        var iconHTML = link.iconSrc
            ? '<img class="bc-ball" src="' + link.iconSrc + '" alt="" aria-hidden="true">'
            : '<span class="bc-icon" aria-hidden="true">' + (group.icon || page.icon || '📄') + '</span>';

        var html = '<a href="#/">规则书首页</a><span class="sep">/</span>' + iconHTML;

        // 组名和页名相同（如"引言 / 引言"）时只显示一层，但图标仍保留
        if (group.name && normLabel(group.name) !== normLabel(page.name)) {
            html += '<span class="parent">' + group.name + '</span><span class="sep">/</span>';
        }
        html += '<span class="current">' + (page.name || link.text) + '</span>';
        return html;
    }

    function goTo(href) {
        window.location.hash = '#/' + normalizePath(href);
    }

    function updateBreadcrumbAndNav() {
        var currentPath = getCurrentPath();
        var all = getSidebarLinks();
        var chapters = all.filter(function (l) { return !l.quickRef; });
        var idx = findCurrentIndex(chapters, currentPath);

        // docsify 只给「直接挂在 li 下的 a」打 active，而单章条目的结构是
        // li > strong > a，于是高亮一直不生效。这里自己标一次，两种结构都覆盖。
        all.forEach(function (l) {
            var on = l.href === currentPath;
            l.element.classList.toggle('active', on);
            var li = l.element.closest('li');
            if (li) li.classList.toggle('active', on);
        });

        var breadcrumb = $('#breadcrumb');
        if (breadcrumb) {
            var hit = idx >= 0 ? chapters[idx] : null;
            if (!hit) hit = all[findCurrentIndex(all, currentPath)] || null;
            breadcrumb.innerHTML = buildBreadcrumbHTML(hit, currentPath);
        }

        var prevBtn = $('#navPrev');
        var nextBtn = $('#navNext');
        if (!prevBtn || !nextBtn) return;

        var prev = null;
        var next = null;

        if (idx >= 0) {
            prev = idx > 0 ? chapters[idx - 1] : null;
            next = idx < chapters.length - 1 ? chapters[idx + 1] : null;
        } else {
            // 首页、快速参考页、404 页：都指向正文第一章，别让人卡在原地
            next = chapters[0] || null;
        }

        function bindChapter(button, link, label, arrow) {
            button.disabled = !link;
            button.hidden = !link;
            button.replaceChildren();
            button.onclick = null;
            if (!link) {
                button.removeAttribute('title');
                return;
            }
            button.title = link.text;
            button.setAttribute('aria-label', label + ' ' + link.text);
            button.innerHTML = arrow;
            if (link.iconSrc) {
                const ball = new Image(26, 26);
                ball.alt = '';
                ball.src = link.iconSrc;
                button.append(ball);
            }
            const caption = document.createElement('span');
            const heading = document.createElement('small');
            heading.textContent = label;
            caption.append(heading, link.text);
            button.append(caption);
            button.onclick = () => goTo(link.href);
        }
        bindChapter(prevBtn, prev, '上一章', ARROW_LEFT);
        bindChapter(nextBtn, next, idx < 0 ? '从头阅读' : '下一章', ARROW_RIGHT);
    }

    /* ==========================================================
     * 5. 页内目录（右侧 TOC）
     *
     * 侧栏只负责"去哪一章"，这一列负责"去哪一节"。
     * 只展开阅读位置所在的分支。手动收起后，滚动到其他分支再恢复自动展开。
     * ========================================================== */
    var tocEl = null;
    var tocLinks = [];
    var tocHeadings = [];
    let tocParents = [];
    let collapsed = -1;
    let settlingHeading = null;

    function ensureTOC() {
        if (tocEl && document.body.contains(tocEl)) return tocEl;
        tocEl = document.createElement('aside');
        tocEl.className = 'page-toc';
        tocEl.id = 'pageToc';
        tocEl.setAttribute('aria-label', '本页目录');
        tocEl.hidden = true;

        // 目录里的跳转自己处理：交给 docsify 会重新渲染整页，
        // 渲染完又滚回顶部，点了等于没点。这里只改地址栏 + 手动定位。
        tocEl.addEventListener('click', function (e) {
            var a = e.target.closest && e.target.closest('a[data-target]');
            if (!a) return;
            e.preventDefault();
            e.stopPropagation();

            if (a.getAttribute('aria-expanded') === 'true') {
                collapsed = tocLinks.indexOf(a);
                syncTOCActive();
                return;
            }
            jumpToHeading(a);
        });

        document.body.appendChild(tocEl);
        return tocEl;
    }

    function jumpToHeading(link) {
        history.replaceState(null, '', link.getAttribute('href'));
        anchorSettle(link.dataset.target);
        syncTOCActive();
    }

    function backToTop() {
        cancelAnchor();
        history.replaceState(null, '', location.hash.split('?')[0]);
        scrollTo(0, 0);
        const title = $('.content h1');
        if (title) {
            title.tabIndex = -1;
            title.focus({ preventScroll: true });
        }
    }

    function buildTOC(vm) {
        var section = $('.content .markdown-section');
        var toc = ensureTOC();
        if (!section) return;

        const querying = !!$('.move-query.is-querying', section);
        var heads = $$('h2, h3, h4', section).filter(function (h) {
            // 组合查询时用命中的招式名作为目录，浏览整章时只列分组。
            if (h.nextElementSibling?.matches('.cat-a, .cat-d') ||
                (!querying && h.nextElementSibling?.matches('.cat-m'))) return false;
            return !h.closest('details, .type-tooltip, [hidden]');
        });

        var curPath = normalizePath((vm && vm.route && vm.route.path) || getCurrentPath());

        // 首页不挂目录：欢迎页就四段话，右侧多一列反而碍事
        // （docsify 在根路径下给出的 path 是空字符串，不是 'readme'）
        if (!heads.length || !curPath || /^readme$/i.test(curPath)) {
            toc.hidden = true;
            document.body.classList.add('toc-off');
            tocLinks = [];
            tocHeadings = [];
            return;
        }
        document.body.classList.remove('toc-off');

        collapsed = -1;
        tocParents = [];
        const ancestors = [];
        var ul = document.createElement('ul');
        ul.className = 'toc-list';

        heads.forEach(function (h, i) {
            if (!h.id) h.id = 'h-' + i;
            // 有些章节从 H2 直接到 H4，按实际层级寻找父标题。
            while (ancestors.length && heads[ancestors.at(-1)].tagName >= h.tagName) ancestors.pop();
            tocParents.push(ancestors.at(-1) ?? -1);
            ancestors.push(i);

            var li = document.createElement('li');
            li.className = 'toc-l' + h.tagName.charAt(1);

            var a = document.createElement('a');
            a.href = '#/' + curPath + '?id=' + encodeURIComponent(h.id);
            a.textContent = h.textContent.trim();
            a.setAttribute('data-target', h.id);
            if (heads[i + 1]?.tagName > h.tagName) a.setAttribute('aria-expanded', 'false');
            li.appendChild(a);
            ul.appendChild(li);
        });

        var head = document.createElement('div');
        head.className = 'toc-head';
        head.textContent = '本页目录';
        const next = document.createElement('button');
        next.type = 'button';
        next.className = 'toc-next';
        next.textContent = '下一节 ↓';
        head.append(next);
        const top = document.createElement('button');
        top.type = 'button';
        top.textContent = '回顶部 ↑';
        top.onclick = backToTop;
        head.append(top);

        toc.innerHTML = '';
        toc.appendChild(head);
        toc.appendChild(ul);
        toc.hidden = false;
        toc.scrollTop = 0;

        tocLinks = $$('.toc-list a', toc);
        tocHeadings = heads;
        syncTOCActive();
    }

    function syncTOCActive() {
        if (!tocLinks.length || !tocHeadings.length) return;

        var offset = 110;   // 顶栏 64px + 一点余量
        var active = -1;
        for (var i = 0; i < tocHeadings.length; i++) {
            if (tocHeadings[i].getBoundingClientRect().top <= offset) active = i;
            else break;
        }

        // 图片加载可能让正文暂时偏离锚点。校正期间仍按选中的标题计算下一节。
        // 定位结束后，只对并排同高或页末无法滚到顶栏下方的标题保留锚点优先级。
        const id = settlingHeading?.id || new URLSearchParams(location.hash.split('?')[1]).get('id');
        if (id && tocHeadings[active]?.id !== id) {
            const target = tocHeadings.findIndex(h => h.id === id);
            if (target >= 0) {
                const top = tocHeadings[target].getBoundingClientRect().top;
                const atEnd = scrollY + innerHeight >= document.documentElement.scrollHeight - 1;
                if (settlingHeading === tocHeadings[target] || Math.abs(top - ANCHOR_OFFSET) <= 2 ||
                    (atEnd && top > offset)) active = target;
            }
        }

        const branch = [];
        for (let i = active; i >= 0; i = tocParents[i]) branch.unshift(i);
        if (!branch.includes(collapsed)) collapsed = -1;
        const expanded = collapsed < 0 ? branch : branch.slice(0, branch.indexOf(collapsed));
        const visible = collapsed < 0 ? active : collapsed;
        tocLinks.forEach((link, i) => {
            const hidden = tocParents[i] >= 0 && !expanded.includes(tocParents[i]);
            if (link.parentElement.hidden !== hidden) link.parentElement.hidden = hidden;
            if (link.hasAttribute('aria-expanded')) {
                link.setAttribute('aria-expanded', String(expanded.includes(i)));
            }
            // 继续阅读仍记录实际小标题，目录高亮则落在可见的父标题上。
            link.classList.toggle('active', i === active);
            link.classList.toggle('is-current', i === visible);
        });

        const next = $('.toc-next', tocEl);
        const target = tocLinks[tocParents.indexOf(-1, active + 1)];
        next.hidden = !target;
        next.title = target ? '前往' + target.textContent : '';
        next.onclick = target ? () => jumpToHeading(target) : null;
        keepTOCVisible(tocLinks[visible]);
    }

    function keepTOCVisible(link) {
        if (!link || !tocEl) return;
        var box = tocEl.getBoundingClientRect();
        var r = link.getBoundingClientRect();
        var headH = $('.toc-head', tocEl).offsetHeight;
        if (r.top < box.top + headH) {
            tocEl.scrollTop -= (box.top + headH - r.top) + 6;
        } else if (r.bottom > box.bottom - 8) {
            tocEl.scrollTop += (r.bottom - box.bottom) + 8;
        }
    }

    function bindTOCScrollSpy() {
        if (window.__tocSpyBound) return;
        window.__tocSpyBound = true;

        // 同页只改 ?id 时 Docsify 不会再次调用 doneEach。
        // 立即取消上一个锚点的滚动校正，避免快速跳转后被拉回原位。
        window.addEventListener('hashchange', function (event) {
            const next = new URL(event.newURL).hash;
            if (next !== location.hash || normalizePath(new URL(event.oldURL).hash) !== normalizePath(next)) return;
            const id = new URLSearchParams(next.split('?')[1]).get('id');
            if (id) anchorSettle(id);
            else cancelAnchor();
        });

        // 用 setTimeout 节流而不是 requestAnimationFrame：
        // 后台标签页 / 部分无头环境里 rAF 会被暂停，标志位卡住之后
        // 目录就再也不跟着滚动了。setTimeout 最差也只是慢一拍。
        var spyTimer = null;
        window.addEventListener('scroll', function () {
            if (spyTimer) return;
            spyTimer = setTimeout(function () {
                spyTimer = null;
                syncTOCActive();
            }, 60);
        }, { passive: true });

        // 窗口尺寸变化时标题位置会变，重新算一次
        window.addEventListener('resize', function () {
            if (spyTimer) return;
            spyTimer = setTimeout(function () {
                spyTimer = null;
                syncTOCActive();
            }, 120);
        }, { passive: true });
    }

    /* ==========================================================
     * 5b. 锚点定位
     *
     * 点右侧目录会跳到 #/xx?id=标题。docsify 自己也会滚，但它在
     * 重新渲染之前就滚完了，结果页面又回到顶部——所以这里补一次，
     * 顺便减去固定顶栏的高度，免得标题被压在红条底下。
     *
     * 只补一次是不够的：章节里的插图是懒加载的，图片撑开布局后
     * 目标标题会往下跑（02 章能差 1200px）。anchorSettle() 会在
     * 之后 1.6 秒内持续校正位置，用户一旦自己滚动就立刻放手。
     * ========================================================== */
    var ANCHOR_OFFSET = 84;
    var cancelAnchor = function () {};

    function scrollToAnchor(id) {
        if (!id) return;

        var key = id;
        try { key = decodeURIComponent(id); } catch (e) { /* 保持原样 */ }

        var el = document.getElementById(id) || document.getElementById(key);

        // id 对不上时（不同版本的 slug 规则可能有出入），按标题文字兜底，
        // 这样搜索和目录跳转不会因为一个 id 生成差异就失效。
        if (!el) {
            var heads = $$('.markdown-section h1, .markdown-section h2, .markdown-section h3, .markdown-section h4');
            for (var i = 0; i < heads.length; i++) {
                if (heads[i].textContent.trim() === key) { el = heads[i]; break; }
            }
        }
        if (!el) return;

        var top = el.getBoundingClientRect().top + window.pageYOffset - ANCHOR_OFFSET;
        window.scrollTo(0, Math.max(0, top));
    }

    // 保留更名之前的章节链接和本地收藏。只在对应页面解析旧标题。
    function currentHeading(path, id) {
        if (path === 'icons' && id === '战斗场地') return '对战场地';
        if (path === 'itemprice' || path === '07-items') {
            if (id === '汉方药') return '中药';
            if (id === '治疗用品' || id === '治疗道具') return '治愈道具';
        }
        return id;
    }

    function anchorSettle(id) {
        if (!id) return;
        cancelAnchor();
        collapsed = -1;

        // 地址栏里的 id 可能是百分号编码过的，先解开，
        // 否则 getElementById 找不到元素，校正会在第一帧就放弃
        var key = id;
        try { key = decodeURIComponent(id); } catch (e) { /* 保持原样 */ }

        const current = currentHeading(getCurrentPath(), key);
        if (current !== key) id = key = current;
        // 同章搜索、收藏或历史记录可能指向当前筛选隐藏的招式。
        const target = document.getElementById(key);
        if (target?.matches('#tcTabs [aria-selected="false"]')) target.click();
        if (target?.hidden && target.nextElementSibling?.matches('.book-catalog')) {
            const card = target.nextElementSibling;
            $('.move-query')?.reset();
            $$('.move-filter button').find(b => b.value && card.classList.contains(b.value))?.click();
        }
        var controls = new AbortController();
        var timer;
        settlingHeading = target;
        cancelAnchor = function () {
            settlingHeading = null;
            controls.abort();
            clearInterval(timer);
        };
        // Docsify 跨章滚动尚未结束时打开收藏，先对齐目标再读取当前小节。
        // 用户自行滚动后则立即停止校正，按实际阅读位置收藏。
        function interrupt(event) {
            if (event.target.closest?.('#libraryButton') &&
                (event.type === 'pointerdown' || ['Enter', ' '].includes(event.key))) return;
            cancelAnchor();
        }
        ['wheel', 'touchmove', 'pointerdown', 'keydown'].forEach(function (type) {
            window.addEventListener(type, interrupt, { passive: true, signal: controls.signal });
        });
        $('#libraryButton')?.addEventListener('click', align, { capture: true, signal: controls.signal });

        function align() {
            var el = document.getElementById(id) || document.getElementById(key);
            if (!el) return false;
            if (Math.abs(el.getBoundingClientRect().top - ANCHOR_OFFSET) > 2) {
                scrollToAnchor(id);
            }
            return true;
        }

        align();
        var tries = 0;
        timer = setInterval(function () {
            if (++tries > 16 || !align()) cancelAnchor();
        }, 100);
    }

    /* ==========================================================
     * 10. 外壳元素（面包屑 / 页脚，每次翻页重建）
     * ========================================================== */
    function ensureChrome() {
        var section = $('.content .markdown-section');
        if (!section) return;

        if (!$('#breadcrumb')) {
            var bc = document.createElement('nav');
            bc.className = 'custom-breadcrumb';
            bc.id = 'breadcrumb';
            bc.setAttribute('aria-label', '面包屑导航');
            bc.innerHTML = '<span class="bc-icon" aria-hidden="true">📖</span><span>加载中…</span>';
            section.before(bc);
        }

        if (!$('#customNavFooter')) {
            var wrapper = document.createElement('div');
            wrapper.id = 'customNavFooter';
            wrapper.innerHTML =
                '<div class="custom-nav">' +
                    '<button id="navPrev" type="button" disabled aria-label="上一节">' + ARROW_LEFT + ' 上一节</button>' +
                    '<button id="navNext" type="button" disabled aria-label="下一节">下一节 ' + ARROW_RIGHT + '</button>' +
                '</div>' +
                '<div class="custom-footer"><p>宝可梦TRPG 规则书 · 翻译项目 · 仅供学习交流</p></div>';

            var anchor = section.nextSibling;
            if (anchor && anchor.parentNode) {
                anchor.parentNode.insertBefore(wrapper, anchor);
            } else if (section.parentNode) {
                section.parentNode.appendChild(wrapper);
            }
        }
    }

    return { bindSidebar, closeSidebar, getSidebarLinks, ensureChrome, updateBreadcrumbAndNav,
        buildTOC, ensureTOC, bindTOCScrollSpy, jumpToHeading, backToTop, ANCHOR_OFFSET, currentHeading, anchorSettle, cancelAnchor: () => cancelAnchor() };
})();

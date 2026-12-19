/* 全文搜索、索引、结果高亮和键盘导航。 */
window.Book.search = (function () {
    'use strict';
    const { $, $$, isMobile } = window.Book;

    const { closeSidebar, getSidebarLinks, anchorSettle } = window.Book.navigation;
    /* ==========================================================
     * 7. 全屏搜索
     *
     * 不用 docsify 自带的搜索插件：它只服务于侧栏那个小输入框，
     * 索引结构也是内部实现，改版就废。这里自己抓一遍 md，
     * 按标题切成小节建索引。已安装离线包时直接使用包内正文，避免跨版本命中旧索引。
     * 中文不做分词——直接子串匹配，多个词之间是「与」的关系。
     * ========================================================== */
    var SEARCH_CACHE_KEY = 'poke-trpg-search-v6:' + location.pathname.replace(/index\.html$/, '');
    var indexRequest;
    var SEARCH_TTL = 60 * 60 * 1000;
    const INDEX_VERSION = 13;

    var searchIndex = null;
    var searchLoading = false;
    var searchActive = -1;

    function stripMd(s) {
        return String(s || '')
            .replace(/<template id="dex-cells">.*?<\/template>/g, ' ')
            .replace(/<a class="gm-ref"[^>]*>[^<]*<\/a>/g, ' ')
            .replace(/<nav class="ability-names"[^>]*>.*?<\/nav>/g, ' ')
            .replace(/```[\s\S]*?```/g, ' ')
            .split('\n')
            // 表格分隔行（|:---|---:|）整行丢掉，否则摘要里会冒出一串 ":---"
            .filter(function (line) { return !/^[\s|:-]*-[\s|:-]*$/.test(line); })
            .join('\n')
            .replace(/^#{1,6}\s*/gm, '')                  // 残留的 #### 标题记号
            .replace(/^[\s>*+-]{1,3}(?=[^\s])/gm, '')     // 列表符号 / 引用符
            .replace(/\[![^\]]*\]/g, ' ')                 // callout 标记 [!tip] / [!gm]
            .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')        // 图片
            .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')      // 链接只留文字
            .replace(/<[^>]+>/g, ' ')                     // 行内 HTML
            .replace(/\{\{[^}]*\}\}/g, ' ')               // 属性圆点语法
            .replace(/\|/g, ' ')
            .replace(/^\s*>\s?/gm, '')                    // 引用符号
            .replace(/[*_`~]/g, '')
            .replace(/\s+/g, ' ')
            .trim();
    }

    function parseMarkdown(path, chapterTitle, text) {
        // 同步处理一整章。与本站 Docsify 共用标题规则，每章重置重名计数。
        var slugify = window.Docsify.slugify;
        slugify.clear();
        var out = [];
        var chapter = chapterTitle || '';
        var cur = null;
        var buf = [];
        var inFence = false;

        function flush() {
            if (!cur) { buf = []; return; }
            out.push({
                path: path,
                chapter: chapter,
                heading: cur.heading,
                id: cur.id,
                // 用换行拼接：stripMd 里要按行剔除表格分隔行、引用符号
                text: stripMd(buf.join('\n'))
            });
            buf = [];
        }

        try {
            text.split('\n').forEach(function (line) {
                var t = line.trim();
                if (/^```/.test(t)) { inFence = !inFence; return; }
                if (inFence) return;

                var m = /^(#{1,4})\s+(.+)$/.exec(t);
                if (m) {
                    flush();
                    // 展示只用纯文本。锚点按 Docsify 渲染的行内 HTML 计算，保留标点和实体。
                    var title = stripMd(m[2]);
                    var id = slugify(window.marked.parseInline(m[2]));
                    if (m[1].length === 1) chapter = title;
                    cur = { heading: title, id: id };
                    return;
                }
                if (cur) buf.push(line);
            });
            flush();
        } finally {
            slugify.clear();
        }
        return out;
    }

    function loadCachedIndex(links) {
        if (navigator.serviceWorker?.controller) return null;
        try {
            var obj = JSON.parse(localStorage.getItem(SEARCH_CACHE_KEY) || 'null');
            if (!obj || obj.version !== INDEX_VERSION || !obj.t || Date.now() - obj.t > SEARCH_TTL) return null;
            // 新增或改名的章节应立即可搜，即使旧索引尚未过期。
            var paths = new Set(obj.items.map(item => item.path));
            if (paths.size !== links.size || [...links.keys()].some(path => !paths.has(path))) return null;
            return obj.items;
        } catch (e) { return null; }
    }

    function saveIndex(items) {
        if (navigator.serviceWorker?.controller) return;
        try {
            localStorage.setItem(SEARCH_CACHE_KEY, JSON.stringify({ version: INDEX_VERSION, t: Date.now(), items: items }));
        } catch (e) { /* 配额满了就每次重抓，不影响使用 */ }
    }

    // 在内存中建小写副本，避免每次输入都转换全文，也不占用角色卡的存储配额。
    function prepareIndex(items) {
        searchIndex = items.map(function (item) {
            // 全角专名「ＡＲ系统」也能用半角 AR 搜索，链接仍用原始标题。
            item.hay = (item.heading + ' ' + item.text).toLowerCase();
            if (/[Ａ-Ｚａ-ｚ]/.test(item.heading)) item.hay += ' ' + item.heading.normalize('NFKC').toLowerCase();
            return item;
        });
    }

    function buildSearchIndex(done) {
        if (searchLoading) { indexRequest.then(done); return; }
        if (searchIndex) { done(); return; }
        var links = new Map();
        getSidebarLinks().forEach(function (l) {
            if (/^[a-z0-9-]+$/i.test(l.href)) links.set(l.href, l);
        });
        var cached = loadCachedIndex(links);
        if (cached && cached.length) { prepareIndex(cached); indexRequest = Promise.resolve(); done(); return; }
        searchLoading = true;
        indexRequest = Promise.all(Array.from(links.values(), async function (link) {
            try {
                var response = await fetch(link.href + '.md', { cache: 'no-cache' });
                if (!response.ok) return [];
                return parseMarkdown(link.href, link.text, await response.text());
            } catch (err) { return []; }
        })).then(function (groups) {
            var items = groups.flat();
            var complete = items.length && groups.every(function (group) { return group.length; });
            if (complete) saveIndex(items);
            if (items.length) prepareIndex(items);
            searchLoading = false;
            // 网络失败的半份索引可供本次查询用，重开时重新尝试。
            if (!complete) indexRequest = null;
        });
        indexRequest.then(done);
    }

    function countOcc(hay, needle) {
        var n = 0, i = 0;
        while ((i = hay.indexOf(needle, i)) !== -1) { n++; i += needle.length; }
        return n;
    }

    function escapeHtml(s) {
        return String(s).replace(/[&<>"]/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
        });
    }

    function highlight(text, terms) {
        var words = Array.from(new Set(terms)).sort(function (a, b) { return b.length - a.length; });
        var pattern = words.map(function (t) { return t.replace(/[.*+?^$()|[\]{}\\]/g, '\\$&'); });
        var html = '', last = 0;
        // 只匹配原文，分别转义各片段，避免匹配到标签和转义实体内部。
        text.replace(new RegExp(pattern.join('|'), 'gi'), function (word, pos) {
            html += escapeHtml(text.slice(last, pos)) + '<mark>' + escapeHtml(word) + '</mark>';
            last = pos + word.length;
            return word;
        });
        return html + escapeHtml(text.slice(last));
    }

    function makeSnippet(text, terms) {
        var lower = text.toLowerCase();
        var pos = -1;
        terms.forEach(function (t) {
            var p = lower.indexOf(t);
            if (p !== -1 && (pos === -1 || p < pos)) pos = p;
        });
        if (pos === -1) pos = 0;

        var start = Math.max(0, pos - 30);
        // 中文没有词边界，硬切容易把「社交属性」切成「…交属性」。
        // 优先从这句的开头显示；退一步，找最近的分句标点。
        if (start > 0) {
            var cut = -1;
            var hard = '。！？';
            var soft = '；，、';
            for (var i = pos - 1; i >= Math.max(0, pos - 60); i--) {
                if (hard.indexOf(text.charAt(i)) !== -1) { cut = i; break; }
            }
            if (cut === -1) {
                for (var j = pos - 1; j >= Math.max(0, pos - 24); j--) {
                    if (soft.indexOf(text.charAt(j)) !== -1) { cut = j; break; }
                }
            }
            if (cut !== -1) start = cut + 1;
        }
        start = Math.max(0, Math.min(start, pos));

        var end = Math.min(text.length, start + 108);
        return (start > 0 ? '…' : '') + text.slice(start, end) + (end < text.length ? '…' : '');
    }

    function doSearch(terms) {
        var hits = [];
        (searchIndex || []).forEach(function (sec) {
            var hay = sec.hay;
            var score = 0;
            for (var i = 0; i < terms.length; i++) {
                var n = countOcc(hay, terms[i]);
                if (!n) return;                 // 有一个词没命中就跳过
                score += n;
            }
            var titleHay = sec.heading.toLowerCase();
            terms.forEach(function (t) {
                if (titleHay.indexOf(t) !== -1) score += 12;   // 标题命中加权
            });
            hits.push({ sec: sec, score: score });
        });
        hits.sort(function (a, b) { return b.score - a.score; });
        return hits.slice(0, 24);
    }

    function setSearchActive(i) {
        var body = $('#searchBody');
        if (!body) return;
        var items = $$('.search-item', body);
        if (!items.length) return;
        searchActive = (i + items.length) % items.length;
        items.forEach(function (el, idx) {
            el.classList.toggle('is-active', idx === searchActive);
        });
        var el = items[searchActive];
        if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
    }

    // 空状态给几个可点的示例词，比干巴巴一句提示更容易上手
    var SEARCH_EXAMPLES = ['招式', '属性', '骰池', '特性', '异常状态', '训练点'];

    const historyStore = window.Book.storage('queries');
    function recentQueries() {
        const saved = historyStore.read();
        return Array.isArray(saved) ? saved.filter(q => typeof q === 'string' && q.length <= 80).slice(0, 8) : [];
    }

    function rememberQuery(raw) {
        const query = raw.trim().replace(/\s+/g, ' ');
        if (!query || query.length > 80) return;
        const others = recentQueries().filter(q => q.toLowerCase() !== query.toLowerCase());
        historyStore.write([query, ...others].slice(0, 8));
    }

    function emptyStateHTML() {
        const recent = recentQueries();
        if (recent.length) {
            return '<div class="query-history"><div>最近搜索<button type="button" id="forgetQueries">清空记录</button></div>' +
                '<div class="search-suggests">' + recent.map(q =>
                    '<button type="button" data-q="' + escapeHtml(q) + '">' + escapeHtml(q) + '</button>'
                ).join('') + '</div></div>';
        }
        return '<p class="search-hint">输入关键词，或直接点下面的例子</p>' +
            '<div class="search-suggests">' +
            SEARCH_EXAMPLES.map(function (w) {
                return '<button type="button" data-q="' + w + '">' + w + '</button>';
            }).join('') +
            '</div>';
    }

    function renderSearch(raw) {
        var body = $('#searchBody');
        if (!body) return;

        var terms = String(raw || '').toLowerCase().split(/\s+/).filter(Boolean);
        searchActive = -1;

        if (!terms.length) {
            body.innerHTML = emptyStateHTML();
            return;
        }
        if (searchLoading) {
            body.innerHTML = '<p class="search-hint">正在建立索引…</p>';
            return;
        }
        if (!searchIndex) {
            body.innerHTML = '<p class="search-hint">索引还没准备好，稍等一下。</p>';
            return;
        }

        var hits = doSearch(terms);
        if (!hits.length) {
            body.innerHTML = '<p class="search-hint">没有找到「' + escapeHtml(terms.join(' ')) +
                '」<br>换个说法试试，或者只搜两个字。</p>';
            return;
        }

        body.innerHTML = '<div class="search-meta">找到 <b>' + hits.length + '</b> 处匹配' +
            (hits.length === 24 ? ' · 结果较多，只列前 24 条' : '') + '</div>' +
            hits.map(function (h) {
                var sec = h.sec;
                return '<a class="search-item" href="#/' + sec.path + '?id=' + encodeURIComponent(sec.id) + '">' +
                    '<div class="si-top">' + escapeHtml(sec.chapter) + '</div>' +
                    '<div class="si-title">' + highlight(sec.heading, terms) + '</div>' +
                    '<div class="si-snippet">' + highlight(makeSnippet(sec.text, terms), terms) + '</div>' +
                    '</a>';
            }).join('');

        setSearchActive(0);
    }

    var searchOpener;
    function openSearch() {
        var overlay = $('#searchOverlay');
        if (!overlay) return;

        if (!overlay.hidden || $('dialog[open]')) return;
        if (isMobile()) closeSidebar();
        searchOpener = document.activeElement;
        overlay.hidden = false;
        document.body.classList.add('search-open');
        var fab = $('#dexFab');
        if (fab) fab.setAttribute('aria-expanded', 'true');

        var input = $('#searchInput');
        if (input) {
            input.value = '';
            input.focus();
        }

        var body = $('#searchBody');
        if (searchIndex) {
            renderSearch('');
        } else if (body) {
            // 首次唤起要抓一遍 md，给个明确的等待态，别让人对着空白框发呆
            body.innerHTML = '<p class="search-hint is-loading">正在准备搜索索引…</p>';
        }

        buildSearchIndex(function () {
            var cur = $('#searchInput');
            if (cur && cur.value.trim()) renderSearch(cur.value);
            else renderSearch('');
        });
    }

    function closeSearch() {
        var overlay = $('#searchOverlay');
        if (!overlay || overlay.hidden) return;
        overlay.hidden = true;
        if (!indexRequest && !searchLoading) searchIndex = null;
        document.body.classList.remove('search-open');
        var fab = $('#dexFab');
        if (fab) {
            fab.setAttribute('aria-expanded', 'false');
            var origin = searchOpener && searchOpener.isConnected && searchOpener !== document.body ? searchOpener : fab;
            origin.focus({ preventScroll: true });
        }
    }

    function bindSearch() {
        var fab = $('#dexFab');
        var overlay = $('#searchOverlay');
        var input = $('#searchInput');
        var body = $('#searchBody');
        var closeBtn = $('#searchClose');
        if (!fab || !overlay || !input) return;

        fab.addEventListener('click', openSearch);
        if (closeBtn) closeBtn.addEventListener('click', closeSearch);

        overlay.addEventListener('click', function (e) {
            if (e.target === overlay) closeSearch();      // 点遮罩关闭
        });

        var timer = null;
        input.addEventListener('input', function () {
            clearTimeout(timer);
            timer = setTimeout(function () { timer = null; renderSearch(input.value); }, 90);
        });

        input.addEventListener('keydown', function (e) {
            if (e.isComposing) return;
            // 快速输入后立刻按回车，也应跳到新词的结果。
            if (timer && ['ArrowDown', 'ArrowUp', 'Enter'].includes(e.key)) {
                clearTimeout(timer);
                timer = null;
                renderSearch(input.value);
            }
            if (e.key === 'ArrowDown') { e.preventDefault(); setSearchActive(searchActive + 1); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setSearchActive(searchActive - 1); }
            else if (e.key === 'Enter') {
                var items = body ? $$('.search-item', body) : [];
                var target = items[searchActive >= 0 ? searchActive : 0];
                if (target) { e.preventDefault(); target.click(); }
            }
        });

        if (body) {
            body.addEventListener('click', function (e) {
                if (e.target.closest('#forgetQueries')) {
                    const cleared = historyStore.write(null);
                    input.focus();
                    renderSearch('');
                    if (!cleared) body.insertAdjacentHTML('afterbegin', '<p role="status">已清空本页记录，浏览器未允许修改本地存储。</p>');
                    return;
                }
                // 历史和示例词都可再次搜索
                var sug = e.target.closest('.search-suggests button');
                if (sug) {
                    if (input) {
                        input.value = sug.getAttribute('data-q');
                        input.focus();
                    }
                    renderSearch(input ? input.value : '');
                    return;
                }
                var link = e.target.closest('.search-item');
                if (link && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) {
                    rememberQuery(input.value);
                    var reset = $('#clearItems');
                    if (reset) reset.click();
                    closeSearch();
                    // 同章换锚点不会触发 doneEach。重复点击同一个结果也要重新定位。
                    if (link.hash.split('?')[0] === location.hash.split('?')[0]) {
                        e.preventDefault();
                        if (location.hash !== link.hash) history.pushState(null, '', link.hash);
                        anchorSettle(link.hash.split('?id=')[1]);
                    }
                }
            });
        }

        document.addEventListener('keydown', function (e) {
            if (e.isComposing || e.defaultPrevented || $('dialog[open]')) return;
            var shortcut = (e.ctrlKey || e.metaKey) ? e.key.toLowerCase() === 'k' : e.key === '/';
            if (shortcut && !e.altKey && overlay.hidden && !e.target.closest('input, textarea, select, [contenteditable]')) {
                e.preventDefault();
                openSearch();
            }
            if (e.key === 'Escape') {
                if (!overlay.hidden) closeSearch();
                else if ($('.sidebar') && $('.sidebar').classList.contains('open')) closeSidebar();
            }
        });

        // 浮层是模态的，Tab 不该跑到后面的正文里去
        overlay.addEventListener('keydown', function (e) {
            if (e.key !== 'Tab') return;
            var items = $$('input, button, a[href]', overlay).filter(function (el) {
                return el.offsetWidth || el.offsetHeight || el.getClientRects().length;
            });
            if (!items.length) return;
            var first = items[0];
            var last = items[items.length - 1];
            if (e.shiftKey && document.activeElement === first) {
                e.preventDefault();
                last.focus();
            } else if (!e.shiftKey && document.activeElement === last) {
                e.preventDefault();
                first.focus();
            }
        });
    }

    return { bindSearch };
})();

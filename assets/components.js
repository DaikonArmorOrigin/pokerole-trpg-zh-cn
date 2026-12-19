/* 规则书排版、原书卡片与插图。 */
window.Book.components = (function () {
    'use strict';
    const { $, $$ } = window.Book;

    /* ==========================================================
     * 1. {{n}} / {{当前/上限}} / {{当前/可加/上限}} → 圆点
     * ========================================================== */
    var DOTS_RE = /\{\{(\d+)(?:\/(\d+)(?:\/(\d+))?)?\}\}/g;

    function repeat(html, n) {
        return n > 0 ? new Array(n + 1).join(html) : '';
    }

    function renderDots(cur, second, third) {
        var html;
        if (second == null) {
            html = repeat('<span class="attr-filled">●</span>', cur);
        } else if (third == null) {
            html = repeat('<span class="attr-filled">●</span>', cur) +
                   repeat('<span class="attr-empty">○</span>', second - cur);
        } else {
            html = repeat('<span class="attr-filled">●</span>', cur) +
                   repeat('<span class="attr-available">●</span>', second - cur) +
                   repeat('<span class="attr-empty">○</span>', third - second);
        }
        return '<span class="attribute-dots">' + html + '</span>';
    }

    function convertDots() {
        var root = $('.markdown-section');
        if (!root) return;

        var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
            acceptNode: function (node) {
                var v = node.nodeValue;
                if (!v || v.indexOf('{{') === -1) return NodeFilter.FILTER_REJECT;
                var p = node.parentElement;
                if (p && p.closest('.attribute-dots, pre, code, .type-tooltip')) {
                    return NodeFilter.FILTER_REJECT;
                }
                return NodeFilter.FILTER_ACCEPT;
            }
        });

        var targets = [];
        while (walker.nextNode()) targets.push(walker.currentNode);

        targets.forEach(function (node) {
            var replaced = node.nodeValue.replace(DOTS_RE, function (m, a, b, c) {
                return renderDots(+a, b ? +b : null, c ? +c : null);
            });
            if (replaced === node.nodeValue) return;
            var holder = document.createElement('span');
            holder.innerHTML = replaced;
            node.parentNode.replaceChild(holder, node);
        });
    }

    /* ==========================================================
     * 2. 卡片语法（callout）
     *     作者只写：
     *         > [!tip] 标题
     *         >
     *         > 正文
     *     渲染成原来的 <div class="tip-card">，不必再手写 HTML。
     *     这套写法同时是 Obsidian 原生的 callout 语法，编辑器里也能直接看到卡片。
     * ========================================================== */
    var CALLOUT_ALIAS = {
        tip: 'tip', '提示': 'tip', '贴士': 'tip',
        rule: 'rule', '规则': 'rule',
        // 「注意 / 警告」沿用规则卡：暖米黄底 + 深褐标签，语义上就是「这条别搞错」
        warning: 'rule', '警告': 'rule', '注意': 'rule',
        gm: 'gm', '叙事': 'gm', '叙事者': 'gm',
        trainer: 'trainer', '训练家': 'trainer',
        note: 'note', '译注': 'note',
        details: 'details', '折叠': 'details', '展开': 'details'
    };

    var CALLOUT_BOX = {
        tip:     { cls: 'tip-card',         title: 'tip-title',  fallback: '' },
        rule:    { cls: 'rule-card',        title: 'rule-title', fallback: '' },
        gm:      { cls: 'storyteller-note', title: 'note-label', fallback: '🎭 叙事者笔记' },
        trainer: { cls: 'trainer-tip',      title: 'tip-label',  fallback: '💡 训练家贴士' }
    };

    function convertCallouts() {
        var root = $('.markdown-section');
        if (!root) return;

        $$('blockquote', root).forEach(function (bq) {
            var first = bq.firstElementChild;
            if (!first || first.tagName !== 'P') return;

            var m = first.innerHTML.match(/^\s*\[!([^\]\s]+)\]\s*([^\n<]*)([\s\S]*)$/);
            if (!m) return;

            var type = CALLOUT_ALIAS[m[1].trim().toLowerCase()];
            if (!type) return;

            var title = m[2].trim();
            var rest = m[3].replace(/^(\s*<br\s*\/?>)+/i, '');

            first.innerHTML = rest;
            if (!rest.trim()) first.parentNode.removeChild(first);

            var parent = bq.parentNode;
            var target;

            if (type === 'note') {
                // 译注：折叠面板，保持原来的 details 结构
                var details = document.createElement('details');
                details.className = 'translator-note';

                var summary = document.createElement('summary');
                var badge = document.createElement('span');
                badge.className = 'badge';
                badge.textContent = '📝 译注';
                var hint = document.createElement('span');
                hint.className = 'hint';
                hint.textContent = title || '译注';
                // 「译注」两个字已经写在徽章里了，后面再跟一个「译注」是重复的
                if (hint.textContent.trim() === '译注') hint.textContent = '';
                summary.appendChild(badge);
                if (hint.textContent) summary.appendChild(hint);
                details.appendChild(summary);

                target = document.createElement('div');
                target.className = 'note-body';
                details.appendChild(target);
                parent.insertBefore(details, bq);
            } else if (type === 'details') {
                // 折叠块：原生 details，不依赖任何脚本
                var fold = document.createElement('details');
                fold.className = 'collapsible-insert';

                var head = document.createElement('summary');
                head.className = 'insert-header';

                var headTitle = document.createElement('span');
                headTitle.className = 'insert-title';
                headTitle.textContent = title || '展开查看';
                head.appendChild(headTitle);

                var arrow = document.createElement('span');
                arrow.className = 'arrow';
                arrow.innerHTML = '<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>';
                head.appendChild(arrow);

                fold.appendChild(head);

                target = document.createElement('div');
                target.className = 'insert-body';
                fold.appendChild(target);
                parent.insertBefore(fold, bq);
            } else {
                var cfg = CALLOUT_BOX[type];
                var box = document.createElement('div');
                box.className = cfg.cls;

                var labelText = title || cfg.fallback;
                if (labelText) {
                    var label = document.createElement('div');
                    label.className = cfg.title;
                    // 「💡 训练家贴士」拆成两段：emoji 单独一个 span，
                    // 圆标里才能让图标占一行、中文占下面两行（原书就这么排）。
                    var mm = labelText.match(/^([^\s\u4e00-\u9fa5]+)\s+(.+)$/);
                    if (mm) {
                        var ico = document.createElement('span');
                        ico.className = 'ico';
                        ico.textContent = mm[1];
                        label.appendChild(ico);
                        var txt = document.createElement('span');
                        txt.className = 'txt';
                        txt.textContent = mm[2];
                        label.appendChild(txt);
                    } else {
                        label.textContent = labelText;
                    }
                    box.appendChild(label);
                }

                parent.insertBefore(box, bq);
                target = box;
            }

            while (bq.firstChild) target.appendChild(bq.firstChild);
            parent.removeChild(bq);
        });
    }

    /* ==========================================================
     * 9.5 章节配色 + 页脚插画
     * ----------------------------------------------------------
     * 原书每一章都有一条自己的主色（引言灰、世界红、系统青、角色橙……），
     * 章头色带、小节方块、点状分隔线、表格表头全用这一个色。
     * 网页上通过给 <body> 挂 data-chapter="02" 来切换，
     * theme.css 里 body[data-chapter] 一组规则负责把 --ch-* 映射到 --ch。
     *
     * 章号直接从路由前两位取（02-system-explained → 02），
     * 新增章节不用改这里；速查页（dice / typechart / itemprice / icons）
     * 没有章号，清掉属性即可回落到默认的灰色。
     * ========================================================== */
    var CHAPTER_SCENES = {
        '00': { name: 'scene-lab', alt: '小镇街道尽头的大木研究所，皮卡丘站在红屋顶上' },
        '01': { name: 'scene-journey', alt: '街边的宝可梦和商店，路牌指向城市和下一座道馆' }
    };

    function applyChapterTheme(path) {
        var m = /^(\d{2})-/.exec(path || '');
        var no = m ? m[1] : '';

        if (no) document.body.setAttribute('data-chapter', no);
        else document.body.removeAttribute('data-chapter');

        var section = $('.content .markdown-section');
        if (!section) return;

        // 每次翻页都重建正文，先清掉上一页留下的插画
        var old = section.querySelector('.chapter-scene');
        if (old) old.parentNode.removeChild(old);

        var scene = CHAPTER_SCENES[no];
        if (!scene) return;

        var box = document.createElement('div');
        box.className = 'chapter-scene';

        var img = document.createElement('img');
        img.src = 'assets/img/' + scene.name + '.webp';
        img.alt = scene.alt;
        setSize(img, scene.name);
        img.loading = 'lazy';
        img.decoding = 'async';

        box.appendChild(img);
        section.appendChild(box);
    }

    /* ==========================================================
     * 11.5 原书还原层（2026-10-29）
     * ----------------------------------------------------------
     * 下面这几个函数都不改正文，只给渲染出来的 DOM「挂类名 / 搬结构」，
     * 让 theme.css 能把它们画成原书里的样子：
     *
     *   markSkillTables()    |点数|效果| 的表 → 胶囊点数条
     *   wrapRankSections()   ### 新手级：2 → 一张等级卡
     *   tintRegions()        地区小节标题 → 染上世界地图上的地区色
     *   fitPortraitFigures() 竖版插图 → 收窄，别撑成巨幅海报
     *
     * 之所以放在 JS 而不是改 md：正文保持「能直接读」的干净写法，
     * 样式要调只改 CSS，不用回头动几十处标记。
     * ========================================================== */

    /* 社交能力五条的配色（原书 p.24 各一色） */
    var PIP_TONES = {
        '强壮': 'tough',
        '帅气': 'cool',
        '美丽': 'beauty',
        '可爱': 'cute',
        '聪明': 'clever'
    };

    function markSkillTables() {
        var root = $('.markdown-section');
        if (!root) return;

        $$('table', root).forEach(function (tb) {
            var th = tb.querySelector('thead th');
            if (!th) return;
            if (th.textContent.trim() !== '点数') return;
            if (tb.classList.contains('is-pip')) return;
            // 必须真的有点数圆点才转。速查台那张「点数 / 档位 / 参考」表
            // 首列也叫「点数」，但里面是数字不是 {{n}}，转了就变成一排空胶囊。
            if (!tb.querySelector('.attribute-dots')) return;

            tb.classList.add('is-pip');

            // 往上找最近的三级标题，认它是哪条社交能力
            var el = tb;
            while (el && el !== root) {
                if (/^H[34]$/.test(el.tagName)) {
                    var tone = PIP_TONES[el.textContent.trim()];
                    if (tone) tb.setAttribute('data-tone', tone);
                    break;
                }
                el = el.previousElementSibling || el.parentElement;
            }
        });
    }

    /* 八个等级的色带色 + 字色。色值取自《3.0系统详解》p.30–31 的卡片抬头。
       浅色带（入门/资深/专家/冠军）白字读不清，原书也换成深字，
       这里按 WCAG 对比度挑，不是随手写的。 */
    var RANKS = [
        { re: /^入门级/,  no: 1, ball: 'ch-00-intro',   color: '#a7a9ac', ink: '#2b2b2c' },
        { re: /^新手级/,  no: 2, ball: 'ball-poke',     color: '#da473f', ink: '#080808' },
        { re: /^正式级/,  no: 3, ball: 'ball-great',    color: '#289ac2', ink: '#080808' },
        { re: /^资深级/,  no: 4, ball: 'ball-ultra',    color: '#fbb040', ink: '#2b2b2c' },
        { re: /^专家级/,  no: 5, ball: 'ball-dusk',     color: '#6ec49b', ink: '#1e3b2c' },
        { re: /^精英级/,  no: 6, ball: 'ball-cherish',  color: '#8b5da7', ink: '#ffffff' },
        { re: /^大师级/,  no: 7, ball: 'ball-master',   color: '#414042', ink: '#ffffff' },
        { re: /^冠军级/,  no: 8, ball: 'ch-12-spirit',  color: '#29bdbc', ink: '#1c3b3a' }
    ];

    function rankOf(text) {
        for (var i = 0; i < RANKS.length; i++) {
            if (RANKS[i].re.test(text)) return RANKS[i];
        }
        return null;
    }

    function wrapRankSections() {
        var root = $('.markdown-section');
        if (!root) return;

        var heads = $$('h3', root).filter(function (h) {
            return rankOf(h.textContent.trim()) && !h.closest('.rank-card');
        });
        if (!heads.length) return;

        heads.forEach(function (h) {
            var rk = rankOf(h.textContent.trim());

            var card = document.createElement('section');
            card.className = 'rank-card';
            card.style.setProperty('--rk', rk.color);
            card.style.setProperty('--rk-ink', rk.ink);

            h.parentNode.insertBefore(card, h);

            // 把标题和它后面的兄弟节点一起搬进卡片，遇到下一个 h2/h3/h4 就停。
            // 一定要停在 h4：冠军级后面紧跟一个「宝可梦的等级无法超过其训练家」
            // 的四级标题，不停的话它和后面几段会被一起卷进卡片里。
            var node = h;
            while (node) {
                var next = node.nextElementSibling;
                card.appendChild(node);
                if (!next) break;
                if (/^H[234]$/.test(next.tagName)) break;
                node = next;
            }

            // 等级球做成真 <img> 而不是 ::after 的背景图：
            // 自定义属性里的 url() 会被解析成相对 theme.css 的路径，
            // 放到 <img> 上就没有这个坑。
            var ball = document.createElement('img');
            ball.className = 'rank-ball';
            ball.src = 'assets/img/' + rk.ball + '.webp';
            ball.alt = '';
            ball.width = 30;
            ball.height = 30;
            h.insertBefore(ball, h.firstChild);

            // 「入门级：1」→ 标题只留名字，数字挪到右上角的方块里
            var span = h.querySelector('.anchor span') || h.querySelector('span');
            if (span) span.textContent = span.textContent.replace(/[：:]\s*\d+\s*$/, '');

            var no = document.createElement('span');
            no.className = 'rank-no';
            no.textContent = rk.no;
            h.appendChild(no);
        });

        // 把连在一起的等级卡包进一个两列的网格
        var cards = $$('.markdown-section > .rank-card', root);
        if (!cards.length) return;

        var grid = document.createElement('div');
        grid.className = 'rank-grid';
        cards[0].parentNode.insertBefore(grid, cards[0]);
        cards.forEach(function (c) { grid.appendChild(c); });
    }

    /* 世界地图上九个地区的颜色，直接采自 assets/img/world-map.webp */
    var REGION_COLORS = {
        '关都': '#b0b250',
        '城都': '#795753',
        '丰缘': '#5b907e',
        '神奥': '#6e838c',
        '合众': '#aaaaa1',
        '卡洛斯': '#848567',
        '阿罗拉': '#e6ad5a',
        '伽勒尔': '#5c9dae',
        '帕底亚': '#b15751'
    };

    function tintRegions() {
        var root = $('.markdown-section');
        if (!root) return;

        $$('h3', root).forEach(function (h) {
            var name = h.textContent.trim().replace(/地区$/, '');
            var c = REGION_COLORS[name];
            if (!c) return;
            h.setAttribute('data-region', name);
            h.style.setProperty('--rc', c);
        });
    }

    /* 有些表中间那一列只放两三个字（属性、稀有、产地、场地），
       在 width:100% 下会被拉成最宽的一列。按**第二列的表头**认出来，
       挂上类名让 CSS 改成按内容收缩。 */
    var NARROW_BY_2ND = {
        '属性': 'is-attr',
        '稀有': 'is-berry',
        '产地': 'is-berry',
        '场地': 'is-berry',
        '价格': 'is-price',
        '售价': 'is-price'
    };

    function markAttrTables() {
        var root = $('.markdown-section');
        if (!root) return;
        $$('table', root).forEach(function (tb) {
            var ths = tb.querySelectorAll('thead th');
            if (ths.length < 2) return;   // 「道具 | 属性」是两列，不能要求三列
            var cls = NARROW_BY_2ND[ths[1].textContent.trim()];
            if (cls) tb.classList.add(cls);
        });
    }

    var SMALL_IMAGE = '.bc-ball,.rank-ball,.fm-ball,.ball-icon,.rank-icon,.item-icon,.world-icon,.mv-icon,.mv-icon-lg,.title-icon,.tl-item img,[data-no-zoom]';

    function setSize(img, name) {
        const size = window.Book.artSizes[name];
        if (size) [img.width, img.height] = size;
    }

    // 在 Docsify 提交 HTML 之前给插图写入固有尺寸，避免先下载、再撑开段落。
    // 标题和正文里的行内徽标随文字加载，长价目表的图标则延迟下载。
    function prepareImages(html) {
        return html.replace(/<img\b[^>]*>/gi, tag => {
            const match = tag.match(/\bsrc=["'](?:[^"']*\/)?assets\/img\/([\w-]+)\.webp["']/i);
            if (!match) return tag;
            const size = window.Book.artSizes[match[1]];
            const item = /\bclass=["'](?:item|ball)-icon["']/.test(tag);
            let attrs = '';
            if (!/\bdecoding=/.test(tag)) attrs += ' decoding="async"';
            if ((item || size) && !/\bloading=/.test(tag)) attrs += ' loading="lazy"';
            if (size && !/\b(?:width|height)=/.test(tag)) {
                attrs += ' width="' + size[0] + '" height="' + size[1] + '"';
            }
            return '<img' + attrs + tag.slice(4);
        });
    }

    function fitPortraitFigures() {
        var root = $('.markdown-section');
        if (!root) return;

        $$('img', root).forEach(function (img) {
            if (!img.matches(SMALL_IMAGE) && !img.closest('a')) img.classList.add('book-art');
        });
        $$('p > img.book-art', root).forEach(function (img) {

            function apply() {
                if (!img.naturalWidth || !img.naturalHeight) return;
                if (img.naturalHeight / img.naturalWidth > 1.12) {
                    img.classList.add('is-portrait');
                }
            }
            if (img.hasAttribute('width') && img.hasAttribute('height') &&
                Number(img.getAttribute('height')) > Number(img.getAttribute('width')) * 1.12) {
                img.classList.add('is-portrait');
            }
            if (img.complete) apply();
            else img.addEventListener('load', apply, { once: true });
        });
    }

    /* 三个工具共用插画页头。仅开团速查台按 H2 把内容分成两栏。 */
    function wrapPanels(path) {
        var root = $('.markdown-section');
        if (!root) return;
        var h1 = root.querySelector(':scope > h1');
        var tools = root.querySelector(':scope > .gm-tools, :scope > .tool-links');
        if (h1 && tools) {
            var banner = document.createElement('div');
            banner.className = 'gm-banner';
            if (tools.classList.contains('tool-links')) banner.classList.add('tool-banner', 'tool-' + path);
            tools.classList.add('gm-tools');
            h1.before(banner);
            banner.append(h1, tools);
        }

        if (path !== 'gm-screen' || root.querySelector('.gm-screen')) return;
        var heads = $$('h2', root);
        if (!heads.length) return;
        var screen = document.createElement('div');
        screen.className = 'gm-screen';
        heads[0].parentNode.insertBefore(screen, heads[0]);

        heads.forEach(function (h) {
            // 先把「标题 + 后面的兄弟节点」收成一个数组，再一次性搬进面板。
            // 一边搬一边找 nextElementSibling 是不行的——节点一移走，链就断了。
            var nodes = [h];
            var node = h;
            while (true) {
                var next = node.nextElementSibling;
                if (!next || next.tagName === 'H2' || next.tagName === 'H1') break;
                nodes.push(next);
                node = next;
            }

            var panel = document.createElement('section');
            panel.className = 'gm-panel';
            panel.dataset.topic = h.id;
            nodes.forEach(function (n) { panel.appendChild(n); });
            // 把出处放在标题旁边，避免章名混进右侧目录和收藏标题。
            var ref = panel.querySelector('.gm-ref');
            if (ref) {
                var heading = document.createElement('div');
                heading.className = 'gm-heading';
                if (ref.parentElement.tagName === 'P') ref.parentElement.remove();
                ref.setAttribute('aria-label', '在《' + ref.textContent + '》中查看' + h.textContent + '的规则');
                heading.append(h, ref);
                panel.prepend(heading);
            }
            $$('table', panel).forEach(function (table) {
                var scroll = document.createElement('div');
                scroll.className = 'gm-table';
                table.before(scroll);
                scroll.appendChild(table);
            });
            screen.appendChild(panel);
        });
    }

    /* 「性格」一节在原书 p.44–47 是**两列卡片**：
       橙色名字条（名字居中）+ 深灰特质条（斜体白字）+ 正文。
       正文还是 `### 固执 Adamant` + 一段粗体特质 + 若干段落，
       这里按英文性格名认出来，包成卡片。 */
    var NATURES = [
        'Adamant', 'Bashful', 'Bold', 'Brave', 'Calm', 'Careful', 'Docile',
        'Gentle', 'Hardy', 'Hasty', 'Impish', 'Jolly', 'Lax', 'Lonely', 'Mild',
        'Modest', 'Naive', 'Naughty', 'Quiet', 'Quirky', 'Rash', 'Relaxed',
        'Sassy', 'Serious', 'Timid'
    ];

    /* 只有粗体、没有别的内容的段落 —— 用来认「特质」那一行 */
    function isBoldOnly(p) {
        if (!p || p.tagName !== 'P') return false;
        var kids = Array.prototype.filter.call(p.childNodes, function (n) {
            return n.nodeType === 1 || (n.nodeType === 3 && n.nodeValue.trim());
        });
        return kids.length === 1 && kids[0].tagName === 'STRONG';
    }

    function wrapNatureCards() {
        var root = $('.markdown-section');
        if (!root) return;
        if (root.querySelector('.nature-grid')) return;   // 已经包过

        var heads = $$('h3', root).filter(function (h) {
            var t = h.textContent.trim();
            var m = t.match(/\s([A-Za-z]+)\s*$/);
            return m && NATURES.indexOf(m[1]) >= 0 && !h.closest('.nature-card');
        });
        if (!heads.length) return;

        heads.forEach(function (h) {
            var m = h.textContent.trim().match(/^(.*?)\s+([A-Za-z]+)\s*$/);

            // 先把「标题后面的兄弟节点」收成数组，再动手搬。
            // 一旦把 h 挪进卡片，h.nextElementSibling 就断了，边搬边找会拿到 null。
            var nodes = [];
            var node = h;
            var seenTraits = false;
            while (true) {
                var next = node.nextElementSibling;
                if (!next) break;
                if (/^H[1-4]$/.test(next.tagName)) break;
                if (isBoldOnly(next)) {
                    // 第一段粗体是特质条；再遇到一段粗体就是收尾句，卡片到此为止
                    if (seenTraits) break;
                    seenTraits = true;
                }
                nodes.push(next);
                node = next;
            }

            var card = document.createElement('section');
            card.className = 'nature-card';
            h.parentNode.insertBefore(card, h);
            card.appendChild(h);

            // 名字拆成「中文 + 英文」，英文用小字排在后面
            var span = h.querySelector('.anchor span') || h.querySelector('span');
            if (span && m) {
                span.innerHTML = '<span class="nc-zh">' + m[1] +
                    '</span><span class="nc-en">' + m[2] + '</span>';
            }

            nodes.forEach(function (n) {
                if (isBoldOnly(n)) {
                    var bar = document.createElement('div');
                    bar.className = 'nc-traits';
                    bar.textContent = n.textContent.trim();
                    card.appendChild(bar);
                    n.parentNode.removeChild(n);
                } else {
                    card.appendChild(n);
                }
            });
        });

        var cards = $$('.markdown-section > .nature-card', root);
        if (!cards.length) return;
        var grid = document.createElement('div');
        grid.className = 'nature-grid';
        cards[0].parentNode.insertBefore(grid, cards[0]);
        cards.forEach(function (c) { grid.appendChild(c); });
    }

    /* ==========================================================
     * 11.7 第四章「宝可梦对战」的卡片（2026-10-29）
     * ----------------------------------------------------------
     * 原书这一章有三种彩色卡：异常状态（p.84–85）、天气（p.88–90）、
     * 环境挑战（p.90–91）。三者的骨架一样：
     *
     *     ### 名称
     *     *一行副题*          ← 状态卡的「固定型 / 恶化型 / 易变型」
     *     正文……
     *
     * 正文里写的是能直接读的普通段落，这里把它们搬进卡片、挂上类名。
     * 标题仍然是真标题，右侧目录和锚点不受影响。
     * 配色逐张从 PDF 采样，值写在下面三张表里，别凭感觉调。
     * ========================================================== */

    /* 异常状态（p.84–85） */
    var STATUS_TONES = {
        '1级灼伤': { c: '#f05a22', ink: '#151612' },
        '2级灼伤': { c: '#c5351b', ink: '#fff' },
        '3级灼伤': { c: '#9e1b0e', ink: '#fff' },
        '混乱': { c: '#00b27c', ink: '#151612' },
        '定身法': { c: '#282829', ink: '#fff' },
        '麻痹': { c: '#eddb00', ink: '#3a3300' },
        '畏缩': { c: '#555d69', ink: '#fff' },
        '冰冻': { c: '#87d1d1', ink: '#12403f' },
        '着迷': { c: '#f05a7d', ink: '#151612' },
        '中毒': { c: '#956597', ink: '#fff' },
        '剧毒': { c: '#774386', ink: '#fff' },
        '睡眠': { c: '#b4b68b', ink: '#33361f' }
    };

    /* 天气（p.88–90），图标沿用招式简介册 p.439 那套 wx-* */
    var WEATHER_TONES = {
        '大晴天': { c: '#5acbf5', ink: '#12455c', icon: 'sunny' },
        '下雨': { c: '#6aa2bb', ink: '#151612', icon: 'rain' },
        '沙暴': { c: '#9d9273', ink: '#151612', icon: 'sandstorm' },
        '下雪': { c: '#256290', ink: '#fff', icon: 'snow' },
        '冰雹': { c: '#71c5ee', ink: '#123b52', icon: 'hail' },
        '大日照': { c: '#f47c2e', ink: '#151612', icon: 'desolate' },
        '大雨': { c: '#03242b', ink: '#fff', icon: 'typhoon' },
        '乱流': { c: '#5acbf5', ink: '#12455c', icon: 'wind' }
    };

    /* 环境挑战（p.90–91） */
    var ENV_TONES = {
        '浓雾/黑暗': { c: '#282829', ink: '#fff' },
        '泥泞': { c: '#82504f', ink: '#fff' },
        '水下': { c: '#0074bb', ink: '#fff' },
        '烈焰熊熊！': { c: '#d05121', ink: '#080808' },
        '电气柱': { c: '#be9b19', ink: '#151612' },
        '花团锦簇': { c: '#f17bb0', ink: '#151612' },
        '下水道/垃圾堆': { c: '#8462a1', ink: '#fff' },
        '丛林深处': { c: '#68a34a', ink: '#151612' },
        '踩高跷': { c: '#7caec6', ink: '#1b3c4a' },
        '洒水器': { c: '#00addd', ink: '#151612' },
        '宝可梦墓地': { c: '#5e67af', ink: '#fff' },
        '雷区': { c: '#a67244', ink: '#080808' },
        '治愈伤口': { c: '#e45687', ink: '#080808' },
        '毁坏的世界': { c: '#4e4663', ink: '#fff' },
        '终点': { c: '#bc4dad', ink: '#080808' }
    };

    /* 「异常效果」「解决方案 & 持续时间」这类小标题带 */
    function isCardBand(el) {
        if (!el || el.tagName !== 'P') return false;
        var t = el.textContent.replace(/\s+/g, ' ').trim();
        return t === '异常效果' || t === '状态效果' ||
            t === '解决方案 & 持续时间' || t === '解决方案&持续时间';
    }

    /* 副题行：整段只有一个 <em> */
    function isEmOnly(el) {
        if (!el || el.tagName !== 'P') return false;
        if (el.children.length !== 1 || el.children[0].tagName !== 'EM') return false;
        return el.textContent.trim().length > 0;
    }

    function wrapOneCard(h, tones, cls, toneVar, inkVar) {
        var tone = tones[h.textContent.trim()];
        if (!tone) return null;

        var card = document.createElement('section');
        card.className = cls;
        card.style.setProperty(toneVar, tone.c);
        card.style.setProperty(inkVar, tone.ink || '#fff');

        h.parentNode.insertBefore(card, h);

        // 先把兄弟节点收成数组再搬——边搬边取 nextElementSibling 会拿到 null
        var nodes = [h];
        var node = h;
        while (true) {
            var next = node.nextElementSibling;
            if (!next) break;
            if (/^H[1-4]$/.test(next.tagName)) break;
            nodes.push(next);
            node = next;
        }
        nodes.forEach(function (n) { card.appendChild(n); });

        // 副题（第一段只有 <em> 的）→ .sc-type
        var typeEl = null;
        var kids = Array.prototype.slice.call(card.children);
        for (var i = 0; i < kids.length; i++) {
            if (isEmOnly(kids[i])) { typeEl = kids[i]; break; }
        }
        if (typeEl) typeEl.classList.add('sc-type');

        // 状态卡再多一段风味描述（副题后面那段普通段落）
        if (cls === 'status-card' && typeEl && typeEl.nextElementSibling &&
            typeEl.nextElementSibling.tagName === 'P') {
            typeEl.nextElementSibling.classList.add('sc-flavor');
        }
        // 天气卡的描述条同理
        if (cls === 'weather-card' && typeEl && typeEl.nextElementSibling &&
            typeEl.nextElementSibling.tagName === 'P') {
            typeEl.nextElementSibling.classList.add('wc-desc');
        }

        // 天气卡：抬头左边放一枚天气图标
        if (tone.icon) {
            var plate = document.createElement('span');
            plate.className = 'wc-ico';
            plate.innerHTML = '<poke-icon class="wx ' + tone.icon + '"></poke-icon>';
            h.insertBefore(plate, h.firstChild);
        }

        // 状态卡：把「异常效果 / 解决方案 & 持续时间」拆成色带 + 正文块
        if (cls === 'status-card') buildCardBlocks(card);

        return card;
    }

    function buildCardBlocks(card) {
        var anchor = card.querySelector('.sc-flavor') || card.querySelector('.sc-type') ||
            card.querySelector('h3');
        if (!anchor) return;

        var cur = anchor.nextElementSibling;
        while (cur) {
            if (isCardBand(cur)) {
                var block = document.createElement('div');
                block.className = 'sc-block';
                card.insertBefore(block, cur);

                var band = document.createElement('div');
                band.className = 'sc-band';
                band.textContent = cur.textContent.replace(/\s+/g, ' ').trim();
                block.appendChild(band);

                var body = document.createElement('div');
                body.className = 'sc-body';
                block.appendChild(body);

                cur.parentNode.removeChild(cur);

                var nx = block.nextElementSibling;
                while (nx && !isCardBand(nx)) {
                    var after = nx.nextElementSibling;
                    body.appendChild(nx);
                    nx = after;
                }
                cur = block.nextElementSibling;
            } else {
                cur = cur.nextElementSibling;
            }
        }
    }

    function wrapBattleCards() {
        var root = $('.markdown-section');
        if (!root) return;

        var groups = [
            { tones: STATUS_TONES, cls: 'status-card', grid: 'status-grid', v: '--sc', ink: '--sc-ink' },
            { tones: WEATHER_TONES, cls: 'weather-card', grid: null, v: '--wc', ink: '--wc-ink' },
            { tones: ENV_TONES, cls: 'env-card', grid: 'env-grid', v: '--ec', ink: '--ec-ink' }
        ];

        groups.forEach(function (g) {
            var heads = $$('h3', root).filter(function (h) {
                return g.tones[h.textContent.trim()] && !h.closest('.' + g.cls);
            });
            if (!heads.length) return;

            var made = [];
            heads.forEach(function (h) {
                var c = wrapOneCard(h, g.tones, g.cls, g.v, g.ink);
                if (c) made.push(c);
            });

            if (!g.grid || !made.length) return;
            var grid = document.createElement('div');
            grid.className = g.grid;
            made[0].parentNode.insertBefore(grid, made[0]);
            made.forEach(function (c) { grid.appendChild(c); });
        });

        wrapTipsPanel(root);
    }

    /* 「成功战斗10大要诀」：原书是一整块绿色面板，两栏编号条目。
       正文里标题下面紧跟一个 .tips-list，这里把两者包成一块面板。 */
    function wrapTipsPanel(root) {
        $$('h2', root).forEach(function (h) {
            if (h.textContent.trim().indexOf('成功战斗') !== 0) return;
            var list = h.nextElementSibling;
            if (!list || !list.classList.contains('tips-list')) return;
            if (h.closest('.tips-panel')) return;

            var panel = document.createElement('section');
            panel.className = 'tips-panel';
            h.parentNode.insertBefore(panel, h);
            panel.appendChild(h);
            panel.appendChild(list);
        });
    }

    /* 冲抵 & 闪避：原书 p.70 是左右两张绿卡。
       正文里仍是两个真 h3，这里把标题和后面的兄弟节点包成一张卡，
       再把两张卡塞进 .maneuver-grid。锚点和右侧目录照旧。 */
    function wrapManeuverCards() {
        var root = $('.markdown-section');
        if (!root) return;
        if (root.querySelector('.maneuver-grid')) return;

        var heads = $$('h3', root).filter(function (h) {
            var t = h.textContent.trim();
            return (t === '冲抵' || t === '闪避') && !h.closest('.maneuver-card');
        });
        if (heads.length !== 2) return;

        var cards = heads.map(function (h) {
            var card = document.createElement('section');
            card.className = 'maneuver-card';
            h.parentNode.insertBefore(card, h);

            var nodes = [h];
            var node = h;
            while (true) {
                var next = node.nextElementSibling;
                if (!next) break;
                if (/^H[1-4]$/.test(next.tagName)) break;
                if (next.classList && next.classList.contains('mn-end')) break;
                nodes.push(next);
                node = next;
            }
            nodes.forEach(function (n) { card.appendChild(n); });
            return card;
        });

        var grid = document.createElement('div');
        grid.className = 'maneuver-grid';
        cards[0].parentNode.insertBefore(grid, cards[0]);
        cards.forEach(function (c) { grid.appendChild(c); });
    }

    /* 动作条（原书 p.54 的 Actions Used）：
       <span class="act-tracker" data-n="1" data-label="伊布"></span>
       5 个格子，前 n 个填满。写 md 时只给数字，格子在这里生成。 */
    function buildActTrackers() {
        var root = $('.markdown-section');
        if (!root) return;
        $$('.act-tracker', root).forEach(function (el) {
            if (el.getAttribute('data-built')) return;
            var n = parseInt(el.getAttribute('data-n') || '0', 10);
            var label = el.getAttribute('data-label') || '';
            el.innerHTML = '';
            if (label) {
                var s = document.createElement('span');
                s.className = 'at-label';
                s.textContent = label;
                el.appendChild(s);
            }
            for (var i = 0; i < 5; i++) {
                var b = document.createElement('i');
                if (i < n) b.className = 'on';
                el.appendChild(b);
            }
            el.setAttribute('data-built', '1');
        });
    }

    /* 第四章的两张属性表：属性总表（2 列）和防御相克表（4 列）。
       表头第 1 格都是「属性」，靠列数区分，别靠表头文字。 */
    function markBattleTables() {
        var root = $('.markdown-section');
        if (!root) return;
        $$('table', root).forEach(function (tb) {
            var ths = tb.querySelectorAll('thead th');
            if (!ths.length) return;
            if (ths[0].textContent.trim() !== '属性') return;
            if (ths.length >= 4) tb.classList.add('is-typechart');
            else if (ths.length === 2) tb.classList.add('is-typeline');
        });
    }

    /* ==========================================================
     * 12. 图片放大（点击正文插图全屏看）
     * ----------------------------------------------------------
     * 用原生 <dialog>，不引任何第三方库：Esc 关闭、点背景关闭都是
     * 浏览器自带的行为。行内小图标（球、队徽）不参与——它们贴着字
     * 当装饰用，放大没有意义。
     * ========================================================== */
    var zoomDialog = null;

    function ensureZoomDialog() {
        if (zoomDialog) return zoomDialog;
        var dlg = document.createElement('dialog');
        dlg.className = 'img-zoom';

        var img = document.createElement('img');
        img.alt = '';
        dlg.appendChild(img);

        var tip = document.createElement('span');
        tip.className = 'img-zoom-tip';
        tip.textContent = '点击空白处或按 Esc 关闭';
        dlg.appendChild(tip);

        // 点背景关闭；点图片本身不关，方便对着细节看
        dlg.addEventListener('click', function (e) {
            if (e.target !== img) dlg.close();
        });

        document.body.appendChild(dlg);
        zoomDialog = dlg;
        return dlg;
    }

    function bindImageZoom() {
        document.addEventListener('click', function (e) {
            var img = e.target;
            if (!img || img.tagName !== 'IMG') return;
            if (!img.matches('.markdown-section img.book-art')) return;
            if (img.closest('a')) return;                           // 已经是链接的交给链接

            var dlg = ensureZoomDialog();
            var big = dlg.querySelector('img');
            big.src = img.currentSrc || img.src;
            big.alt = img.alt || '';
            e.preventDefault();
            if (dlg.showModal) dlg.showModal();
        });
    }

    return { convertCallouts, convertDots, markSkillTables, markAttrTables, markBattleTables, wrapRankSections,
        wrapNatureCards, wrapBattleCards, wrapManeuverCards, buildActTrackers, wrapPanels, tintRegions,
        fitPortraitFigures, applyChapterTheme, prepareImages, bindImageZoom };
})();

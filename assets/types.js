/* 属性提示、属性组合和队伍弱点计算。 */
window.Book.types = (function () {
    'use strict';
    const { $, $$ } = window.Book;

    /* ==========================================================
     * 6. 属性克制提示框（document 级委托，只绑一次）
     * ========================================================== */
    var tooltip = null;
    var activeItem = null;
    var hideTimer = null;

    function ensureTooltip() {
        if (tooltip) return tooltip;
        tooltip = document.createElement('div');
        tooltip.className = 'type-tooltip';
        tooltip.setAttribute('role', 'tooltip');
        document.body.appendChild(tooltip);
        return tooltip;
    }

    function typeKeyOf(el) {
        var types = window.POKE_TYPES || {};
        var list = el.classList;
        // 注意：class 里还有 "type-item"，必须挑出真正在数据表里的那个
        for (var i = 0; i < list.length; i++) {
            var cls = list[i];
            if (cls.indexOf('type-') !== 0) continue;
            var key = cls.slice(5);
            if (types[key]) return key;
        }
        return null;
    }

    function tags(list, extraClass) {
        if (!list || !list.length) return '<span class="tt-empty">无</span>';
        return list.map(function (t) {
            return '<span class="tt-tag' + (extraClass || '') + '">' + t + '</span>';
        }).join('');
    }

    // 标签后面跟一个淡淡的倍率，省得「克制」和「抗性」看串
    function ttLabel(text, mult) {
        return '<span class="tt-label">' + text + '<b>' + mult + '</b></span>';
    }

    // 上「进攻」下「防守」分开写：火既克制钢、又抗钢，
    // 混在一起列读者会以为是同一件事
    function typeTooltipHtml(key) {
        var d = window.POKE_TYPES[key];
        return '<div class="tt-title">⚔️ ' + d.zh + '</div>' +
            '<div class="tt-sec">进攻 · 打别人</div>' +
            '<div class="tt-row tt-strong">' + ttLabel('克制', '×2') +
                '<div class="tt-tags">' + tags(d.strong) + '</div></div>' +
            '<div class="tt-sec tt-sec-def">防守 · 被打</div>' +
            '<div class="tt-row tt-weak">' + ttLabel('弱点', '×2') +
                '<div class="tt-tags">' + tags(d.weak) + '</div></div>' +
            '<div class="tt-row tt-resist">' + ttLabel('抗性', '×1/2') +
                '<div class="tt-tags">' + tags(d.resist) + '</div></div>' +
            '<div class="tt-row tt-immunity">' + ttLabel('免疫', '×0') +
                '<div class="tt-tags">' + tags(d.immunity, ' immunity') + '</div></div>';
    }

    function showTooltip(item) {
        var key = typeKeyOf(item);
        if (!key) return hideTooltip();

        var tip = ensureTooltip();
        tip.innerHTML = typeTooltipHtml(key);

        cancelHide();
        tip.classList.add('visible');
        activeItem = item;

        var rect = item.getBoundingClientRect();
        var tw = tip.offsetWidth;
        var th = tip.offsetHeight;
        var left = rect.left + rect.width / 2 - tw / 2;
        var top = rect.bottom + 12;

        if (top + th > window.innerHeight - 8) top = rect.top - th - 12;
        if (top < 8) top = 8;
        if (left < 8) left = 8;
        if (left + tw > window.innerWidth - 8) left = window.innerWidth - tw - 8;

        tip.style.left = left + 'px';
        tip.style.top = top + 'px';

        // 刚塞进 DOM 时宽度还没定稿（标签换行、字体加载都会改它），
        // 于是「右边界留 8px」可能算少，手机上会贴着屏幕边。下一帧再校一次。
        requestAnimationFrame(function () {
            if (activeItem !== item) return;
            var w = tip.offsetWidth;
            var h = tip.offsetHeight;
            var l = left;
            var t = top;
            if (l + w > window.innerWidth - 8) l = window.innerWidth - w - 8;
            if (l < 8) l = 8;
            if (t + h > window.innerHeight - 8) t = Math.max(8, rect.top - h - 12);
            tip.style.left = l + 'px';
            tip.style.top = t + 'px';
        });
    }

    function hideTooltip() {
        if (tooltip) tooltip.classList.remove('visible');
        activeItem = null;
    }

    function hideTooltipSoon() {
        clearTimeout(hideTimer);
        hideTimer = setTimeout(hideTooltip, 120);
    }

    function cancelHide() {
        clearTimeout(hideTimer);
    }

    function bindTypeTooltip() {
        // 只执行一次
        if (window.__typeTooltipBound) return;
        window.__typeTooltipBound = true;

        document.addEventListener('pointerover', function (e) {
            if (e.pointerType !== 'mouse') return;
            var item = e.target.closest && e.target.closest('.type-item');
            if (!item) return;
            cancelHide();
            if (item === activeItem) return;   // 卡片内部移动不重复渲染
            showTooltip(item);
        });

        document.addEventListener('pointerout', function (e) {
            if (e.pointerType !== 'mouse') return;
            var item = e.target.closest && e.target.closest('.type-item');
            if (!item) return;
            var to = e.relatedTarget;
            if (to && to.closest && to.closest('.type-item') === item) return;
            hideTooltipSoon();
        });

        // 键盘：Tab 到属性卡也能看到说明
        document.addEventListener('focusin', function (e) {
            var item = e.target.closest && e.target.closest('.type-item');
            if (item && item.matches(':focus-visible')) showTooltip(item);
        });
        document.addEventListener('focusout', function (e) {
            if (e.target.closest && e.target.closest('.type-item')) hideTooltipSoon();
        });

        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape') hideTooltip();
            if (e.target.matches('.type-item') && (e.key === 'Enter' || e.key === ' ')) {
                e.preventDefault();
                showTooltip(e.target);
            }
        });

        // 点击（触屏 / 鼠标）：点一次显示，再点收起
        document.addEventListener('click', function (e) {
            var item = e.target.closest && e.target.closest('.type-item');
            if (item) {
                if (activeItem === item) hideTooltip();
                else showTooltip(item);
                return;
            }
            if (e.target.closest && e.target.closest('.type-tooltip')) return;
            hideTooltip();
        });

        // 页面滚动后固定定位会错位，直接收起
        window.addEventListener('scroll', function () {
            if (activeItem) hideTooltip();
        }, { passive: true });
    }

    // 让属性卡可聚焦、可被读屏识别
    function decorateTypes() {
        $$('.type-item').forEach(function (el) {
            if (el.dataset.ready) return;
            el.dataset.ready = '1';
            el.tabIndex = 0;
            el.setAttribute('role', 'button');
            var zh = el.querySelector('.zh');
            el.setAttribute('aria-label', (zh ? zh.textContent.trim() : '') + '属性，查看克制关系');
        });
    }

    /* ==========================================================
     * 6.5 属性组合相克计算（typechart 页的 #typeDual）
     * ----------------------------------------------------------
     * 算的是「防御向」：对每一种进攻属性，把每个防守属性的倍率相乘。
     *   · 只要有一个防守属性免疫，结果直接 0，其它不用再看
     *   · 否则 2×2=4、2×0.5=1（中性，不列出）、0.5×0.5=0.25
     * 默认两格；打开「第三属性」开关才是三格——森林咒术（追加草）、
     * 万圣夜（追加幽灵）这类效果才会让宝可梦变成三属性。
     * 固定行输出，空的一行写「无」，切换属性时版面才不会上下跳；
     * 8× / 1/8× 只有三属性才可能出现，所以只在开关打开时出现。
     * ========================================================== */
    var DUAL_GROUPS = [
        { m: 8,     cls: 'is-x8',      mult: '8×',   name: '弱点', only3: true },
        { m: 4,     cls: 'is-x4',      mult: '4×',   name: '弱点' },
        { m: 2,     cls: 'is-x2',      mult: '2×',   name: '弱点' },
        { m: 0.5,   cls: 'is-half',    mult: '1/2×', name: '抗性' },
        { m: 0.25,  cls: 'is-quarter', mult: '1/4×', name: '抗性' },
        { m: 0.125, cls: 'is-eighth',  mult: '1/8×', name: '抗性', only3: true },
        { m: 0,     cls: 'is-zero',    mult: '0×',   name: '免疫' }
    ];

    var SLOT_HINT = ['属性一', '属性二', '属性三'];
    var SLOT_ARIA = ['第一个属性：', '第二个属性：', '第三个属性：'];

    function dualMultiplier(atkKey, defKeys, types) {
        defKeys = Array.from(new Set(defKeys));
        var atkZh = types[atkKey].zh;
        var m = 1;
        for (var i = 0; i < defKeys.length; i++) {
            var def = types[defKeys[i]];
            if (!def) continue;
            if ((def.immunity || []).indexOf(atkZh) >= 0) return 0;
            if ((def.weak || []).indexOf(atkZh) >= 0) m *= 2;
            else if ((def.resist || []).indexOf(atkZh) >= 0) m *= 0.5;
        }
        return m;
    }

    function initTypeDual() {
        var box = $('#typeDual');
        if (!box || box.dataset.ready) return;
        box.dataset.ready = '1';

        var types = window.POKE_TYPES || {};
        if (!Object.keys(types).length) return;

        var slotEls = $$('.td-slot', box);
        var chipEls = $$('.td-chip', box);
        var resultEl = $('#tdResult', box);
        var swapEl = $('#tdSwap', box);
        var resetEl = $('#tdReset', box);
        var thirdEl = $('#tdThird', box);
        if (slotEls.length < 3 || !resultEl) return;

        var slots = [null, null, null];
        var thirdOn = false;
        var active = 0;              // 高亮的槽：填满后再点属性就替换它

        function nameOf(key) { return types[key] ? types[key].zh : ''; }
        function slotCount() { return thirdOn ? 3 : 2; }

        function renderSlots() {
            var n = slotCount();
            slotEls.forEach(function (el, i) {
                var key = slots[i];
                var off = i >= n;
                el.disabled = off;
                el.className = 'td-slot' +
                    (key ? ' type-' + key + ' is-filled' : '') +
                    (i === active && !off ? ' is-active' : '') +
                    (off ? ' is-off' : '');
                el.innerHTML = key
                    ? '<span class="td-slot-name">' + nameOf(key) + '</span>' +
                      '<span class="td-slot-x" aria-hidden="true">×</span>'
                    : '<span class="td-slot-hint">' + SLOT_HINT[i] + '</span>';
                el.setAttribute('aria-label', SLOT_ARIA[i] +
                    (off ? '未开启' : (key ? nameOf(key) + '，点击清除' : '未选择')));
            });

            if (swapEl) swapEl.disabled = !(slots[0] && slots[1]);
            if (resetEl) resetEl.disabled = !slots[0] && !slots[1] && !slots[2];

            chipEls.forEach(function (c) {
                var on = slots.slice(0, n).indexOf(c.getAttribute('data-type')) >= 0;
                c.classList[on ? 'add' : 'remove']('is-on');
                c.setAttribute('aria-pressed', on ? 'true' : 'false');
            });
        }

        function renderResult() {
            var n = slotCount();
            var picked = slots.slice(0, n).filter(Boolean);
            if (!picked.length) {
                resultEl.innerHTML = '<p class="td-idle">' +
                    (thirdOn ? '第三属性已打开，点属性依次填三个槽。'
                             : '还没选属性。先点一个（选两个就是双属性）。') +
                    '</p>';
                return;
            }

            // 8× / 1/8× 只有真的凑齐三个属性才可能出现，按 picked 判断而不是按开关状态
            var buckets = DUAL_GROUPS
                .filter(function (g) { return !g.only3 || picked.length === 3; })
                .map(function (g) { return { g: g, list: [] }; });

            Object.keys(types).forEach(function (atkKey) {
                var m = dualMultiplier(atkKey, picked, types);
                for (var i = 0; i < buckets.length; i++) {
                    if (buckets[i].g.m === m) { buckets[i].list.push(atkKey); return; }
                }
            });

            var countText = picked.length === 1 ? '单属性'
                : picked.length === 2 ? '双属性' : '三属性';

            resultEl.innerHTML =
                '<div class="td-head">' +
                    picked.map(function (k) {
                        return '<span class="td-pill type-' + k + '">' + nameOf(k) + '</span>';
                    }).join('<span class="td-plus">＋</span>') +
                    '<span class="td-head-note">' + countText + '</span>' +
                '</div>' +
                buckets.map(function (b) {
                    var chips = b.list.length
                        ? b.list.map(function (k) {
                            return '<span class="td-res-chip type-' + k + '">' + nameOf(k) + '</span>';
                        }).join('')
                        : '<span class="td-none">无</span>';
                    return '<div class="td-row ' + b.g.cls + '">' +
                        '<span class="td-mult"><b>' + b.g.mult + '</b>' + b.g.name + '</span>' +
                        '<span class="td-list">' + chips + '</span>' +
                    '</div>';
                }).join('');
        }

        function pick(key) {
            if (!types[key]) return;
            var n = slotCount();

            var dup = slots.indexOf(key);
            if (dup >= 0 && dup < n) {          // 已经选过 → 取消
                slots[dup] = null;
                active = dup;
            } else {
                var i = -1;
                for (var j = 0; j < n; j++) { if (!slots[j]) { i = j; break; } }
                if (i < 0) i = active < n ? active : 0;   // 满了 → 替换高亮那个
                slots[i] = key;
                active = (i + 1) % n;           // 光标挪到下一格，方便连点
            }
            renderSlots();
            renderResult();
        }

        if (thirdEl) {
            thirdEl.addEventListener('change', function () {
                thirdOn = thirdEl.checked;
                if (thirdOn) {
                    active = 2;                 // 开了就直接等第三个属性
                } else {
                    slots[2] = null;            // 关掉就把第三格清空
                    if (active === 2) active = 0;
                }
                renderSlots();
                renderResult();
            });
        }

        box.addEventListener('click', function (e) {
            var chip = e.target.closest('.td-chip');
            if (chip) { pick(chip.getAttribute('data-type')); return; }

            var slot = e.target.closest('.td-slot');
            if (slot) {
                var i = +slot.getAttribute('data-slot');
                if (i >= slotCount()) return;    // 第三格没开时点不到（button 已 disabled）
                if (slots[i]) slots[i] = null;   // 点已填的槽 = 清掉它
                active = i;
                renderSlots();
                renderResult();
                return;
            }

            if (e.target.closest('#tdSwap')) {
                var t = slots[0]; slots[0] = slots[1]; slots[1] = t;
                renderSlots();
                renderResult();
                return;
            }

            if (e.target.closest('#tdReset')) {
                slots = [null, null, null];
                active = 0;
                renderSlots();
                renderResult();
            }
        });

        renderSlots();
        renderResult();
    }

    /* ==========================================================
     * 6.6 队伍弱点补盲图（typechart 页的 #teamChart）
     * ----------------------------------------------------------
     * 最多 6 只，每只 1～2 个属性。按 18 种「进攻属性」统计队里
     * 有几只吃 ×2 / ×4：条子越长洞越大，深红那一段是 ×4 的。
     * 一只都不怕的属性单独列在最后——那才是已经补上的盲区。
     * ========================================================== */
    var TEAM_MAX = 6;
    var TEAM_ORDER = ['normal', 'bug', 'dark', 'dragon', 'electric', 'fairy',
        'fight', 'fire', 'flying', 'ghost', 'grass', 'ground', 'ice',
        'poison', 'psychic', 'rock', 'steel', 'water'];
    var CIRCLED = ['①', '②', '③', '④', '⑤', '⑥'];

    function initTeamChart() {
        var box = $('#teamChart');
        if (!box || box.dataset.ready) return;
        box.dataset.ready = '1';

        var types = window.POKE_TYPES || {};
        if (!Object.keys(types).length) return;

        var listEl = $('#tmList', box);
        var addEl = $('#tmAdd', box);
        var resultEl = $('#tmResult', box);
        if (!listEl || !resultEl) return;

        var team = [{ a: '', b: '' }];

        function optionsFor(cur) {
            return TEAM_ORDER.map(function (k) {
                return '<option value="' + k + '"' + (k === cur ? ' selected' : '') + '>' +
                    types[k].zh + '</option>';
            }).join('');
        }

        function selectHtml(i, slot, cur) {
            return '<select class="tm-type' + (cur ? ' is-set type-' + cur : '') + '"' +
                ' data-i="' + i + '" data-slot="' + slot + '"' +
                ' aria-label="第 ' + (i + 1) + ' 只的' + (slot === 0 ? '第一' : '第二') + '属性">' +
                '<option value="">' + (slot === 0 ? '选属性' : '（单属性）') + '</option>' +
                optionsFor(cur) +
            '</select>';
        }

        function syncOptions(row, member) {
            $$('.tm-type', row).forEach(function (select, idx) {
                var other = idx ? member.a : member.b;
                Array.from(select.options).forEach(function (option) {
                    option.disabled = !!other && option.value === other;
                });
            });
        }

        function renderRows() {
            listEl.innerHTML = team.map(function (m, i) {
                return '<div class="tm-row">' +
                    '<span class="tm-no">' + (i + 1) + '</span>' +
                    selectHtml(i, 0, m.a) +
                    selectHtml(i, 1, m.b) +
                    '<button class="tm-del" type="button" data-i="' + i + '"' +
                        ' aria-label="删掉第 ' + (i + 1) + ' 只">✕</button>' +
                '</div>';
            }).join('');

            $$('.tm-row', listEl).forEach(function (row, i) { syncOptions(row, team[i]); });
            if (addEl) {
                addEl.disabled = team.length >= TEAM_MAX;
                addEl.textContent = team.length >= TEAM_MAX
                    ? '最多 ' + TEAM_MAX + ' 只'
                    : '＋ 添加一只';
            }
        }

        function update() {
            var members = [];
            team.forEach(function (m, i) {
                if (m.a || m.b) members.push({ a: m.a, b: m.b, i: i });
            });
            var total = members.length;

            if (!total) {
                resultEl.innerHTML = '<p class="td-idle">先给一只宝可梦选属性。</p>';
                return;
            }

            var rows = TEAM_ORDER.map(function (atk) {
                var w2 = 0, w4 = 0, hits = [];
                members.forEach(function (m) {
                    var mult = dualMultiplier(atk, [m.a, m.b].filter(Boolean), types);
                    if (mult >= 4) { w4++; hits.push(m.i); }
                    else if (mult === 2) { w2++; hits.push(m.i); }
                });
                return { atk: atk, w2: w2, w4: w4, weak: w2 + w4, hits: hits };
            });

            // 4× 的比 2× 严重，排序时算双份
            var holes = rows.filter(function (r) { return r.weak > 0; })
                .sort(function (a, b) { return (b.w4 * 2 + b.w2) - (a.w4 * 2 + a.w2); });
            var safe = rows.filter(function (r) { return r.weak === 0; });

            var worst = holes.slice(0, 2).map(function (r) {
                return types[r.atk].zh + ' ' + r.weak + ' 只';
            }).join('、');

            resultEl.innerHTML =
                '<div class="tm-sum">' +
                    '<span>共 <b>' + total + '</b> 只</span>' +
                    (worst ? '<span>最怕 <b>' + worst + '</b></span>' : '') +
                '</div>' +
                holes.map(function (r) {
                    return '<div class="tm-bar-row">' +
                        '<span class="tm-chip type-' + r.atk + '">' + types[r.atk].zh + '</span>' +
                        '<span class="tm-bar">' +
                            '<i class="tm-seg is-w4" style="width:' + (r.w4 / total * 100) + '%"></i>' +
                            '<i class="tm-seg is-w2" style="width:' + (r.w2 / total * 100) + '%"></i>' +
                        '</span>' +
                        '<span class="tm-count">' + r.weak + '<small>/' + total + '</small></span>' +
                        '<span class="tm-hits">' +
                            r.hits.map(function (i) { return CIRCLED[i]; }).join('') +
                        '</span>' +
                    '</div>';
                }).join('') +
                (safe.length
                    ? '<div class="tm-safe">全队都不怕：' + safe.map(function (r) {
                        return '<span class="tm-chip type-' + r.atk + '">' + types[r.atk].zh + '</span>';
                    }).join('') + '</div>'
                    : '');
        }

        listEl.addEventListener('change', function (e) {
            var sel = e.target.closest('.tm-type');
            if (!sel) return;
            var i = +sel.getAttribute('data-i');
            if (!team[i]) return;
            var first = sel.dataset.slot === '0';
            if (sel.value === (first ? team[i].b : team[i].a)) sel.value = '';
            team[i][first ? 'a' : 'b'] = sel.value;
            syncOptions(sel.closest('.tm-row'), team[i]);
            sel.className = 'tm-type' + (sel.value ? ' is-set type-' + sel.value : '');
            update();
        });

        listEl.addEventListener('click', function (e) {
            var del = e.target.closest('.tm-del');
            if (!del) return;
            team.splice(+del.getAttribute('data-i'), 1);
            if (!team.length) team.push({ a: '', b: '' });   // 至少留一行
            renderRows();
            update();
        });

        if (addEl) {
            addEl.addEventListener('click', function () {
                if (team.length >= TEAM_MAX) return;
                team.push({ a: '', b: '' });
                renderRows();
                update();
            });
        }

        renderRows();
        update();
    }

    return { decorateTypes, initTypeDual, initTeamChart, ensureTooltip, bindTypeTooltip };
})();

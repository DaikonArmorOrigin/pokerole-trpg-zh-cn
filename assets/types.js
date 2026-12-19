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

    // 正文属性提示使用第四章的伤害修正。
    function ttLabel(text, mult) {
        return '<span class="tt-label">' + text + '<b>' + mult + '</b></span>';
    }

    // 上「进攻」下「防守」分开写：火既克制钢、又抗钢，
    // 混在一起列读者会以为是同一件事
    function typeTooltipHtml(key) {
        var d = window.POKE_TYPES[key];
        return '<div class="tt-title">⚔️ ' + d.zh + '</div>' +
            '<div class="tt-sec">进攻 · 打别人</div>' +
            '<div class="tt-row tt-strong">' + ttLabel('克制', '+1') +
                '<div class="tt-tags">' + tags(d.strong) + '</div></div>' +
            '<div class="tt-sec tt-sec-def">防守 · 被打</div>' +
            '<div class="tt-row tt-weak">' + ttLabel('弱点', '+1') +
                '<div class="tt-tags">' + tags(d.weak) + '</div></div>' +
            '<div class="tt-row tt-resist">' + ttLabel('抗性', '−1') +
                '<div class="tt-tags">' + tags(d.resist) + '</div></div>' +
            '<div class="tt-row tt-immunity">' + ttLabel('免疫', '') +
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

    // 以净弱点数表示相克，免疫单独处理。两种显示方式共用同一份关系。
    const types = window.POKE_TYPES;
    const order = ['normal','bug','dark','dragon','electric','fairy','fight','fire','flying',
        'ghost','grass','ground','ice','poison','psychic','rock','steel','water'];
    const names = Object.fromEntries(order.map(k => [k, types[k].zh]));
    const label = k => k === 'fight' ? 'Fighting' : k[0].toUpperCase() + k.slice(1);
    const chip = k => '<span class="tc-chip type-' + k + '">' + names[k] + '</span>';
    const groups = [
        [3,'三重弱点','is-x8'], [2,'双重弱点','is-x4'], [1,'弱点','is-x2'],
        [-1,'抗性','is-half'], [-2,'双重抗性','is-quarter'], [-3,'三重抗性','is-eighth'],
        [null,'免疫','is-zero'], [0,'一般','is-neutral']
    ];
    function matchup(atk, defs) {
        let score = 0;
        for (const key of new Set(defs.filter(Boolean))) {
            const def = types[key];
            if (def.immunity.includes(names[atk])) return null;
            if (def.weak.includes(names[atk])) score++;
            if (def.resist.includes(names[atk])) score--;
        }
        return score;
    }
    function amount(score, game) {
        if (score === null) return game ? '0×' : '免疫';
        if (game) return (score < 0 ? '1/' + 2 ** -score : 2 ** score) + '×';
        if (Math.abs(score) === 3) return '待裁定';
        return score > 0 ? '+' + score : score < 0 ? '−' + -score : '±0';
    }
    function tone(score) {
        return score === null ? 'immune' : score > 0 ? 'weak' : score < 0 ? 'resist' : '';
    }
    function options(empty) {
        return '<option value="">' + empty + '</option>' + order.map(k =>
            '<option value="' + k + '">' + names[k] + '</option>').join('');
    }
    function picker(grid, quick) {
        grid.innerHTML = order.map(k => '<button type="button" data-type="' + k +
            '" aria-pressed="false" class="' + (quick ? 'tc-type' : 'td-chip') + ' type-' + k +
            '">' + names[k] + (quick ? '<small lang="en">' + label(k) + '</small>' : '') + '</button>').join('');
    }
    function relationRow(title, score, keys, game, cls = '') {
        const value = score === null && !game ? '' : amount(score, game);
        return '<div class="td-row ' + tone(score) + ' ' + cls + '"><b>' + title + ' ' + value +
            '</b><div>' + (keys.length ? keys.map(chip).join('') : '无') + '</div></div>';
    }
    function setupQuick(refresh) {
        const grid = $('#tcGrid');
        let selected = 'fire';
        picker(grid, true);
        grid.addEventListener('click', event => {
            const button = event.target.closest('[data-type]');
            if (button) { selected = button.dataset.type; refresh(); }
        });
        return game => {
            $$('button', grid).forEach(b => b.setAttribute('aria-pressed', b.dataset.type === selected));
            const column = attack => {
                const scores = k => attack ? matchup(selected,[k]) : matchup(k,[selected]);
                const title = attack ? '招式进攻' : '自身防守';
                const labels = attack ? ['克制', '被抵抗', '无效'] : ['弱点', '抗性', '免疫'];
                return '<div><div class="tc-sub">' + chip(selected) + title + '</div>' +
                    [1,-1,null].map((v,i) => relationRow(labels[i], v, order.filter(k => scores(k) === v), game)).join('') + '</div>';
            };
            $('#tcRelations').innerHTML = column(true) + column(false);
        };
    }

    function setupDual(refresh) {
        const box = $('#typeDual'), grid = $('#tdPicker'), attack = $('#tdAttack'), third = $('#tdThird');
        const slots = ['', '', ''];
        let next = 0;
        const count = () => third.checked ? 3 : 2;
        picker(grid, false);
        attack.innerHTML = options('查看全部属性');
        attack.onchange = refresh;
        third.onchange = () => {
            slots[2] = '';
            next = third.checked && slots[0] && slots[1] ? 2 : slots.slice(0,2).findIndex(k => !k);
            if (next < 0) next = 0;
            refresh();
        };
        box.addEventListener('click', event => {
            const b = event.target.closest('button');
            if (!b) return;
            if (b.dataset.type) {
                const key = b.dataset.type;
                if (slots.includes(key)) {
                    next = slots.indexOf(key);
                    slots[next] = '';
                } else {
                    slots[next] = key;
                    const gap = slots.slice(0, count()).indexOf('');
                    next = gap >= 0 ? gap : (next + 1) % count();
                }
            } else if (b.dataset.slot != null) {
                next = +b.dataset.slot;
                slots[next] = '';
            } else if (b.id === 'tdSwap') {
                [slots[0], slots[1]] = [slots[1], slots[0]];
            } else if (b.id === 'tdReset') {
                slots.fill('');
                next = 0;
                attack.value = '';
                third.checked = false;
            }
            refresh();
        });

        return game => {
            const defs = slots.filter(Boolean);
            $$('.td-slot', box).forEach((b,i) => {
                const k = slots[i];
                b.hidden = i >= count();
                b.className = 'td-slot' + (k ? ' type-' + k : '') + (i === next ? ' active-slot' : '');
                b.textContent = k ? names[k] + ' ×' : '属性' + '一二三'[i];
                b.setAttribute('aria-label', '防守属性' + (i+1) + (k ? '，清除' + names[k] : '，待选择'));
            });
            $$('button', grid).forEach(b => b.setAttribute('aria-pressed', slots.includes(b.dataset.type)));
            $('#tdSwap').disabled = !slots[0] || !slots[1];
            $('#tdReset').disabled = !defs.length && !attack.value && !third.checked;
            const output = $('#tdResult');
            if (!defs.length) {
                output.textContent = '先选防守属性。选两个可查看双属性的弱点和抗性。';
                return;
            }
            const atk = attack.value;
            let html = '';
            if (atk) {
                const v = matchup(atk, defs);
                const result = !game && Math.abs(v) === 3 ? '由叙事者裁定' :
                    (!game && v !== null ? '伤害 ' : '') + amount(v,game);
                const effect = v === null ? '没有效果' : ['效果相当不好','效果不好','效果一般','效果绝佳','效果无比绝佳'][v+2];
                const breakdown = defs.map(k => names[k] + ' ' + amount(matchup(atk,[k]),game)).join(' · ');
                html = '<div class="td-match ' + tone(v) + '"><div>' + chip(atk) + ' → ' +
                    defs.map(chip).join(' + ') + '</div><strong>' + result + '</strong><small>' +
                    (effect ? effect + ' · ' : '') + breakdown +
                    (v === null ? '，免疫优先' : '') + '</small></div>';
            }
            const rows = groups.map(([score,title,cls]) => {
                const keys = order.filter(k => matchup(k,defs) === score);
                if (!keys.length && (Math.abs(score) >= 2 || score === 0)) return '';
                return relationRow(title, score, keys, game, cls);
            }).join('');
            const note = defs.length === 3 && !game ?
                '<div class="tc-note">第三属性按弱点与抗性抵消后计入。规则表未列三重修正，超出 ±2 时由叙事者裁定。</div>' : '';
            output.innerHTML = html + rows + note;
        };
    }

    // 仅读取角色卡背面的自由文本属性，不写入角色卡。
    function readCards() {
        const cards = JSON.parse(localStorage.getItem('poketrpg.sheets.v1') || '{}');
        const aliases = new Map();
        for (const key of order) {
            for (const text of [names[key], label(key).toLowerCase(), key]) aliases.set(text, key);
        }
        const team = [], preview = [];
        for (let i = 0; i < 6; i++) {
            const raw = cards?.['pb@' + i]?.type;
            if (typeof raw !== 'string' || !raw.trim()) continue;
            const keys = raw.trim().toLowerCase().split(/[\s,，、\/／+＋·&|]+/).map(part =>
                aliases.get(part.replace(/(属性|系)$/, '')));
            if (keys.length > 2 || keys.includes(undefined) || keys[0] === keys[1]) {
                preview.push('第 ' + (i+1) + ' 只　无法识别，跳过');
                continue;
            }
            team.push({a:keys[0], b:keys[1] || ''});
            preview.push('第 ' + (i+1) + ' 只　' + keys.map(k => names[k]).join(' / '));
        }
        return { team, preview };
    }

    function setupTeam(refresh) {
        const store = window.Book.storage('type-team');
        const list = $('#tmList'), add = $('#tmAdd'), saved = $('#tmSaved'), notice = $('#tmNotice');
        const empty = () => ({ a:'', b:'' });
        const data = store.read();
        let team = Array.isArray(data) && data.length && data.length <= 6 &&
            data.every(m => m && [m.a,m.b].every(k => k === '' || order.includes(k)) && (!m.a || m.a !== m.b))
            ? data : [empty()];
        saved.textContent = '自动保存在本机';
        function sync(row, member) {
            $$('select', row).forEach((select, i) => {
                const value = i ? member.b : member.a;
                select.value = value;
                select.className = 'tm-type' + (value ? ' type-' + value : '');
                for (const opt of select.options) opt.disabled = !!opt.value && opt.value === (i ? member.a : member.b);
            });
        }
        function render() {
            list.innerHTML = team.map((m,i) => {
                const name = '第 ' + (i+1) + ' 只';
                return '<div class="tm-row" data-i="' + i + '"><b>' + (i+1) + '</b>' +
                    '<select data-field="a" aria-label="' + name + '的第一属性">' + options('选属性') + '</select>' +
                    '<select data-field="b" aria-label="' + name + '的第二属性">' + options('单属性') + '</select>' +
                    '<button type="button" aria-label="删除' + name + '">×</button></div>';
            }).join('');
            $$('.tm-row', list).forEach((row,i) => sync(row,team[i]));
            add.disabled = team.length >= 6;
            add.textContent = add.disabled ? '已满 6 只' : '＋ 添加一只';
        }
        function commit() {
            notice.textContent = '';
            saved.textContent = store.write(team) ? '已保存在本机' : '仅本次会话有效';
            refresh();
        }
        list.onchange = e => {
            const el = e.target, row = el.closest('.tm-row'), member = team[row.dataset.i];
            member[el.dataset.field] = el.value;
            sync(row,member);
            commit();
        };
        list.onclick = e => {
            if (!e.target.closest('button')) return;
            team.splice(+e.target.closest('.tm-row').dataset.i, 1);
            if (!team.length) team.push(empty());
            render();
            commit();
        };
        add.onclick = () => {
            if (team.length >= 6) return;
            team.push(empty());
            render();
            commit();
            $('select', list.lastElementChild).focus({preventScroll:true});
        };
        $('#tmImport').onclick = () => {
            let cards;
            try { cards = readCards(); }
            catch { notice.textContent = '无法读取本机角色卡，仍可手动选择属性。'; return; }
            if (!cards.team.length) {
                notice.textContent = '未找到可用属性。请在本机宝可梦角色卡背面填写，例如「火 / 飞行」。';
                return;
            }
            notice.replaceChildren();
            const message = document.createElement('div');
            message.textContent = cards.preview.join('　');
            const use = document.createElement('button'), cancel = document.createElement('button');
            use.textContent = '用这 ' + cards.team.length + ' 只替换分析队伍';
            cancel.textContent = '取消';
            use.onclick = () => { team = cards.team; render(); commit(); };
            cancel.onclick = () => notice.replaceChildren();
            notice.append(message, use, cancel);
        };
        render();
        return game => {
            const output = $('#tmResult');
            const members = team.map((m,i) => ({ i:i+1, defs:[m.a,m.b].filter(Boolean) })).filter(m => m.defs.length);
            if (!members.length) {
                output.textContent = '为队员选择属性后，查看 18 种招式对全队的伤害修正和可换上的队员。';
                return;
            }
            const rows = order.map(k => {
                const values = members.map(m => matchup(k,m.defs));
                const risk = values.reduce((total,v) => total + Math.max(0,v),0);
                return { k, values, risk };
            }).sort((a,b) => b.risk - a.risk);
            const summary = rows.filter(r => r.risk === rows[0].risk && r.risk).map(r => {
                const indexes = predicate => members.filter((m,i) => predicate(r.values[i])).map(m => m.i + ' 号').join('、');
                const weak = indexes(v => v > 0);
                const safe = indexes(v => v === null || v < 0);
                return '<div>' + chip(r.k) + '<span>' + weak + ' 怕此属性</span><b>' +
                    (safe ? safe + ' 可抵抗或免疫' : '无人抵抗或免疫') + '</b></div>';
            }).join('');
            const cells = rows.map(r => '<tr><th scope="row">' + chip(r.k) + '</th>' +
                r.values.map((v,i) => '<td class="' + tone(v) + (Math.abs(v) === 2 ? ' double' : '') +
                    '" title="' + names[r.k] + ' → ' + members[i].i + ' 号 · ' + amount(v,game) + '">' +
                    amount(v,game) + '</td>').join('') + '</tr>').join('');
            output.innerHTML = '<div class="tc-sub">重点防范</div><div class="tm-risk">' + summary +
                '</div><div class="tc-note">按弱点数量排序，双重弱点计两份。列号对应上方队员，空位不参与计算。</div>' +
                '<table class="tm-heat"><thead><tr><th scope="col">招式</th>' +
                members.map(m => '<th scope="col">' + m.i + ' 号</th>').join('') +
                '</tr></thead><tbody>' + cells + '</tbody></table>';
        };
    }

    function initTypeChart() {
        const tabs = $('#tcTabs');
        if (!tabs || tabs.dataset.ready) return;
        tabs.dataset.ready = '1';
        const panels = $$('.type-studio');
        const units = window.Book.storage('type-units');
        let game = units.read() === 'game';
        const renderers = [setupQuick(refresh), setupDual(refresh), setupTeam(refresh)];
        // 保留原小节的 ID，搜索和第四章的直达链接也能选中对应工具。
        const buttons = panels.map((panel,i) => {
            const heading = panel.previousElementSibling;
            const tab = document.createElement('button');
            tab.type = 'button';
            tab.id = heading.id;
            tab.textContent = ['属性速查','相克计算','队伍分析'][i];
            tab.setAttribute('role','tab');
            tab.setAttribute('aria-controls',panel.id);
            panel.setAttribute('role','tabpanel');
            panel.setAttribute('aria-labelledby',tab.id);
            heading.remove();
            tabs.append(tab);
            tab.onclick = () => {
                history.replaceState(null, '', '#/typechart?id=' + encodeURIComponent(tab.id));
                activate(i);
            };
            return tab;
        });
        function refresh() {
            $$('#tcUnits button').forEach(b => b.setAttribute('aria-pressed', (b.dataset.unit === 'game') === game));
            $('#tcRule').textContent = game ? '倍率仅作电子游戏参考，跑团请切换到 TRPG 修正。' :
                '修正加在总伤害上。伤害骰零成功时不加弱点伤害。免疫针对物理和特殊攻击。';
            renderers.forEach((fn,i) => { if (!panels[i].hidden) fn(game); });
        }
        function activate(index) {
            buttons.forEach((b,i) => {
                b.setAttribute('aria-selected', i === index);
                b.tabIndex = i === index ? 0 : -1;
                panels[i].hidden = i !== index;
            });
            refresh();
        }
        tabs.onkeydown = e => {
            let i = buttons.indexOf(e.target);
            if (e.key === 'ArrowRight') i++;
            else if (e.key === 'ArrowLeft') i--;
            else if (e.key === 'Home') i = 0;
            else if (e.key === 'End') i = buttons.length-1;
            else return;
            e.preventDefault();
            const button = buttons[(i + buttons.length) % buttons.length];
            button.click();
            button.focus();
        };
        $('#tcUnits').onclick = e => {
            if (!e.target.dataset.unit) return;
            game = e.target.dataset.unit === 'game';
            units.write(game ? 'game' : 'trpg');
            refresh();
        };
        const id = new URLSearchParams(location.hash.split('?')[1]).get('id');
        activate(Math.max(0,buttons.findIndex(b => b.id === id)));
    }

    return { decorateTypes, initTypeChart, ensureTooltip, bindTypeTooltip };
})();

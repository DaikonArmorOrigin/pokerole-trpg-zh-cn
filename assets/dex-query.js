/* 第八章。查询和遭遇共用图鉴卡，保留原卡与全部锚点供进化链、搜索和收藏跳转。 */
(() => {
    'use strict';
    const { $, $$, wild } = window.Book;
    const normalize = s => s.normalize('NFKC').toLowerCase().trim();
    const terms = s => normalize(s).split(/\s+/).filter(Boolean);
    const link = el => ({name: el.textContent, href: el.getAttribute('href')});
    const state = { types: [], filters: {} };

    function readCards(root) {
        // 和 catalog.js 的展开表格共用等级、属性、招式三元组，不展开 2.5 万行表格。
        const cells = Array.from($('#dex-cells', root).content.children, cell => ({
            name: cell.textContent, href: $('a', cell)?.getAttribute('href')
        }));
        return $$('.cat-d', root).map(el => {
            const heading = el.previousElementSibling;
            const [number, region] = $('.cat-band strong', el).textContent.split(' ');
            const scores = $$('.cat-stats b', el).map(b => b.textContent.split('/').map(Number));
            const rank = wild.ranks.indexOf($('.cat-band .cat-symbol', el).textContent);
            const legend = $('[data-legend]', el)?.dataset.legend || '';
            const abilities = $$('.cat-profile a[href*="10-abilities"]', el).map(link);
            const ids = $('[data-learnset]', el).dataset.learnset.split(' ');
            const learnset = [];
            for (let i = 0; i < ids.length; i += 3) {
                learnset.push({rank: wild.ranks.indexOf(cells[ids[i]].name),
                    type: cells[ids[i + 1]].name, ...cells[ids[i + 2]]});
            }
            const title = heading.textContent.trim();
            const abilityNames = abilities.map(a => a.name).join(' ');
            const moveNames = $('details span[hidden]', el).textContent;
            return {
                id: heading.id, label: number + ' ' + title, number, region, rank, legend, scores, abilities, learnset,
                image: $('.cat-profile img', el).getAttribute('src'),
                hp: Number($('.cat-band b', el).textContent.match(/\d+/)[0]),
                types: $$('.cat-band .zh', el).map(t => t.textContent),
                initial: !!$('[aria-label="最初的伙伴"]', el),
                stage: $$('.cat-profile dt', el).find(dt => dt.textContent === '进化阶段').nextElementSibling.textContent,
                rarity: wild.rarity(scores, rank),
                keywords: normalize([title, $('[lang=en]', el).textContent, abilityNames, moveNames, legend].join(' ')),
                abilityNames: abilities.map(a => normalize(a.name)), moveNames: learnset.map(m => normalize(m.name))
            };
        });
    }

    window.Book.initDex = root => {
        const form = $('.dex-lookup', root);
        if (!form || form.dataset.ready) return;
        form.dataset.ready = '1';
        const cards = readCards(root);
        form.innerHTML = `
            <div class="mq-title"><strong>图鉴查询器</strong><button class="mq-reset" type="button">重置条件</button></div>
            <div class="mq-fields">
                <label>查找宝可梦<input name="keyword" aria-label="查找宝可梦" type="search" placeholder="编号、中英文名、特性或招式"></label>
                <label>图鉴地区<select name="region"><option value="">不限</option></select></label>
                <label>建议等级<select name="rank"><option value="">不限</option></select></label>
                <label>传说等级<select name="legend"><option value="">不限</option></select></label>
                <label>进化阶段<select name="stage"><option value="">不限</option></select></label>
            </div>
            <div class="move-filter">
                <div class="mq-mode">属性<select name="mode" aria-label="属性匹配方式">
                    <option value="all">全部符合</option><option value="any">任一符合</option>
                </select></div>
                <div role="group" aria-label="宝可梦属性"></div>
            </div>
            <div class="mq-fields dex-more">
                <label>特性<input name="ability" list="dex-abilities" placeholder="输入或选择"></label>
                <label>可学招式<input name="move" list="dex-moves" placeholder="用空格分隔"></label>
                <label>属性数量<select name="count"><option value="">不限</option><option value="1">单属性</option><option value="2">双属性</option></select></label>
                <label class="dex-initial"><input type="checkbox" name="initial">最初的伙伴</label>
            </div>
            <datalist id="dex-abilities"></datalist><datalist id="dex-moves"></datalist>
            <div class="move-summary"><span role="status"></span><button type="submit">查看结果 ↓</button></div>
            <div class="dex-results"></div>`;
        const fields = form.elements;
        function options(select, names) {
            select.append(...Array.from(new Set(names), name => new Option(name)));
        }
        options(fields.region, cards.map(c => c.region));
        options(fields.rank, wild.ranks);
        options(fields.legend, ['英雄级', '守护者级', '半神级', '神明级', '初生级', '原初存在']);
        options(fields.stage, cards.map(c => c.stage));
        function suggestions(list, names) {
            options(list, names);
            const known = new Set(names.map(normalize));
            // 选中完整名称时精确匹配，输入片段时仍能逐字缩小范围。
            return (names, term) => known.has(term) ? names.includes(term) : names.some(n => n.includes(term));
        }
        const hasAbility = suggestions($('#dex-abilities', form), cards.flatMap(c => c.abilities.map(a => a.name)));
        const hasMove = suggestions($('#dex-moves', form), cards.flatMap(c => c.learnset.map(m => m.name)));
        const group = $('.move-filter [role=group]', form);
        const selected = new Set(state.types);
        for (const [key, {zh}] of Object.entries(window.POKE_TYPES)) {
            const button = document.createElement('button');
            button.className = 'type-' + key;
            button.type = 'button';
            button.textContent = button.value = zh;
            button.onclick = () => {
                if (selected.has(zh)) selected.delete(zh);
                else selected.add(zh);
                apply();
            };
            group.append(button);
        }
        for (const [name, value] of Object.entries(state.filters)) fields[name].value = value;
        fields.initial.checked = !!state.initial;
        const updatePool = wild.init($('.wild-generator', root), cards);
        const results = $('.dex-results', form);
        const reset = $('.mq-reset', form);
        const jump = $('[type=submit]', form);
        function apply() {
            state.filters = Object.fromEntries(new FormData(form));
            state.initial = fields.initial.checked;
            const {keyword, region, stage, rank, legend, ability, move, count, mode} = state.filters;
            const words = terms(keyword), abilities = terms(ability), moves = terms(move);
            const types = state.types = [...selected];
            for (const button of group.children) button.setAttribute('aria-pressed', selected.has(button.value));
            const active = !!(words.length || region || stage || rank || legend || abilities.length || moves.length ||
                count || types.length || state.initial);
            const matches = cards.filter(c =>
                (!region || region === c.region) && (!stage || stage === c.stage) &&
                (!legend || legend === c.legend) && (!rank || rank === wild.ranks[c.rank]) && (!state.initial || c.initial) &&
                (!count || c.types.length === Number(count)) &&
                (!types.length || (mode === 'all' ? types.every(t => c.types.includes(t)) : types.some(t => c.types.includes(t)))) &&
                words.every(t => /^#?\d+$/.test(t) ? c.number === '#' + t.replace('#', '').padStart(3, '0') : c.keywords.includes(t)) &&
                abilities.every(t => hasAbility(c.abilityNames, t)) && moves.every(t => hasMove(c.moveNames, t)));
            $('[role=status]', form).textContent = matches.length
                ? (active ? '找到 ' : '全部 ') + matches.length + ' 张卡' : '没有符合条件的宝可梦，请减少筛选条件。';
            reset.disabled = !active && mode === 'all';
            jump.disabled = !matches.length;
            jump.textContent = active ? '查看首张 ↓' : '浏览图鉴 ↓';
            results.replaceChildren(...(active ? matches.map(c => {
                const a = document.createElement('a');
                a.href = '#/08-pokedex?id=' + encodeURIComponent(c.id);
                a.textContent = c.label;
                return a;
            }) : []));
            results.scrollTop = 0;
            updatePool(matches, active);
        }
        form.addEventListener('input', e => { if (!e.isComposing) apply(); });
        form.addEventListener('compositionend', apply);
        reset.onclick = () => {
            form.reset();
            selected.clear();
            apply();
        };
        form.onsubmit = e => {
            e.preventDefault();
            if (results.firstElementChild) results.firstElementChild.click();
            else if (!jump.disabled) window.Book.navigation.anchorSettle(cards[0].id);
        };
        apply();
    };
})();

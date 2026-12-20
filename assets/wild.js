/* 第二章「等级一览」、第三章「创建宝可梦」、第五章收服表与第六章招式上限。
 * 等级用数组下标表示，图鉴的建议等级与 ST 指定的实际等级分开。 */
window.Book.wild = (() => {
    'use strict';
    const ranks = ['入门级', '新手级', '正式级', '资深级', '专家级', '精英级', '大师级', '冠军级'];
    const points = [0, 2, 4, 6, 8, 10, 10, 14];
    const skillPoints = [5, 10, 14, 17, 19, 20, 22, 25];
    const capture = [3, 4, 6, 8, 9, 10];
    const stats = ['力量', '敏捷', '耐力', '特攻', '洞察'];
    const social = ['强壮', '帅气', '美丽', '可爱', '聪明'];
    const skills = ['斗殴', '制导', '冲抵', '闪避', '警觉', '运动', '生存', '潜行', '取悦', '礼仪', '威吓', '表演'];
    const natures = '固执 害羞 大胆 勇敢 温和 慎重 坦率 温顺 勤奋 急躁 淘气 爽朗 乐天 怕寂寞 慢吞吞 内敛 天真 顽皮 冷静 浮躁 马虎 悠闲 自大 认真 胆小'.split(' ');
    const pick = list => list[Math.floor(Math.random() * list.length)];

    // 第十二章按图鉴中五项基础能力是否全部填满判定，和进化阶段无关。
    function rarity(scores, suggested) {
        if (!scores.every(([start, limit]) => start === limit)) return '';
        return suggested >= 6 ? '传说' : '幻之';
    }

    function distribute(labels, scores, budget) {
        const values = scores.map(([start]) => start);
        const available = labels.map((_, i) => i).filter(i => values[i] < scores[i][1]);
        while (budget && available.length) {
            const i = pick(available);
            values[i]++;
            budget--;
            if (values[i] === scores[i][1]) available.splice(available.indexOf(i), 1);
        }
        return Object.fromEntries(labels.map((label, i) => [label, values[i]]));
    }

    function generate(card, rank, defense) {
        const firstRank = Math.min(...card.learnset.filter(m => m.rank >= 0).map(m => m.rank));
        if (rank === 'random') {
            const start = Number.isFinite(firstRank) ? firstRank : 0;
            rank = start + Math.floor(Math.random() * (ranks.length - start));
        }
        const limits = card.scores.map(([base, max]) =>
            [base, card.rarity ? Infinity : max + (rank === 7 ? 2 : 0)]);
        const base = distribute(stats, limits, points[rank]);
        const traits = distribute(social, social.map(() => [1, 5]), points[rank]);
        const trained = distribute(skills, skills.map(() => [0, Math.min(rank + 1, 5)]), skillPoints[rank]);
        const unspent = points[rank] - card.scores.reduce((sum, [start], i) => sum + base[stats[i]] - start, 0);
        const bonus = rank >= 6 ? 3 : 0;
        const { 敏捷, 耐力, 洞察 } = base;
        const combat = {
            HP: card.hp + (defense === 'insight' ? 洞察 : 耐力) + bonus,
            意志: 洞察 + 3 + bonus,
            物防: 耐力 + bonus,
            特防: (defense === 'same' ? 耐力 : 洞察) + bonus,
            基础先攻: 敏捷 + trained.警觉 + bonus
        };
        const pool = card.learnset.filter(m => m.rank >= 0 && m.rank <= rank);
        const choices = [...new Set(pool.map(m => m.name))];
        const moves = [];
        while (choices.length && moves.length < 洞察 + 3) {
            moves.push(choices.splice(Math.floor(Math.random() * choices.length), 1)[0]);
        }
        return { id: card.id, rank, defense, nature: pick(natures), ability: pick(card.abilities)?.name || '原书未注明',
            combat, base, traits, trained, moves, unspent, firstRank, capture: capture[rank] };
    }
    // 只保留本次阅读的遭遇数据，切到招式或特性再返回时不重新掷骰。
    const state = { party: [], settings: {} };
    const { $, $$ } = window.Book;
    const values = group => Object.entries(group).filter(([, n]) => n).map(([k, n]) => k + ' ' + n).join('　');
    function notes(mon) {
        const lines = [];
        if (mon.rank >= 6) lines.push('技能掷骰 +2 骰，衍生数值已计入大师级奖励。');
        if (mon.unspent) lines.push('已达能力极限，剩余 ' + mon.unspent + ' 点未分配。');
        if (!mon.moves.length) lines.push(Number.isFinite(mon.firstRank)
            ? '该等级没有可确认的招式，图鉴中最早可在' + ranks[mon.firstRank] + '习得。' : '图鉴中没有标明等级的招式。');
        return lines.join(' ');
    }
    function describe(mon, card) {
        return [card.label + '　' + card.types.join('／') + '　' + ranks[mon.rank] + '　' + mon.nature,
            values(mon.combat), '基础能力　' + values(mon.base), '技能　' + values(mon.trained),
            '社交能力　' + values(mon.traits), '特性　' + mon.ability,
            '招式　' + (mon.moves.join('、') || '无'), mon.capture && '收服需 ' + mon.capture + ' 个成功',
            notes(mon)].filter(Boolean).join('\n');
    }

    function reference({name, href}) {
        if (!href) return name;
        const a = document.createElement('a');
        a.href = href;
        a.textContent = name;
        return a;
    }

    function renderCard(mon, card, index, refresh) {
        const item = document.createElement('section');
        item.className = 'wild-card';
        item.innerHTML = `
            <div class="wild-head"><img alt="" data-no-zoom>
                <div><strong></strong><div class="wild-meta"></div></div>
                <button type="button" class="wild-reroll">重掷个体</button>
            </div>
            <div class="wild-combat"></div>
            <div class="wild-info">
                <div><b>基础能力</b> ${values(mon.base)}</div>
                <div><b>技能</b> ${values(mon.trained)}</div>
                <div><b>社交能力</b> ${values(mon.traits)}</div>
                <div class="wild-ability"><b>特性</b> </div>
                <div class="wild-moves"><b>招式</b> </div>
            </div>
            <div class="wild-note"></div>
            <details><summary>调整特性与招式</summary><div class="wild-edit"></div></details>`;
        $('img', item).src = card.image;
        $('strong', item).append(reference({name: card.label, href: '#/08-pokedex?id=' + encodeURIComponent(card.id)}));
        const meta = $('.wild-meta', item);
        meta.textContent = [ranks[mon.rank], card.types.join('／'), mon.nature].join(' · ');
        if (mon.capture) {
            const capture = document.createElement('span');
            capture.textContent = '收服需 ' + mon.capture + ' 个成功';
            meta.append(' · ', capture);
        }
        $('.wild-reroll', item).onclick = () => {
            state.party[index] = generate(card, mon.rank, mon.defense);
            refresh(index);
        };
        for (const [key, n] of Object.entries(mon.combat)) {
            const cell = document.createElement('span');
            cell.innerHTML = key + '<b>' + n + '</b>';
            $('.wild-combat', item).append(cell);
        }
        $('.wild-note', item).textContent = notes(mon);
        const edit = $('.wild-edit', item);
        function choice(label, options, current, change) {
            const field = document.createElement('label');
            const select = document.createElement('select');
            for (const option of options) {
                const text = option.type ? option.name + '（' + option.type + '）' : option.name;
                select.add(new Option(text, option.name));
            }
            select.value = current;
            select.disabled = options.length <= 1;
            select.onchange = () => {
                const index = Array.from(edit.children).indexOf(field);
                change(select.value);
                updateChoices();
                $('select', edit.children[index])?.focus();
            };
            field.append(label, select);
            edit.append(field);
        }
        const eligible = card.learnset.filter(m => m.rank >= 0 && m.rank <= mon.rank);
        const pool = [...new Map(eligible.map(m => [m.name, m])).values()];
        function updateChoices() {
            const ability = $('.wild-ability', item);
            ability.replaceChildren($('b', ability), ' ', reference(card.abilities.find(a => a.name === mon.ability) || {name: mon.ability}));
            const moves = $('.wild-moves', item);
            moves.replaceChildren($('b', moves));
            edit.replaceChildren();
            if (card.abilities.length) choice('特性', card.abilities, mon.ability, name => mon.ability = name);
            mon.moves.forEach((name, i) => {
                const move = pool.find(m => m.name === name);
                const entry = document.createElement('span');
                entry.append(reference(move), '（' + move.type + '）');
                moves.append(' ', entry);
                choice('招式 ' + (i + 1), pool.filter(m => m.name === name || !mon.moves.includes(m.name)),
                    name, next => mon.moves[i] = next);
            });
            if (!mon.moves.length) moves.append(' 无');
        }
        updateChoices();
        return item;
    }

    function init(form, cards) {
        form.innerHTML = `
            <div class="mq-title"><strong>ST 野外遭遇</strong><a href="#/08-pokedex?id=图鉴查询">调整图鉴筛选 ↑</a></div>
            <div class="mq-fields">
                <label>宝可梦<select name="species"></select></label>
                <label>遭遇等级<select name="level"><option value="">按图鉴建议</option><option value="random">随机等级</option></select></label>
                <label>抽取范围<select name="scope"><option value="normal">常规遭遇</option><option value="all">全部形态</option>
                    <option value="rare">仅传说与幻之</option><option value="传说">仅传说</option><option value="幻之">仅幻之</option></select></label>
                <label>数量<select name="amount"></select></label>
            </div>
            <details class="wild-rules"><summary>防御方案与生成规则</summary>
                <label>防御方案<select name="defense">
                    <option value="split">双防用耐力／洞察，HP 加耐力</option>
                    <option value="same">双防都用耐力，HP 加耐力</option>
                    <option value="insight">双防用耐力／洞察，HP 加洞察</option>
                </select></label>
                <div>常规遭遇排除超级进化、牵绊变身和<a href="#/12-spirit?id=传说之战">传说与幻之</a>。后两类按图鉴五项能力全满判定，生成时不设基础能力极限。</div>
                <div>每只独立抽取，可遇到同种宝可梦。随机等级从能学会招式的最低等级起抽。按<a href="#/02-system-explained?id=等级一览">等级</a>分配点数，从当前及以下等级的招式中抽取，最多为洞察 + 3。跳过未标等级的招式。特性与招式效果由 ST 另行结算。</div>
            </details>
            <div class="move-summary"><span role="status"></span><button type="submit">随机生成</button></div>
            <div class="wild-party"></div>
            <div class="wild-actions" hidden><button type="button" class="wild-copy">复制遭遇</button>
                <button type="button" class="wild-clear">清空结果</button><span role="status"></span></div>
            <textarea readonly hidden aria-label="遭遇文本"></textarea>`;
        const f = form.elements;
        ranks.forEach((rank, i) => f.level.add(new Option(rank, i)));
        for (let i = 1; i <= 6; i++) f.amount.add(new Option(i + ' 只', i));
        for (const [key, value] of Object.entries(state.settings)) {
            if (key !== 'species') f[key].value = value;
        }
        const byId = new Map(cards.map(c => [c.id, c]));
        const party = $('.wild-party', form);
        const actions = $('.wild-actions', form);
        const message = $('[role=status]', actions);
        const fallback = $('textarea', form);
        const submit = $('[type=submit]', form);
        function refresh(focus) {
            fallback.hidden = true;
            message.textContent = '';
            actions.hidden = !state.party.length;
            const render = (mon, i) => renderCard(mon, byId.get(mon.id), i, refresh);
            if (focus == null) party.replaceChildren(...state.party.map(render));
            else {
                party.children[focus].replaceWith(render(state.party[focus], focus));
                $('.wild-reroll', party.children[focus]).focus({preventScroll:true});
            }
        }
        refresh();
        $('.wild-clear', form).onclick = () => {
            state.party = [];
            refresh();
            submit.focus();
        };
        $('.wild-copy', form).onclick = async () => {
            const text = state.party.map(mon => describe(mon, byId.get(mon.id))).join('\n\n');
            try {
                await navigator.clipboard.writeText(text);
                message.textContent = '已复制 ' + state.party.length + ' 只宝可梦';
            } catch {
                fallback.value = text;
                fallback.hidden = false;
                fallback.select();
                message.textContent = '请手动复制下方文本';
            }
        };
        let matches, filtered, pool;
        function update() {
            const scope = f.scope.value;
            pool = matches.filter(c => {
                if (scope === 'normal') return !c.rarity && !['超级进化', '牵绊变身'].includes(c.stage);
                if (scope === 'rare') return !!c.rarity;
                return scope === 'all' || scope === c.rarity;
            });
            const previous = f.species.value || state.settings.species;
            f.species.replaceChildren(new Option('随机宝可梦', ''), ...pool.map(c => new Option(c.label, c.id)));
            if (pool.some(c => c.id === previous)) f.species.value = previous;
            f.species.disabled = submit.disabled = !pool.length;
            $('.move-summary span', form).textContent = pool.length
                ? (filtered ? '筛选后' : '全图鉴') + ' · 可选 ' + pool.length + ' 张卡'
                : '没有可抽取的宝可梦，请调整图鉴筛选或抽取范围。';
            save();
        }
        function save() {
            state.settings = { species: f.species.value, level: f.level.value,
                scope: f.scope.value, amount: f.amount.value, defense: f.defense.value };
            submit.textContent = f.species.value ? '生成个体' : '随机生成';
        }
        form.onchange = e => {
            if (e.target === f.scope) update();
            else save();
            message.textContent = '';
            fallback.hidden = true;
        };
        form.onsubmit = event => {
            event.preventDefault();
            if (!pool.length) return;
            state.party = Array.from({length: Number(f.amount.value)}, () => {
                const card = byId.get(f.species.value) || pick(pool);
                const rank = f.level.value === '' ? card.rank : f.level.value === 'random' ? 'random' : Number(f.level.value);
                return generate(card, rank, f.defense.value);
            });
            refresh();
        };
        return (cards, active) => {
            matches = cards;
            filtered = active;
            update();
        };
    }
    return { ranks, rarity, generate, init };
})();

/* 第九章直接筛选已有卡片和标题，命中公式与图标标记来自招式源表。 */
window.Book.initMoveQuery = function (root, rebuild) {
    'use strict';
    const { $, $$ } = window.Book;
    const types = $('.move-filter', root);
    if (!types || types.closest('form')) return;
    const cards = $$('.cat-m', root).map(card => ({
        card,
        names: (card.previousElementSibling.textContent + ' ' + $('.cat-band [lang="en"]', card).textContent).toLowerCase(),
        categories: card.dataset.category.split('/'),
        power: card.dataset.power,
        rolls: card.dataset.rolls.split(' ').map(pair => pair.split(':')),
        tags: new Set(card.dataset.tags.split(' '))
    }));
    const intros = $$('.cat-type, .cat-maneuvers', root);
    const form = document.createElement('form');
    form.className = 'move-query';
    form.setAttribute('aria-label', '招式查询器');
    form.autocomplete = 'off';
    form.innerHTML = `
        <div class="mq-title"><strong>招式查询器</strong><button type="button" class="mq-reset">重置条件</button></div>
        <div class="mq-fields">
            <label>招式名称<input type="search" name="keyword" placeholder="中文名或英文名"></label>
            <label>类别<select name="category"><option value="">不限</option><option value="Physical">物理</option><option value="Special">特殊</option><option value="Support">变化</option></select></label>
            <label>威力<select name="power"><option value="">不限</option></select></label>
            <div>命中或行动掷骰<div class="mq-roll">
                <select name="stat" aria-label="命中或行动掷骰的能力"><option value="">任意能力</option></select> +
                <select name="skill" aria-label="命中或行动掷骰的技能"><option value="">任意技能</option></select>
            </div></div>
        </div>
        <div class="mq-targets"></div>
        <details class="mq-effects">
            <summary>效果图标 <span>可多选</span></summary>
            <div class="mq-mode">包含条件触发的图标</div>
        </details>
        <div class="move-summary"><span role="status"></span><button type="submit">查看结果 ↓</button></div>`;
    types.before(form);
    $('strong', types).textContent = '属性';
    $('.mq-fields', form).after(types);
    const fields = form.elements;
    const rolls = cards.flatMap(m => m.rolls);
    for (const [key, index] of [['stat', 0], ['skill', 1]]) {
        const choices = new Set(rolls.map(pair => pair[index]).filter(Boolean));
        for (const value of choices) fields[key].add(new Option(value));
    }
    const powers = new Set(cards.map(m => parseInt(m.power, 10)).filter(Number.isFinite));
    for (const n of [...powers].sort((a, b) => a - b)) fields.power.add(new Option(String(n)));
    fields.power.add(new Option('不定（*）', '*'));
    fields.power.add(new Option('无（-）', '-'));

    // 同一组内可以取交集或并集。不同组和上方各栏始终同时生效。
    function mode(name, label, initial) {
        const select = document.createElement('select');
        select.name = name;
        select.setAttribute('aria-label', label + '匹配方式');
        select.add(new Option('任一符合', 'any', initial === 'any', initial === 'any'));
        select.add(new Option('全部符合', 'all', initial === 'all', initial === 'all'));
        return select;
    }
    const targets = $('.mq-targets', form);
    targets.innerHTML = '<div class="mq-mode">招式目标</div>';
    $('.mq-mode', targets).append(mode('targetMode', '目标', 'any'));
    const effects = $('.mq-effects', form);
    $('.mq-mode', effects).append(mode('effectMode', '效果', 'all'));

    const badges = {
        '灼伤1级':'burn', '灼伤2级':'burn2', '灼伤3级':'burn3', '麻痹':'paralysis', '冰冻':'frozen',
        '中毒':'poison', '剧毒':'poison2', '睡眠':'sleep', '混乱':'confuse', '畏缩':'flinch',
        '着迷':'love', '禁用':'disabled', '治愈':'heal', '治愈异常':'heal', '伤害':'damage'
    };
    function options(parent, label, items) {
        const group = document.createElement('div');
        group.className = 'mq-options';
        group.setAttribute('role', 'group');
        group.setAttribute('aria-label', label);
        if (parent === effects) {
            const title = document.createElement('div');
            title.className = 'mq-subtitle';
            title.textContent = label;
            parent.append(title);
        }
        for (const [key, caption] of Object.entries(items)) {
            const option = document.createElement('label');
            const input = document.createElement('input');
            input.type = 'checkbox';
            input.name = parent === targets ? 'target' : 'effect';
            input.value = key;
            option.append(input);
            if (/^(tgt|mv|act|wx)-/.test(key)) {
                const img = document.createElement('img');
                img.alt = '';
                img.src = 'assets/img/' + key + '.webp';
                img.setAttribute('data-no-zoom', '');
                option.append(img);
            } else if (badges[key] || /[↑↓]$/.test(key)) {
                const badge = document.createElement('icon-frame');
                badge.className = badges[key] || (key.endsWith('↑') ? 'buff' : 'debuff');
                badge.setAttribute('aria-hidden', 'true');
                option.append(badge);
            }
            option.append(caption);
            group.append(option);
        }
        parent.append(group);
    }
    options(targets, '招式目标', {
        'tgt-self':'自身', 'tgt-ally':'单一友方', 'tgt-ally-all':'全体友方', 'tgt-foe':'单一目标',
        'tgt-foe-random':'随机敌方', 'tgt-foe-all':'全体敌人', 'tgt-area':'大范围',
        'tgt-battlefield':'对战场地', 'tgt-field-self':'己方场地', 'tgt-field-ally':'敌方场地'
    });
    options(effects, '异常状态与治愈', {
        '灼伤1级':'灼伤 1 级', '灼伤2级':'灼伤 2 级', '灼伤3级':'灼伤 3 级',
        '麻痹':'麻痹', '冰冻':'冰冻', '中毒':'中毒', '剧毒':'剧毒', '睡眠':'睡眠',
        '混乱':'混乱', '畏缩':'畏缩', '着迷':'着迷', '禁用':'定身法', '治愈异常':'治愈异常',
        '治愈':'定量治愈', 'mv-heal-basic':'基础治愈', 'mv-heal-complete':'完全治愈'
    });
    options(effects, '攻击方式与伤害', {
        'mv-ranged':'远程', 'mv-crit':'容易击中要害', 'mv-lethal':'致命伤害', 'mv-ongoing':'持续伤害',
        'mv-recoil':'反作用力', 'mv-never-miss':'无法闪避', 'mv-bite':'啃咬', 'mv-fist':'拳击',
        'mv-cutter':'切斩', 'mv-projectile':'球弹', 'mv-powder':'粉末', 'mv-sound':'声音', 'mv-wind':'风',
        '伤害':'固定伤害', '伤害骰+':'增加伤害骰', '伤害骰-':'减少伤害骰', '减伤':'减伤'
    });
    options(effects, '行动与场地', {
        'act-double':'双重行动', 'act-triple':'三重行动', 'act-successive':'连续行动',
        'mv-charge':'蓄力', 'mv-recharge':'充能', 'mv-rampage':'暴走', 'mv-vulnerable':'破绽',
        'mv-shield':'保护', 'mv-field':'力场护盾', 'mv-hazard':'入场陷阱', 'mv-out-of-range':'超出攻击范围',
        'mv-copy':'拷贝', 'mv-unique':'专属', '封锁':'封锁', '替换使用者':'替换使用者', '替换对手':'替换对手',
        '持续':'按轮持续', '完整场景':'整个场景', '概率骰':'概率骰',
        'wx-sunny':'大晴天', 'wx-rain':'下雨', 'wx-sandstorm':'沙暴', 'wx-snow':'下雪', 'wx-hail':'冰雹'
    });
    const changes = {};
    for (const arrow of ['↑', '↓']) {
        for (const stat of ['能力', '力量', '特攻', '物防', '特防', '敏捷', '命中', '反应']) {
            changes[stat + arrow] = (stat === '能力' ? '任意能力' : stat) + arrow;
        }
    }
    options(effects, '能力与判定', {
        ...changes, '敌方命中↓':'敌方命中↓', '命中骰+':'增加命中骰', '概率骰+':'增加概率骰', '能力不降':'能力不降',
        '变更属性':'变更属性', '追加属性':'追加属性', '变更特性':'变更特性', '特性无效':'特性无效'
    });

    const typeButtons = $$('button', types);
    const status = $('[role="status"]', form);
    const jump = $('[type="submit"]', form);
    const selected = group => $$('input:checked', group).map(input => input.value);
    const matches = (tags, keys, mode) => !keys.length || (mode === 'all'
        ? keys.every(key => tags.has(key)) : keys.some(key => tags.has(key)));
    let type = typeButtons[0];
    let first;
    function show(card, visible) {
        if (card.hidden === !visible) return;
        card.hidden = !visible;
        card.previousElementSibling.hidden = !visible;
    }
    function apply() {
        const terms = fields.keyword.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
        const category = fields.category.value, power = fields.power.value;
        const stat = fields.stat.value, skill = fields.skill.value;
        const target = selected(targets), effect = selected(effects);
        const detailed = !!(terms.length || category || power || stat || skill || target.length || effect.length);
        form.classList.toggle('is-querying', detailed);
        for (const b of typeButtons) b.setAttribute('aria-pressed', b === type);
        const hasType = card => !type.value || card.classList.contains(type.value);
        for (const intro of intros) show(intro, !detailed && hasType(intro));
        let count = 0;
        first = null;
        for (const m of cards) {
            const hit = hasType(m.card) && terms.every(t => m.names.includes(t))
                && (!category || m.categories.includes(category))
                && (!power || power === m.power || m.power === power + '*')
                && m.rolls.some(([a,b]) => (!stat || a === stat) && (!skill || b === skill))
                && matches(m.tags, target, fields.targetMode.value)
                && matches(m.tags, effect, fields.effectMode.value);
            show(m.card, hit);
            if (hit) {
                count++;
                first ??= m.card.previousElementSibling;
            }
        }
        const labels = $$('input:checked', effects).map(el => el.parentElement.textContent);
        $('summary span', effects).textContent = labels.length ? labels.join('、') : '可多选';
        status.textContent = count ? (type.getAttribute('aria-label') || (detailed ? '符合条件' : '全部')) + ' · ' + count + ' 张卡'
            : '没有符合条件的招式，请减少筛选条件。';
        jump.disabled = !count;
        $('.mq-reset', form).disabled = !detailed && !type.value &&
            fields.targetMode.value === 'any' && fields.effectMode.value === 'all';
        rebuild();
    }
    types.addEventListener('click', event => {
        const choice = event.target.closest('button');
        if (choice) { type = choice; apply(); }
    });
    form.addEventListener('input', event => { if (!event.isComposing) apply(); });
    form.addEventListener('compositionend', apply);
    $('.mq-reset', form).onclick = () => {
        form.reset();
        effects.open = false;
        type = typeButtons[0];
        apply();
    };
    form.onsubmit = event => {
        event.preventDefault();
        if (!first) return;
        window.Book.navigation.anchorSettle(first.id);
        first.tabIndex = -1;
        first.focus({preventScroll: true});
    };
    apply();
};

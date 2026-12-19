/* 掷骰页与顶栏弹窗共用同一套控件，保留旧版 {t,n,d,s} 本地记录。 */
window.Book.dice = (function () {
    'use strict';
    const { $, $$ } = window.Book;
    const key = 'poketrpg.dicelog.v1';
    const modes = {
        check: ['普通判定', '4、5、6 各算一个成功。选行动次数可快速设置难度。'],
        damage: ['伤害骰', '填入最终伤害骰池。零成功仍有 1 点基础伤害，不能获得弱点加成。'],
        chance: ['概率骰', '只要有一枚掷出 6，就会触发追加效果。'],
        initiative: ['先攻骰', '基础先攻 = 敏捷 + 警觉。自动加上 1D6 的点数。']
    };
    const clamp = (v, min = 0, max = 99) => Math.min(max, Math.max(min, Math.trunc(Number(v)) || 0));
    const die = () => Math.floor(Math.random() * 6) + 1;
    const validFace = n => Number.isInteger(n) && n >= 1 && n <= 6;
    const hit = (mode, v) => mode === 'chance' ? v === 6 : mode !== 'initiative' && v >= 4;
    const signed = v => v > 0 ? '+' + v : v < 0 ? '−' + Math.abs(v) : '±0';
    let sessionRows;

    function normalize(row) {
        const mode = Object.hasOwn(modes, row.mode) ? row.mode : 'check';
        const record = { mode, t: row.t, n: row.d.length, d: row.d,
            target: clamp(row.target), base: clamp(row.base),
            mod: row.mod === 'immune' ? 'immune' : clamp(row.mod, -2, 2) };
        if (mode === 'check') {
            if (row.bonus === true) record.bonus = true;
            else if (validFace(row.before) && row.before < 4 && Number.isInteger(row.retry) && row.retry >= 0 && row.retry < record.n) {
                record.before = row.before;
                record.retry = row.retry;
            }
        }
        return record;
    }

    function read() {
        if (sessionRows) return sessionRows;
        try {
            const data = JSON.parse(localStorage.getItem(key));
            if (Array.isArray(data)) return data.filter(r => Number.isFinite(r?.t) &&
                Array.isArray(r.d) && r.d.length && r.d.length <= 30 && r.d.every(validFace))
                .slice(0, 100).map(normalize);
        } catch { /* 无存储权限时仍可在本次会话中使用。 */ }
        return [];
    }

    function successes(r) {
        return r.d.filter(v => hit(r.mode, v)).length + Number(!!r.bonus);
    }
    function result(r) {
        const count = successes(r);
        if (r.mode === 'initiative') return ['先攻 ' + (r.base + r.d[0]), '基础 ' + r.base + ' + 骰面 ' + r.d[0], ''];
        if (r.mode === 'chance') return [count ? '已触发' : '未触发', r.n + ' 枚中有 ' + count + ' 枚掷出 6', count ? 'pass' : 'miss'];
        if (r.mode === 'damage') {
            const immune = r.mod === 'immune';
            const amount = immune ? 0 : Math.max(0, Math.max(count, 1) + (!count && r.mod > 0 ? 0 : r.mod));
            const reason = immune ? '目标免疫' : !count && r.mod > 0 ? '保底 1 点，不加弱点伤害'
                : '基础 ' + Math.max(count, 1) + '，属性 ' + signed(r.mod);
            return [amount + ' 点伤害', count + ' 个成功 · ' + reason, ''];
        }
        if (!r.target) return [count + ' 个成功', '共 ' + r.n + ' 枚骰', ''];
        const diff = count - r.target;
        const detail = diff === 0 ? '刚好达到' : diff > 0 ? '超出 ' + diff + ' 个' : '差 ' + -diff + ' 个';
        return [diff >= 0 ? '判定成功' : diff <= -3 ? '大失败' : '判定失败',
            count + ' 个成功 / 需要 ' + r.target + ' · ' + detail, diff >= 0 ? 'pass' : diff <= -3 ? 'fail' : 'miss'];
    }

    function willNote(r) {
        return r.bonus ? '扭转命运 · +1 成功' : r.before ? '孤注一掷 · 第 ' + (r.retry + 1) + ' 枚 ' +
            r.before + ' → ' + r.d[r.retry] : '';
    }

    function initDiceRoller(root) {
        const box = $('#diceRoller', root);
        if (!box || box.dataset.ready) return;
        box.dataset.ready = '1';
        const q = s => $(s, box);
        const pool = q('#drCount'), target = q('#drTarget'), base = q('#drBase'), modifier = q('#drModifier');
        const output = q('#drOutput'), will = q('.dr-will'), clear = q('#drLogClear');
        let rows = read(), mode = 'check', current = rows[0], chosen = -1, timer;

        function config() {
            return {mode, n: mode === 'initiative' ? 1 : clamp(pool.value, 1, 30),
                target: clamp(target.value), mod: modifier.value === 'immune' ? 'immune' : Number(modifier.value),
                base: clamp(base.value)};
        }
        function update() {
            const cfg = config();
            $$('.dr-modes button', box).forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === mode));
            $$('[data-settings]', box).forEach(e => e.hidden = e.dataset.settings !== mode);
            q('.dr-controls').hidden = q('.dr-presets').hidden = mode === 'initiative';
            $$('[data-pool]', box).forEach(b => b.setAttribute('aria-pressed', +b.dataset.pool === +pool.value));
            $$('[data-action]', box).forEach(b => b.setAttribute('aria-pressed', +b.dataset.action === cfg.target));
            q('.dr-note').textContent = modes[mode][1];
            q('#drRoll').textContent = '掷骰 · ' + cfg.n + 'D6';
        }
        function restore(r) {
            mode = r.mode;
            if (mode !== 'initiative') pool.value = r.n;
            target.value = r.target || '';
            modifier.value = r.mod;
            base.value = r.base;
            update();
        }

        function draw(animate) {
            const r = current;
            will.hidden = true;
            if (!r) {
                output.innerHTML = '<div class="dr-idle"><div class="dr-dice" aria-hidden="true">' +
                    [4,5,6].map(n => '<span class="dr-die" data-n="' + n + '"></span>').join('') +
                    '</div>准备就绪，掷骰后在这里查看结果</div>';
                return;
            }
            const [title, detail, tone] = result(r);
            const editable = r.mode === 'check' && !r.before && !r.bonus;
            chosen = editable ? r.d.findIndex(v => v < 4) : -1;
            const dice = r.d.map((v,i) => {
                const ok = hit(r.mode, v), selectable = editable && !ok;
                const tag = selectable ? 'button' : 'span';
                return '<' + tag + (selectable ? ' type="button" data-index="' + i + '" aria-pressed="' + (chosen === i) + '"' : '') +
                    ' class="dr-die' + (ok ? ' is-success' : '') + '" data-n="' + v + '" aria-label="第 ' + (i+1) +
                    ' 枚，' + v + ' 点' + (selectable ? '，选为重掷目标' : '') + '">' + v + '</' + tag + '>';
            }).join('');
            output.innerHTML = '<small>' + modes[r.mode][0] + '　' + r.n + 'D6</small>' +
                '<strong class="dr-verdict ' + tone + '">' + title + '</strong><div>' + detail + '</div>' +
                '<div class="dr-dice' + (animate ? ' rolled' : '') + '">' + dice + '</div>' +
                (willNote(r) ? '<small>' + willNote(r) + ' · 1 WP</small>' : '');
            will.hidden = !editable;
            q('#drRetry').disabled = chosen < 0;
            q('#drRetry').textContent = chosen < 0 ? '无失败骰' : '重掷第 ' + (chosen + 1) + ' 枚';
        }

        function resetClear() {
            clearTimeout(timer);
            clear.textContent = '清空';
            clear.classList.remove('is-armed');
        }

        function log() {
            resetClear();
            q('#drLog').hidden = !rows.length;
            q('#drLogMeta').textContent = '最近 ' + rows.length + ' 次 · ' + (sessionRows ? '本次会话' : '只存本机');
            q('#drLogList').innerHTML = rows.map((r,i) => {
                const [title, detail, tone] = result(r);
                const date = new Date(r.t);
                const time = (date.toDateString() === new Date().toDateString() ? '' :
                    (date.getMonth()+1) + '/' + date.getDate() + ' ') + date.toTimeString().slice(0,8);
                const faces = r.d.map(v => '<span class="' + (hit(r.mode, v) ? 'hit' : '') + '">' + v + '</span>').join('');
                return '<li><div><b>' + modes[r.mode][0] + ' · ' + r.n + 'D6</b><small>' + time +
                    '</small></div><div class="dr-record"><b class="' + tone + '">' + title + '</b> ' + detail +
                    '<div class="dr-faces">' + faces + '</div>' + (willNote(r) ? '<small>' + willNote(r) + '</small>' : '') +
                    '</div><button type="button" data-repeat="' + i + '">再掷</button>' +
                    '<button type="button" class="dr-log-del" data-delete="' + i + '" aria-label="删除第 ' + (i+1) + ' 条记录">×</button></li>';
            }).join('');
        }

        function save() {
            rows = rows.slice(0, 100);
            // 旧版读者仍从 s 取成功数。
            rows.forEach(r => { r.s = successes(r); });
            try { localStorage.setItem(key, JSON.stringify(rows)); sessionRows = null; }
            catch { sessionRows = rows; }
            log();
        }

        function roll() {
            const cfg = config();
            restore(cfg);
            current = { ...cfg, t: Date.now(), d: Array.from({ length: cfg.n }, die) };
            rows = read();
            rows.unshift(current);
            save();
            draw(true);
            q('#drLogList').scrollTop = 0;
            q('.dr-verdict').scrollIntoView({block:'nearest'});
        }

        box.addEventListener('input', () => { update(); current = null; draw(false); });
        box.addEventListener('keydown', e => {
            if (e.key === 'Enter' && e.target.matches('input')) { e.preventDefault(); roll(); }
        });
        box.addEventListener('click', e => {
            const b = e.target.closest('button');
            if (!b) return;
            const d = b.dataset;
            if (b.id === 'drRoll') return roll();
            if (d.repeat != null) {
                restore(rows[d.repeat]);
                roll();
                q('#drRoll').scrollIntoView({block:'nearest'});
                return;
            }
            if (d.delete != null || b === clear) {
                if (b === clear && !b.classList.contains('is-armed')) {
                    b.classList.add('is-armed');
                    b.textContent = '确认清空';
                    timer = setTimeout(resetClear, 3000);
                    return;
                }
                const latest = rows[0];
                if (b === clear) rows = [];
                else rows.splice(+d.delete,1);
                if (latest !== rows[0]) { current = null; draw(false); }
                save();
                return;
            }
            if (d.index != null) {
                chosen = +d.index;
                $$('[data-index]', output).forEach(el => el.setAttribute('aria-pressed', el === b));
                q('#drRetry').textContent = '重掷第 ' + (chosen + 1) + ' 枚';
                return;
            }
            if (b.closest('.dr-will')) {
                if (!current || current.mode !== 'check' || current.bonus || current.before) return;
                if (b.id === 'drBonus') current.bonus = true;
                else if (chosen >= 0) {
                    current.retry = chosen;
                    current.before = current.d[chosen];
                    current.d[chosen] = die();
                } else return;
                save();
                draw(false);
                return;
            }
            if (d.mode === mode) return;
            if (d.mode) mode = d.mode;
            if (d.step) pool.value = clamp(+pool.value + +d.step, 1, 30);
            if (d.pool) pool.value = d.pool;
            if (d.action) target.value = +target.value === +d.action ? '' : d.action;
            current = null;
            update();
            draw(false);
        });
        if (current) restore(current);
        else update();
        draw(false);
        log();
    }
    return { initDiceRoller };
})();

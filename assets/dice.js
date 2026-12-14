/* 掷骰台与本地记录，正文和弹窗共用。 */
window.Book.dice = (function () {
    'use strict';
    const { $, $$ } = window.Book;

    /* ==========================================================
     * 8. 快速掷骰（快速参考页里的 #diceRoller）
     * ----------------------------------------------------------
     * 每掷一次除了显示，还会往 localStorage 记一条：
     *   { t: 时间戳, n: 骰池大小, d: [每颗点数], s: 成功数 }
     * 只存这台设备，不上传；最多留 DICE_LOG_MAX 条，新的在最前面。
     * 隐私模式 / 配额满时写入会失败，这里直接吞掉，掷骰本身照常。
     * ========================================================== */
    var DICE_LOG_KEY = 'poketrpg.dicelog.v1';
    var DICE_LOG_MAX = 100;

    function diceLogRead() {
        try {
            var arr = JSON.parse(localStorage.getItem(DICE_LOG_KEY) || '[]');
            return Array.isArray(arr) ? arr : [];
        } catch (e) {
            return [];
        }
    }

    function diceLogWrite(rows) {
        try {
            localStorage.setItem(DICE_LOG_KEY, JSON.stringify(rows.slice(0, DICE_LOG_MAX)));
        } catch (e) { /* 存不进去就算了 */ }
    }

    function pad2(n) { return n < 10 ? '0' + n : String(n); }

    // 当天的记录只显示时分秒，往前翻的带上「几月几日」
    function fmtRollTime(ts) {
        var d = new Date(ts);
        var now = new Date();
        var hm = pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds());
        var sameDay = d.getFullYear() === now.getFullYear() &&
                      d.getMonth() === now.getMonth() &&
                      d.getDate() === now.getDate();
        return sameDay ? hm : (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + hm;
    }

    function initDiceRoller(root) {
        var box = $('#diceRoller', root);
        if (!box || box.dataset.ready) return;
        box.dataset.ready = '1';

        var input = box.querySelector('#drCount');
        var output = box.querySelector('#drOutput');
        if (!input || !output) return;

        var logBox = box.querySelector('#drLog');
        var logList = box.querySelector('#drLogList');
        var logMeta = box.querySelector('#drLogMeta');
        var logClear = box.querySelector('#drLogClear');
        var clearTimer = null;

        function clamp(v) {
            v = parseInt(v, 10);
            if (isNaN(v)) v = 1;
            return Math.max(1, Math.min(30, v));
        }

        function resetClearBtn() {
            if (clearTimer) { clearTimeout(clearTimer); clearTimer = null; }
            if (logClear) {
                logClear.textContent = '清空';
                logClear.classList.remove('is-armed');
            }
        }

        // 整块从 localStorage 重画。docsify 每次翻页都会重建正文，
        // 所以「恢复历史」和「刷新列表」是同一件事。
        function renderLog() {
            if (!logBox || !logList) return;
            resetClearBtn();

            var rows = diceLogRead();
            if (!rows.length) {
                logBox.hidden = true;
                logList.innerHTML = '';
                if (logMeta) logMeta.textContent = '';
                return;
            }

            logBox.hidden = false;
            if (logMeta) {
                logMeta.textContent = (rows.length >= DICE_LOG_MAX
                    ? '最近 ' + DICE_LOG_MAX + ' 次'
                    : '共 ' + rows.length + ' 次') + ' · 只存本机';
            }

            logList.innerHTML = rows.map(function (r, i) {
                var dice = (r.d || []).map(function (v) {
                    return '<span class="dr-log-die' + (v >= 4 ? ' is-success' : '') + '">' + v + '</span>';
                }).join('');
                return '<li class="dr-log-row">' +
                    '<span class="dr-log-time">' + fmtRollTime(r.t) + '</span>' +
                    '<span class="dr-log-dice">' + dice + '</span>' +
                    '<span class="dr-log-res"><b>' + r.s + '</b><span>／' + r.n + '</span></span>' +
                    '<button class="dr-log-del" type="button" data-i="' + i + '"' +
                        ' title="删掉这条" aria-label="删掉这条记录">×</button>' +
                    '</li>';
            }).join('');
        }

        function renderResult(rec) {
            output.innerHTML =
                '<div class="dr-dice">' + (rec.d || []).map(function (d) {
                    // data-n 给 CSS 换骰面用；数字仍然写在标签里，读屏能念出来
                    return '<span class="dr-die' + (d >= 4 ? ' is-success' : '') +
                        '" data-n="' + d + '" aria-label="' + d + ' 点">' + d + '</span>';
                }).join('') + '</div>' +
                '<div class="dr-summary">' +
                    '<span>成功</span><b>' + rec.s + '</b>' +
                    '<span class="dr-total">／ 共 ' + rec.n + ' 颗</span>' +
                    '<span class="dr-time">' + fmtRollTime(rec.t) + '</span>' +
                '</div>';
        }

        function roll() {
            var n = clamp(input.value);
            input.value = n;

            var dice = [];
            var success = 0;
            for (var i = 0; i < n; i++) {
                var v = 1 + Math.floor(Math.random() * 6);
                if (v >= 4) success++;
                dice.push(v);
            }

            var rec = { t: Date.now(), n: n, d: dice, s: success };
            renderResult(rec);
            diceLogWrite([rec].concat(diceLogRead()));
            renderLog();
        }

        box.addEventListener('click', function (e) {
            var step = e.target.closest('.dr-step');
            if (step) {
                input.value = clamp(+input.value + (+step.getAttribute('data-step')));
                return;
            }
            if (e.target.closest('#drRoll')) { roll(); return; }

            var del = e.target.closest('.dr-log-del');
            if (del) {
                var rows = diceLogRead();
                rows.splice(+del.getAttribute('data-i'), 1);
                diceLogWrite(rows);
                renderLog();
                return;
            }

            if (e.target.closest('#drLogClear')) {
                // 二次确认：三秒内再点一下才真清空，免得手滑清掉整场记录
                if (clearTimer) {
                    diceLogWrite([]);
                    renderLog();
                } else {
                    logClear.textContent = '再点一次确认';
                    logClear.classList.add('is-armed');
                    clearTimer = setTimeout(function () {
                        clearTimer = null;
                        if (logClear) {
                            logClear.textContent = '清空';
                            logClear.classList.remove('is-armed');
                        }
                    }, 3000);
                }
            }
        });

        input.addEventListener('keydown', function (e) {
            if (e.key === 'Enter') { e.preventDefault(); roll(); }
        });

        // 回到这一页：把历史贴回来，顺便把最后一次的结果放回输出区，
        // 免得记录里明明有、上面却写着「还没掷过」。
        renderLog();
        var lastRoll = diceLogRead()[0];
        if (lastRoll) {
            renderResult(lastRoll);
            input.value = clamp(lastRoll.n);
        }
    }

    return { initDiceRoller };
})();

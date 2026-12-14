/* 共享 DOM 和路径工具。各模块以普通脚本顺序加载，不需要打包。 */
window.Book = (function () {
    'use strict';
    var $ = function (sel, ctx) { return (ctx || document).querySelector(sel); };
    var $$ = function (sel, ctx) {
        return Array.prototype.slice.call((ctx || document).querySelectorAll(sel));
    };
    var isMobile = function () { return window.innerWidth <= 768; };

    // 当前页面的「干净路径」：02-system-explained
    // docsify 传进来的 route.path 带前导斜杠（/02-system-explained），
    // 侧栏链接是 #/02-system-explained.md，两种都要能吃掉。
    function normalizePath(p) {
        return String(p || '')
            .replace(/^#/, '')
            .replace(/^\/+/, '')
            .replace(/\.md(?=$|[?#])/, '')
            .split('?')[0]
            .split('#')[0];
    }
    // 按站点路径隔离偏好、收藏与历史。存储不可用时保留本次会话的数据。
    const scope = new URL('./', location.href).pathname;
    const memory = new Map();
    function storage(name) {
        const key = 'poketrpg.' + name + '.v1:' + scope;
        return {
            read() {
                if (memory.has(key)) return memory.get(key);
                try { return JSON.parse(localStorage.getItem(key)); }
                catch { return null; }
            },
            write(value) {
                try {
                    if (value === null) localStorage.removeItem(key);
                    else localStorage.setItem(key, JSON.stringify(value));
                    memory.delete(key);
                    return true;
                } catch {
                    memory.set(key, value);
                    return false;
                }
            }
        };
    }
    return { $, $$, normalizePath, isMobile, storage };
})();

/* 在首次绘制前恢复阅读偏好。无存储权限时，当前页面仍能切换。 */
(function () {
    'use strict';
    const key = 'poketrpg.paper.v1';
    const root = document.documentElement;
    const meta = document.querySelector('meta[name="theme-color"]');
    function apply(night) {
        root.dataset.paper = night ? 'night' : 'day';
        meta.content = night ? '#1e201f' : '#2d2e30';
        const button = document.getElementById('paperToggle');
        if (!button) return;
        button.setAttribute('aria-pressed', String(night));
        button.title = night ? '切换到日间纸张' : '切换到夜间纸张';
    }

    let night = false;
    try { night = localStorage.getItem(key) === 'night'; } catch {}
    apply(night);
    document.addEventListener('DOMContentLoaded', () => {
        apply(root.dataset.paper === 'night');
        document.getElementById('paperToggle').addEventListener('click', () => {
            apply(root.dataset.paper !== 'night');
            try { localStorage.setItem(key, root.dataset.paper); } catch {}
        });
    });
    window.addEventListener('storage', e => {
        if (e.key === key || e.key === null) apply(e.newValue === 'night');
    });
    window.addEventListener('pageshow', e => {
        if (e.persisted) {
            try { apply(localStorage.getItem(key) === 'night'); } catch {}
        }
    });
})();

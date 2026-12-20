/* 在首次绘制前恢复阅读偏好（日夜纸张 + 皮肤主题）。无存储权限时，当前页面仍能切换。 */
(function () {
    'use strict';
    const paperKey = 'poketrpg.paper.v1';
    const skinKey = 'poketrpg.skin.v1';
    const root = document.documentElement;
    const meta = document.querySelector('meta[name="theme-color"]');

    function syncThemeColor() {
        if (!meta) return;
        const night = root.dataset.paper === 'night';
        const atlas = root.dataset.skin === 'atlas';
        if (atlas) {
            meta.content = night ? '#0d1322' : '#f6f8fd';
        } else {
            meta.content = night ? '#1e201f' : '#2d2e30';
        }
    }

    function applyPaper(night) {
        root.dataset.paper = night ? 'night' : 'day';
        syncThemeColor();
        const button = document.getElementById('paperToggle');
        if (!button) return;
        button.setAttribute('aria-pressed', String(night));
        button.title = night ? '切换到日间纸张' : '切换到夜间纸张';
    }

    function applySkin(atlas) {
        root.dataset.skin = atlas ? 'atlas' : 'classic';
        syncThemeColor();
        const button = document.getElementById('skinToggle');
        if (!button) return;
        button.setAttribute('aria-pressed', String(atlas));
        button.title = atlas ? '当前：典藏美化皮肤（点击切回经典皮肤）' : '当前：经典皮肤（点击切换典藏美化皮肤）';
    }

    let night = false;
    let atlas = true;
    try {
        night = localStorage.getItem(paperKey) === 'night';
        const savedSkin = localStorage.getItem(skinKey);
        if (savedSkin === 'classic' || savedSkin === 'atlas') {
            atlas = savedSkin === 'atlas';
        }
    } catch {}
    applyPaper(night);
    applySkin(atlas);

    document.addEventListener('DOMContentLoaded', () => {
        applyPaper(root.dataset.paper === 'night');
        applySkin(root.dataset.skin === 'atlas');

        const paperBtn = document.getElementById('paperToggle');
        if (paperBtn) {
            paperBtn.addEventListener('click', () => {
                applyPaper(root.dataset.paper !== 'night');
                try { localStorage.setItem(paperKey, root.dataset.paper); } catch {}
            });
        }

        const skinBtn = document.getElementById('skinToggle');
        if (skinBtn) {
            skinBtn.addEventListener('click', () => {
                const next = root.dataset.skin !== 'atlas';
                applySkin(next);
                try { localStorage.setItem(skinKey, root.dataset.skin); } catch {}
            });
        }
    });

    window.addEventListener('storage', e => {
        if (e.key === paperKey || e.key === null) applyPaper(e.newValue === 'night');
        if (e.key === skinKey || e.key === null) applySkin(e.newValue !== 'classic');
    });

    window.addEventListener('pageshow', e => {
        if (e.persisted) {
            try {
                applyPaper(localStorage.getItem(paperKey) === 'night');
                applySkin(localStorage.getItem(skinKey) !== 'classic');
            } catch {}
        }
    });
})();

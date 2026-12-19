/* 列表卡片和章节简介共用。属性克制仍由 Book.types 负责。 */
(() => {
    'use strict';
    const selector = '.book-catalog [data-icon-tip], .intro-icon[data-icon-tip]';
    const tip = document.createElement('div');
    tip.id = 'catalog-icon-tip';
    tip.className = 'type-tooltip cat-tooltip';
    tip.setAttribute('role', 'tooltip');
    tip.hidden = true;
    const title = document.createElement('div');
    title.className = 'tt-title';
    const explanation = document.createElement('div');
    tip.append(title, explanation);
    document.body.append(tip);
    let active;

    function close() {
        if (!active) return;
        active.removeAttribute('aria-describedby');
        active = null;
        tip.hidden = true;
    }

    function show(item) {
        if (!item || active === item) return;
        close();
        active = item;
        title.textContent = item.getAttribute('aria-label');
        explanation.textContent = item.dataset.iconTip;
        item.setAttribute('aria-describedby', tip.id);
        tip.hidden = false;
        const rect = item.getBoundingClientRect();
        const group = item.closest('.cat-icons')?.getBoundingClientRect();
        const anchor = group || rect;
        let x = rect.left + (rect.width - tip.offsetWidth) / 2;
        let y = anchor.bottom + tip.offsetHeight + 18 <= innerHeight
            ? anchor.bottom + 10 : anchor.top - tip.offsetHeight - 10;
        if (group && group.left >= tip.offsetWidth + 18) {
            x = group.left - tip.offsetWidth - 10;
            y = rect.top + (rect.height - tip.offsetHeight) / 2;
        }
        tip.style.left = Math.max(8, Math.min(x, innerWidth - tip.offsetWidth - 8)) + 'px';
        tip.style.top = Math.max(8, Math.min(y, innerHeight - tip.offsetHeight - 8)) + 'px';
    }

    document.addEventListener('pointerover', e => {
        if (e.pointerType !== 'touch') show(e.target.closest(selector));
    });
    document.addEventListener('pointerout', e => {
        if (active && e.pointerType !== 'touch' && active.contains(e.target) &&
            !active.contains(e.relatedTarget)) close();
    });
    document.addEventListener('focusin', e => {
        if (e.target.matches(':focus-visible')) show(e.target.closest(selector));
    });
    document.addEventListener('focusout', e => {
        if (active === e.target) close();
    });
    document.addEventListener('click', e => {
        const item = e.target.closest(selector);
        if (!item || item === active) close();
        else show(item);
    });
    document.addEventListener('keydown', e => {
        if (e.key === 'Escape') close();
        if ((e.key === 'Enter' || e.key === ' ') && e.target.matches(selector)) {
            e.preventDefault();
            show(e.target);
        }
    });
    window.addEventListener('scroll', close, {capture: true, passive: true});
    window.addEventListener('resize', close);
    window.addEventListener('hashchange', close);

    // 等级、属性和招式使用构建时生成的同一套单元格，展开后再装配表格。
    function showLearnset(details) {
        if (details.querySelector('table')) return;
        const cells = document.getElementById('dex-cells').content.children;
        const table = document.createElement('table');
        table.innerHTML = '<thead><tr><th scope="col">等级</th><th scope="col">属性</th><th scope="col">招式</th></tr></thead>';
        const body = table.createTBody();
        let row;
        details.dataset.learnset.split(' ').forEach((id, i) => {
            if (i % 3 === 0) row = body.insertRow();
            row.insertCell().append(cells[id].cloneNode(true));
        });
        details.append(table);
    }
    document.addEventListener('toggle', e => {
        if (e.target.matches('details[data-learnset][open]')) showLearnset(e.target);
    }, true);
    window.addEventListener('beforeprint', () => {
        document.querySelectorAll('details[data-learnset]').forEach(showLearnset);
    });
})();

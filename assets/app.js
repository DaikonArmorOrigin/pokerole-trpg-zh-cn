/* 规则书入口。装配页面组件、注册 Docsify 钩子，必须先于 Docsify 本体执行。 */
(function () {
    'use strict';
    const { $, $$, normalizePath, navigation, components, types, search, dice } = window.Book;
    /* ==========================================================
     * 9. "跳到正文"（docsify 接管了 hash，必须拦下默认跳转）
     * ========================================================== */
    function bindSkipLink() {
        var link = $('.skip-link');
        if (!link) return;
        link.addEventListener('click', function (e) {
            e.preventDefault();
            var target = $('.content .markdown-section') || $('#main');
            if (!target) return;
            target.setAttribute('tabindex', '-1');
            target.focus();
        });
    }

    /* ==========================================================
     * 11. docsify 配置（必须在 docsify.min.js 之前执行）
     * ========================================================== */
    var lastRoutePath = null;

    window.$docsify = {
        name: '宝可梦TRPG 规则书',
        loadSidebar: true,

        // 侧栏只放章节，页内标题交给右侧 TOC。
        // 之前是 3，导致展开一章会刷出几十条，还会让"上一节/下一节"错位。
        subMaxLevel: 0,

        auto2top: true,
        topMargin: navigation.ANCHOR_OFFSET,
        relativePath: false,
        notFoundPage: 'not-found.md',
        cache: 60 * 60 * 1000,   // 1 小时（原来 30 天，内容更新后读者看不到）

        plugins: [
            function (hook, vm) {
                hook.afterEach(components.prepareImages);
                hook.doneEach(function () {
                    var path = normalizePath((vm && vm.route && vm.route.path) || '');
                    var anchor = (vm && vm.route && vm.route.query && vm.route.query.id) || '';

                    // 换了一章就回到顶部。docsify 自带的 auto2top 在这里会被
                    // 浏览器的滚动锚定抵消——翻页后会停在上一页的滚动位置，
                    // 于是看起来"跳到了新章节的中间"。带 ?id= 的锚点跳转不处理。
                    if (path !== lastRoutePath && !anchor) {
                        navigation.cancelAnchor();   // 别让上一页的锚点校正把新页面拽回去
                        window.scrollTo(0, 0);
                        document.documentElement.scrollTop = 0;
                        document.body.scrollTop = 0;
                    }
                    lastRoutePath = path;

                    navigation.ensureChrome();
                    components.convertCallouts();
                    components.convertDots();
                    types.decorateTypes();
                    components.markSkillTables();
                    components.markAttrTables();
                    components.markBattleTables();
                    components.wrapRankSections();
                    components.wrapNatureCards();
                    // 第九章也有“大晴天”“冲抵”等同名标题，不能搬进第四章的卡组。
                    if (path === '04-pokemon-battles') {
                        components.wrapBattleCards();
                        components.wrapManeuverCards();
                    }
                    components.buildActTrackers();
                    components.wrapPanels(path);
                    components.tintRegions();
                    components.applyChapterTheme(path);
                    components.fitPortraitFigures();
                    navigation.updateBreadcrumbAndNav();

                    types.initTypeChart();
                    navigation.buildTOC(vm);
                    window.bookReader.render(path, function () { navigation.buildTOC(vm); });
                    dice.initDiceRoller();
                    navigation.closeSidebar();

                    // 带锚点：等这一帧的布局稳定后再定位，之后一段时间内持续校正
                    if (anchor) {
                        requestAnimationFrame(function () { navigation.anchorSettle(anchor); });
                    }
                });
            }
        ]
    };

    /* ==========================================================
     * 13. 兼容与打印
     * ========================================================== */
    // 打印 / 导出 PDF 前展开所有折叠块，打印完再收回去
    var openedForPrint = [];
    function bindPrintExpand() {
        window.addEventListener('beforeprint', function () {
            openedForPrint = [];
            $$('details').forEach(function (d) {
                if (!d.open) {
                    d.open = true;
                    openedForPrint.push(d);
                }
            });
        });
        window.addEventListener('afterprint', function () {
            openedForPrint.forEach(function (d) { d.open = false; });
            openedForPrint = [];
        });
    }

    /* ==========================================================
     * 14. 启动
     * ========================================================== */
    function boot() {
        window.bookReader.bind(dice.initDiceRoller);
        bindSkipLink();
        navigation.bindSidebar();
        types.bindTypeTooltip();
        search.bindSearch();
        bindPrintExpand();
        navigation.bindTOCScrollSpy();
        components.bindImageZoom();
        types.ensureTooltip();
        navigation.ensureTOC();

        // 侧栏是异步 fetch 的。以前用 setTimeout 轮询等它出现，
        // 网慢的时候 600ms 不够、网快的时候白等；这里改成等节点出现。
        if ($('.sidebar-nav')) {
            refreshChrome();
        } else {
            var obs = new MutationObserver(function () {
                if ($('.sidebar-nav')) {
                    obs.disconnect();
                    refreshChrome();
                }
            });
            obs.observe(document.body, { childList: true, subtree: true });
        }
    }

    function refreshChrome() {
        navigation.ensureChrome();
        navigation.closeSidebar();
        navigation.updateBreadcrumbAndNav();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot);
    } else {
        boot();
    }
})();

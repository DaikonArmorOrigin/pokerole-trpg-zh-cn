/* 本地回归测试。只对临时浏览器和回环服务操作，不调用发布脚本。 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { chromium } = require('playwright-core');

const root = path.resolve(__dirname, '../..');
const read = file => fs.readFileSync(path.join(root, file));
const editions = {pdf:'output/pdf/pokerole-zh.pdf', epub:'output/epub/pokerole-zh.epub'};
const files = new Set(Array.from(read('sw.js').toString().matchAll(/^    \['([\w./-]+)', '[0-9a-f]+'\],$/gm), m => m[1]));
const mime = {
    '.md': 'text/markdown', '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
    '.webp': 'image/webp', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json',
    '.pdf': 'application/pdf', '.epub':'application/epub+zip'
};

// 只提供实际站点资源。/offline/ 用同一套文件模拟非本地注册分支。
// updatePhase=2 模拟一次发布：只改 00-introduction.md 和 sw.js 里的对应摘要。
let updatePhase = 0;
let updateDownloads = 0;
const interrupted = 'assets/img/wx-wind.webp';
let interruptions = 0;
let interruptLast;
let resumedDownloads = [];
const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const file = url.pathname.replace(/^\/(read|offline)\//, '') || 'index.html';
    if (Object.values(editions).includes(file)) {
        res.writeHead(200, {'Content-Type': mime[path.extname(file)]});
        return fs.createReadStream(path.join(root, file)).pipe(res);
    }
    if ((file !== 'sw.js' && !files.has(file)) || file.includes('..')) return res.writeHead(404).end();
    let body = read(file);
    if (url.pathname.startsWith('/offline/')) {
        // 故意在响应头已送达后断流，验证重试覆盖正文传输，失败后可继续安装。
        if (updatePhase === 0 && file === interrupted) {
            interruptions++;
            res.writeHead(200, {'Content-Type': mime['.webp'], 'Content-Length': body.length, 'Cache-Control': 'no-store'});
            res.write(body.subarray(0, 32));
            // 首次停在最后一个文件，检查新标签页、章节切换及手动关闭提示。
            if (interruptions === 1) interruptLast = () => res.destroy();
            else setTimeout(() => res.destroy(), 100);
            return;
        }
        if (updatePhase === 1 && url.searchParams.has('v')) resumedDownloads.push(file);
        if (file === 'index.html') {
            body = body.toString().replace('if (isLocal) {', 'if (false) {');
        }
        if (updatePhase === 2) {
            if (file === 'sw.js') {
                body = body.toString()
                    .replace(/const RELEASE = '[0-9a-f]+'/, "const RELEASE = 'ffffffffffffffff'")
                    .replace(/^(\s*\['00-introduction\.md', ')[0-9a-f]+('\],)$/m, "$1bbbbbbbbbbbbbbbb$2");
            } else {
                updateDownloads++;
                if (file === '00-introduction.md') {
                    body = Buffer.concat([body, Buffer.from('\n\n离线更新测试标记\n')]);
                }
            }
        }
    }
    res.writeHead(200, {'Content-Type': mime[path.extname(file)], 'Cache-Control': 'no-store'});
    res.end(body);
});

async function checkDexQuery(page) {
    const query = page.locator('.dex-lookup');
    const wild = page.locator('.wild-generator');
    const generate = wild.locator('[type=submit]');
    const results = query.locator('.dex-results a');
    await query.locator('.type-grass').click();
    await query.locator('.type-poison').click();
    await query.locator('[name=region]').selectOption('关都');
    await query.locator('[name=rank]').selectOption('新手级');
    await query.locator('[name=stage]').selectOption('一阶');
    await query.locator('[name=ability]').fill('茂盛');
    await query.locator('[name=move]').fill('撞击 寄生种子');
    assert.deepEqual(await results.allTextContents(), ['#001 妙蛙种子']);
    await query.locator('[name=count]').selectOption('1');
    assert(await generate.isDisabled());
    await query.locator('[name=count]').selectOption('2');
    await wild.locator('[name=amount]').selectOption('2');
    await generate.click();
    const cards = wild.locator('.wild-card');
    assert.equal(await cards.count(), 2);
    const first = cards.first();
    assert.match(await first.innerText(), /新手级.*收服需 4 个成功/);
    assert.deepEqual((await first.locator('.wild-moves a').allTextContents()).sort(),
        ['撞击', '叫声', '生长', '藤鞭', '寄生种子'].sort());
    await first.locator('summary').click();
    await first.locator('.wild-edit select').first().selectOption('叶绿素');
    assert.equal(await first.locator('.wild-ability a').innerText(), '叶绿素');
    await cards.last().locator('.wild-reroll').click();
    assert.equal(await first.locator('.wild-ability a').innerText(), '叶绿素');
    await query.locator('.mq-reset').click();
    assert.equal(await results.count(), 0);
    await query.locator('[name=keyword]').fill('#151');
    assert(await generate.isDisabled());
    await wild.locator('[name=scope]').selectOption('rare');
    await wild.locator('[name=level]').selectOption('6');
    await wild.locator('[name=amount]').selectOption('1');
    await generate.click();
    assert.match(await first.innerText(), /梦幻\s+大师级/);
    assert.match(await first.innerText(), /技能掷骰 \+2/);
    await query.locator('[name=keyword]').fill('基格尔德 10%');
    await wild.locator('[name=level]').selectOption('');
    await generate.click();
    assert.match(await first.innerText(), /精英级/);
    assert(await first.locator('.wild-moves a').count());
    await wild.locator('[name=level]').selectOption('random');
    await generate.click();
    assert(await first.locator('.wild-moves a').count());
    await query.locator('.mq-reset').click();
    await query.locator('[name=legend]').selectOption('英雄级');
    assert.equal(await results.count(), 45);
    await query.locator('[name=keyword]').fill('基格尔德');
    assert.equal(await results.count(), 1);
    await query.locator('.mq-reset').click();
    await wild.locator('[name=scope]').selectOption('all');
    for (const name of ['超级基格尔德', '超级捷拉奥拉']) {
        await query.locator('[name=keyword]').fill(name);
        assert.equal(await results.count(), 1);
        await generate.click();
        assert.match(await first.locator('.wild-ability').innerText(), /原书未注明/);
    }
    await wild.locator('.wild-clear').click();
    await wild.locator('[name=scope]').selectOption('normal');
    await wild.locator('[name=level]').selectOption('');
    await query.locator('.mq-reset').click();
}

async function checkMoveQuery(page) {
    const form = page.locator('.move-query');
    const field = name => form.locator('[name="' + name + '"]');
    const results = () => page.locator('.cat-m:not([hidden])').evaluateAll(cards =>
        cards.map(c => c.previousElementSibling.id));
    const toggle = value => form.locator('input[value="' + value + '"]').check();
    await field('keyword').fill('FLAMEthrower');
    await field('category').selectOption('Special');
    await field('power').selectOption('3');
    await field('stat').selectOption('敏捷');
    await field('skill').selectOption('制导');
    await form.locator('.type-fire').tap();
    assert.deepEqual(await results(), ['喷射火焰']);
    assert(await page.locator('.toc-list [data-target="喷射火焰"]').count());
    assert.equal(await page.locator('.cat-type:visible').count(), 0);
    await field('power').selectOption('2');
    assert.deepEqual(await results(), []);
    assert(await form.locator('[type="submit"]').isDisabled());
    await form.locator('.mq-reset').click();
    await field('keyword').fill('臂贝武器');
    await field('category').selectOption('Physical');
    await field('stat').selectOption('特攻');
    await field('skill').selectOption('斗殴');
    assert.deepEqual(await results(), []);
    await field('stat').selectOption('力量');
    assert.deepEqual(await results(), ['臂贝武器']);
    await form.locator('.mq-reset').click();
    await toggle('tgt-self');
    await toggle('tgt-ally');
    assert((await results()).includes('自我再生'));
    await field('targetMode').selectOption('all');
    assert.deepEqual(await results(), ['祈愿','新月祈祷']);
    await form.locator('.mq-effects summary').click();
    await toggle('mv-heal-basic');
    assert.deepEqual(await results(), ['祈愿']);
    await toggle('mv-heal-complete');
    assert.deepEqual(await results(), []);
    await field('effectMode').selectOption('any');
    assert.deepEqual(await results(), ['祈愿','新月祈祷']);
    await form.locator('[type="submit"]').click();
    await page.waitForFunction(() => Math.abs(document.getElementById('祈愿').getBoundingClientRect().top - 84) < 3);
    await form.locator('.mq-reset').click();
    assert.equal((await results()).length, 853);
    await form.locator('.mq-effects summary').click();
    await toggle('反应↑');
    await toggle('反应↓');
    assert.deepEqual(await results(), ['突袭','迅雷','佯攻']);
    await form.locator('.mq-reset').click();
    await field('keyword').fill('刷刷茶炮');
    await toggle('tgt-foe-all');
    assert.deepEqual(await results(), ['刷刷茶炮']);
    await form.locator('.mq-reset').click();
    await field('keyword').fill('食梦');
    await field('category').selectOption('Special');
    assert.deepEqual(await results(), ['食梦']);
    await form.locator('.mq-reset').click();
    assert.equal(await field('targetMode').inputValue(), 'any');
    assert.equal(await field('effectMode').inputValue(), 'all');
}

async function checkDesktopToc(page, base) {
    await page.setViewportSize({width: 1280, height: 600});
    const toc = page.locator('#pageToc');
    const heading = id => toc.locator('[data-target="' + id + '"]');
    const next = toc.locator('.toc-next');
    const aligned = id => page.waitForFunction(target =>
        Math.abs(document.getElementById(target)?.getBoundingClientRect().top - 84) < 3, id);
    await page.goto(base + '#/04-pokemon-battles');
    await heading('战斗机制').click();
    await heading('多重行动').click();
    await aligned('多重行动');
    const before = page.url();
    const y = await page.evaluate(() => scrollY);
    await heading('战斗机制').click();
    assert.equal(page.url(), before);
    assert.equal(await page.evaluate(() => scrollY), y);
    assert(await heading('多重行动').isHidden());
    assert.equal(await heading('战斗机制').getAttribute('aria-expanded'), 'false');
    await page.evaluate(() => document.getElementById('伤害骰池').scrollIntoView());
    await toc.locator('.active[data-target="伤害骰池"]').waitFor({state:'attached'});
    assert(await heading('伤害骰池').isHidden());
    await heading('战斗机制').press('Enter');
    await aligned('战斗机制');
    assert(await heading('伤害骰池').isVisible());
    assert(await toc.evaluate(el => el.scrollHeight > el.clientHeight));
    await heading('闪避').click();
    await aligned('闪避');
    assert(await toc.evaluate(el => el.scrollTop > 0 && el.scrollWidth <= el.clientWidth));
    await next.click();
    await aligned('实用策略');
    assert(await heading('闪避').isHidden());
    assert(await heading('追加效果').isVisible());

    await page.goto(base + '#/02-system-explained');
    await heading('技能').click();
    await heading('对战类技能').click();
    await heading('斗殴').click();
    await aligned('斗殴');
    await heading('对战类技能').click();
    assert(await heading('斗殴').isHidden());
    assert(await heading('生存类技能').isVisible());
    await heading('技能').click();
    assert(await heading('生存类技能').isHidden());
    await heading('训练点').click();
    assert(await heading('训练课程').isVisible());
    await page.setViewportSize({width: 320, height: 844});
    await aligned('训练点');
    await toc.locator('.active[data-target="训练点"]').waitFor({state:'attached'});
    await page.tap('#tocButton');
    await page.locator('#bookDialog details[open]').filter({hasText:'训练点'})
        .getByText('前往本节', {exact:true}).tap();
    await aligned('训练点');

    // 速查页末尾两节并排且无法滚到顶栏下方，下一节仍应向前推进。
    await page.setViewportSize({width: 1280, height: 900});
    await page.goto(base + '#/gm-screen');
    // 上一章也有「等级」，先确认目录已经切换到速查页。
    await heading('判定三步').waitFor();
    await heading('等级').click();
    await aligned('等级');
    await next.click();
    await toc.locator('.active[data-target="年龄"]').waitFor();
    await next.click();
    await toc.locator('.active[data-target="时间计量"]').waitFor();
    assert(await next.isHidden());
    await page.setViewportSize({width: 320, height: 844});
    console.log('通过右侧目录收起、逐级展开、下一节与手机目录跳转检查');
}

async function checkReader(page, base) {
    await page.goto(base);
    await page.waitForSelector('.cover');
    assert.match(await page.innerText('#offlineStatus'), /本地预览未启用/);
    assert.equal(await page.getAttribute('html', 'data-skin'), 'atlas');
    await page.click('#skinToggle');
    await page.reload();
    await page.waitForSelector('.cover');
    assert.equal(await page.getAttribute('html', 'data-skin'), 'classic');
    assert.equal(await page.getAttribute('#skinToggle', 'aria-pressed'), 'false');
    await page.click('#skinToggle');
    assert.equal(await page.getAttribute('html', 'data-skin'), 'atlas');
    const info = await page.evaluate(() => ({pdf:window.bookEdition, epub:window.bookEpub}));
    for (const [format, file] of Object.entries(editions)) {
        assert(!files.has(file), format + ' 应仅按需下载');
        const download = page.locator('.cover a.' + format + '-download');
        const edition = info[format];
        assert.equal(await download.getAttribute('href'), file + '?v=' + edition.sha256.slice(0, 16));
        const [book] = await Promise.all([page.waitForEvent('download'), download.click()]);
        assert.equal(book.suggestedFilename(), '宝可梦TRPG规则书-3.0-简体中文.' + format);
        const data = fs.readFileSync(await book.path());
        if (format === 'pdf') assert.equal(data.subarray(0, 5).toString(), '%PDF-');
        else assert.equal(data.subarray(38, 58).toString(), 'application/epub+zip');
        assert.equal(data.length, edition.bytes);
        assert.equal(require('node:crypto').createHash('sha256').update(data).digest('hex'), edition.sha256);
        console.log('通过首页下载检查', format);
    }
    assert.equal(await page.locator('.chapter-track a').count(), await page.locator('.sidebar-nav a:has(.side-icon)').count());
    assert.equal(await page.locator('.chapter-track > span').count(), await page.locator('.pending-chapters span').count());
    // 模拟在发布前访问过站点、仍有一小时有效期的旧搜索索引。
    await page.evaluate(() => {
        localStorage.setItem('poke-trpg-search-v6:' + location.pathname, JSON.stringify({
            version: 29, t: Date.now(), items: [{path:'06-training', heading:'训练宝可梦', id:'训练宝可梦', text:''}]
        }));
    });
    await page.keyboard.press('Control+k');
    await page.waitForSelector('.search-suggests [data-q]');
    for (const term of await page.locator('.search-suggests [data-q]').allTextContents()) {
        await page.fill('#searchInput', term);
        await page.waitForFunction(word => Array.from(document.querySelectorAll('.search-item mark'))
            .some(mark => mark.textContent === word), term);
    }
    await page.fill('#searchInput', '先攻 m');
    await page.waitForFunction(() => Array.from(document.querySelectorAll('.search-item mark'))
        .some(mark => mark.textContent === '先攻'));
    await page.waitForSelector('.search-item');
    assert.doesNotMatch(await page.innerText('#searchBody'), /<\/?mark|<img/i);
    const index = await page.evaluate(() => {
        const key = Object.keys(localStorage).find(k => k.startsWith('poke-trpg-search-'));
        return JSON.parse(localStorage[key]).items.map(({path, id}) => ({path, id}));
    });
    await page.keyboard.press('Escape');
    const routes = new Set(index.map(item => item.path));
    const chapters = await page.locator('.sidebar-nav a[href^="#/"]').evaluateAll(links => links.map(a => a.hash.slice(2)));
    assert.deepEqual(routes, new Set(chapters));
    assert(routes.has('07-items'));
    assert(routes.has('cooking'));
    assert(routes.has('garden'));
    assert(routes.has('balls'));
    assert(routes.has('fishing'));
    assert(routes.has('mine'));
    assert(routes.has('research'));
    assert(routes.has('workshop'));
    assert(routes.has('egg'));
    assert(routes.has('camp'));
    assert(routes.has('jobs'));
    assert(routes.has('careers'));
    let parts;
    let campModules;
    for (const chapter of ['08-pokedex','09-moves','10-abilities']) {
        assert(routes.has(chapter));
        assert.equal(await page.locator('.sidebar-nav a[href="#/' + chapter + '"]').getAttribute('data-status'), null);
    }
    assert(routes.has('11-game-master'));
    assert.equal(await page.locator('.chapter-track a[href="#/11-game-master"]').count(), 1);
    assert(routes.has('12-spirit'));
    assert.equal(await page.locator('.chapter-track a[href="#/12-spirit"]').count(), 1);
    assert.doesNotMatch(await page.textContent('.pending-chapters'), /游戏主持人|冠军之魂/);
    for (const route of ['', ...routes]) {
        await page.goto(base + '#/' + route);
        if (route) await page.waitForSelector('.sidebar-nav a.active[href="#/' + route + '"]');
        const lost = await page.evaluate(ids => ids.filter(id => !document.getElementById(id)),
            index.filter(i => i.path === route).map(i => i.id));
        assert.deepEqual(lost, [], route + ' 标题与搜索索引不一致');
        assert.equal(await page.locator('#breadcrumb').count(), 1);
        const refs = await page.locator('.markdown-section a[href^="#/"]:not(.anchor)').evaluateAll(links =>
            links.map(a => decodeURIComponent(a.hash.slice(2))));
        for (const ref of refs) {
            const [path, id] = ref.split('?id=');
            if (!path && !id) continue; // 首页
            assert(index.some(i => i.path === path && (!id || i.id === id)), route + ' 无效引用 ' + ref);
        }
        if (route === 'cooking') {
            const counts = await page.locator('.cooking-table').evaluateAll(tables =>
                Object.fromEntries(tables.map(t => [t.tHead.rows[0].cells[0].textContent, t.tBodies[0].rows.length])));
            assert.equal(counts['菜名'], 10);
            assert.equal(counts['食力'], 7);
            assert.equal(counts['目标属性'], 18);
            assert.equal(counts['秘传调味料'], 5);
            assert.equal(counts['食材'], 10);
            assert.equal(counts['调味料'], 9);
            assert.equal(await page.locator('.markdown-section .item-icon').count(), 52);
            assert.equal(await page.locator('.markdown-section p img[alt="长棍面包"]').count(), 1);
            assert.match(await page.innerText('.markdown-section'), /次日黎明失效/);
            assert.equal(await page.locator('.markdown-section .dice-pool[data-n="7"]').count(), 1);
            assert.equal(await page.locator('.markdown-section a[href="#/itemprice"]').count(), 1);
        }
        if (route === 'garden') {
            const tables = page.locator('.markdown-section table');
            const parents = await tables.filter({hasText:'亲本组合'}).locator('tbody tr').evaluateAll(rows =>
                Object.fromEntries(rows.map(row => [row.cells[0].textContent.trim(), row.cells[1].textContent.trim()])));
            assert.equal(Object.keys(parents).length, 13);
            assert.equal(parents['哈密果'], '柿仔果 ＋ 樱子果');
            assert.equal(parents['茄番果'], '零余果 ＋ 莓莓果');
            assert.equal(await tables.filter({hasText:'可解除'}).locator('tbody tr').count(), 5);
            assert.equal(await tables.filter({hasText:'本批效果'}).locator('tbody tr').count(), 7);
            const garden = await page.innerText('.markdown-section');
            assert.match(garden, /下种当天不能涂满最后一圈/);
            assert.match(garden, /两种做法的医术检定均为难度 2/);
            assert.doesNotMatch(garden, /\[!|\*\*|\{\{/);
            assert(refs.includes('cooking?id=_18属性代表食材'));
            assert(refs.includes('itemprice?id=园艺与营地药箱物资（汉化组-diy）'));
        }
        if (route === 'garden' || route === 'itemprice') {
            const rows = page.locator('.markdown-section tbody tr');
            for (const [name, rule] of [['湿湿肥', /仍须在球外照料并有光照/], ['超效肥', /断水时不能靠伙伴护持/]]) {
                const row = rows.filter({has: page.locator('td:first-child', {hasText:name})});
                assert.match(await row.textContent(), rule);
            }
        }
        if (route === 'balls') {
            assert(refs.includes('careers?id=从碎球里取回零件'));
            const tables = page.locator('.markdown-section table');
            const recipes = tables.filter({hasText:'封印强度与适用时机'});
            assert.deepEqual(await recipes.evaluateAll(nodes => nodes.map(t => t.tBodies[0].rows.length)), [15, 2, 6]);
            assert.equal(await recipes.locator('img.ball-icon').count(), 23);
            assert.equal(await tables.filter({hasText:'图案系别'}).locator('tbody tr').count(), 5);
            const workshop = await page.innerText('.markdown-section');
            assert.match(workshop, /同一场景最多开工 3 次/);
            assert.match(workshop, /第 2 次移除 1 个成功，第 3 次移除 2 个成功/);
            assert.match(workshop, /洗翠巨重球和飞梭球不(?:提供|接受)常规代工/);
            assert(refs.includes('mine?id=星陨水晶窟'));
            const kit = tables.locator('tbody tr').filter({hasText:'便携精密工坊箱'});
            assert.equal(await kit.locator('td').nth(1).innerText(), '2,500');
            assert.equal(await kit.locator('td').last().innerText(), '核心◆');
            assert.doesNotMatch(await page.innerText('.markdown-section'), /\[!|\*\*|\{\{/);
        }
        if (route === 'fishing') {
            const tables = page.locator('.markdown-section table');
            const waters = tables.filter({hasText:'特别访客与条件'});
            assert.deepEqual(await waters.evaluateAll(nodes => nodes.map(t => t.tBodies[0].rows.length)), [3, 3, 2, 2]);
            assert.equal(await tables.filter({hasText:'1D6'}).locator('tbody tr').count(), 12);
            assert.equal(await tables.locator('img.ball-icon').count(), 5);
            assert(refs.includes('itemprice?id=垂钓装备（汉化组-diy）'));
            assert.doesNotMatch(await page.innerText('.markdown-section'), /\[!|\*\*|\{\{/);
        }
        if (route === 'mine') {
            const tables = page.locator('.markdown-section table');
            const walls = tables.filter({hasText:'正面征兆'});
            assert.deepEqual(await walls.evaluateAll(nodes => nodes.map(t => t.tBodies[0].rows.length)), [4,4,4,4,4,4]);
            const plates = await walls.evaluateAll(nodes => nodes.map(t =>
                Array.from(t.tBodies[0].rows).filter(row => row.cells[2].textContent.includes('铁板'))
                    .map(row => row.cells[1].textContent.trim())));
            assert(plates.every(wall => wall.length === 1));
            assert.deepEqual(new Set(plates.flat()), new Set(['○','○○','○○○']));
            const methods = tables.filter({hasText:'漂亮一镐的额外选择'});
            assert.deepEqual(await methods.locator('tbody td:first-child').allInnerTexts(), ['镐子（加 1 骰）','锤子（不加骰）']);
            const drill = tables.locator('tbody tr').filter({has:page.locator('td:first-child', {hasText:'挖洞钻'})});
            assert.equal(await drill.locator('td').nth(1).innerText(), '500₽');
            const collapse = tables.filter({hasText:'裂纹和检定结果'});
            assert.equal(await collapse.locator('tbody td').first().innerText(), '超过 6 格，或正好 6 格且失败');
            assert.equal(await tables.filter({hasText:'1D6'}).locator('tbody tr').count(), 4);
            assert(refs.includes('itemprice?id=露营与随身装备'));
            assert.doesNotMatch(await page.innerText('.markdown-section'), /\[!|\*\*|\{\{/);
        }
        if (route === '03-character-creation') assert(refs.includes('careers?id=十种职业'));
        if (route === '06-training') assert(refs.includes('egg'));
        if (route === 'cooking') assert(refs.includes('egg?id=野餐与蛋'));
        if (route === '07-items') {
            assert(refs.includes('camp'));
            assert(refs.includes('jobs?id=冷泉镇委托板'));
            assert(refs.includes('careers?id=装备改装'));
        }
        if (route === 'cooking') {
            assert(refs.includes('camp?id=今晚谁守第一班'));
            assert(refs.includes('camp?id=八套营地模块'));
            assert(refs.includes('careers?id=营地与烹饪'));
            assert(refs.includes('careers?id=十种职业'));
            const packing = await page.locator('.markdown-section li').filter({hasText:'保鲜与跨夜'}).innerText();
            assert.match(packing, /冰盒.*一份.*当天.*备餐柜.*两份.*次日中午不降阶/);
        }
        if (route === 'itemprice') {
            assert(refs.includes('camp?id=营地规格'));
            assert(refs.includes('camp?id=家的感觉'));
        }
        if (['research', 'workshop', 'egg', 'camp', 'jobs', 'careers'].includes(route)) {
            const tables = page.locator('.markdown-section .cooking-table');
            const counts = await tables.evaluateAll(nodes => nodes.map(t => t.tBodies[0].rows.length));
            assert.doesNotMatch(await page.innerText('.markdown-section'), /\[!|\*\*|\{\{|\.md\)/);
            if (route === 'careers') {
                assert.deepEqual(counts, [3,10,3,9,6,5,4]);
                const rules = await page.innerText('.markdown-section');
                assert.doesNotMatch(rules, /打八折|最多省 100₽/);
                assert.match(rules, /下次扎营休整或找到工作台才能再试/);
                assert.match(rules, /夜光表盘[\s\S]*辨向.*1 骰减值.*强磁源/);
                const careers = await tables.nth(1).evaluate(table => Object.fromEntries(
                    Array.from(table.tBodies[0].rows, row => [row.cells[0].textContent.trim(),
                        [row.cells[2].textContent, row.cells[3].textContent]])));
                assert.match(careers['机械师'][1], /专业工作台.*载具.*归还/);
                assert.match(careers['模特'][1], /后台.*演出服.*归还/);
                assert.match(careers['医护员'][0], /整次中药.*一瓶能量饮料.*15 分钟/);
                assert.match(careers['露营厨师'][0], /占一个.*瓦斯弹级.*一份.*秘传调味料/);
                assert.match(careers['精灵球工匠'][0], /本会损失.*免掷一次残壳拆件/);
                for (const ref of ['jobs?id=完工与交接', 'balls?id=制球配方', 'garden?id=分包与浓煎',
                    'workshop?id=机巧合成机', 'itemprice?id=装备改装配件（汉化组-diy）']) assert(refs.includes(ref));
                parts = await tables.filter({hasText:'适用装备'}).locator('tbody tr').evaluateAll(rows =>
                    rows.map(row => Array.from(row.cells).slice(0,3).map(cell => cell.textContent.trim())));
                assert.equal(new Set(parts.map(row => row[0])).size, 20);
            } else if (route === 'jobs') {
                assert(refs.includes('careers?id=本行零工'));
                assert.deepEqual(counts, [7,5,6,5,4,4,6]);
                assert(refs.includes('research?id=谁把渡船搬走了'));
                assert(refs.includes('06-training?id=训练课程'));
                assert(refs.includes('06-training?id=招式传授者'));
                assert(refs.includes('cooking?id=精选普通调味料'));
                assert.match(await tables.first().innerText(), /胡椒、番茄酱、蛋黄酱/);
                assert.match(await tables.nth(3).innerText(), /75₽ 的口粮付 67₽，两份合购付 135₽/);
                assert.equal(await page.locator('.markdown-section .dice-pool[data-n="7"]').count(), 1);
                assert.match(await tables.first().innerText(), /900₽，或一袋星星沙子/);
            } else if (route === 'camp') {
                assert(refs.includes('careers?id=随队护理'));
                assert.deepEqual(counts, [5,5,6,7,5,8,6]);
                assert(refs.includes('itemprice?id=营地模块（汉化组-diy）'));
                campModules = await tables.filter({hasText:'折叠靶架'}).locator('tbody tr').evaluateAll(rows =>
                    rows.map(row => [row.cells[0].textContent.trim(), row.cells[1].textContent.trim()]));
                assert.equal(campModules.length, 8);
                const camp = await page.innerText('.markdown-section');
                assert.match(camp, /无人守夜时.*响铃示警.*不再加骰/);
                assert.match(camp, /(?:无|没有)帐篷或其他遮蔽.*护理隔间或遮光育苗棚/);
                assert.match(camp, /至多存放?两份.*次日中午而?不降阶/);
            } else if (route === 'egg') {
                assert.deepEqual(counts, [4,3,4,6,6,4,3]);
                assert(refs.includes('itemprice?id=孵蛋与培育物资（汉化组-diy）'));
                assert(refs.includes('08-pokedex?id=蚊香蝌蚪'));
                assert.equal(await page.locator('.markdown-section .dice-pool[data-n="6"]').count(), 1);
                const egg = await page.innerText('.markdown-section');
                assert.match(egg, /帮手、装备和食力合计最多加 3 骰/);
                assert.match(egg, /后代的非战斗技能检定加 1 骰.*每只后代每场景限一次/);
                assert.match(egg, /每颗蛋限一次，换箱或改装不重置/);
                assert.match(egg, /当天休息时额外恢复 1 点意志值/);
                assert.match(egg, /奇遇力 Lv\.2.*酌情决定/);
                assert.match(egg, /奇遇力 Lv\.3.*直接商定.*用掉这次奇遇/);
                assert.match(egg, /幼体首次失败可以再试一次/);
                assert.match(egg, /把任务难度作为额外成功数/);
                assert(refs.includes('06-training?id=训练课程'));
                assert(refs.includes('camp?id=到点才恢复'));
            } else if (route === 'research') {
                assert.deepEqual(counts, [4,4,3,4,5,4,8,6]);
                assert(refs.includes('10-abilities?id=储水'));
                assert(refs.includes('workshop?id=研究所终端'));
                assert(refs.includes('cooking?id=投其所好：口味偏好'));
                assert(refs.includes('jobs?id=冷泉镇委托板'));
                const research = await page.innerText('.markdown-section');
                assert.match(research, /借用机只收录本地区的?资料，(?:不能|无法)安装图鉴升级/);
                assert.match(research, /刚建档就能接下?一次入门委托/);
                assert.match(research, /0 个成功[，,]?也只差 2 个，属于普通失败/);
                assert.match(research, /600₽ × 1.5 ＝ 900₽ 抵用额/);
                assert.doesNotMatch(research, /封印骰/);
            } else {
                assert.deepEqual(counts, [3,3,3,4,3,5,6]);
                assert.match(await page.innerText('.markdown-section'), /半费扣 750₽，还剩 150₽ 抵用额/);
                assert(refs.includes('balls?id=制球配方'));
                assert(refs.includes('06-training?id=招式学习器与招式记录'));
            }
        }
        if (route === 'appendix-glossary') {
            assert.match(await page.innerText('.markdown-section'), /吃剩的东西\s+Leftovers/);
        }
        if (route === '07-items' || route === 'itemprice') {
            const content = await page.innerText('.markdown-section');
            assert.doesNotMatch(content, /捕获强度|入场危害|医学技能|万能药|携带道具|宝可梦商店/);
            for (const term of ['封印强度','持有物','医术','对入场宝可梦有效的招式']) {
                assert(content.includes(term), route + ' 缺少术语 ' + term);
            }
            for (const [slug, name] of Object.entries({
                'full-heal':'万灵药', 'leftovers':'吃剩的东西', 'power-weight':'力量负重', 'honey':'甜甜蜜', 'remedy':'中药',
                'revive':'活力碎片', 'revival-herb':'复活草'
            })) {
                const icon = page.locator('td img[src$="/item-' + slug + '.webp"]');
                assert.equal(await icon.getAttribute('alt'), name);
                assert((await icon.locator('..').innerText()).includes(name));
            }
        }
        if (route === '07-items') {
            assert.equal(await page.getAttribute('body', 'data-chapter'), '07');
            assert.equal(await page.getAttribute('#navPrev', 'title'), '训练宝可梦');
            assert.equal(await page.locator('.markdown-section table').count(), 20);
            assert.equal(await page.locator('.markdown-section td img.item-icon').count(), 144);
            assert.equal(await page.locator('.markdown-section td img.ball-icon').count(), 10);
            assert.equal(await page.locator('.markdown-section blockquote').count(), 0);
            assert(refs.includes('04-pokemon-battles?id=战斗治愈'));
            assert(refs.includes('05-catching?id=收服野生宝可梦'));
        }
        if (route === '11-game-master') {
            assert.equal(await page.getAttribute('body', 'data-chapter'), '11');
            assert.equal(await page.getAttribute('#navPrev', 'title'), '宝可梦特性');
            assert.equal(await page.getAttribute('#navNext', 'title'), '冠军之魂');
            assert.equal(await page.locator('.markdown-section h1').count(), 1);
            assert.equal(await page.locator('.markdown-section h4 .type-chip').count(), 19);
            assert.equal(await page.locator('.markdown-section .attribute-dots').count(), 178);
            assert.equal(await page.locator('.markdown-section img.gm-portrait').count(), 25);
            assert.equal(await page.locator('td img.gm-sides').count(), 3);
            assert.doesNotMatch(await page.innerText('.markdown-section'), /\*\*|\{\{|\[!(?:gm|rule|tip)\]/);
            for (const id of ['故事创作', '随机遭遇', 'z招式一览', '招恨特质']) {
                assert(index.some(i => i.path === route && i.id === id), '第十一章缺少小节 ' + id);
            }
            assert(refs.includes('12-spirit?id=四天王'));
        }
        if (route === '12-spirit') {
            assert(refs.includes('11-game-master?id=牵绊变身'));
            assert.equal(await page.getAttribute('body', 'data-chapter'), '12');
            assert.equal(await page.locator('.markdown-section blockquote').count(), 0);
            const ranks = await page.locator('.markdown-section h3 .spirit-rank').evaluateAll(images =>
                images.map(img => img.closest('h3').id));
            assert.deepEqual(ranks, ['英雄级','守护者级','半神级','神明级','初生级','原初存在']);
            const scenes = await page.locator('.rule-art img.book-art').evaluateAll(images =>
                images.map(img => img.src.split('/').pop()));
            assert.deepEqual(scenes, ['spirit-champion.webp','spirit-beasts.webp','spirit-titans.webp']);
            assert(refs.includes('04-pokemon-battles?id=能力变化'));
            assert(refs.includes('07-items?id=维生素'));
        }
        if (route === '00-introduction') {
            assert.match(await page.getAttribute('.chapter-scene img', 'src'), /scene-lab\.webp$/);
        }
        if (route === '01-marvelous-world') {
            assert.match(await page.innerText('.markdown-section'), /医疗室，吉利蛋/);
            assert.equal(await page.locator('.rule-art img[src$="scene-market.webp"]').count(), 1);
            assert.match(await page.getAttribute('.chapter-scene img', 'src'), /scene-journey\.webp$/);
        }
        if (route === '02-system-explained') {
            const content = await page.innerText('.markdown-section');
            assert.match(content, /就像幸福蛋一样/);
            assert.match(content, /即将爆炸的霹雳电球/);
            assert.equal(await page.locator('img[src$="scene-forest.webp"]').count(), 0);
        }
        if (route === '03-character-creation') {
            assert.equal(await page.locator('img[src$="scene-forest.webp"]').count(), 1);
            const card = page.locator('img[src$="pokemon-quickref.webp"]');
            assert(Number(await card.getAttribute('height')) / Number(await card.getAttribute('width')) > 0.75,
                '第 45 页快速参考图须包含第 13 栏');
        }
        if (route === '04-pokemon-battles') {
            const content = await page.innerText('.markdown-section');
            for (const term of ['活力碎片可使昏厥者', '大比鸟的鹦鹉学舌', '空气之刃', '喵喵的乱抓',
                '日光束、晨光', '具备飘浮特性', '仅万灵药', '使用持有物', '吃剩的东西']) {
                assert(content.includes(term), '第四章缺少对应译名 ' + term);
            }
            const steps = await page.locator('.step-panel img.sp-duo').evaluateAll(imgs =>
                imgs.map(i => i.src.split('/').pop()));
            assert.deepEqual(steps, ['battle-initiative.webp', 'battle-duo.webp']);
        }
        if (route === '08-pokedex') {
            assert.equal(await page.getAttribute('#navPrev', 'title'), '旅途必备物品');
            assert.equal(await page.getAttribute('#navNext', 'title'), '宝可梦招式');
            assert.equal(await page.locator('.intro-fields dt').count(), 12);
            assert.equal(await page.locator('h3 + .cat-d').count(), 1240);
            assert.equal(await page.locator('.dex-regions a').count(), 11);
            assert.equal(await page.locator('.cat-d table').count(), 0);
            await checkDexQuery(page);
            const query = page.getByRole('searchbox', {name:'查找宝可梦'});
            await query.fill('1024');
            assert.equal(await page.locator('.dex-results a').count(), 3);
            await query.fill('Huntail');
            assert.match(await page.innerText('.dex-results'), /#367 猎斑鱼/);
            await query.fill('任意招式');
            assert.match(await page.innerText('.dex-results'), /#151 梦幻/);
            await query.fill('');
            await page.check('.dex-lookup input[type=checkbox]');
            assert.equal(await page.locator('.dex-results a').count(), 315);
            await query.fill('妙蛙种子');
            await page.locator('.dex-results a').click();
            const dex = page.locator('[data-entry="d134-1"]');
            await dex.locator('summary').click();
            await dex.locator('td a').first().waitFor();
            assert.equal(await dex.locator('tbody tr').count(), 21);
            assert.equal(await dex.locator('a[href="#/10-abilities?id=茂盛"]').count(), 1);
            assert.equal(await dex.locator('a[href="#/08-pokedex?id=妙蛙草"]').count(), 1);
            assert.equal(await dex.locator('a[href="#/09-moves?id=撞击"]').count(), 1);
            const moves = await page.evaluate(() => {
                const cells = document.querySelector('#dex-cells').content.children;
                const ids = [...document.querySelectorAll('[data-learnset]')].flatMap(d => d.dataset.learnset.split(' '));
                return {count: ids.length / 3, valid: ids.every(i => !!cells[i]),
                    refs: [...document.querySelector('#dex-cells').content.querySelectorAll('a')].map(a => decodeURIComponent(a.hash.slice(2)))};
            });
            assert.equal(moves.count, 26419);
            assert(moves.valid);
            for (const ref of moves.refs) assert(index.some(i => i.path + '?id=' + i.id === ref), ref);
            assert(refs.includes('10-abilities'));
            assert(refs.includes('09-moves'));
        }
        if (route === '09-moves') {
            assert.equal(await page.getAttribute('#navPrev', 'title'), '宝可梦图鉴');
            assert.equal(await page.getAttribute('#navNext', 'title'), '宝可梦特性');
            assert.equal(await page.locator('.intro-targets dt').count(), 10);
            assert.equal(await page.locator('.type-grid .type-item').count(), 18);
            assert.equal(await page.locator('.intro-ref').count(), 30);
            assert.equal(await page.locator('.book-catalog.cat-m').count(), 853);
            assert.equal(await page.locator('.book-catalog.cat-s').count(), 33);
            assert.equal(await page.locator('.move-filter button').count(), 20);
            assert.equal(await page.locator('.move-extras a').count(), 4);
            assert.equal(await page.locator('.toc-list [data-target="水属性招式"]').count(), 1);
            assert.equal(await page.locator('.toc-list [data-target="缩入壳"]').count(), 0);
            assert.equal(await page.locator('.cat-s table').count(), 5);
            assert.equal(await page.locator('.cat-m').evaluateAll(cards =>
                new Set(cards.map(c => c.previousElementSibling.id)).size), 853);
            assert.equal(await page.locator('.markdown-section > h3 + .cat-m').count(), 853);
            const colors = selector => page.locator(selector).evaluateAll(bands =>
                new Set(bands.map(el => getComputedStyle(el).backgroundColor)).size);
            assert.equal(await colors('.cat-m .cat-band'), 19);
            assert.equal(await colors('.cat-s:not(.cat-type) .cat-band'), 5);
            const before = page.url();
            await page.locator('.move-filter .type-water').tap();
            assert.equal(page.url(), before);
            assert.equal(await page.locator('.cat-m:visible').count(), 45);
            assert.equal(await page.locator('.cat-type:visible').count(), 1);
            assert(await page.locator('.cat-type.type-water').isVisible());
            assert.equal(await page.locator('.toc-list [data-target="火属性招式"]').count(), 0);
            assert.equal(await page.locator('.cat-table:visible').count(), 5);
            assert.match(await page.innerText('.move-summary'), /水属性招式.*45/);
            assert(!await page.locator('#大晴天').isVisible());
            await page.locator('.move-filter .type-typeless').press('Enter');
            assert.equal(await page.locator('.cat-m:visible').count(), 9);
            assert.equal(await page.locator('.cat-m:visible dt').filter({hasText:'行动掷骰'}).count(), 9);
            assert(await page.locator('#冲抵').isVisible());
            await page.locator('.move-filter button[value=""]').tap();
            assert.equal(await page.locator('.cat-m:not([hidden])').count(), 853);
            assert.equal(await page.locator('.toc-list [data-target="火属性招式"]').count(), 1);
            await checkMoveQuery(page);
            await page.locator('[data-entry="m464-R5"] icon-frame.burn2').tap();
            await page.waitForSelector('#catalog-icon-tip:not([hidden])');
            assert.match(await page.innerText('#catalog-icon-tip'), /掷3枚概率骰/);
            await page.keyboard.press('Escape');
            const target = page.locator('.intro-targets .intro-icon').first();
            await target.tap();
            await page.waitForSelector('#catalog-icon-tip:not([hidden])');
            assert.match(await page.innerText('#catalog-icon-tip'), /单一目标/);
            await page.keyboard.press('Escape');
        }
        if (route === '10-abilities') {
            assert.equal(await page.getAttribute('#navPrev', 'title'), '宝可梦招式');
            assert.equal(await page.getAttribute('#navNext', 'title'), '游戏主持人');
            assert.equal(await page.locator('.intro-fields dt').count(), 5);
            assert.equal(await page.locator('.intro-example .intro-icon').count(), 3);
            assert.match(await page.innerText('.intro-example'), /掷3颗概率骰/);
            assert.match(await page.innerText('.markdown-section'), /进化后的宝可梦仍可使用进化前的特性/);
            assert.equal(await page.locator('.cat-a').count(), 313);
            assert.equal(await page.locator('.cat-a.cat-star').count(), 51);
            for (const key of ['a545-6', 'a548-6']) {
                assert.equal(await page.locator(`.cat-star[data-entry="${key}"]`).count(), 1);
            }
            for (const [i, name] of ['波导防护','龙皮肤','鳗鳗高升','火焰鬃毛','超级日光','贯穿钻','特级','辣椒喷发'].entries()) {
                assert.equal(await page.locator(`.ability-names a[href="#/10-abilities?id=${name}"]`).count(), 1);
                assert.equal(await page.locator(`[data-entry="a657-${i+1}"]`).evaluate(c => c.previousElementSibling.id), name);
            }
            assert.equal(await page.locator('.ability-letters a').count(), 24);
            assert.equal(await page.locator('.ability-names a').count(), 313);
            assert.equal(await page.locator('.toc-list [data-target="气闸"]').count(), 0);
            assert.equal(await page.locator('.cat-a').evaluateAll(cards =>
                new Set(cards.map(c => c.previousElementSibling.id)).size), 313);
            assert.equal(await page.locator('[data-entry="a565-7"] tbody tr').count(), 5);
            await page.locator('[data-entry="a548-4"] [aria-label="掷2颗伤害骰"]').tap();
            await page.waitForSelector('#catalog-icon-tip:not([hidden])');
            assert.match(await page.innerText('#catalog-icon-tip'), /掷2颗伤害骰/);
            await page.keyboard.press('Escape');
        }
        if (/^\d{2}-/.test(route)) {
            const art = page.locator('.markdown-section img.book-art');
            // 特性简介只有静电示例卡和行内图标，没有独立大图。
            if (route !== '10-abilities') assert(await art.count() > 0, route + ' 正文缺图');
            const counts = {'05-catching': 12, '06-training': 19, '07-items': 9, '08-pokedex': 1243, '09-moves': 2, '11-game-master': 32};
            if (counts[route]) assert.equal(await art.count(), counts[route], route + ' 正文插图数量有误');
            const loaded = await art.evaluateAll(images => Promise.all(images.map(async img => {
                const lazy = img.loading === 'lazy';
                img.loading = 'eager';
                await img.decode();
                return lazy && !!img.alt && img.naturalWidth === Number(img.getAttribute('width')) &&
                    img.naturalHeight === Number(img.getAttribute('height'));
            })));
            assert(loaded.every(Boolean), route + ' 插图尺寸、描述或加载方式有误');
        }
        for (const width of [1440, 1280, 1024, 769, 768, 390, 320]) {
            await page.setViewportSize({width, height: 844});
            await page.waitForFunction(() => document.querySelector('.sidebar').inert === (innerWidth <= 768));
            const fits = await page.evaluate(() => {
                const box = s => document.querySelector(s).getBoundingClientRect();
                return document.documentElement.scrollWidth <= innerWidth &&
                    box('.book-actions').right <= innerWidth &&
                    box('.book-brand h1').right <= box('.book-actions').left;
            });
            assert(fits, route + ' 布局溢出 ' + width);
            if (['balls', 'garden', 'fishing', 'mine', 'research', 'workshop', 'egg', 'camp', 'jobs', 'careers'].includes(route) || (route === 'cooking' && width <= 760)) {
                assert(await page.locator('.cooking-table').evaluateAll((nodes, expected) =>
                    nodes.length === expected && nodes.every(t => t.scrollWidth <= t.clientWidth + 1),
                    {cooking:13, garden:8, balls:8, fishing:13, mine:14, research:8, workshop:7, egg:7, camp:7, jobs:7, careers:7}[route]));
            }
        }
        await page.click('#paperToggle');
    }
    console.log('通过页面检查', routes.size + 1, '页，标题', index.length, '条');
    await checkDesktopToc(page, base);
    // 从第一章进入冠军之路，再跳转到同章的传说等级和第六章的训练课程。
    await page.goto(base + '#/01-marvelous-world');
    for (const [route, id] of [['12-spirit','冠军之路'], ['12-spirit','传说等级'], ['06-training','训练课程']]) {
        await page.locator('.markdown-section a[href="#/' + route + '?id=' + id + '"]:not(.anchor)').first().tap();
        await page.waitForFunction(target => Math.abs(document.getElementById(target)?.getBoundingClientRect().top - 84) < 3, id);
    }
    await page.goto(base + '#/04-pokemon-battles');
    await page.waitForSelector('.sp-duo');
    await page.click('#libraryButton');
    await page.click('[data-pref="size"][value="18"]');
    await page.click('[data-pref="spacing"][value="2.1"]');
    await page.click('[data-pref="width"][value="1040"]');
    await page.click('#dialogClose');
    await page.reload();
    await page.waitForSelector('button.book-term');
    const layout = await page.locator('.content .markdown-section').evaluate(el => {
        const s = getComputedStyle(el);
        return [s.fontSize, s.lineHeight, s.maxWidth];
    });
    assert.deepEqual(layout, ['18px', '37.8px', '1040px']);
    await page.locator('.book-term').filter({hasText:/^先攻$/}).first().tap();
    assert.match(await page.innerText('.term-info'), /Initiative/);
    await page.tap('.term-info a');
    await page.waitForSelector('.sidebar-nav a.active[href="#/appendix-glossary"]');
    await page.waitForFunction(() => Math.abs(document.getElementById(decodeURIComponent(location.hash.split('?id=')[1]))?.getBoundingClientRect().top - 84) < 3);
    await page.tap('#dexFab');
    await page.fill('#searchInput','先攻');
    await page.locator('.search-item').filter({hasText:'① 步骤一：先攻'}).first().tap();
    await page.waitForFunction(() => Math.abs(document.getElementById('①-步骤一：先攻')?.getBoundingClientRect().top - 84) < 3);
    await page.tap('#libraryButton');
    assert.match(await page.innerText('.reading-current'), /步骤一：先攻/);
    await page.tap('.save-here');
    await page.tap('.term-switch');
    assert.equal(await page.locator('.book-term').count(), 0);
    await page.tap('.reset-reading');
    await page.tap('#dialogClose');
    await page.goto(base + '#/');
    await page.waitForSelector('.cover');
    await page.reload();
    await page.tap('#dexFab');
    await page.waitForSelector('.query-history');
    assert.deepEqual(await page.locator('.search-suggests [data-q]').allTextContents(), ['先攻']);
    await page.tap('.query-history [data-q="先攻"]');
    await page.waitForSelector('.search-item');
    await page.fill('#searchInput', '');
    await page.tap('#forgetQueries');
    assert.equal(await page.locator('.query-history').count(), 0);
    await page.waitForSelector('.search-suggests [data-q="训练点"]');
    await page.tap('#searchClose');
    await page.tap('#libraryButton');
    await page.tap('.jump-mark');
    await page.waitForFunction(() => Math.abs(document.getElementById('①-步骤一：先攻')?.getBoundingClientRect().top - 84) < 3);
    await page.tap('#libraryButton');
    assert.match(await page.innerText('.reading-current'), /步骤一：先攻/);
    await page.tap('.remove-mark');
    assert.equal(await page.locator('.jump-mark').count(), 0);
    await page.tap('#dialogClose');
    console.log('通过翻译进度、阅读偏好、术语跳转、规则收藏与搜索历史检查');
    const art = page.locator('img.sp-duo').first();
    assert(await art.evaluate(i => i.loading === 'lazy' && i.hasAttribute('width') && i.hasAttribute('height')));
    await page.tap('#tocButton');
    await page.locator('#bookDialog summary').filter({hasText:'天气'}).click();
    await page.locator('#bookDialog a').filter({hasText:'大晴天'}).first().click();
    await page.waitForFunction(() => Math.abs(document.getElementById('大晴天').getBoundingClientRect().top - 84) < 3);
    // 已滚到长章节深处时，目录顶部的回顶操作仍须可见。
    await page.tap('#tocButton');
    await page.tap('#tocTop');
    await page.waitForFunction(() => scrollY === 0 && document.activeElement.tagName === 'H1');
    assert(!page.url().includes('?id='));
    assert.equal(await page.locator('.tl-item img.book-art').count(), 0);

    // 矮屏中由内容区滚动。外壳如果高于自身可视区域，底部结果就会被裁掉。
    await page.setViewportSize({width: 568, height: 320});
    for (const [trigger, panel] of [['#tocButton', '#bookDialog'], ['#dexFab', '.search-panel']]) {
        await page.tap(trigger);
        if (trigger === '#dexFab') {
            await page.fill('#searchInput', '先攻');
            await page.waitForSelector('.search-item');
        }
        assert(await page.locator(panel).evaluate(el => el.scrollHeight <= el.clientHeight + 1), panel);
        await page.keyboard.press('Escape');
    }
    await page.setViewportSize({width: 320, height: 600});
    for (const [route, oldId, id] of [['icons','战斗场地','对战场地'],
        ['itemprice','治疗用品','治愈道具'], ['itemprice','汉方药','中药']]) {
        await page.goto(base + '#/' + route + '?id=' + encodeURIComponent(oldId));
        await page.waitForFunction(key => Math.abs(document.getElementById(key)?.getBoundingClientRect().top - 84) < 3, id);
    }
    await page.goto(base + '#/itemprice');
    await page.fill('.item-filter input', '解毒药');
    assert(await page.locator('.markdown-section tbody tr:visible').count());
    assert.equal(await page.locator('.markdown-section img:not([loading=lazy])').count(), 0);
    const priceRows = page.locator('.item-table tbody tr');
    const shown = page.locator('.item-table tbody tr:visible');
    await page.fill('.item-filter input', '珍稀热锅主材');
    assert.equal(await shown.count(), 1);
    assert.match(await shown.innerText(), /800/);
    await page.fill('.item-filter input', '球果工坊');
    assert.equal(await shown.count(), 8);
    await page.fill('.item-filter input', '田野调查装备');
    assert.deepEqual(await shown.locator('td:nth-child(2)').allInnerTexts(), ['150','400','800','100']);
    assert.equal(await shown.locator('a[href^="#/research"]').count(), 4);
    await page.fill('.item-filter input', '装备改装配件');
    assert.match(await shown.filter({hasText:'夜光表盘'}).innerText(), /1 骰生存减值.*强磁/);
    assert.deepEqual(await shown.evaluateAll(rows => rows.map(row => [
        row.cells[0].textContent.trim(), row.cells[1].textContent.trim(),
        row.cells[2].querySelector('a[href^="#/careers?id="]').textContent.trim()
    ])), parts);
    await page.fill('.item-filter input', '营地模块');
    assert.deepEqual(await shown.evaluateAll(rows =>
        rows.map(row => [row.cells[0].textContent.trim(), row.cells[1].textContent.trim()])), campModules);
    assert.equal(await shown.locator('a[href="#/camp?id=八套营地模块"]').count(), 8);
    await page.fill('.item-filter input', '保鲜备餐柜 800');
    assert.equal(await shown.count(), 1);
    assert.match(await shown.innerText(), /两份.*次日中午不降阶/);
    await page.fill('.item-filter input', '护理隔间 1500');
    assert.equal(await shown.count(), 1);
    await page.fill('.item-filter input', '孵蛋与培育物资');
    assert.deepEqual(await shown.locator('td:nth-child(2)').allInnerTexts(), ['800','3,500','3,500','非卖品','非卖品']);
    assert.equal(await shown.locator('a[href^="#/egg"]').count(), 5);
    assert.equal(await shown.locator('td.item-description').count(), 5);
    for (const [query, target] of [['红线 亲子配合','亲代的纪念物'], ['治愈球 意志值','第一颗精灵球'], ['便携孵蛋箱 每颗蛋','护蛋装备']]) {
        await page.fill('.item-filter input', query);
        assert.equal(await shown.count(), 1, query);
        assert.equal(await shown.locator('a[href="#/egg?id=' + target + '"]').count(), 1, query);
    }
    await page.fill('.item-filter input', '生态孵蛋器 3500');
    assert.equal(await shown.count(), 1);
    await page.fill('.item-filter input', '垂钓装备');
    assert.equal(await shown.count(), 5);
    for (const [tool, price] of [['探险工具组','300'], ['挖洞钻','500'], ['专业采矿套件','1,500'], ['探宝器','3,000']]) {
        await page.fill('.item-filter input', tool);
        assert.equal(await shown.count(), 1);
        assert.equal(await shown.locator('td').nth(1).innerText(), price);
        assert.equal(await shown.locator('a[href^="#/mine"]').count(), 1);
    }
    await page.fill('.item-filter input', '厉害钓竿 3500');
    assert.equal(await shown.count(), 1);
    assert.match(await shown.innerText(), /3,500/);
    await page.fill('.item-filter input', '园艺与营地药箱');
    assert.equal(await shown.count(), 11);
    await page.fill('.item-filter input', '豪华温室培养箱 3500');
    assert.equal(await shown.count(), 1);
    assert.match(await shown.innerText(), /3,500/);
    await page.fill('.item-filter input', '便携精密工坊箱 2500');
    assert.equal(await shown.count(), 1);
    assert.equal(await shown.locator('td').nth(1).innerText(), '2,500');
    assert.match(await shown.innerText(), /保住核心/);
    for (const query of ['南国贝壳 回线芯', '海边的玻璃 水密壳', '月之石 月石碎晶']) {
        await page.fill('.item-filter input', query);
        assert.equal(await shown.count(), 1, query);
        assert.equal(await shown.locator('a[href^="#/balls"]').count(), 1);
    }
    await page.fill('.item-filter input', '卡娜莉 1300');
    assert.equal(await shown.count(), 1);
    assert.match(await shown.innerText(), /1,300/);
    await page.click('.item-categories [aria-label="精灵球"]');
    assert(await page.isVisible('.item-empty'));
    await page.fill('.item-filter input', '友友球');
    assert.equal(await shown.count(), 1);
    assert.match(await shown.innerText(), /忠诚度/);
    assert.equal(await page.locator('#pageToc .toc-l2').count(), 1);
    const itemRule = page.locator('.item-rule:visible').filter({hasText:'折算规则'});
    assert(!await itemRule.locator('.rule-card').isVisible());
    await itemRule.locator('summary').click();
    assert(await itemRule.locator('.rule-card').isVisible());
    await page.click('#clearItems');
    assert.equal(await shown.count(), await priceRows.count());
    assert(await page.locator('.item-table, .item-table td').evaluateAll(nodes =>
        nodes.every(el => el.scrollWidth <= el.clientWidth + 2)));
    await page.click('.item-guide summary');
    assert(await page.isVisible('.item-guide .rule-card'));
    await page.goto(base + '#/typechart');
    await page.click('#tcGrid .type-electric');
    assert.match(await page.innerText('#tcRelations .immune'), /地面/);
    await page.click('[aria-controls="typeDual"]');
    await page.click('.td-chip[data-type="fire"]');
    await page.click('.td-chip[data-type="flying"]');
    assert.match(await page.innerText('#tdResult .is-x4'), /岩石/);
    await page.selectOption('#tdAttack', 'rock');
    assert.match(await page.innerText('.td-match'), /伤害 \+2/);
    await page.click('[data-unit="game"]');
    assert.match(await page.innerText('.td-match'), /4×/);
    await page.check('#tdThird');
    await page.click('.td-chip.type-bug');
    assert.match(await page.innerText('.td-match'), /8×/);
    await page.click('[data-unit="trpg"]');
    assert.match(await page.innerText('.td-match'), /裁定/);
    await page.selectOption('#tdAttack', 'ground');
    assert.match(await page.innerText('.td-match'), /免疫/);
    await page.click('[aria-controls="teamChart"]');
    const selects = page.locator('#tmList select');
    await selects.first().selectOption('fire');
    assert(await selects.last().locator('option[value=fire]').isDisabled());
    await selects.last().selectOption('flying');
    await page.click('#tmAdd');
    await selects.nth(2).selectOption('steel');
    assert.equal(await page.locator('.tm-heat td').count(), 36);
    assert.match(await page.innerText('.tm-risk'), /2 号\s*可抵抗或免疫/);
    await page.reload();
    await page.waitForSelector('#teamChart:visible');
    assert.equal(await selects.nth(1).inputValue(), 'flying');
    const cards = JSON.stringify({'pb@0':{type:'水 / 飞行'}, 'pb@1':{type:'未知'}, 'pb@2':{type:'Grass/Steel'}});
    await page.evaluate(data => localStorage.setItem('poketrpg.sheets.v1', data), cards);
    await page.click('#tmImport');
    assert.match(await page.innerText('#tmNotice'), /跳过/);
    assert.equal(await selects.first().inputValue(), 'fire');
    await page.locator('#tmNotice button').first().click();
    assert.equal(await selects.first().inputValue(), 'water');
    assert.equal(await selects.last().inputValue(), 'steel');
    assert.equal(await page.evaluate(() => localStorage.getItem('poketrpg.sheets.v1')), cards);
    await page.evaluate(() => localStorage.removeItem('poketrpg.sheets.v1'));
    for (const type of ['bug', 'electric', 'psychic', 'ice']) {
        await page.click('#tmAdd');
        await page.locator('.tm-row').last().locator('select').first().selectOption(type);
    }
    assert.equal(await page.locator('.tm-heat td').count(), 108);
    assert(await page.locator('#tmAdd').isDisabled());
    assert(await page.locator('.tm-heat, .tm-heat td').evaluateAll(nodes =>
        nodes.every(el => el.scrollWidth <= el.clientWidth + 1)));
    await page.evaluate(() => localStorage.setItem('poketrpg.dicelog.v1',
        JSON.stringify([{t:Date.now(), n:2, d:[2,5], s:1}])));
    await page.click('#quickDice');
    await page.waitForSelector('#bookDialog #drRoll');
    assert.match(await page.innerText('#bookDialog #drOutput'), /1 个成功/);
    await page.click('#bookDialog #drRoll');
    assert(!await page.isVisible('#tocTop'));
    assert.match(await page.innerText('#bookDialog #drOutput'), /成功/);
    await page.keyboard.press('Escape');
    await checkDice(page, base);
    if (await page.getAttribute('html','data-paper') !== 'night') await page.click('#paperToggle');
    await page.goto(base + 'sheets.html');
    assert.equal(await page.getAttribute('html', 'data-paper'), 'night');
    assert.equal(await page.getAttribute('html', 'data-skin'), 'atlas');
    await page.click('#skinToggle');
    assert.equal(await page.getAttribute('html', 'data-skin'), 'classic');
    assert.equal(await page.getAttribute('html', 'data-paper'), 'night');
    await page.click('#skinToggle');
    assert(!await page.isVisible('#slotBar'));
    await page.click('#editForm');
    await page.locator('#cardFields input').first().fill('测试员');
    await page.reload();
    assert.equal(await page.inputValue('#sheet-tf [data-f=name]'), '测试员');
    await page.click('[data-view=pf]');
    assert(await page.isVisible('#slotBar'));
    await page.click('[data-slot="5"]');
    assert(await page.locator('#slotBar').evaluate(bar => {
        const slots = [...bar.querySelectorAll('button')];
        return slots.length === 6 && slots.every(slot => slot.offsetTop === slots[0].offsetTop &&
            slot.getBoundingClientRect().right <= innerWidth) && bar.scrollWidth <= bar.clientWidth;
    }), '手机队伍选择器应在一行内显示');
    const download = page.waitForEvent('download');
    await page.click('#btnExport');
    const png = fs.readFileSync(await (await download).path());
    assert.equal(png.readUInt32BE(16), 1644);
    assert.equal(png.readUInt32BE(20), 1151);
    console.log('通过移动目录、工具、夜间主题与角色卡检查');
}

async function checkDice(page, base) {
    // 临时浏览器内固定骰面，覆盖临界值和重掷，不依赖随机出现失败骰。
    await page.goto(base + '#/dice');
    await page.waitForSelector('#drRoll');
    assert.equal(await page.locator('#drLogList li').count(), 2);
    const output = () => page.innerText('#drOutput');
    const roll = () => page.click('#drRoll');
    await page.evaluate(() => { window.prevRandom = Math.random; Math.random = () => 0; });
    try {
        await page.click('[data-pool="3"]');
        await page.click('[data-action="3"]');
        await roll();
        assert.match(await output(), /大失败/);
        await page.click('#drBonus');
        assert.match(await output(), /判定失败/);
        assert(await page.isHidden('#drRetry'));
        await page.click('#drLogList [data-repeat="0"]');
        assert.match(await output(), /大失败/);
        await page.click('#drOutput [data-index="2"]');
        await page.evaluate(() => { Math.random = () => 0.99; });
        await page.click('#drRetry');
        assert.match(await output(), /第 3 枚 1 → 6/);
        assert(await page.isHidden('#drBonus'));
        await roll();
        assert.match(await output(), /判定成功/);
        await page.click('[data-mode="chance"]');
        await roll();
        assert.match(await output(), /已触发/);
        await page.evaluate(() => { Math.random = () => 0.75; });
        await roll();
        assert.match(await output(), /未触发/);
        await page.evaluate(() => { Math.random = () => 0.99; });
        await page.click('[data-mode="initiative"]');
        await page.fill('#drBase', '7');
        await roll();
        assert.match(await output(), /先攻 13/);
        await page.click('[data-mode="damage"]');
        await page.selectOption('#drModifier', '2');
        await roll();
        assert.match(await output(), /5 点伤害/);
        await page.evaluate(() => { Math.random = () => 0; });
        await roll();
        assert.match(await output(), /1 点伤害/);
        await page.selectOption('#drModifier', '-1');
        await roll();
        assert.match(await output(), /0 点伤害/);
        assert(await page.isHidden('#drBonus'));
    } finally {
        await page.evaluate(() => { Math.random = window.prevRandom; delete window.prevRandom; });
    }
}

async function checkOffline(page, base) {
    await page.goto(base);
    const status = page.locator('#offlineStatus');
    const progress = (files.size - 1) + '/' + files.size;
    await status.filter({hasText:progress}).waitFor({timeout:60000});
    assert.match(await status.innerText(), /正在下载离线规则书/);
    const other = await page.context().newPage();
    await other.setViewportSize({width:320, height:740});
    await other.goto(base);
    await other.locator('#offlineStatus').filter({hasText:progress}).waitFor({timeout:10000});
    // 只推进第二个页面的时钟，下载本身仍在真实的 Service Worker 里进行。
    await other.evaluate(() => {
        const now = Date.now;
        Date.now = () => now() + 25000;
    });
    await other.locator('#offlineStatus').filter({hasText:'暂时没有新进度'}).waitFor({timeout:5000});
    assert(await other.locator('#offlineStatus').evaluate(el => el.scrollWidth <= el.clientWidth));
    await other.close();
    await page.goto(base + '#/00-introduction');
    await page.locator('#bookNotice button').filter({hasText:'关闭'}).click();
    await page.goto(base + '#/');
    await status.filter({hasText:progress}).waitFor();
    assert(await page.locator('#bookNotice').isHidden());
    interruptLast();
    await page.waitForFunction(() => document.querySelector('#bookNotice')?.textContent.includes('离线更新未完成'), null, {timeout:60000});
    assert.equal(interruptions, 3, '正文中断时应尝试三次');
    const remaining = await page.evaluate(async () => {
        const cache = await caches.open('poke-trpg-v63:' + new URL('./', location.href).href);
        return (await cache.keys()).length;
    });
    assert.equal(remaining, files.size - 1);
    updatePhase = 1;
    await Promise.all([page.waitForEvent('load'), status.getByRole('button', {name:'刷新重试'}).click()]);
    await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated', null, {timeout:60000});
    await status.filter({hasText:'离线准备完成'}).waitFor();
    assert.deepEqual(resumedDownloads, [interrupted], '再次安装仅应补齐中断文件');
    console.log('通过正文断流重试与续传检查');
    const count = await page.evaluate(async () => {
        const key = (await caches.keys()).find(k => k.includes('/offline/'));
        return (await (await caches.open(key)).keys()).length;
    });
    assert.equal(count, files.size);
    await page.context().setOffline(true);
    await page.reload();
    await page.waitForSelector('.cover');
    await status.filter({hasText:'离线准备完成'}).waitFor();
    assert(await page.locator('#bookNotice').isHidden());
    console.log('通过下载进度、跨标签页、关闭提示与离线重开检查');
    for (const [route, selector] of [
        ['careers', '.cooking-table img[alt="山地自行车"]'],
        ['jobs', '.cooking-table img[alt="星星沙子"]'],
        ['camp', '.cooking-table img[alt="小号露营帐篷"]'],
        ['egg', '.cooking-table img[alt="红线"]'],
        ['research', '.cooking-table img[alt="宝可梦图鉴"]'],
        ['workshop', '.cooking-table img[alt="招式记录·变化"]'],
        ['mine', '.cooking-table img[alt="水之石"]'],
        ['fishing', '.cooking-table img[alt="诱饵球"]'],
        ['balls', '.markdown-section .ball-icon'],
        ['garden', '.cooking-table img[alt="比巴果"]'],
        ['cooking', '.cooking-table.paired-flavors']
    ]) {
        await page.goto(base + '#/' + route);
        await page.waitForSelector(selector);
        if (route === 'cooking') {
            await page.click('#skinToggle');
            assert.equal(await page.getAttribute('html', 'data-skin'), 'classic');
        }
        await page.evaluate(() => Promise.all(Array.from(document.querySelectorAll('.markdown-section img'), img => {
            img.loading = 'eager';
            return img.decode();
        })));
    }
    await page.click('#skinToggle');
    await page.goto(base + '#/');
    console.log('通过离线 DIY 表格、配图与皮肤切换检查');
    // 逐章离线首次打开，验证懒加载插图也能从完整离线包解码。
    await page.waitForSelector('.cover');
    const chapters = await page.locator('.sidebar-nav a:has(.side-icon)').evaluateAll(links => links.map(a => a.hash.slice(2)));
    assert(chapters.includes('11-game-master'));
    assert(chapters.includes('12-spirit'));
    for (const route of chapters) {
        await page.goto(base + '#/' + route);
        await page.waitForSelector('.sidebar-nav a.active[href="#/' + route + '"]');
        if (route === '04-pokemon-battles') {
            await page.waitForSelector('.sp-duo');
            const battle = await page.innerText('.markdown-section');
            assert.match(battle, /每轮结束时，对目标掷2颗无属性伤害骰/);
            assert.match(battle, /暴走招式每轮最多可连续使用3次/);
            assert.match(battle, /连续行动允许单回合内重复同一招式最多5次/);
            assert.equal((battle.match(/每轮开始时，除(火属性|水属性|飞行属性)/g) || []).length, 3);
            assert.match(battle, /每轮开始时，目标进行洞察掷骰/);
            assert.match(battle, /自己的回合开始时掷洞察/);
            await page.waitForSelector('button.book-term');
        }
        if (route === '08-pokedex') {
            await page.keyboard.press('Control+k');
            await page.fill('#searchInput', 'Pecharunt');
            await page.locator('.search-item').filter({hasText:'桃歹郎'}).first().click();
            const card = page.locator('[data-entry="d432-2"]');
            await card.locator('summary').click();
            await card.locator('td a[href="#/09-moves?id=邪毒锁链"]').waitFor();
        }
        if (route === '09-moves') {
            await page.fill('.move-query [name=keyword]', '火焰拳');
            await page.locator('.move-filter .type-fire').click();
            assert.equal(await page.locator('.cat-m:not([hidden])').count(), 1);
            await page.keyboard.press('Control+k');
            await page.fill('#searchInput', 'Malignant Chain');
            await page.locator('.search-item').filter({hasText:'邪毒锁链'}).first().click();
            await page.waitForFunction(() => {
                const card = document.querySelector('[data-entry="m508-L1"]');
                const y = card?.getBoundingClientRect().top;
                return y > 60 && y < 220;
            });
            assert.match(await page.innerText('[data-entry="m508-L1"]'), /掷5枚概率骰.*剧毒/);
            assert.equal(await page.getAttribute('.move-filter .type-poison', 'aria-pressed'), 'true');
            assert.equal(await page.inputValue('.move-query [name=keyword]'), '');
        }
        if (route === '10-abilities') {
            await page.keyboard.press('Control+k');
            await page.fill('#searchInput', 'Rocky Payload');
            await page.locator('.search-item').filter({hasText:'搬岩'}).first().click();
            await page.waitForFunction(() => {
                const y = document.querySelector('[data-entry="a564-5"]')?.getBoundingClientRect().top;
                return y > 60 && y < 220;
            });
            assert.match(await page.innerText('[data-entry="a564-5"]'), /额外增加2颗骰子/);
        }
        await page.evaluate(() => Promise.all(Array.from(document.images, img => {
            img.loading = 'eager';
            return img.decode();
        })));
    }
    await page.goto(base + 'sheets.html');
    await page.waitForSelector('#sheet-tf');
    console.log('通过离线包检查', count, '个文件');

    // 发布新版本后再次打开：只应下载有改动的文件，并自动切换成新版。
    await page.context().setOffline(false);
    updatePhase = 2;
    updateDownloads = 0;
    await page.goto(base + '#/00-introduction');
    await page.waitForSelector('.markdown-section h1');
    let updated = false;
    for (let i = 0; i < 60 && !updated; i++) {
        await page.waitForTimeout(500);
        updated = (await page.innerText('.markdown-section').catch(() => '')).includes('离线更新测试标记');
    }
    assert(updated, '新版本就绪后应自动加载新版正文');
    assert.equal(updateDownloads, 1, '更新应只下载有改动的文件');
    const afterUpdate = await page.evaluate(async () => {
        const own = (await caches.keys()).find(k => k.startsWith('poke-trpg-v63:'));
        return {
            keys: await caches.keys(),
            count: (await (await caches.open(own)).keys()).length,
            controller: navigator.serviceWorker.controller?.state
        };
    });
    assert.equal(afterUpdate.count, files.size);
    assert.equal(afterUpdate.controller, 'activated');
    console.log('通过离线增量更新检查，仅下载', updateDownloads, '个文件');
}

async function main() {
    execFileSync(process.env.PYTHON || 'python', ['_dev/cache_manifest.py'], {cwd:root, stdio:'inherit'});
    for (const js of [...files, 'sw.js'].filter(f => f.endsWith('.js'))) {
        execFileSync(process.execPath, ['--check', js], {cwd:root, stdio:'inherit'});
    }
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const base = 'http://127.0.0.1:' + server.address().port;
    const browser = await chromium.launch(process.env.CHROME_PATH ?
        {executablePath: process.env.CHROME_PATH} : {channel: 'chrome'});
    try {
        const errors = [];
        for (const [fn, prefix] of [[checkReader,'read/'], [checkOffline,'offline/']]) {
            const context = await browser.newContext({hasTouch:true});
            const page = await context.newPage();
            page.setDefaultTimeout(10000);
            // 首次载入与整页刷新可能超过 10 秒，普通交互仍限 10 秒。
            page.setDefaultNavigationTimeout(35000);
            page.on('pageerror', e => errors.push(e.message));
            page.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
            await fn(page, base + '/' + prefix);
            await page.context().close();
        }
        assert.deepEqual(errors, []);
    } finally { await browser.close(); }
}

main().catch(e => { console.error(e); process.exitCode = 1; }).finally(() => server.close());

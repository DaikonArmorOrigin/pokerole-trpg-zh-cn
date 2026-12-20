const {chromium} = require('../qa/node_modules/playwright-core');
const assert = require('node:assert/strict');
const {pathToFileURL} = require('node:url');
const path = require('node:path');
const url = pathToFileURL(path.resolve(__dirname, '../tmp/catalog/index.html')).href;

async function check(browser, mobile) {
    const page = await browser.newPage({viewport: mobile ? {width: 360, height: 745} : {width: 1170, height: 850},
        hasTouch: mobile, isMobile: mobile});
    const errors = [];
    page.setDefaultTimeout(4500);
    page.on('pageerror', e => errors.push(e.message));
    page.on('requestfailed', req => errors.push(req.url()));
    await page.goto(url);
    const tip = page.locator('#catalog-icon-tip');
    const query = value => page.fill('#query', value);
    const test = async (selector, expected) => {
        const el = page.locator(selector).first();
        await el.scrollIntoViewIfNeeded();
        await (mobile ? el.tap() : el.hover());
        await tip.waitFor({state:'visible'});
        assert.match(await tip.innerText(), expected);
        assert.ok(await tip.evaluate(t => {
            const r = t.getBoundingClientRect();
            return r.top >= 0 && r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight;
        }));
        assert.ok(await el.locator('img').evaluateAll(imgs => imgs.every(img => img.complete && !!img.naturalWidth)));
        assert.ok(await el.evaluate(item => {
            const group = item.closest('.cat-icons');
            if (!group) return true;
            const bounds = group.getBoundingClientRect();
            const box = document.getElementById('catalog-icon-tip').getBoundingClientRect();
            return box.right <= bounds.left || box.bottom <= bounds.top || box.top >= bounds.bottom;
        }));
        if (process.env.CATALOG_CAPTURE && (expected.source === '远程招式' || expected.source === '专属特性')) {
            await page.waitForTimeout(240);
            await page.screenshot({path:path.join(__dirname, '../tmp/catalog/', expected.source + (mobile ? '-small' : '') + '.png')});
        }
        await (mobile ? el.tap() : page.mouse.move(1,1));
        await tip.waitFor({state:'hidden'});
    };
    await test('.cat-band .cat-symbol', /新手级/);
    const grass = page.locator('.type-grass').first();
    await (mobile ? grass.tap() : grass.hover());
    await page.locator('.type-tooltip.visible').waitFor();
    assert.match(await page.innerText('.type-tooltip.visible'), /克制/);
    await page.keyboard.press('Escape');
    await page.locator('.type-tooltip.visible').waitFor({state:'hidden'});
    await page.locator('summary').first().click();
    await test('td .cat-symbol', /入门级/);
    await query('d657-45');
    assert.equal(await page.locator('[data-entry="d657-45"]').count(), 1);
    assert.match(decodeURI(await page.locator('article a').first().getAttribute('href')), /新版\/08b-pokedex-138-447.pdf#page=297$/);
    await query('456');
    await test('[data-entry="m440-L3"] .cat-band .cat-symbol', /物理招式/);
    await test('[data-entry="m440-L3"] [aria-label="远程招式"]', /远程招式/);
    if (!mobile) {
        await page.keyboard.press('Tab');
        const el = page.locator('[data-entry="m440-L4"] .cat-icons .cat-symbol').first();
        // 聚焦触发的滚动会关闭浮窗。待浏览器派发完滚动事件再模拟按键。
        await el.scrollIntoViewIfNeeded();
        await el.focus();
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        await page.keyboard.press('Enter');
        await tip.waitFor({state:'visible'});
        await page.keyboard.press('Escape');
        await tip.waitFor({state:'hidden'});
    }
    await page.click('#theme');
    await query('m508-L1');
    await test('.cat-icons [aria-label="剧毒5"]', /掷5枚概率骰.*剧毒/);
    assert.match(await page.locator('#list .meta a').first().getAttribute('href'), /09b-moves-456-543.pdf#page=69$/);
    await query('m529-L1');
    assert.match(await page.innerText('#list'), /行动掷骰/);
    assert.match(await page.locator('#list .meta a').first().getAttribute('href'), /09c-tables-544-548.pdf#page=2$/);
    await test('.cat-icons [aria-label="反应↑1"]', /命中掷骰或伤害掷骰/);
    await query('a536-4');
    await test('.cat-band .cat-symbol', /专属特性/);
    await test('.cat-icons [aria-label="下雨"]', /天气仍会持续/);
    await query('m441-L1');
    await test('.cat-icons [aria-label="持续伤害"]', /每轮结束时/);
    await query('m459-R1');
    await test('.cat-icons [aria-label="替换对手"]', /替换对手/);
    await query('m464-R5');
    await test('.cat-icons [aria-label="灼伤2级，3枚概率骰"]', /掷3枚概率骰/);
    await query('a564-5');
    await test('.cat-icons [aria-label="伤害骰+2"]', /额外增加2颗骰子/);
    await query('a657-7');
    assert.match(await page.innerText('#list'), /特级.+Premium Grade/);
    assert.match(await page.locator('#list .meta a').first().getAttribute('href'), /10b-abilities-552-596.pdf#page=27$/);
    await test('.cat-icons [aria-label="特攻↑2"]', /特攻永久提高2点/);
    await query('a551-6');
    await test('.cat-icons [aria-label="意志+1"]', /意志值永久提高1点/);
    await query('a552-3');
    await test('.cat-icons [aria-label="掷2颗伤害骰"]', /掷2颗无属性伤害骰/);
    await query('a538-2');
    await test('.cat-icons [aria-label="范围内友方"]', /使用者自身不受/);
    await page.goto(new URL('pokedex.html', url).href);
    assert.equal(await page.locator('article').count(), 4);
    await test('#d134-1 [aria-label="最初的伙伴"]', /推荐新玩家/);
    assert.equal(await page.locator('.cat-profile > img').count(), 4);
    await page.fill('#search', 'Bulbasaur');
    assert.equal(await page.locator('article:visible').count(), 1);
    await page.click('#d134-1 [data-ref=a558-6]');
    assert.match(await page.innerText('aside'), /额外增加2颗骰子/);
    await page.click('aside button');
    await page.click('#d134-1 [data-ref=d134-3]');
    assert.equal(await page.locator('article:visible').count(), 4);
    await page.click('#d134-3 summary');
    assert.equal(await page.locator('#d134-3 tbody tr').count(), 24);
    await page.click('#d134-3 [data-ref=m472-R3]');
    assert.match(await page.innerText('aside'), /非幽灵使用者/);
    await test('aside [aria-label="力量↑1"]', /力量和物防/);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.fill('#search', '厚脂肪');
    assert.equal(await page.locator('aside').count(), 0);
    assert.equal(await page.locator('article:visible').count(), 1);
    await page.goto(new URL('abilities.html',url).href);
    assert.equal(await page.locator('article').count(), 7);
    assert.equal(await page.locator('.cat-star').count(), 1);
    assert.equal(await page.locator('#a536-2 .type-item').count(), 2);
    assert.equal(await page.locator('#a536-7 icon-frame.buff').count(), 5);
    await page.fill('#search', 'Aerilate');
    await test('#a536-2 [aria-label="伤害骰+1"]', /属性一致加成/);
    await page.fill('#search', '诱爆');
    await test('#a536-3 [aria-label="伤害2"]', /非远程物理招式/);
    await page.fill('#search','');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.goto(url);
    await query('d395-1');
    await page.locator('summary').first().click();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.goto(new URL('bug.html',url).href);
    assert.equal(await page.locator('article[id^="m"]').count(), 31);
    assert.equal(await page.locator('#s440-L1 .type-item').count(), 11);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    if (process.env.CATALOG_CAPTURE) {
        await page.screenshot({path:path.join(__dirname, '../tmp/catalog/', mobile ? 'bug-small.png' : 'bug.png')});
    }
    await test('#m440-L3 [aria-label="远程招式"]', /远程招式/);
    await page.fill('#search','花粉团');
    assert.equal(await page.locator('article:visible').count(), 1);
    await test('#m441-R1 [aria-label="治愈2"]', /恢复2点HP/);
    await page.click('#theme');
    await page.fill('#search','Twineedle');
    await test('#m443-L1 [aria-label="中毒2"]', /每次命中都掷2枚概率骰/);
    await page.fill('#search','线阱');
    await test('#m442-L2 [aria-label="敏捷↓2"]', /非远程的物理招式/);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.goto(new URL('typeless.html',url).href);
    assert.equal(await page.locator('article[id^="m"]').count(), 9);
    assert.equal(await page.locator('article[id^="s"]').count(), 15);
    assert.equal(await page.locator('tbody tr').count(), 52);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.fill('#search','Grapple');
    await test('#m528-R5 [aria-label="变化战技"]', /变化战技/);
    await test('#m528-R5 [aria-label="封锁"]', /维持擒抱/);
    await page.fill('#search','树果风味');
    const dark = page.locator('#s530-R3 .type-dark');
    await (mobile ? dark.tap() : dark.hover());
    await page.locator('.type-tooltip.visible').waitFor();
    assert.match(await page.innerText('.type-tooltip.visible'), /克制/);
    await page.keyboard.press('Escape');
    await page.click('#theme');
    for (const [title, key] of [['力量表','s532-R1'], ['敏捷表','s532-R3']]) {
        await page.getByRole('button', {name:title}).click();
        assert.equal(await page.inputValue('#search'), '');
        assert.ok(await page.locator('#' + key + ' th').first().evaluate(el => el.getBoundingClientRect().top < innerHeight));
        assert.equal(await page.locator('#' + key + ' .cat-scale').count(), 10);
    }
    assert.ok(await page.evaluate(() => [...document.querySelectorAll('.book-catalog,td,article')].every(el =>
        el.scrollWidth <= el.clientWidth + 1)));
    assert.deepEqual(errors, []);
    console.log(mobile ? '触屏通过' : '鼠标与键盘通过');
    await page.close();
}
(async () => {
    const browser = await chromium.launch(process.env.CHROME_PATH ? {executablePath: process.env.CHROME_PATH} : {channel:'chrome'});
    try {
        await check(browser, false);
        await check(browser, true);
    } finally {
        await browser.close();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });

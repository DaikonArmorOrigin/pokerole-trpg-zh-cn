/* 从当前站点渲染已上线正文。只开放离线清单中的静态资源。 */
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('./qa/node_modules/playwright-core');
const root = path.resolve(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name));

const site = 'https://daikonarmororigin.github.io/pokerole-trpg-zh-cn/';
const mime = {'.html':'text/html', '.js':'text/javascript', '.md':'text/markdown', '.webp':'image/webp',
    '.css':'text/css', '.png':'image/png', '.svg':'image/svg+xml', '.webmanifest':'application/manifest+json'};

module.exports = async function renderBook(prepare, save, cover, style) {
    const [out, ...chapters] = process.argv.slice(2);
    const files = new Set(JSON.parse(fs.readFileSync(path.join(out, 'files.json'))));
    const server = http.createServer((req, res) => {
        const file = new URL(req.url, 'http://localhost').pathname.slice(1) || 'index.html';
        if (!files.has(file)) return res.writeHead(404).end();
        res.writeHead(200, {'Content-Type':mime[path.extname(file)]});
        res.end(read(file));
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const base = 'http://127.0.0.1:' + server.address().port + '/';
    let browser;
    try {
        browser = await chromium.launch(process.env.CHROME_PATH ?
            {executablePath:process.env.CHROME_PATH} : {channel:'chrome'});
        const ctx = await browser.newContext();
        await ctx.addInitScript(() => localStorage.setItem('poketrpg.skin.v1', 'classic'));
        if (!chapters.length) {
            await cover(await ctx.newPage(), out, site, read);
        }
        for (const file of chapters) {
            const page = await ctx.newPage();
            const slug = file.slice(0, -3);
            const errors = [];
            page.on('pageerror', err => errors.push(err.stack));
            await page.goto(base + '#/' + slug, {waitUntil:'domcontentloaded'});
            await page.waitForSelector('.sidebar-nav a.active[href="#/' + slug + '"]', {timeout:60000});
            if (style) {
                await page.emulateMedia({media:'print'});
                await page.addStyleTag({path:style});
            }
            const info = await page.evaluate(prepare, site);
            if (errors.length) throw Error(errors.join('\n'));
            const expected = read(file).toString().match(/data-entry="[dma]\d/g) || [];
            if (info.cards !== expected.length) throw Error(slug + ' 正文卡片数不匹配');
            await save(page, out, slug, info);
            await page.close();
        }
    } finally { server.close(); await browser?.close(); }
};

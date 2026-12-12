// The fleet's first internal cross-link, measured on both pages.
//
// Run:  node tests/crosslink.mjs
//
// Two pages, two questions, and each one says which page answers the other's question by name. The point of
// measuring it rather than asserting the string exists is that a link can be present in the HTML and not be on
// the page: inside a collapsed section, clipped, or painted with zero height. So each direction is checked in a
// browser at 390 px - the box has a size, the paragraph is in the flow, and the link text names the page - as
// well as the href resolving to a file that exists in the tree.
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, dirname, extname } from 'node:path';
import puppeteer from 'puppeteer-core';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = join(here, '..');
const CHROME = process.env.CHROME_BIN || '/usr/bin/google-chrome';

// Each entry: the page, the page it points at, and what its sentence has to say the other one answers.
const PAIRS = [
    {
        page: 'payslip-deduction-check.html',
        target: 'salary-slip-check.html',
        targetName: /salary slip check/i,
        question: /TDS/i,
    },
    {
        page: 'salary-slip-check.html',
        target: 'payslip-deduction-check.html',
        targetName: /payslip deduction check/i,
        question: /employer's PF share/i,
    },
];

const TYPES = { '.html': 'text/html; charset=utf-8', '.ico': 'image/x-icon' };
const server = createServer((request, response) => {
    const name = String(request.url || '/').split('?')[0].replace(/^\//, '') || 'index.html';
    const file = join(ROOT, name);
    if (!file.startsWith(ROOT) || !existsSync(file)) {
        response.writeHead(404, { 'content-type': 'text/plain' });
        response.end('not here');
        return;
    }
    response.writeHead(200, { 'content-type': TYPES[extname(name)] || 'application/octet-stream' });
    response.end(readFileSync(file));
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;

let failures = 0;
let conditions = 0;
const check = (label, ok, detail) => {
    conditions += 1;
    if (ok) { console.log(`ok   ${label}`); return; }
    failures += 1;
    console.log(`FAIL ${label}: ${JSON.stringify(detail)}`);
};

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 900 });

for (const pair of PAIRS) {
    check(`${pair.page}: the page it points at exists in the tree`, existsSync(join(ROOT, pair.target)), pair.target);

    await page.goto(`${origin}/${pair.page}`, { waitUntil: 'load' });
    const seen = await page.evaluate((target) => {
        const boxes = Array.from(document.querySelectorAll('#crosslink'));
        if (!boxes.length) return { count: 0 };
        const box = boxes[0];
        const style = getComputedStyle(box);
        const rect = box.getBoundingClientRect();
        const link = box.querySelector(`a[href="${target}"]`);
        const linkRect = link ? link.getBoundingClientRect() : null;
        return {
            count: boxes.length,
            text: box.textContent.replace(/\s+/g, ' ').trim(),
            display: style.display, visibility: style.visibility, fontSize: style.fontSize,
            width: Math.round(rect.width), height: Math.round(rect.height),
            inFlow: box.getClientRects().length > 0,
            linkText: link ? link.textContent.trim() : null,
            linkWidth: linkRect ? Math.round(linkRect.width) : 0,
            linkHeight: linkRect ? Math.round(linkRect.height) : 0,
            paragraphs: document.querySelectorAll('#crosslink').length,
        };
    }, pair.target);

    check(`${pair.page}: one cross-link paragraph, not a stack of them`, seen.count === 1, seen.count);
    check(`${pair.page}: the paragraph is on the page at 390 px, in the flow, with a real box`,
        seen.inFlow && seen.display !== 'none' && seen.visibility !== 'hidden' && seen.width > 0 && seen.height > 0,
        { display: seen.display, visibility: seen.visibility, width: seen.width, height: seen.height });
    check(`${pair.page}: the sentence names the other page and the question it answers`,
        seen.linkText != null && pair.targetName.test(seen.linkText) && pair.question.test(seen.text || ''),
        { linkText: seen.linkText, text: (seen.text || '').slice(0, 160) });
    check(`${pair.page}: the link itself has a tappable box at 390 px`,
        seen.linkWidth >= 40 && seen.linkHeight >= 16, { width: seen.linkWidth, height: seen.linkHeight });
}

await browser.close();
server.close();

// ---------------------------------------------------------------- the floor
check(`both directions were measured (${conditions} conditions)`, conditions >= 10, conditions);
console.log(failures === 0 ? `\ncrosslink: ${conditions} conditions, all passing` : `\ncrosslink: ${failures} of ${conditions} conditions failed`);
process.exit(failures === 0 ? 0 : 1);

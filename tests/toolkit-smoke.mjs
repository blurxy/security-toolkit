// Smoke checks for /toolkit/ under `npx wrangler dev`. Usage:
//   node tests/toolkit-smoke.mjs http://127.0.0.1:8787 [screens-dir]
// Needs playwright-core (PW_CORE=/path/to/playwright-core/index.mjs) and a Chrome at CHROME (default google-chrome-stable).
const { chromium } = await import(process.env.PW_CORE || 'playwright-core');
const base = process.argv[2] || 'http://127.0.0.1:8787', shots = process.argv[3];
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome-stable' });
const results = []; const ok = (name, pass, info = '') => { results.push({ name, pass: !!pass, info }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); };
const SEED = {
  'ofk-case': { no: 'CASE-20261101-0900', title: 'Seeded lab case', target: 'example-lab.local', auth: true, steps: [{ i: 0, n: 'Seeded tool', u: 'https://example.com/', l: 'username', act: false, note: 'seeded note', at: '2026-11-01T09:00:00.000Z' }] },
  'ofk-filters': { lane: 'domain', passive: true, noAcct: false, noInstall: false, live: true, src: '' },
  'kev-follows': ['Microsoft'], 'kev-view': 'follow',
};
async function page(vp, { seed = false, blockGithub = false } = {}) {
  const ctx = await b.newContext({ viewport: vp, userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36' });
  if (seed) await ctx.addInitScript(s => { if (!sessionStorage.getItem('seeded')) { for (const [k, v] of Object.entries(s)) localStorage.setItem(k, JSON.stringify(v)); sessionStorage.setItem('seeded', '1'); } }, SEED);
  if (blockGithub) await ctx.route(/raw\.githubusercontent\.com/, r => r.abort());
  // Hub assets (/assets/*, /favicon.png) are served by the blurxy.net hub, not this Worker: fetch the live copies.
  await ctx.route(u => !u.hostname.endsWith('blurxy.net') && (u.pathname.startsWith('/assets/') || u.pathname === '/favicon.png'),
    async r => { try { r.fulfill({ response: await r.fetch({ url: 'https://blurxy.net' + new URL(r.request().url()).pathname }) }); } catch { r.fulfill({ status: 404, body: '' }); } });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon|ERR_FAILED|404/.test(m.text())) errs.push(m.text()); });
  return { ctx, p, errs };
}
const idle = p => p.waitForLoadState('networkidle').catch(() => {});

// (a) render both tools at desktop and phone width, no console errors, no sideways scroll
for (const [label, vp] of [['desk', { width: 1280, height: 800 }], ['phone', { width: 390, height: 844 }]]) {
  const { ctx, p, errs } = await page(vp);
  await p.goto(base + '/toolkit/'); await idle(p); await p.waitForSelector('#o-list li');
  ok(`${label}: bare /toolkit/ opens OSINT`, await p.evaluate(() => location.hash === '#osint' && !document.getElementById('o-root').hidden));
  ok(`${label}: only OSINT is visible`, await p.evaluate(() => document.getElementById('k-root').offsetHeight === 0 && document.getElementById('o-root').offsetHeight > 0));
  ok(`${label}: OSINT rows render`, await p.$$eval('#o-list li', l => l.length) > 20);
  if (shots) await p.screenshot({ path: `${shots}/toolkit-osint-${label}.png` });
  await p.click('#tab-kev'); await p.waitForSelector('#k-list li', { timeout: 20000 });
  ok(`${label}: only KEV is visible`, await p.evaluate(() => document.getElementById('o-root').offsetHeight === 0 && document.getElementById('k-root').offsetHeight > 0));
  ok(`${label}: KEV tab renders rows`, await p.$$eval('#k-list li', l => l.length) > 5, await p.textContent('#kevCount'));
  if (shots) await p.screenshot({ path: `${shots}/toolkit-kev-${label}.png` });
  ok(`${label}: no horizontal scroll`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  ok(`${label}: no console errors`, errs.length === 0, errs.slice(0, 3).join(' | '));
  await ctx.close();
}

// (b) saved data from the old pages shows up and is written back to the same keys
{
  const { ctx, p, errs } = await page({ width: 1280, height: 800 }, { seed: true });
  await p.goto(base + '/toolkit/'); await idle(p); await p.waitForSelector('#o-list li');
  ok('seed: case title shown', (await p.inputValue('#o-cTitle')) === 'Seeded lab case');
  ok('seed: case step shown', (await p.textContent('#o-steps')).includes('Seeded tool'));
  ok('seed: OSINT filters restored', await p.evaluate(() => document.getElementById('o-fPassive').checked && !!document.querySelector('#o-lanes .chip[data-lane="domain"][aria-pressed="true"]')));
  await p.fill('#o-cTitle', 'Edited title'); await p.dispatchEvent('#o-cTitle', 'input');
  ok('seed: edit written to ofk-case', await p.evaluate(() => JSON.parse(localStorage.getItem('ofk-case')).title === 'Edited title'));
  await p.click('#tab-kev'); await p.waitForSelector('#k-list li', { timeout: 20000 });
  ok('seed: KEV restores saved view (follow)', await p.evaluate(() => location.hash.startsWith('#kev') && !!document.querySelector('#k-views [aria-pressed="true"]')?.textContent.includes('Following')));
  // cross-tool: add a CVE to the case from the KEV dialog
  await p.locator('#k-list li button.open').first().click(); await p.waitForSelector('#k-dCase');
  const cve = await p.locator('#k-list li button.open').first().getAttribute('data-cve');
  await p.click('#k-dCase'); await p.waitForTimeout(800);
  ok('case: CVE added and OSINT opened', await p.evaluate(c => location.hash === '#osint' && JSON.parse(localStorage.getItem('ofk-case')).steps.some(s => s.i === 'cve:' + c) && document.getElementById('o-steps').textContent.includes(c), cve), cve);
  ok('case: focus on the new note', await p.evaluate(() => document.activeElement?.matches('#o-steps textarea')));
  await p.goBack(); await p.waitForTimeout(400);
  ok('case: Back returns to KEV', await p.evaluate(() => location.hash.startsWith('#kev') && !document.getElementById('k-root').hidden));
  ok('seed: no console errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  await ctx.close();
}

// (c) old URLs land in the right tool, including legacy view fragments
for (const [from, want] of [['/osint/', '#osint'], ['/kev/', '#kev'], ['/kev/#rw', '#kev/rw'], ['/kev#added', '#kev/added'], ['/toolkit/#due', '#kev/due']]) {
  const { ctx, p } = await page({ width: 1280, height: 800 });
  await p.goto(base + from); await idle(p); await p.waitForTimeout(500);
  const got = await p.evaluate(() => location.pathname + location.search + location.hash);
  ok(`redirect ${from}`, got === '/toolkit/' + want, got);
  await ctx.close();
}

// (d) KEV falls back to the bundled snapshot when the live feed is blocked
{
  const { ctx, p } = await page({ width: 1280, height: 800 }, { blockGithub: true });
  await p.goto(base + '/toolkit/#kev'); await p.waitForSelector('#k-list li', { timeout: 20000 });
  ok('KEV snapshot fallback', /snap/i.test(await p.textContent('#k-srcpill')), await p.textContent('#k-srcpill'));
  await ctx.close();
}
await b.close();
const failed = results.filter(r => !r.pass).length;
console.log(`\n${results.length - failed}/${results.length} passed`); process.exit(failed ? 1 : 0);

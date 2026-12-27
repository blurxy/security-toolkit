// Smoke checks for /toolkit/ under `npx wrangler dev`. Usage:
//   node tests/toolkit-smoke.mjs http://127.0.0.1:8787 [screens-dir]
// Needs playwright-core (PW_CORE=/path/to/playwright-core/index.mjs) and a Chrome at CHROME (default google-chrome-stable).
const { chromium } = await import(process.env.PW_CORE || 'playwright-core');
const base = process.argv[2] || 'http://127.0.0.1:8787', shots = process.argv[3];
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome-stable' });
const results = []; const ok = (name, pass, info = '') => { results.push({ name, pass: !!pass, info }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); };
// On blurxy.net, Cloudflare injects its bot-check inline script and the Web Analytics beacon into every HTML response.
// The page's CSP blocks both on purpose (no analytics), so those CSP reports are expected; anything else is an error.
const ZONE_INJECTED = /Executing inline script violates the following Content Security Policy|static\.cloudflareinsights\.com/;
const SEED = {
  'ofk-case': { no: 'CASE-20261101-0900', title: 'Seeded lab case', target: 'example-lab.local', auth: true, steps: [{ i: 0, n: 'Seeded tool', u: 'https://example.com/', l: 'username', act: false, note: 'seeded note', at: '2026-11-01T09:00:00.000Z' }] },
  'ofk-filters': { lane: 'domain', passive: true, noAcct: false, noInstall: false, live: true, src: '' },
  'kev-follows': ['Microsoft'], 'kev-view': 'follow',
};
async function page(vp, { seed = false, blockGithub = false, touch = false } = {}) {
  const ctx = await b.newContext({ viewport: vp, hasTouch: touch, userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36' });
  if (seed) await ctx.addInitScript(s => { if (!sessionStorage.getItem('seeded')) { for (const [k, v] of Object.entries(s)) localStorage.setItem(k, JSON.stringify(v)); sessionStorage.setItem('seeded', '1'); } }, SEED);
  if (blockGithub) await ctx.route(/raw\.githubusercontent\.com/, r => r.abort());
  // Hub assets (/assets/*, /favicon.png) are served by the blurxy.net hub, not this Worker: fetch the live copies.
  await ctx.route(u => !u.hostname.endsWith('blurxy.net') && (u.pathname.startsWith('/assets/') || u.pathname === '/favicon.png'),
    async r => { try { r.fulfill({ response: await r.fetch({ url: 'https://blurxy.net' + new URL(r.request().url()).pathname }) }); } catch { r.fulfill({ status: 404, body: '' }); } });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon|ERR_FAILED|404/.test(m.text()) && !ZONE_INJECTED.test(m.text())) errs.push(m.text()); });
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
  ok('seed: OSINT filters restored', await p.evaluate(() => document.getElementById('o-fPassive').checked && document.getElementById('o-lane').value === 'domain'));
  await p.fill('#o-cTitle', 'Edited title'); await p.dispatchEvent('#o-cTitle', 'input'); await p.waitForTimeout(200);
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
  ok('KEV snapshot explains the missing newer entries', await p.locator('#k-status').isVisible() && /newer entries may be missing/i.test(await p.textContent('#k-status')));
  await ctx.close();
}

// Layout uses a catalog with four due rows even when the upstream feed has a quiet week.
const layoutCatalog = await (await fetch(base + '/toolkit/data/kev-snapshot.json')).json();
layoutCatalog.dateReleased = new Date().toISOString();
const due = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
layoutCatalog.vulnerabilities = layoutCatalog.vulnerabilities.map((v, i) => ({
  ...v,
  dueDate: i < 4 ? due : '2021-01-01',
  dateAdded: i < 4 ? layoutCatalog.dateReleased.slice(0, 10) : v.dateAdded,
}));
for (const [label, width, height, touch] of [['laptop', 1366, 768, false], ['phone', 390, 844, true], ['small phone', 320, 844, true]]) {
  const { ctx, p } = await page({ width, height }, { touch });
  let refreshFails = false;
  await ctx.route(/raw\.githubusercontent\.com/, r => refreshFails ? r.abort() : r.fulfill({ json: layoutCatalog }));
  if (label === 'laptop') await p.clock.install();
  await p.goto(base + '/toolkit/');
  await p.waitForSelector('#o-list .row');
  await p.evaluate(() => document.fonts.ready);
  const search = await p.locator('#o-q').boundingBox();
  const firstTool = await p.locator('#o-list .row').first().boundingBox();
  const osintBottom = touch ? (await p.locator('#o-caseBar').boundingBox()).y : height;
  ok(`${label}: OSINT search and first result are on the first screen`, search.y < 220 && search.y + search.height <= height && firstTool.y + firstTool.height <= osintBottom, `search y=${search.y}; first row ends at y=${firstTool.y + firstTool.height}`);
  if (touch) {
    ok(`${label}: OSINT fits with 44px controls`, await p.evaluate(() => document.documentElement.scrollWidth === innerWidth &&
      ['#tab-osint', '#o-q', '#o-lane', '#o-fPassive', '#o-activeNote', '#o-fSrc', '#o-caseBar'].every(sel => {
        const el = document.querySelector(sel);
        return (el.matches('#o-fPassive') ? el.labels[0] : el).getBoundingClientRect().height >= 44;
      })));
  }
  if (label === 'phone') {
    const categories = await p.locator('#o-lane option').allTextContents();
    await p.selectOption('#o-lane', 'domain');
    ok('OSINT categories retain counts and apply the selected filter', categories.length === 14 && categories.slice(1).every(n => /\(\d[\d,]*\)$/.test(n)) &&
      await p.evaluate(() => JSON.parse(localStorage.getItem('ofk-filters')).lane === 'domain' && document.getElementById('o-count').textContent.includes('Domain, IP & infra')));
    await p.locator('#o-activeNote').focus();
    await p.keyboard.press('Enter');
    ok('OSINT authorization details open from the keyboard', await p.locator('.active-filter details').getAttribute('open') !== null &&
      await p.locator('.active-filter p').isVisible() && /untagged tools can still send traffic/i.test(await p.textContent('.active-filter p')));
    await p.locator('.coverage summary').click();
    ok('OSINT coverage retains the directory statistics', /default link filter.+in both lists.+tagged ACTIVE/.test(await p.textContent('#o-stats')));
    await p.evaluate(() => scrollTo(0, 0));
  }
  await p.locator('#tab-kev').click();
  await p.waitForSelector('#k-list .row');
  await p.evaluate(() => document.fonts.ready);
  const firstCve = await p.locator('#k-list .row').first().boundingBox();
  const visibleCves = await p.locator('#k-list .row').evaluateAll(rows => rows.filter(row => row.getBoundingClientRect().bottom <= innerHeight).length);
  ok(`${label}: first screen shows ${touch ? 'a full vulnerability' : 'at least three full vulnerabilities'}`,
    visibleCves >= (touch ? 1 : 3), `first row y=${firstCve.y}; ${visibleCves} full rows`);
  if (touch) {
    ok(`${label}: KEV fits with 44px controls`, await p.evaluate(() => document.documentElement.scrollWidth === innerWidth &&
      ['#tab-kev', '#k-q', '#k-vendor', '#k-views [aria-pressed="true"]', '.truth summary'].every(sel => document.querySelector(sel).getBoundingClientRect().height >= 44)));
  }
  if (label === 'laptop') {
    const count = layoutCatalog.vulnerabilities.length.toLocaleString();
    await p.click('#k-views [data-view="all"]');
    ok('KEV full-catalog count appears once', (await p.locator('body').innerText()).split(count).length === 2);
    await p.locator('.truth summary').click();
    ok('KEV release details are reachable', await p.locator('#k-release').isVisible() && /released/i.test(await p.textContent('#k-release')));
    const first = await p.locator('#k-list .open').first().getAttribute('data-cve');
    refreshFails = true;
    await p.clock.fastForward(300000);
    await p.getByText('Refresh failed', { exact: true }).waitFor();
    ok('KEV refresh failure retains the earlier catalog and shows a warning', await p.locator('#k-list .open').first().getAttribute('data-cve') === first &&
      /last successful download/i.test(await p.textContent('#k-status')) && await p.textContent('#kevCount') === count + ' records');
  }
  await ctx.close();
}

// ---- regressions from the cross-lab review (2026-12-09) ----
{ // two tabs: a stale OSINT tab must not delete a CVE another tab added
  const { ctx, p } = await page({ width: 1280, height: 800 });
  await p.goto(base + '/toolkit/#osint'); await p.waitForSelector('#o-list li');
  await p.locator('#o-list li .add').first().click(); await p.waitForTimeout(200);
  const p2 = await ctx.newPage(); await p2.goto(base + '/toolkit/#kev'); await p2.waitForSelector('#k-list li', { timeout: 20000 });
  await p2.locator('#k-list li button.open').first().click(); await p2.click('#k-dCase'); await p2.waitForTimeout(500);
  await p.bringToFront(); await p.fill('#o-cTitle', 'Renamed in tab A'); await p.dispatchEvent('#o-cTitle', 'input'); await p.waitForTimeout(300);
  const st = await p.evaluate(() => JSON.parse(localStorage.getItem('ofk-case')));
  ok('two tabs: rename keeps the CVE added elsewhere', st.title === 'Renamed in tab A' && st.steps.length === 2 && st.steps.some(x => String(x.i).startsWith('cve:')), JSON.stringify(st.steps.map(x => x.i)));
  ok('two tabs: tab A shows the CVE', (await p.textContent('#o-steps')).includes('CVE-'));
  await ctx.close();
}
{ // Back while a KEV dialog is open leaves OSINT usable
  const { ctx, p } = await page({ width: 1280, height: 800 });
  await p.goto(base + '/toolkit/#osint'); await p.waitForSelector('#o-list li');
  await p.click('#tab-kev'); await p.waitForSelector('#k-list li', { timeout: 20000 });
  await p.locator('#k-list li button.open').first().click(); await p.waitForSelector('#k-dlg[open]');
  await p.goBack(); await p.waitForTimeout(400);
  await p.focus('#o-q');
  ok('Back with a KEV dialog open: dialog closed, OSINT search focusable', await p.evaluate(() => !document.getElementById('k-dlg').open && document.activeElement.id === 'o-q' && location.hash === '#osint'));
  await ctx.close();
}
{ // a malformed notebook breaks neither tool
  const { ctx, p, errs } = await page({ width: 1280, height: 800 });
  await ctx.addInitScript(() => { if (!sessionStorage.getItem('bad')) { localStorage.setItem('ofk-case', JSON.stringify({ steps: [null, 5, { i: 1 }, { i: 'x', n: 'kept', u: 'javascript:alert(1)' }] })); sessionStorage.setItem('bad', 1); } });
  await p.goto(base + '/toolkit/#osint'); await p.waitForSelector('#o-list li', { timeout: 15000 });
  const href = await p.getAttribute('#o-steps a', 'href');
  ok('malformed case: OSINT loads, keeps the valid step, neutralises a javascript: link', (await p.textContent('#o-steps')).includes('kept') && href === '#', href);
  await p.click('#tab-kev'); await p.waitForSelector('#k-list li', { timeout: 20000 });
  await p.locator('#k-list li button.open').first().click();
  ok('malformed case: KEV dialog still opens', !!(await p.waitForSelector('#k-dCase', { timeout: 5000 }).catch(() => null)));
  ok('malformed case: no page errors', errs.length === 0, errs.slice(0, 2).join(' | '));
  await ctx.close();
}
{ // storage full: the CVE is not silently lost
  const { ctx, p } = await page({ width: 1280, height: 800 });
  await ctx.addInitScript(() => { const set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === 'ofk-case') throw new DOMException('full', 'QuotaExceededError'); return set.call(this, k, v); }; });
  await p.goto(base + '/toolkit/#kev'); await p.waitForSelector('#k-list li', { timeout: 20000 });
  await p.locator('#k-list li button.open').first().click(); await p.click('#k-dCase'); await p.waitForTimeout(300);
  ok('storage full: dialog stays open with an error', await p.evaluate(() => document.getElementById('k-dlg').open && /Could not save/.test(document.getElementById('k-dCase').textContent)));
  await ctx.close();
}
{ // phone: wall display hidden as before, notebook sheet reaches the bottom
  const { ctx, p } = await page({ width: 390, height: 844 });
  await p.goto(base + '/toolkit/#kev'); await p.waitForSelector('#k-list li', { timeout: 20000 });
  ok('phone: Wall display hidden', await p.evaluate(() => getComputedStyle(document.getElementById('k-kiosk')).display === 'none'));
  await p.click('#tab-osint'); await p.waitForSelector('#o-list li'); await p.click('#o-caseBar'); await p.waitForTimeout(500);
  const gap = await p.evaluate(() => innerHeight - document.getElementById('o-sheet').getBoundingClientRect().bottom);
  ok('phone: notebook sheet sits on the bottom edge', Math.abs(gap) <= 2, 'gap ' + gap);
  if (shots) await p.screenshot({ path: `${shots}/toolkit-osint-phone-sheet.png` });
  await ctx.close();
}
{ // a failed directory load can be retried
  const { ctx, p } = await page({ width: 1280, height: 800 });
  let fail = true; await ctx.route(/osint-kit\.json/, r => fail ? r.abort() : r.continue());
  await p.goto(base + '/toolkit/#osint'); await p.waitForSelector('.tk-retry', { timeout: 10000 });
  fail = false; await p.click('.tk-retry'); await p.waitForSelector('#o-list li.row, #o-list li:not(.tk-fail)', { timeout: 10000 });
  ok('failed load: Retry brings the directory back', await p.$$eval('#o-list li', l => l.length) > 20);
  await ctx.close();
}
{ // the KEV view follows the URL even if it changes before the catalog arrives
  const { ctx, p } = await page({ width: 1280, height: 800 });
  await ctx.route(/raw\.githubusercontent\.com/, async r => { await new Promise(x => setTimeout(x, 1500)); r.continue(); });
  await p.goto(base + '/toolkit/#kev/all'); await p.waitForTimeout(200);
  await p.evaluate(() => { location.hash = '#kev/rw'; });
  await p.waitForSelector('#k-list li', { timeout: 20000 }); await p.waitForTimeout(300);
  ok('KEV view set during loading wins', await p.evaluate(() => document.querySelector('#k-views [aria-pressed="true"]')?.dataset.view === 'rw'));
  await ctx.close();
}
{ // round 2: an edit aimed at a case replaced elsewhere is dropped, not resurrected
  const { ctx, p } = await page({ width: 1280, height: 800 });
  await p.goto(base + '/toolkit/#osint'); await p.waitForSelector('#o-list li');
  await p.locator('#o-list li .add').first().click(); await p.waitForTimeout(200); await p.fill('#o-cTitle', 'Old case'); await p.dispatchEvent('#o-cTitle', 'input'); await p.waitForTimeout(200);
  // another tab starts a new case (a same-tab write fires no storage event, like a pending edit racing the event)
  await p.evaluate(() => localStorage.setItem('ofk-case', JSON.stringify({ id: 'other-tab', no: 'CASE-NEW', title: '', target: '', auth: false, steps: [] })));
  await p.fill('#o-steps textarea', 'late note'); await p.dispatchEvent('#o-steps textarea', 'input').catch(() => {}); await p.waitForTimeout(300);
  const st = await p.evaluate(() => JSON.parse(localStorage.getItem('ofk-case')));
  ok('round 2: a late edit does not resurrect a replaced case', st.id === 'other-tab' && st.steps.length === 0 && st.title === '', JSON.stringify(st).slice(0, 120));
  await ctx.close();
}
{ // round 2: focus follows the step, not its position
  const { ctx, p } = await page({ width: 1280, height: 800 });
  await p.goto(base + '/toolkit/#osint'); await p.waitForSelector('#o-list li');
  await p.locator('#o-list li .add').nth(0).click(); await p.waitForTimeout(200); await p.locator('#o-list li .add').nth(1).click(); await p.waitForTimeout(200);
  const second = await p.locator('#o-steps textarea').nth(1).getAttribute('data-id');
  await p.locator('#o-steps textarea').nth(1).focus();
  await p.evaluate(() => { const c = JSON.parse(localStorage.getItem('ofk-case')); c.steps.shift(); localStorage.setItem('ofk-case', JSON.stringify(c)); dispatchEvent(new StorageEvent('storage', { key: 'ofk-case' })); });
  ok('round 2: focus stays on the same step after another tab removes an earlier one', await p.evaluate(id => document.activeElement?.dataset.id === id, second));
  await ctx.close();
}
{ // round 2: Back during a slow hand-off on a phone does not open the notebook over KEV
  const { ctx, p } = await page({ width: 390, height: 844 });
  await ctx.route(/osint-kit\.json/, async r => { await new Promise(x => setTimeout(x, 1500)); r.continue(); });
  await p.goto(base + '/toolkit/#kev'); await p.waitForSelector('#k-list li', { timeout: 20000 });
  await p.locator('#k-list li button.open').first().click(); await p.click('#k-dCase');
  await p.waitForTimeout(100); await p.goBack(); await p.waitForTimeout(2500);
  await p.focus('#k-q');
  ok('round 2: phone Back during hand-off leaves KEV usable', await p.evaluate(() => !document.getElementById('o-sheet').open && location.hash.startsWith('#kev') && document.activeElement.id === 'k-q'));
  await ctx.close();
}
{ // round 2: only a real true counts as written authorization
  const { ctx, p } = await page({ width: 1280, height: 800 });
  await ctx.addInitScript(() => { if (!sessionStorage.getItem('a')) { localStorage.setItem('ofk-case', JSON.stringify({ no: 'CASE-X', auth: 'false', steps: [] })); sessionStorage.setItem('a', 1); } });
  await p.goto(base + '/toolkit/#osint'); await p.waitForSelector('#o-list li');
  ok('round 2: auth "false" is not treated as authorized', !(await p.isChecked('#o-cAuth')));
  await ctx.close();
}
{ // round 3: an open "New case" prompt cannot wipe a case another tab created meanwhile
  const { ctx, p } = await page({ width: 1280, height: 800 });
  await p.goto(base + '/toolkit/#osint'); await p.waitForSelector('#o-list li');
  await p.locator('#o-list li .add').first().click(); await p.waitForTimeout(200);
  await p.click('#o-clearBtn');
  await p.evaluate(() => { localStorage.setItem('ofk-case', JSON.stringify({ id: 'case-b', no: 'CASE-B', title: 'B', target: '', auth: false, steps: [] })); dispatchEvent(new StorageEvent('storage', { key: 'ofk-case' })); });
  await p.click('#o-clearYes'); await p.waitForTimeout(300);
  ok('round 3: stale New case prompt keeps the other tab\'s case', await p.evaluate(() => JSON.parse(localStorage.getItem('ofk-case')).id === 'case-b'));
  await ctx.close();
}
{ // round 3: typing never carries into a different case that has the same tool
  const { ctx, p } = await page({ width: 1280, height: 800 });
  await p.goto(base + '/toolkit/#osint'); await p.waitForSelector('#o-list li');
  await p.locator('#o-list li .add').first().click(); await p.waitForTimeout(200);
  await p.locator('#o-steps textarea').first().focus();
  await p.evaluate(() => { const c = JSON.parse(localStorage.getItem('ofk-case')); c.id = 'case-c'; c.title = 'C'; localStorage.setItem('ofk-case', JSON.stringify(c)); dispatchEvent(new StorageEvent('storage', { key: 'ofk-case' })); });
  ok('round 3: focus leaves the note when the case is replaced', await p.evaluate(() => document.activeElement?.id === 'o-stepsHead'));
  await ctx.close();
}
{ // round 3: a full store keeps the draft and says it is not saved
  const { ctx, p } = await page({ width: 1280, height: 800 });
  await p.goto(base + '/toolkit/#osint'); await p.waitForSelector('#o-list li');
  await p.evaluate(() => { const set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === 'ofk-case') throw new DOMException('full', 'QuotaExceededError'); return set.call(this, k, v); }; });
  await p.fill('#o-cTitle', 'Unsaved title'); await p.dispatchEvent('#o-cTitle', 'input'); await p.waitForTimeout(200);
  await p.fill('#o-cTarget', 'scope'); await p.dispatchEvent('#o-cTarget', 'input'); await p.waitForTimeout(200);
  const r = await p.evaluate(() => ({ title: document.getElementById('o-cTitle').value, status: document.querySelector('#o-root [role="status"].note')?.textContent || '' }));
  ok('round 3: storage full keeps the draft and shows Not saved', r.title === 'Unsaved title' && /Not saved/.test(r.status), JSON.stringify(r));
  await ctx.close();
}
{ // the page ships a Content-Security-Policy and has no inline scripts
  const html = (await (await fetch(base + '/toolkit/')).text()).replace(/<script[^>]*>[^<]*cdn-cgi\/challenge-platform[\s\S]*?<\/script>/g, '').replace(/<script[^>]*cloudflareinsights[^>]*><\/script>/g, '');   // zone injections
  ok('CSP present, no inline scripts', /Content-Security-Policy/.test(html) && !/<script>(?!\s*<\/script>)/.test(html) && !/<script(?![^>]*\bsrc=)[^>]*>\s*\S/.test(html));
}
await b.close();
const failed = results.filter(r => !r.pass).length;
console.log(`\n${results.length - failed}/${results.length} passed`); process.exit(failed ? 1 : 0);

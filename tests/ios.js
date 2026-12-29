// iPhone वाला रूप (docs/) — Chromium में iPhone की नकल: node tests/ios.js [screenshot-folder]
const { chromium, devices } = require('playwright'), assert = require('assert'), path = require('path'), http = require('http'), fs = require('fs');
const out = process.argv[2], dir = path.resolve(__dirname, '../docs');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
(async () => {
  const srv = http.createServer((q, r) => { // GitHub Pages जैसा उप-पता
    let f = q.url.split('?')[0].replace('/khata/', '/'); if (f === '/') f = '/index.html';
    if (f === '/cloud.js') return r.end(''); // बिना ऑनलाइन वाला रूप
    fs.readFile(dir + f, (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': T[path.extname(f)] || 'text/plain' }); r.end(b); });
  }).listen(0, '127.0.0.1'); await new Promise(r => srv.once('listening', r));
  const url = `http://127.0.0.1:${srv.address().port}/khata/`, b = await chromium.launch(), { defaultBrowserType, ...ip } = devices['iPhone 13'];
  const c = await b.newContext(ip), p = await c.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(url); assert.ok(await p.isVisible('#install')); if (out) await p.screenshot({ path: out + '/i0.png' });
  await c.addInitScript(() => { Object.defineProperty(navigator, 'standalone', { value: true }); window.opened = []; window.openUrl = u => window.opened.push(u); });
  await p.reload(); assert.ok(!await p.isVisible('#install'));
  const act = a => p.locator(`main [data-act="${a}"]`).first().click(), sub = () => p.click('#sheet [type=submit]'), last = () => p.evaluate(() => window.opened.at(-1)), db = () => p.evaluate(() => JSON.parse(localStorage.khata));
  await act('new-person'); await p.fill('[name=name]', 'राहुल वर्मा'); await p.fill('[name=phone]', '9876543210'); await p.fill('[name=upi]', 'rahul@ybl'); await sub();
  await act('call'); assert.equal(await last(), 'tel:+919876543210');
  await act('new-job'); await p.fill('[name=title]', 'शर्मा जी की शादी'); await p.fill('[name=amount]', '15000'); if (out) await p.screenshot({ path: out + '/i1.png' }); await sub();
  for (const [k, s] of [['phonepe', 'phonepe://pay?'], ['gpay', 'gpay://upi/pay?'], ['paytm', 'paytmmp://pay?'], ['other', 'upi://pay?']]) {
    await act('pay'); await p.selectOption('[name=how]', 'upi:' + k); if (out) await p.screenshot({ path: out + '/i2.png' }); await sub();
    assert.ok((await last()).startsWith(s + 'pa=rahul@ybl&'), await last()); assert.match(await last(), /am=15000\.00&cu=INR/);
    assert.equal(await p.locator('main [data-act=pay]').count(), 0); // पुष्टि से पहले दोबारा पेमेंट नहीं
    await p.reload(); assert.ok((await db()).pending); await p.click('nav [data-id=home]');
    if (out) await p.screenshot({ path: out + '/i3.png' });
    await act(k === 'other' ? 'pend-yes' : 'pend-no'); if (k !== 'other') await act('job');
    if (k === 'other') break;
  }
  const d = await db(); assert.deepEqual(d.jobs[0].pays.map(x => [x.amount, x.how]), [[1500000, 'upi']]); assert.equal(d.pending, null);
  await p.click('nav [data-id=jobs]'); await p.click('[data-id=clear]'); await act('job'); assert.equal(await p.locator('.stamp').count(), 1);
  await act('wa-job'); assert.ok((await last()).startsWith('whatsapp://send?phone=919876543210&text=')); if (out) await p.screenshot({ path: out + '/i4.png' });
  await p.click('nav [data-id=home]'); await p.evaluate(() => { navigator.canShare = undefined; });
  const [dl] = await Promise.all([p.waitForEvent('download'), act('export')]); const file = await dl.path(); assert.deepEqual(JSON.parse(fs.readFileSync(file)), d);
  await p.evaluate(() => { db.people = []; db.jobs = []; save(); tab('home'); });
  const [fc] = await Promise.all([p.waitForEvent('filechooser'), act('import')]); await fc.setFiles(file); await sub(); assert.deepEqual(await db(), d);
  // बिना इंटरनेट
  await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForTimeout(300); srv.closeAllConnections(); srv.close(); await p.reload(); assert.match(await p.textContent('.total'), /₹0/); assert.ok(await p.evaluate(() => document.fonts.check('800 20px Mukta', 'क')));
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.deepEqual(errs, []); await b.close(); console.log('iPhone जाँच पास');
})().catch(e => { console.error(e); process.exit(1); });

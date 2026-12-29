// पूरा सफ़र ब्राउज़र में, नकली Android पुल के साथ: node tests/flow.js [screenshot-folder]
const { chromium } = require('playwright'), assert = require('assert'), path = require('path');
const out = process.argv[2];
(async () => {
  const b = await chromium.launch(), c = await b.newContext({ viewport: { width: 390, height: 800 } }), p = await c.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(() => {
    const L = localStorage;
    window.Android = { load: () => L.getItem('d') || '', save: s => { L.setItem('d', s); return true; }, upiResult: () => L.getItem('u'), clearUpi: () => L.removeItem('u'),
      pay: u => { L.setItem('url', u); L.removeItem('u'); return true; }, whatsapp: (n, t) => { L.setItem('wa', n + '|' + t); return true; }, dial: () => true, export: () => true, importFile: () => true };
  });
  // file:// पर Chromium का localStorage कभी-कभी reload में खो जाता है, इसलिए वही फ़ाइलें http पते से; असली ऐप SharedPreferences में सेव करता है
  const url = 'http://khata.test/index.html', dir = path.resolve(__dirname, '../app/assets');
  await p.route('http://khata.test/**', r => r.fulfill({ path: dir + new URL(r.request().url()).pathname }));
  await p.route('**/cloud.js', r => r.fulfill({ contentType: 'text/javascript', body: '' })); // बिना ऑनलाइन वाला रूप
  await p.goto(url);
  const shot = n => out && p.waitForTimeout(100).then(() => p.screenshot({ path: `${out}/${n}.png` }));
  const act = (a, i = '') => p.locator(`main [data-act="${a}"]${i}`).first().click();
  const sub = () => p.click('#sheet [type=submit]'), err = () => p.textContent('.err'), db = () => p.evaluate(() => JSON.parse(localStorage.d));
  const upi = r => p.evaluate(r => { localStorage.setItem('u', r); window.onUpiReturn(); }, r);
  await shot('0-empty');
  await act('new-person'); await sub(); assert.match(await err(), /नाम/);
  await p.fill('[name=name]', 'राहुल <b>वर्मा</b>'); await p.fill('[name=phone]', '123'); await sub(); assert.match(await err(), /10 अंकों/);
  await p.fill('[name=phone]', '+91 98765 43210'); await p.fill('[name=upi]', 'rahul'); await sub(); assert.match(await err(), /UPI/);
  await p.fill('[name=upi]', 'rahul@ybl'); await p.fill('[name=skill]', 'शादी, ड्रोन'); await sub();
  assert.equal(await p.locator('h1 b').count(), 0); assert.equal((await db()).people[0].phone, '9876543210');
  await act('edit-person'); await p.fill('[name=name]', 'राहुल वर्मा'); await sub();
  await act('new-job'); await p.fill('[name=title]', 'शर्मा जी की शादी'); await p.fill('[name=amount]', '0'); await sub(); assert.match(await err(), /सही रकम/);
  await p.fill('[name=amount]', '१५,०००'); await p.fill('[name=place]', 'होटल राजमहल, जयपुर'); await shot('1-jobform'); await sub();
  assert.equal((await db()).jobs[0].amount, 1500000);
  // एडवांस कैश, सीमा से ज़्यादा नहीं
  await act('pay'); await p.fill('[name=amount]', '15001'); await sub(); assert.match(await err(), /बाकी सिर्फ़/);
  await p.fill('[name=amount]', '5000'); await p.selectOption('[name=how]', 'cash'); await sub();
  assert.match(await p.textContent('main'), /₹10,000/);
  // UPI फ़ेल: बाकी वही
  await act('pay'); await shot('2-pay'); await sub();
  const q = new URL(await p.evaluate(() => localStorage.url)).searchParams;
  assert.deepEqual([q.get('pa'), q.get('am'), q.get('cu'), q.get('pn')], ['rahul@ybl', '10000.00', 'INR', 'राहुल वर्मा']);
  await upi('txnId=1&Status=FAILURE'); assert.equal((await db()).jobs[0].pays.length, 1); assert.equal((await db()).pending, null);
  // जवाब साफ़ नहीं: पूछे, और तब तक दोबारा पेमेंट न होने दे
  for (const r of ['', 'Status=SUBMITTED&txnId=9']) {
    await act('pay'); await sub(); await upi(r); assert.ok((await db()).pending);
    assert.equal(await p.locator('main [data-act=pay]').count(), 0); await shot('3-pending'); await act('pend-no');
  }
  assert.equal((await db()).jobs[0].pays.length, 1);
  // ऐप बीच में बंद हुआ, फिर खुलते ही सफल जवाब मिला
  await act('pay'); await sub(); await p.evaluate(() => localStorage.setItem('u', 'txnId=T1&ApprovalRefNo=4321&Status=SUCCESS')); await p.reload();
  let d = await db(); assert.equal(d.jobs[0].pays.length, 2); assert.equal(d.jobs[0].pays[1].ref, '4321'); assert.equal(d.pending, null);
  await upi('Status=SUCCESS'); assert.equal((await db()).jobs[0].pays.length, 2); // दोहरा जवाब गिना नहीं जाता
  await p.click('nav [data-id=jobs]'); await p.click('[data-id=clear]'); await act('job'); assert.equal(await p.locator('.stamp').count(), 1); await p.waitForTimeout(3800); await shot('4-cleared');
  await act('wa-job'); assert.match(await p.evaluate(() => localStorage.wa), /^919876543210\|[\s\S]*चुकता/);
  await act('edit-job'); await p.fill('[name=amount]', '100'); await sub(); assert.match(await err(), /कम नहीं/); assert.equal(await p.evaluate(() => window.appBack()), true);
  // दूसरा काम, रद्द, होम
  for (const [t, a] of [['मेहता प्री-वेडिंग', '8000'], ['स्कूल का सालाना जलसा', '4500.50']]) { await p.click('nav [data-id=jobs]'); await act('new-job'); await p.fill('[name=title]', t); await p.fill('[name=amount]', a); await sub(); }
  await act('cancel'); await sub(); assert.equal((await db()).jobs[2].status, 'cancel');
  await act('reopen'); await p.click('nav [data-id=home]'); assert.match(await p.textContent('.total'), /₹12,500\.50/); await p.waitForTimeout(3800); await shot('5-home');
  await p.click('nav [data-id=pays]'); await shot('6-pays');
  // बैकअप: ग़लत फ़ाइल न माने, सही माने
  const before = JSON.stringify(await db());
  await p.evaluate(() => window.onImported('{"people":[]}')); assert.equal(JSON.stringify(await db()), before);
  await p.evaluate(s => window.onImported(s), before); await sub(); assert.deepEqual(await db(), JSON.parse(before));
  // ख़राब डेटा मिटाया न जाए
  await p.evaluate(() => localStorage.setItem('d', '{oops')); await p.reload(); assert.match(await p.textContent('main'), /पढ़ा नहीं/); assert.equal(await p.evaluate(() => localStorage.d), '{oops');
  await p.setViewportSize({ width: 320, height: 640 }); await p.evaluate(s => localStorage.setItem('d', s), before); await p.reload(); await shot('7-small');
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.deepEqual(errs, []); await b.close(); console.log('सब जाँच पास');
})().catch(e => { console.error(e); process.exit(1); });

// ऑनलाइन रूप, Firebase के नकली सर्वर पर: npx firebase emulators:exec --project demo-khata "node tests/online.js [screenshot-folder]"
const { chromium, devices } = require('playwright'), assert = require('assert'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os'), { execFileSync } = require('child_process');
const out = process.argv[2], root = path.resolve(__dirname, '..'), bundle = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'khata-')), 'cloud.js');
execFileSync('bash', [root + '/cloud/build.sh', root + '/tests/emulator-config.json', bundle]);
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2' };
const AUTH = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:', FS = 'http://127.0.0.1:8080/v1/projects/demo-khata/databases/(default)/documents';
const post = (u, b) => fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }).then(r => r.json());
const sign = (how, email, password) => post(AUTH + how + '?key=demo', { email, password, returnSecureToken: true });
const rest = (token, p, o = {}) => fetch(FS + p, { ...o, headers: { ...(token && { authorization: 'Bearer ' + token }), 'content-type': 'application/json' } });
(async () => {
  const srv = http.createServer((q, r) => {
    let f = q.url.split('?')[0]; if (f === '/') f = '/index.html';
    const file = f === '/cloud.js' ? bundle : [root + '/ios' + f, root + '/app/assets' + f].find(fs.existsSync);
    if (!file || f === '/sw.js') { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': T[path.extname(file)] || 'text/plain' }); fs.createReadStream(file).pipe(r);
  }).listen(0, '127.0.0.1'); await new Promise(r => srv.once('listening', r));
  const url = `http://127.0.0.1:${srv.address().port}/`, b = await chromium.launch(), errs = [];
  const open = async dev => {
    const { defaultBrowserType, ...d } = devices[dev], c = await b.newContext(d);
    await c.addInitScript(() => { Object.defineProperty(navigator, 'standalone', { value: true }); window.opened = []; window.openUrl = u => window.opened.push(u); });
    const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); p.setDefaultTimeout(8000); await p.goto(url); return p;
  };
  const A = (p, a, id) => p.locator(`main [data-act="${a}"]${id ? `[data-id="${id}"]` : ''}`).first().click(), sub = p => p.click('#sheet [type=submit]');
  const see = (p, t, sel = 'main') => p.locator(sel, { hasText: t }).first().waitFor();
  const shot = (p, n) => out && p.waitForTimeout(250).then(() => p.screenshot({ path: `${out}/${n}.png` }));
  const loginCode = async (p, code) => { await A(p, 'login-as', 'person'); await p.fill('[name=code]', code); await p.click('#login [type=submit]'); };
  const loginOwner = async (p, pass) => { await A(p, 'login-as', 'owner'); await p.fill('[name=email]', 'owner@test.in'); await p.fill('[name=pass]', pass); await p.click('#login [type=submit]'); };
  for (const u of ['http://127.0.0.1:9099/emulator/v1/projects/demo-khata/accounts', 'http://127.0.0.1:8080/emulator/v1/projects/demo-khata/databases/(default)/documents']) assert.ok((await fetch(u, { method: 'DELETE' })).ok); // हर बार साफ़ शुरुआत
  const S = process.hrtime.bigint(), owner0 = await sign('signUp', 'owner@test.in', 'secret123');

  const o = await open('iPhone 13'); await shot(o, 'o0-login');
  await loginOwner(o, 'nope'); await see(o, 'ईमेल या पासवर्ड सही नहीं'); await loginOwner(o, 'secret123'); await see(o, 'पहला फ़ोटोग्राफ़र');
  const add = async (n, ph) => { await o.click('nav [data-id=people]'); await A(o, 'new-person'); await o.fill('[name=name]', n); await o.fill('[name=phone]', ph); await o.fill('[name=upi]', 'x' + ph + '@ybl'); await sub(o);
    await A(o, 'code'); await o.waitForSelector('.code'); const code = await o.textContent('.code'); if (n === 'राहुल') await shot(o, 'o1-code'); await sub(o); assert.ok((await o.evaluate(() => decodeURIComponent(window.opened.at(-1)))).includes(code)); return code; };
  const jobFor = async (n, t, amt) => { await o.click('nav [data-id=people]'); await o.locator('main .row', { hasText: n }).click(); await A(o, 'new-job'); await o.fill('[name=title]', t); await o.fill('[name=amount]', amt); await sub(o); await see(o, t, 'h1'); };
  const c1 = await add('राहुल', '9876543210'), c2 = await add('सीमा', '9876543211');
  await jobFor('राहुल', 'शर्मा शादी', '15000'); await jobFor('सीमा', 'गुप्त काम', '7000');

  // फ़ोटोग्राफ़र अपने Android में: सिर्फ़ अपना काम, कोई बदलाव वाला बटन नहीं
  const r = await open('Pixel 7'); await loginCode(r, 'AAAAA-BBBBB-CCCCC'); await see(r, 'यह कोड सही नहीं');
  await loginCode(r, c1.toLowerCase()); await see(r, 'शर्मा शादी'); await shot(r, 'r1-home');
  assert.ok(!(await r.textContent('body')).includes('गुप्त काम')); assert.ok(!await r.isVisible('nav'));
  await A(r, 'job'); await see(r, '₹15,000'); assert.equal(await r.locator('main .btn').count(), 0);

  // मालिक पेमेंट करे तो फ़ोटोग्राफ़र के फ़ोन में अपने-आप दिखे
  await o.click('nav [data-id=jobs]'); await o.locator('main .row', { hasText: 'शर्मा शादी' }).click();
  await A(o, 'pay'); await o.fill('[name=amount]', '5000'); await o.selectOption('[name=how]', 'cash'); await sub(o); await see(r, '₹10,000');
  await A(o, 'pay'); await o.selectOption('[name=how]', 'upi:phonepe'); await sub(o); await o.reload(); // UPI ऐप में जाते ही ऐप बंद
  await see(o, 'पुष्टि बाकी'); await A(o, 'pend-yes'); await r.waitForSelector('.stamp'); await shot(r, 'r2-cleared');

  // मालिक का दूसरा फ़ोन, फ़ॉर्म खुला रहते दूसरी तरफ़ से बदलाव: कोई एंट्री न खोए
  const o2 = await open('iPhone 13'); await loginOwner(o2, 'secret123'); await see(o2, 'गुप्त काम');
  const openJob = async p => { await p.click('nav [data-id=jobs]'); await A(p, 'filter', 'all'); await p.locator('main .row', { hasText: 'गुप्त काम' }).click(); };
  await openJob(o); await openJob(o2); await A(o, 'pay'); await o.fill('[name=amount]', '1000'); await o.selectOption('[name=how]', 'cash');
  await A(o2, 'pay'); await o2.fill('[name=amount]', '2000'); await o2.selectOption('[name=how]', 'bank'); await sub(o2); await o.waitForFunction(() => stash); await sub(o);
  await see(o, '₹4,000'); await see(o2, '₹4,000');

  // इंटरनेट बंद: काम सेव रहे, चालू होते ही पहुँचे
  await o.context().setOffline(true); await jobFor('राहुल', 'ऑफ़लाइन काम', '900'); await o.click('nav [data-id=home]'); await see(o, 'अभी भेजे नहीं गए');
  await o.context().setOffline(false); await r.evaluate(() => appBack()); await r.locator('main .row', { hasText: 'ऑफ़लाइन काम' }).waitFor({ timeout: 25000 });

  // नियम: सीधे सर्वर से माँगने पर भी दूसरों का डेटा न मिले, और लिख न सके
  const raw = c1.replace(/-/g, ''), m = await sign('signInWithPassword', raw.slice(0, 5).toLowerCase() + '@khata.example.com', raw), base = `/owners/${owner0.localId}`;
  const all = await (await rest(owner0.idToken, base + '/jobs')).json(), mine = all.documents.find(d => d.fields.title.stringValue === 'शर्मा शादी').name.split('/documents')[1], other = all.documents.find(d => d.fields.title.stringValue === 'गुप्त काम').name.split('/documents')[1];
  const st = async (...a) => (await rest(...a)).status, body = JSON.stringify({ fields: { owner: { stringValue: owner0.localId }, person: { stringValue: 'x' } } });
  const evil = await sign('signUp', 'evil@test.in', 'secret123');
  assert.equal(await st(m.idToken, mine), 200);
  for (const [t, p, q] of [[m.idToken, other], [m.idToken, base + '/jobs'], [m.idToken, base + '/people'], [m.idToken, mine, { method: 'PATCH', body }], [m.idToken, mine, { method: 'DELETE' }],
    [m.idToken, '/members/' + m.localId, { method: 'PATCH', body }], [m.idToken, `/owners/${m.localId}/jobs/a`, { method: 'PATCH', body }], [evil.idToken, mine], [evil.idToken, base + '/people'],
    [evil.idToken, '/members/' + evil.localId, { method: 'PATCH', body }], [evil.idToken, '/members/' + m.localId], [evil.idToken, '/members/' + m.localId, { method: 'PATCH', body }], [null, mine], [null, base + '/jobs']])
    assert.equal(await st(t, p, q), 403, p + ' ' + ((q && q.method) || 'GET'));

  // नया कोड बनते ही पुराना बंद
  await o.click('nav [data-id=people]'); await o.locator('main .row', { hasText: 'राहुल' }).click(); await A(o, 'code'); await o.waitForSelector('.code'); const c3 = await o.textContent('.code'); await sub(o);
  await see(r, 'अब बंद है'); assert.equal(await st(m.idToken, mine), 403);
  await A(r, 'logout'); await sub(r); await loginCode(r, c3); await see(r, 'शर्मा शादी');
  await r.reload(); await see(r, 'शर्मा शादी'); // लॉगिन बना रहता है
  await o.click('nav [data-id=home]'); await o.waitForTimeout(400); await shot(o, 'o2-home');

  // फ़ोन में पहले से सेव खाता लॉगिन पर ऑनलाइन जाए, अधूरा पेमेंट भी बचा रहे
  await sign('signUp', 'two@test.in', 'secret123'); const n = await open('iPhone 13');
  await n.evaluate(() => { localStorage.khata = JSON.stringify({ people: [{ id: 'p1', name: 'पुराने जी', phone: '', upi: 'a@ybl', skill: '' }], jobs: [{ id: 'j1', title: 'पुराना काम', person: 'p1', amount: 50000, date: '2026-12-01', status: 'given', pays: [], place: '', note: '' }], pending: { job: 'j1', amount: 50000, at: 1 } }); }); await n.reload();
  await A(n, 'login-as', 'owner'); await n.fill('[name=email]', 'two@test.in'); await n.fill('[name=pass]', 'secret123'); await n.click('#login [type=submit]');
  await see(n, 'पुराना खाता', '#sheet'); await sub(n); await see(n, 'पुराना काम'); await see(n, 'पुष्टि बाकी'); await n.waitForFunction(() => !unsynced); await n.reload();
  await see(n, 'पुष्टि बाकी'); await A(n, 'pend-yes'); await see(n, '₹0'); assert.ok(!await n.isVisible('#sheet'));
  assert.deepEqual(errs, []); await b.close(); srv.close(); console.log('ऑनलाइन जाँच पास', Number(process.hrtime.bigint() - S) / 1e9 | 0, 's');
})().catch(e => { console.error(e); process.exit(1); });

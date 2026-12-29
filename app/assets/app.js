'use strict';
/* रकम हमेशा पैसे (paise) में पूर्णांक रखी जाती है। */
const A = window.Android || null;
const C = window.Cloud || null; // ऑनलाइन हिस्सा; न हो तो सब कुछ सिर्फ़ फ़ोन में
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const rs = p => '₹' + (p / 100).toLocaleString('en-IN', { minimumFractionDigits: p % 100 ? 2 : 0, maximumFractionDigits: 2 });
const pad = n => String(n).padStart(2, '0');
const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const today = () => iso(new Date());
const MON = ['जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'];
const day = s => { const [y, m, d] = s.split('-'); return +d + ' ' + MON[m - 1] + ' ' + y; };
const STATUS = { given: 'काम दिया', done: 'काम पूरा', cancel: 'रद्द' };
const HOW = { upi: 'UPI', cash: 'कैश', bank: 'बैंक/अन्य' };

function valid(d) {
  const str = x => typeof x === 'string', amt = x => Number.isSafeInteger(x) && x > 0;
  const date = x => str(x) && /^\d{4}-(0[1-9]|1[0-2])-\d{2}$/.test(x);
  if (!d || !Array.isArray(d.people) || !Array.isArray(d.jobs)) return false;
  const ids = new Set(d.people.map(p => p && p.id));
  return d.people.every(p => p && str(p.id) && str(p.name)) && d.jobs.every(j => j && str(j.id) && str(j.title) &&
    ids.has(j.person) && amt(j.amount) && date(j.date) && STATUS[j.status] && Array.isArray(j.pays) &&
    j.pays.every(p => p && str(p.id) && amt(p.amount) && date(p.date) && HOW[p.how]) && paid(j) <= j.amount);
}
const paid = j => j.pays.reduce((s, p) => s + p.amount, 0);
const due = j => j.status === 'cancel' ? 0 : j.amount - paid(j);

let db = { people: [], jobs: [], pending: null }, corrupt = false;
{
  const raw = A ? A.load() : localStorage.getItem('khata');
  if (raw && !C) try { const d = JSON.parse(raw); if (!valid(d)) throw 0; db = d; } catch (e) { corrupt = true; }
}
/* ऑनलाइन में mode: load, out, none (कोड बंद), owner, member (सिर्फ़ देख सकता है)।
   फ़ोन में पुराना खाता वैसा ही रहता है; साथ में सिर्फ़ अधूरा UPI पेमेंट (pay) लिखते हैं, क्योंकि वह तुरंत सेव होना चाहिए। */
let mode = C ? 'load' : 'local', stash = null, unsynced = false, phoneData = {};
if (C) { const raw = A ? A.load() : localStorage.getItem('khata'); try { phoneData = JSON.parse(raw) || {}; } catch (e) { phoneData = raw ? { broken: raw } : {}; } }
const canEdit = () => mode === 'local' || mode === 'owner';
function savePhone() {
  const s = JSON.stringify(phoneData);
  if (A) { if (!A.save(s)) toast('सेव नहीं हुआ। फ़ोन में जगह देखें।'); } else localStorage.setItem('khata', s);
}
function save() {
  if (C) {
    const p = db.pending ? { ...db.pending, uid: C.uid() } : null;
    if (JSON.stringify(p) !== JSON.stringify(phoneData.pay || null)) { phoneData.pay = p; savePhone(); }
    if (C.save(db)) stash = null; // नई हालत अपने-आप लौटकर आएगी
    return;
  }
  const s = JSON.stringify(db);
  if (A) { if (!A.save(s)) toast('सेव नहीं हुआ। फ़ोन में जगह देखें।'); } else localStorage.setItem('khata', s);
}
const person = id => db.people.find(p => p.id === id);
const job = id => db.jobs.find(j => j.id === id);
const pend = () => db.pending && job(db.pending.job) ? db.pending : null;
const sum = a => a.reduce((x, y) => x + y, 0);

/* ---------- पन्ने ---------- */
let stack = [{ v: 'home' }], filter = 'due';
const cur = () => stack[stack.length - 1];
function go(v, id) { stack.push({ v, id }); draw(true); }
function tab(v) { stack = v === 'home' ? [{ v }] : [{ v: 'home' }, { v }]; draw(true); }
window.appBack = () => {
  if (!$('#sheet').hidden) { closeSheet(); return true; }
  if (stack.length > 1) { stack.pop(); draw(true); return true; }
  return false;
};
const row = (act, id, title, sub, right) => `<button class="row" data-act="${act}" data-id="${esc(id)}"><span><strong>${esc(title)}</strong><em>${esc(sub)}</em></span><span class="amt">${right}</span></button>`;
const list = (a, empty) => `<div class="list">${a.join('') || `<div class="empty">${empty}</div>`}</div>`;
function jobRow(j) {
  const d = due(j), right = j.status === 'cancel' ? '<em>रद्द</em>' : d ? `<span class="due">${rs(d)}</span><em>बाकी</em>` : `<span class="ok">${rs(j.amount)}</span><em>चुकता</em>`;
  return row('job', j.id, j.title, person(j.person).name + ', ' + day(j.date), right);
}
const byDate = (a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : 0;
const btn = (act, text, cls = '', id = '') => `<button class="btn ${cls}" data-act="${act}" data-id="${esc(id)}">${text}</button>`;
function pendingCard() {
  const p = pend(); if (!p || !canEdit()) return '';
  return `<div class="warn"><strong>इस पेमेंट की पुष्टि बाकी है</strong><br>${esc(person(job(p.job).person).name)} को ${rs(p.amount)}. अपने UPI ऐप में देखें कि पैसे गए या नहीं।
  ${btn('pend-yes', 'हाँ, पैसे चले गए')}${btn('pend-no', 'नहीं गए', 'alt')}${A && A.copy ? btn('copy-upi', 'UPI ऐप नहीं खुला? UPI ID कॉपी करें', 'plain') : ''}</div>`;
}
const views = {
  load: () => ['फ़ोटो खाता', '<div class="total"><b>खाता खुल रहा है</b><small>पहली बार इंटरनेट चालू होना ज़रूरी है।</small></div>' + (C && C.uid() ? btn('logout', 'लॉग आउट', 'plain') : '')],
  none: () => ['फ़ोटो खाता', `<div class="warn"><strong>यह लॉगिन कोड अब बंद है।</strong><br>जिन्होंने आपको काम दिया है, उनसे नया कोड माँगें।</div>${btn('logout', 'नया कोड डालें')}`],
  out() {
    const o = loginAs === 'owner';
    return ['फ़ोटो खाता', `<div class="chips"><button data-act="login-as" data-id="person" class="${o ? '' : 'on'}">मैं फ़ोटोग्राफ़र हूँ</button><button data-act="login-as" data-id="owner" class="${o ? 'on' : ''}">मैं काम देता हूँ</button></div>
    <form id="login" class="slip" novalidate>${o ? inp('email', 'ईमेल', '', 'type="email" autocapitalize="none"') + inp('pass', 'पासवर्ड', '', 'type="password"')
      : '<p style="margin:0">WhatsApp पर मिला 15 अक्षरों का कोड यहाँ डालें।</p>' + inp('code', 'लॉगिन कोड', '', 'autocapitalize="characters" placeholder="ABCDE-FGHJK-MNPQR"')}
    <p class="err" role="alert"></p><button class="btn" type="submit">लॉगिन करें</button></form>${o ? btn('reset', 'पासवर्ड भूल गए?', 'plain') : ''}`];
  },
  mine() {
    const js = db.jobs.slice().sort(byDate), d = js.filter(j => due(j) > 0), rest = js.filter(j => !due(j));
    return [db.people[0].name, `<div class="total"><small>आपको मिलना बाकी</small><b>${rs(sum(js.map(due)))}</b><small>अब तक मिले ${rs(sum(js.map(paid)))}</small></div>
    <h2>पेमेंट बाकी</h2>${list(d.map(jobRow), 'किसी काम का पेमेंट बाकी नहीं है।')}<h2>चुकता और रद्द काम</h2>${list(rest.map(jobRow), 'अभी यहाँ कुछ नहीं है।')}${btn('logout', 'लॉग आउट', 'plain')}`];
  },
  home() {
    const t = sum(db.jobs.map(due)), dj = db.jobs.filter(j => due(j) > 0).sort((a, b) => -byDate(a, b));
    const up = db.jobs.filter(j => j.status === 'given' && j.date >= today()).sort((a, b) => -byDate(a, b));
    const month = sum(db.jobs.flatMap(j => j.pays).filter(p => p.date.slice(0, 7) === today().slice(0, 7)).map(p => p.amount));
    return ['फ़ोटो खाता', `<div class="total"><small>कुल देना बाकी</small><b>${rs(t)}</b><small>इस महीने दिए ${rs(month)}</small>${unsynced ? '<br><small>कुछ बदलाव अभी भेजे नहीं गए। इंटरनेट चालू रखें।</small>' : ''}</div>${pendingCard()}
    ${db.people.length ? btn('new-job', 'नया काम दें') : btn('new-person', 'पहला फ़ोटोग्राफ़र जोड़ें')}
    <h2>पेमेंट बाकी</h2>${list(dj.slice(0, 5).map(jobRow), 'अभी किसी का पेमेंट बाकी नहीं है।')}
    <h2>आने वाले काम</h2>${list(up.slice(0, 5).map(jobRow), 'कोई काम तय नहीं है।')}
    <h2>बैकअप</h2><p class="muted" style="margin:0">${C ? 'खाता ऑनलाइन सेव है। अपने पास एक कॉपी के लिए बैकअप लें।' : 'खाता सिर्फ़ इसी फ़ोन में है। फ़ोन बदलने से पहले बैकअप फ़ाइल सेव करें।'}</p>
    <div class="two">${btn('export', 'बैकअप लें', 'alt')}${btn('import', 'वापस लाएँ', 'alt')}</div>${C ? btn('logout', 'लॉग आउट', 'plain') : ''}`];
  },
  jobs() {
    const F = { due: 'पेमेंट बाकी', clear: 'चुकता', all: 'सभी' };
    const a = db.jobs.filter(j => filter === 'all' || (filter === 'due' ? due(j) > 0 : j.status !== 'cancel' && !due(j))).sort(byDate);
    return ['काम', `<div class="chips">${Object.keys(F).map(k => `<button data-act="filter" data-id="${k}" class="${k === filter ? 'on' : ''}">${F[k]}</button>`).join('')}</div>${list(a.map(jobRow), 'यहाँ कोई काम नहीं है।')}${btn('new-job', 'नया काम दें')}`];
  },
  people() {
    return ['फ़ोटोग्राफ़र', `<div style="height:18px"></div>` + list(db.people.slice().sort((a, b) => a.name.localeCompare(b.name, 'hi')).map(p => {
      const d = sum(db.jobs.filter(j => j.person === p.id).map(due));
      return row('person', p.id, p.name, p.skill || p.phone || '', d ? `<span class="due">${rs(d)}</span><em>बाकी</em>` : '<em>कुछ बाकी नहीं</em>');
    }), 'अभी कोई फ़ोटोग्राफ़र नहीं जोड़ा है।') + btn('new-person', 'फ़ोटोग्राफ़र जोड़ें')];
  },
  pays() {
    const a = db.jobs.flatMap(j => j.pays.map(p => ({ ...p, j }))).sort((x, y) => byDate(x, y) || (y.at || 0) - (x.at || 0));
    return ['पेमेंट', `<div class="total"><small>अब तक दिए</small><b>${rs(sum(a.map(p => p.amount)))}</b></div>${pendingCard()}<h2>सारे पेमेंट</h2>` +
      list(a.map(p => row('job', p.j.id, person(p.j.person).name, p.j.title + ', ' + day(p.date), `<span class="ok">${rs(p.amount)}</span><em>${HOW[p.how]}</em>`)), 'अभी कोई पेमेंट नहीं हुआ है।')];
  },
  person(id) {
    const p = person(id), js = db.jobs.filter(j => j.person === id).sort(byDate);
    return [p.name, `<div class="slip"><dl><dt>बाकी</dt><dd class="big due">${rs(sum(js.map(due)))}</dd><dt>अब तक दिए</dt><dd>${rs(sum(js.map(paid)))}</dd><div class="rule"></div>
    <dt>मोबाइल</dt><dd>${esc(p.phone) || 'नहीं डाला'}</dd><dt>UPI ID</dt><dd>${esc(p.upi) || 'नहीं डाली'}</dd>${p.skill ? `<dt>काम</dt><dd>${esc(p.skill)}</dd>` : ''}</dl></div>
    ${p.phone ? `<div class="two">${btn('call', 'कॉल करें', 'alt', id)}${btn('wa', 'WhatsApp', 'alt', id)}</div>` : ''}
    ${btn('new-job', 'इन्हें काम दें', '', id)}${C ? btn('code', p.member ? 'नया लॉगिन कोड बनाएँ' : 'ऐप का लॉगिन कोड बनाएँ', 'alt', id) : ''}<h2>इनके काम</h2>${list(js.map(jobRow), 'अभी कोई काम नहीं दिया।')}
    ${btn('edit-person', 'जानकारी बदलें', 'plain', id)}${js.length ? '' : btn('del-person', 'फ़ोटोग्राफ़र हटाएँ', 'plain', id)}`];
  },
  job(id) {
    const j = job(id), p = person(j.person), d = due(j), ed = canEdit();
    return [j.title, `<div class="slip"><dl><dt>फ़ोटोग्राफ़र</dt><dd>${esc(p.name)}</dd><dt>तारीख</dt><dd>${day(j.date)}</dd>${j.place ? `<dt>जगह</dt><dd>${esc(j.place)}</dd>` : ''}${j.note ? `<dt>नोट</dt><dd>${esc(j.note)}</dd>` : ''}<dt>स्थिति</dt><dd>${STATUS[j.status]}</dd><div class="rule"></div>
    <dt>तय रकम</dt><dd>${rs(j.amount)}</dd><dt>दिए</dt><dd>${rs(paid(j))}</dd><dt>बाकी</dt><dd class="big ${d ? 'due' : 'ok'}">${rs(d)}</dd></dl>${j.status !== 'cancel' && !d ? '<span class="stamp">चुकता</span>' : ''}</div>
    ${!ed ? '' : pend() ? pendingCard() : d ? btn('pay', 'पेमेंट करें', '', id) : ''}
    ${ed && j.status === 'given' ? btn('done', 'काम पूरा हुआ', 'alt', id) : ''}
    ${ed && p.phone ? btn('wa-job', 'WhatsApp पर जानकारी भेजें', 'alt', id) : ''}
    <h2>इस काम के पेमेंट</h2>${list(j.pays.slice().sort(byDate).map(x => row('pay-info', x.id, rs(x.amount), day(x.date) + (x.ref ? ', ' + x.ref : ''), `<em>${HOW[x.how]}</em>`)), 'अभी कोई पेमेंट नहीं हुआ है।')}
    ${!ed ? '' : btn('edit-job', 'काम में बदलाव करें', 'plain', id) + (j.status === 'cancel' ? btn('reopen', 'काम फिर चालू करें', 'plain', id) : j.pays.length ? '' : btn('cancel', 'काम रद्द करें', 'plain', id))}`];
  }
};
function draw(top) {
  if (cur().id && !(cur().v === 'job' ? job : person)(cur().id)) stack = [{ v: 'home' }]; // दूसरे फ़ोन से हट गया
  const c = cur(), v = canEdit() ? c.v : mode === 'member' ? (c.v === 'job' ? 'job' : 'mine') : mode, [title, body] = corrupt ? ['फ़ोटो खाता', `<div class="warn"><strong>सेव किया हुआ खाता पढ़ा नहीं जा सका।</strong><br>पुराना डेटा मिटाया नहीं गया है। अपनी बैकअप फ़ाइल से खाता वापस लाएँ।</div>${btn('import', 'बैकअप वापस लाएँ')}`] : views[v](c.id);
  const main = $('#main'), y = main.scrollTop;
  $('#head').innerHTML = (c.id ? '<button data-act="back">वापस</button>' : '') + `<h1>${esc(title)}</h1>`;
  main.innerHTML = body;
  $('#nav').innerHTML = [['home', 'होम'], ['jobs', 'काम'], ['people', 'फ़ोटोग्राफ़र'], ['pays', 'पेमेंट']].map(([k, t]) => `<button data-act="tab" data-id="${k}" class="${k === c.v ? 'on' : ''}">${t}</button>`).join('');
  $('#nav').hidden = corrupt || !canEdit();
  main.scrollTop = top ? 0 : y;
}
let tt;
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 3500); }

/* ---------- फ़ॉर्म ---------- */
let onSubmit = null;
function closeSheet() { $('#sheet').hidden = true; $('#sheet').innerHTML = ''; onSubmit = null; if (stash) setTimeout(flush); }
function form(title, html, submit, fn) {
  $('#sheet').innerHTML = `<form novalidate><h2>${esc(title)}</h2>${html}<p class="err" role="alert"></p><button class="btn" type="submit">${submit}</button><button class="btn plain" type="button" data-act="close">वापस</button></form>`;
  $('#toast').classList.remove('on');
  $('#sheet').hidden = false; onSubmit = fn;
}
const ask = (title, text, yes, fn) => form(title, `<p>${esc(text)}</p>`, yes, () => { closeSheet(); fn(); });
const inp = (n, label, v = '', extra = '') => `<label>${label}<input name="${n}" value="${esc(v)}" autocomplete="off" ${extra}></label>`;
const fail = m => { throw new Error(m); };
const digits = s => String(s).replace(/[०-९]/g, c => c.charCodeAt(0) - 0x966);
function money(s) {
  s = digits(s).replace(/[,\s₹]/g, '');
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(s) || !+s) fail('सही रकम डालें, जैसे 5000');
  return Math.round(+s * 100);
}
function phone(s) {
  s = digits(s).replace(/[\s\-()]/g, '').replace(/^(\+?91|0)(?=\d{10}$)/, '');
  if (s && !/^[6-9]\d{9}$/.test(s)) fail('मोबाइल नंबर 10 अंकों का डालें');
  return s;
}
function upi(s) {
  s = s.trim();
  if (s && !/^[A-Za-z0-9._-]{2,256}@[A-Za-z][A-Za-z0-9.-]{1,63}$/.test(s)) fail('UPI ID सही नहीं है। यह 9876543210@ybl जैसी होती है।');
  return s;
}
function personForm(p) {
  form(p ? 'जानकारी बदलें' : 'नया फ़ोटोग्राफ़र', inp('name', 'नाम', p && p.name) + inp('phone', 'मोबाइल नंबर', p && p.phone, 'type="tel"') +
    inp('upi', 'UPI ID (पेमेंट के लिए)', p && p.upi, 'inputmode="email" autocapitalize="none" placeholder="9876543210@ybl"') + inp('skill', 'क्या काम करते हैं', p && p.skill, 'placeholder="शादी, ड्रोन, वीडियो"'), 'सेव करें', f => {
    const v = { name: f.name.trim() || fail('नाम डालें'), phone: phone(f.phone), upi: upi(f.upi), skill: f.skill.trim() };
    if (p) Object.assign(p, v); else { p = { id: uid(), ...v }; db.people.push(p); go('person', p.id); }
    save(); closeSheet(); draw(); toast('सेव हो गया');
  });
}
function jobForm(j, who) {
  if (!db.people.length) return personForm();
  const lock = j && (j.pays.length || pend() && db.pending.job === j.id);
  form(j ? 'काम में बदलाव' : 'नया काम', inp('title', 'काम का नाम', j && j.title, 'placeholder="शर्मा जी की शादी"') +
    `<label>फ़ोटोग्राफ़र<select name="person" ${lock ? 'disabled' : ''}>${db.people.map(p => `<option value="${esc(p.id)}" ${p.id === (j ? j.person : who) ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>` +
    `<div class="two">${inp('date', 'तारीख', j ? j.date : today(), 'type="date"')}${inp('amount', 'रकम (₹)', j ? j.amount / 100 : '', 'inputmode="decimal"')}</div>` + inp('place', 'जगह', j && j.place) + inp('note', 'नोट', j && j.note), j ? 'सेव करें' : 'काम दें', f => {
    const v = { title: f.title.trim() || fail('काम का नाम डालें'), date: f.date || fail('तारीख चुनें'), amount: money(f.amount), place: f.place.trim(), note: f.note.trim() };
    if (!lock) v.person = f.person;
    const min = j ? paid(j) + (db.pending && db.pending.job === j.id ? db.pending.amount : 0) : 0;
    if (v.amount < min) fail(rs(min) + ' दिए जा चुके हैं, रकम इससे कम नहीं हो सकती');
    if (j) Object.assign(j, v); else { j = { id: uid(), status: 'given', pays: [], ...v }; db.jobs.push(j); go('job', j.id); }
    save(); closeSheet(); draw(); toast('सेव हो गया');
  });
}

/* ---------- पेमेंट ---------- */
function addPay(j, amount, how, ref) {
  j.pays.push({ id: uid(), amount, how, ref: ref || '', date: today(), at: Date.now() });
}
function payForm(j) {
  if (pend()) return toast('पहले पिछले पेमेंट की पुष्टि करें');
  const p = person(j.person);
  form(p.name + ' को पेमेंट', `<p class="muted" style="margin:0">बाकी ${rs(due(j))}${p.upi ? ', UPI ID ' + esc(p.upi) : ''}</p>` + inp('amount', 'कितना देना है (₹)', due(j) / 100, 'inputmode="decimal"') +
    `<label>कैसे<select name="how">${!p.upi ? '' : A && A.apps ? Object.keys(A.apps).map(k => `<option value="upi:${k}">${A.apps[k]} से अभी भेजें</option>`).join('') : '<option value="upi">UPI से अभी भेजें</option>'}<option value="cash">कैश दे दिया</option><option value="bank">बैंक या दूसरे ऐप से दे दिया</option></select></label>${p.upi ? '' : '<p class="muted">UPI से भेजने के लिए फ़ोटोग्राफ़र की UPI ID जोड़ें।</p>'}`, 'आगे बढ़ें', f => {
    const amount = money(f.amount);
    if (amount > due(j)) fail('बाकी सिर्फ़ ' + rs(due(j)) + ' है');
    closeSheet();
    const [how, app] = f.how.split(':');
    if (how !== 'upi') { addPay(j, amount, how); save(); draw(); return toast(due(j) ? 'पेमेंट दर्ज हो गया' : 'पेमेंट चुकता हो गया'); }
    // UPI ऐप खुलने से पहले सेव, ताकि बीच में ऐप बंद हो तो भी दोबारा पेमेंट न हो जाए
    db.pending = { job: j.id, amount, at: Date.now() }; save();
    const q = { pa: p.upi, pn: p.name, am: (amount / 100).toFixed(2), cu: 'INR', tn: j.title.slice(0, 40) };
    const url = 'upi://pay?' + Object.keys(q).map(k => k + '=' + (k === 'pa' ? q[k] : encodeURIComponent(q[k]))).join('&');
    if (!A || !(app ? A.pay(url, app) : A.pay(url))) { db.pending = null; save(); toast('इस फ़ोन में कोई UPI ऐप नहीं मिला'); }
    draw();
  });
}
function settle(ok, ref) {
  const p = pend(); if (!p) return;
  const j = job(p.job); db.pending = null;
  if (ok) addPay(j, p.amount, 'upi', ref);
  save(); draw();
  toast(!ok ? 'पेमेंट नहीं हुआ, रकम बाकी है' : due(j) ? 'पेमेंट दर्ज हो गया' : 'पेमेंट चुकता हो गया');
}
/* सिर्फ़ साफ़ SUCCESS/FAILURE पर अपने-आप फ़ैसला; बाकी हर हाल में मालिक से पूछते हैं। */
window.onUpiReturn = () => {
  if (!canEdit()) return; // लॉगिन और खाता खुलने तक जवाब सँभला रहता है
  const r = A && A.upiResult(); if (r == null || db.pending && !pend()) return;
  if (db.pending) {
    const q = {}; r.split('&').forEach(x => { const i = x.indexOf('='); if (i > 0) q[x.slice(0, i).toLowerCase()] = x.slice(i + 1); });
    const s = (q.status || '').toUpperCase(), real = x => x && !/^(null|undefined)$/i.test(x) ? x : '';
    if (s === 'SUCCESS') settle(true, real(q.approvalrefno) || real(q.txnid));
    else if (s === 'FAILURE' || s === 'FAILED') settle(false);
    else draw();
  }
  A.clearUpi();
};

/* ---------- WhatsApp और बैकअप ---------- */
function jobText(j) {
  const l = ['नमस्ते ' + person(j.person).name + ' जी,', 'काम: ' + j.title, 'तारीख: ' + day(j.date)];
  if (j.place) l.push('जगह: ' + j.place);
  if (j.note) l.push('नोट: ' + j.note);
  if (j.status === 'cancel') l.push('यह काम रद्द हो गया है।');
  else l.push('तय रकम: ' + rs(j.amount), 'दिए: ' + rs(paid(j)), due(j) ? 'बाकी: ' + rs(due(j)) : 'पेमेंट चुकता हो गया।');
  return l.join('\n');
}
window.onExported = ok => toast(ok ? 'बैकअप सेव हो गया' : 'फ़ाइल नहीं खुल सकी');
window.onImported = text => {
  let d; try { d = JSON.parse(text); } catch (e) { d = null; }
  if (!valid(d)) return toast('यह फ़ोटो खाता की बैकअप फ़ाइल नहीं है');
  ask('बैकअप वापस लाएँ?', `फ़ाइल में ${d.people.length} फ़ोटोग्राफ़र और ${d.jobs.length} काम हैं। अभी का पूरा खाता इससे बदल जाएगा।`, 'हाँ, बदल दें', () => {
    db = { people: d.people, jobs: d.jobs, pending: C ? db.pending : d.pending && d.jobs.some(j => j.id === d.pending.job) && d.pending.amount > 0 ? d.pending : null };
    corrupt = false; clone(); save(); tab('home'); toast('खाता वापस आ गया');
  });
};
const noApp = ok => { if (!ok) toast('यह फ़ोन पर नहीं खुल सका'); };
const setStatus = (id, s) => { job(id).status = s; save(); draw(); };

/* ---------- ऑनलाइन ---------- */
let loginAs = /Android/.test(navigator.userAgent) ? 'person' : 'owner'; // फ़ोटोग्राफ़रों के पास Android है
const ERR = { 'auth/network-request-failed': 'इंटरनेट नहीं चल रहा', 'auth/too-many-requests': 'बहुत बार ग़लत डाला गया। थोड़ी देर बाद कोशिश करें।' };
const errText = (e, d) => ERR[e && e.code] || d;
async function login(f) {
  const b = f.querySelector('[type=submit]'), err = f.querySelector('.err'), v = Object.fromEntries(new FormData(f));
  b.disabled = true; err.textContent = '';
  try { await (loginAs === 'owner' ? C.loginOwner(v.email.trim(), v.pass) : C.loginCode(v.code)); }
  catch (e) { err.textContent = errText(e, loginAs === 'owner' ? 'ईमेल या पासवर्ड सही नहीं है' : 'यह कोड सही नहीं है। WhatsApp से पूरा कोड कॉपी करें।'); }
  b.disabled = false;
}
const copy = t => navigator.clipboard.writeText(t).then(() => toast('कॉपी हो गया'), () => toast('कॉपी नहीं हुआ'));
async function makeCode(id) {
  let r; toast('कोड बन रहा है');
  try { r = await C.newCode(); } catch (e) { return toast(errText(e, 'कोड नहीं बन सका। दोबारा कोशिश करें।')); }
  const p = person(id); if (!p || mode !== 'owner') return;
  p.member = r.uid; save(); draw();
  const web = /^https?:$/.test(location.protocol) && location.hostname !== 'appassets.androidplatform.net' ? '\nऐप यहाँ खोलें: ' + location.origin + location.pathname : '';
  const text = `नमस्ते ${p.name} जी,\nफ़ोटो खाता में आप अपने काम और पेमेंट देख सकते हैं।${web}\nआपका लॉगिन कोड: ${r.code}\nयह कोड किसी और को न दें।`;
  form(p.name + ' का लॉगिन कोड', `<p class="code">${r.code}</p><p class="muted">यह कोड दोबारा नहीं दिखेगा, अभी भेज दें। खो जाए तो नया बना सकते हैं, तब पुराना बंद हो जाएगा।</p><button class="btn alt" type="button" data-act="copy" data-id="${esc(text)}">कॉपी करें</button>`,
    p.phone ? 'WhatsApp पर भेजें' : 'ठीक है', () => { closeSheet(); if (p.phone) noApp(A && A.whatsapp('91' + p.phone, text)); });
}
function flush() { if (stash && $('#sheet').hidden) { const s = stash; stash = null; onCloud(s); } }
function onCloud(st) {
  const live = st.s === 'owner' || st.s === 'member';
  // फ़ॉर्म खुला हो तो नीचे का डेटा नहीं बदलते; बंद होते ही लगा देते हैं
  if (live && st.s === mode && !$('#sheet').hidden) { stash = st; return; }
  const first = st.s !== mode;
  mode = st.s; stash = null; unsynced = !!st.unsynced;
  if (first) { stack = [{ v: 'home' }]; if (!$('#sheet').hidden) closeSheet(); }
  if (live) {
    const q = phoneData.pay;
    db = { people: st.people, jobs: st.jobs, pending: q && q.uid === C.uid() ? { job: q.job, amount: q.amount, at: q.at } : null };
    C.setBase(db);
  } else db = { people: [], jobs: [], pending: null };
  draw(first);
  if (mode === 'owner' && first) {
    window.onUpiReturn();
    if (!db.people.length && !phoneData.sent && valid(phoneData) && phoneData.people.length)
      ask('पुराना खाता ऑनलाइन डालें?', `इस फ़ोन में ${phoneData.people.length} फ़ोटोग्राफ़र और ${phoneData.jobs.length} काम सेव हैं।`, 'हाँ, डालें', () => {
        db.people = phoneData.people; db.jobs = phoneData.jobs; clone();
        if (!db.pending && phoneData.pending) db.pending = phoneData.pending;
        phoneData.sent = true; savePhone(); save(); draw(true); toast('खाता ऑनलाइन हो गया');
      });
  }
}
function clone() { db = JSON.parse(JSON.stringify(db)); }

const acts = {
  'login-as': k => { loginAs = k; draw(true); }, copy, code: makeCode,
  logout: () => ask('लॉग आउट करें?', mode === 'member' ? 'दोबारा खोलने के लिए लॉगिन कोड चाहिए होगा।' : 'दोबारा लॉगिन करके खाता वापस देख सकते हैं।', 'लॉग आउट', () => C.logout()),
  reset: () => { const e = $('#login [name=email]').value.trim(); if (!e) { $('#login .err').textContent = 'पहले ऊपर अपना ईमेल डालें'; return; } C.reset(e).then(() => toast('पासवर्ड बदलने का लिंक ईमेल पर भेजा गया'), x => { $('#login .err').textContent = errText(x, 'लिंक नहीं भेजा जा सका'); }); },
  back: () => window.appBack(), close: closeSheet, tab, filter: k => { filter = k; draw(true); },
  job: id => go('job', id), person: id => go('person', id),
  'new-person': () => personForm(), 'edit-person': id => personForm(person(id)),
  'del-person': id => ask('फ़ोटोग्राफ़र हटाएँ?', person(id).name + ' की जानकारी मिट जाएगी।', 'हटाएँ', () => { db.people = db.people.filter(p => p.id !== id); save(); tab('people'); }),
  'new-job': id => jobForm(null, id), 'edit-job': id => jobForm(job(id)),
  done: id => setStatus(id, 'done'), reopen: id => setStatus(id, 'given'),
  cancel: id => db.pending && db.pending.job === id ? toast('पहले पेमेंट की पुष्टि करें') : ask('काम रद्द करें?', 'इस काम की बाकी रकम शून्य हो जाएगी।', 'रद्द करें', () => setStatus(id, 'cancel')),
  pay: id => payForm(job(id)),
  'pay-info': id => { const j = job(cur().id), p = j.pays.find(x => x.id === id); ask('यह एंट्री हटाएँ?', `${rs(p.amount)}, ${HOW[p.how]}, ${day(p.date)}. सिर्फ़ खाते से एंट्री हटेगी, पैसे वापस नहीं आएँगे।`, 'एंट्री हटाएँ', () => { j.pays = j.pays.filter(x => x.id !== id); save(); draw(); }); },
  'pend-yes': () => settle(true), 'pend-no': () => settle(false),
  'copy-upi': () => A.copy(person(job(db.pending.job).person).upi),
  call: id => noApp(A && A.dial('+91' + person(id).phone)),
  wa: id => noApp(A && A.whatsapp('91' + person(id).phone, '')),
  'wa-job': id => noApp(A && A.whatsapp('91' + person(job(id).person).phone, jobText(job(id)))),
  export: () => noApp(A && A.export('photo-khata-' + today() + '.json', JSON.stringify({ people: db.people, jobs: db.jobs, pending: db.pending }))), import: () => noApp(A && A.importFile())
};
document.addEventListener('click', e => {
  if (e.target.id === 'sheet') return closeSheet();
  const b = e.target.closest('[data-act]'); if (b) acts[b.dataset.act](b.dataset.id);
});
document.addEventListener('submit', e => {
  e.preventDefault();
  if (e.target.id === 'login') return login(e.target);
  try { onSubmit(Object.fromEntries(new FormData(e.target))); } catch (x) { const m = $('#sheet .err'); if (m) m.textContent = x.message; }
});
draw(true);
if (C) C.start(onCloud, e => toast(errText(e, 'ऑनलाइन सेव नहीं हुआ। इंटरनेट देखें।'))); else window.onUpiReturn();

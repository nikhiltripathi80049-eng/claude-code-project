'use strict';
/* iPhone का पुल: app.js जिन कामों के लिए window.Android बुलाता है, वही यहाँ वेब से। */
(() => {
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const SCHEME = { phonepe: 'phonepe://pay?', gpay: 'gpay://upi/pay?', paytm: 'paytmmp://pay?', other: 'upi://pay?' };
  const go = u => { (window.openUrl || (x => { location.href = x; }))(u); return true; };
  window.Android = {
    apps: { phonepe: 'PhonePe', gpay: 'Google Pay', paytm: 'Paytm', other: 'दूसरा UPI ऐप' },
    load: () => localStorage.getItem('khata') || '',
    save: s => { try { localStorage.setItem('khata', s); return true; } catch (e) { return false; } },
    // iPhone पर UPI ऐप कोई जवाब वापस नहीं देता, इसलिए पुष्टि हमेशा मालिक से ली जाती है
    upiResult: () => null, clearUpi() {},
    pay: (url, app) => go((SCHEME[app] || SCHEME.other) + url.slice('upi://pay?'.length)),
    copy: t => navigator.clipboard.writeText(t).then(() => toast('UPI ID कॉपी हो गई'), () => toast('कॉपी नहीं हुई')),
    dial: n => go('tel:' + n),
    whatsapp: (n, t) => go('whatsapp://send?phone=' + n + '&text=' + encodeURIComponent(t)),
    export(name) {
      const f = new File([this.load() || '{"people":[],"jobs":[]}'], name, { type: 'application/json' });
      if (navigator.canShare && navigator.canShare({ files: [f] }))
        navigator.share({ files: [f] }).then(() => onExported(true), e => { if (e.name !== 'AbortError') onExported(false); });
      else {
        const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = name; a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      }
      return true;
    },
    importFile() {
      const i = document.createElement('input'); i.type = 'file'; i.id = 'import'; i.hidden = true;
      i.onchange = () => { const f = i.files[0]; i.remove(); if (f) f.text().then(t => onImported(t)); };
      const old = document.getElementById('import'); if (old) old.remove();
      document.body.append(i); i.click(); return true;
    }
  };
  // Safari टैब का डेटा iPhone कुछ दिन में मिटा सकता है और होम स्क्रीन ऐप से अलग होता है, इसलिए पहले जोड़ना ज़रूरी
  if (ios && !navigator.standalone) document.getElementById('install').hidden = false;
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();

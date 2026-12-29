/* ऑनलाइन हिस्सा: लॉगिन और Firestore। config.json ख़ाली हो तो ऐप पहले की तरह सिर्फ़ फ़ोन में चलता है। */
import { initializeApp, deleteApp } from 'firebase/app';
import { initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, inMemoryPersistence, connectAuthEmulator, onAuthStateChanged,
  signInWithEmailAndPassword, createUserWithEmailAndPassword, sendPasswordResetEmail, signOut } from 'firebase/auth';
import { initializeFirestore, persistentLocalCache, connectFirestoreEmulator, collection, doc, query, where, onSnapshot, writeBatch,
  arrayUnion, arrayRemove } from 'firebase/firestore';
import config from 'khata-config';

const DOMAIN = '@khata.example.com', ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const clone = x => JSON.parse(JSON.stringify(x));
const byId = a => new Map(a.map(x => [x.id, x]));
const strip = ({ id, ...x }) => x;

/* दो सूचियों का फ़र्क: सिर्फ़ बदले हुए हिस्से भेजते हैं, ताकि एक साथ हुए दो बदलाव एक-दूसरे को न मिटाएँ */
function diff(base, next, uid, db) {
  const ops = [], P = id => doc(db, 'owners', uid, 'people', id), J = id => doc(db, 'owners', uid, 'jobs', id), M = id => doc(db, 'members', id);
  for (const [ref, k] of [[P, 'people'], [J, 'jobs']]) {
    const old = byId(base[k]), now = byId(next[k]);
    for (const [id, x] of now) {
      const o = old.get(id);
      if (!o) ops.push(b => b.set(ref(id), strip(x)));
      else if (!same(o, x)) {
        const ch = {};
        for (const f of Object.keys(x)) if (!same(o[f], x[f])) ch[f] = x[f];
        if (ch.pays) {
          const a = byId(o.pays), n = byId(x.pays), add = x.pays.filter(p => !a.has(p.id)), del = o.pays.filter(p => !n.has(p.id));
          if (add.length && !del.length) ch.pays = arrayUnion(...add); else if (del.length && !add.length) ch.pays = arrayRemove(...del);
        }
        if (Object.keys(ch).length) ops.push(b => b.update(ref(id), ch));
      }
      if (k === 'people' && (o && o.member) !== x.member) {
        if (o && o.member) ops.push(b => b.delete(M(o.member)));
        if (x.member) ops.push(b => b.set(M(x.member), { owner: uid, person: id }));
      }
    }
    for (const [id, o] of old) if (!now.has(id)) {
      ops.push(b => b.delete(ref(id)));
      if (o.member) ops.push(b => b.delete(M(o.member)));
    }
  }
  return ops;
}

if (config.apiKey) {
  const { emulator: em, ...conf } = config;
  const makeAuth = (app, persistence) => {
    const a = initializeAuth(app, { persistence });
    if (em) connectAuthEmulator(a, 'http://127.0.0.1:' + em.auth, { disableWarnings: true });
    return a;
  };
  const app = initializeApp(conf), auth = makeAuth(app, [indexedDBLocalPersistence, browserLocalPersistence]);
  const fs = initializeFirestore(app, { localCache: persistentLocalCache(), ignoreUndefinedProperties: true });
  if (em) connectFirestoreEmulator(fs, '127.0.0.1', em.firestore);

  let base = { people: [], jobs: [] }, stops = [], onError = () => {};
  const stop = () => { stops.forEach(f => f()); stops = []; };

  /* कई listener को जोड़कर एक साथ पूरी हालत देता है */
  function watch(refs, emit, fail) {
    const got = {}, names = Object.keys(refs); let ready = false;
    const mine = names.map(n => onSnapshot(refs[n], { includeMetadataChanges: true }, s => {
      got[n] = s;
      if (names.some(k => !got[k])) return;
      const all = names.map(k => got[k]), full = x => x.docs ? x.size > 0 : x.exists();
      // बिना इंटरनेट पहली बार खुलने पर "ख़ाली" को सच नहीं मानते
      ready = ready || all.every(x => !x.metadata.fromCache) || all.some(full);
      if (ready) emit(got, all.some(x => x.metadata.hasPendingWrites));
    }, fail));
    stops.push(...mine);
    return () => mine.forEach(f => f());
  }
  const rows = s => s.docs.map(d => ({ ...d.data(), id: d.id }));

  window.Cloud = {
    uid: () => auth.currentUser && auth.currentUser.uid,
    start(cb, err) {
      onError = err;
      onAuthStateChanged(auth, u => {
        stop();
        if (!u) return cb({ s: 'out' });
        cb({ s: 'load' });
        const own = o => ({ people: collection(fs, 'owners', o, 'people'), jobs: collection(fs, 'owners', o, 'jobs') });
        if (!u.email.endsWith(DOMAIN)) {
          watch(own(u.uid), (g, unsynced) => {
            const people = rows(g.people), ids = byId(people);
            cb({ s: 'owner', people, jobs: rows(g.jobs).filter(j => ids.has(j.person)), unsynced });
          }, e => onError(e));
          return;
        }
        let inner = null, key = '';
        const none = () => { if (inner) inner(); inner = null; key = ''; cb({ s: 'none' }); };
        stops.push(onSnapshot(doc(fs, 'members', u.uid), { includeMetadataChanges: true }, s => {
          if (!s.exists()) { if (!s.metadata.fromCache) none(); return; }
          const m = s.data(), k = m.owner + '/' + m.person;
          if (k === key) return;
          if (inner) inner(); key = k;
          inner = watch({ person: doc(own(m.owner).people, m.person), jobs: query(own(m.owner).jobs, where('person', '==', m.person)) },
            g => g.person.exists() ? cb({ s: 'member', people: [{ ...g.person.data(), id: g.person.id }], jobs: rows(g.jobs) }) : none(), none);
        }, none));
      });
    },
    setBase(d) { base = clone({ people: d.people, jobs: d.jobs }); },
    /* true = कुछ भेजा गया। इंटरनेट न हो तो Firestore फ़ोन में रखकर बाद में भेजता है। */
    save(d) {
      const next = clone({ people: d.people, jobs: d.jobs }), ops = diff(base, next, auth.currentUser.uid, fs);
      base = next;
      for (let i = 0; i < ops.length; i += 400) {
        const b = writeBatch(fs); ops.slice(i, i + 400).forEach(f => f(b)); b.commit().catch(e => onError(e));
      }
      return ops.length > 0;
    },
    loginOwner: (email, pass) => signInWithEmailAndPassword(auth, email, pass),
    loginCode(code) {
      const c = code.toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (c.length !== 15) return Promise.reject({ code: 'auth/invalid-credential' });
      return signInWithEmailAndPassword(auth, c.slice(0, 5).toLowerCase() + DOMAIN, c);
    },
    reset: email => sendPasswordResetEmail(auth, email),
    logout: () => signOut(auth),
    /* अलग app से खाता बनाते हैं, ताकि मालिक का लॉगिन न छूटे */
    async newCode() {
      const r = []; while (r.length < 15) { const [x] = crypto.getRandomValues(new Uint8Array(1)); if (x < 248) r.push(ABC[x % 31]); }
      const c = r.join(''), side = initializeApp(conf, 'side' + Date.now());
      try {
        const { user } = await createUserWithEmailAndPassword(makeAuth(side, inMemoryPersistence), c.slice(0, 5).toLowerCase() + DOMAIN, c);
        return { uid: user.uid, code: c.match(/.{5}/g).join('-') };
      } finally { await deleteApp(side); }
    }
  };
}

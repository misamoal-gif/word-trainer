/* Word Trainer: Firebase accounts + cloud sync. Bundled into site/fb.js with:
   cd /tmp/fb && npx esbuild fb-entry.js (copy it to /tmp/fb first) --bundle --minify --format=iife --outfile=<site>/fb.js
   The web config is public by design; data is protected by the Firestore rules. */
import { initializeApp } from 'firebase/app';
import {
  getAuth, onAuthStateChanged, GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult,
  createUserWithEmailAndPassword, signInWithEmailAndPassword, sendPasswordResetEmail, signOut,
  sendEmailVerification, deleteUser, initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, signInWithCredential
} from 'firebase/auth';
import {
  getFirestore, doc, getDoc, setDoc, updateDoc, deleteDoc, collection, getDocs, addDoc, query, orderBy, limit, where, documentId, getCount,
  writeBatch, serverTimestamp, runTransaction
} from 'firebase/firestore/lite';

const app = initializeApp({
  apiKey: 'AIzaSyACEVtSNKq95j35EQscINK7YGP1oQaVpuI',
  authDomain: 'word-trainer-f1cde.firebaseapp.com',
  projectId: 'word-trainer-f1cde',
  storageBucket: 'word-trainer-f1cde.firebasestorage.app',
  messagingSenderId: '380782741273',
  appId: '1:380782741273:web:acd98761ff91bca717e788'
});
/* window.WTNATIVE exists only inside the Android and iPhone app (app/src/native.js): there Google sign-in is the phone's own
   window, and Firebase must not load its web pop-up code, which cannot run in an app. */
const native = window.WTNATIVE;
const auth = native ? initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] }) : getAuth(app);
const db = getFirestore(app);

const oldCopy = (uid) => getDocs(query(collection(db, 'users'), where(documentId(), '==', uid), limit(1))).then((q) => (q.empty ? null : q.docs[0].data()));

const save = (uid, first, step) => (first ? oldCopy(uid) : Promise.resolve()).then((had) => runTransaction(db, (tx) => {
  const r = doc(db, 'progress', uid);
  return tx.get(r).then((s) => {
    const d = s.exists() ? s.data() : null;
    return (d || had !== undefined ? Promise.resolve(had) : oldCopy(uid)).then((old) => { const x = step(d, old || null); if (x) tx.set(r, x); });
  });
}));

/* Both copies go together or not at all: the rules let the old copy go only in the same step as progress/{uid}.
   An account that has only the old copy gets progress/{uid} with the same content first. */
const wipeProgress = (uid) => Promise.all([oldCopy(uid), getDoc(doc(db, 'progress', uid))]).then(([old, s]) => {
  const now = doc(db, 'progress', uid), b = writeBatch(db);
  if (!old) return s.exists() ? deleteDoc(now) : null;
  b.delete(now); b.delete(doc(db, 'users', uid));
  return (s.exists() ? Promise.resolve() : setDoc(now, { s: old.s || '{}', t: Date.now(), v: 2, n: 1, from: old.t || 0 })).then(() => b.commit());
});

window.WTFB = {
  onUser: (cb) => onAuthStateChanged(auth, cb),
  user: () => auth.currentUser,
  google: () => {
    if (native) return native.google().then((idToken) => signInWithCredential(auth, GoogleAuthProvider.credential(idToken)));
    const p = new GoogleAuthProvider();
    p.setCustomParameters({ prompt: 'select_account' });
    return signInWithPopup(auth, p).catch((e) => {
      if (e && (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment')) return signInWithRedirect(auth, p);
      throw e;
    });
  },
  redirectResult: () => (native ? Promise.resolve(null) : getRedirectResult(auth)).catch(() => null),
  signUp: (email, pass) => createUserWithEmailAndPassword(auth, email, pass).then((c) => { sendEmailVerification(c.user).catch(() => {}); return c; }),
  verify: () => (auth.currentUser ? sendEmailVerification(auth.currentUser) : Promise.resolve()),
  /* reload the user and its token, so a just-confirmed email counts in the Firestore rules */
  fresh: () => { const u = auth.currentUser; return u ? u.reload().then(() => u.getIdToken(true)).then(() => !!auth.currentUser.emailVerified) : Promise.resolve(false); },
  signIn: (email, pass) => signInWithEmailAndPassword(auth, email, pass),
  reset: (email) => sendPasswordResetEmail(auth, email),
  out: () => signOut(auth),
  /* load and put are only for pages of older versions still in a phone's cache; the rules refuse both */
  load: (uid) => getDoc(doc(db, 'users', uid)).then((s) => (s.exists() ? s.data() : null)),
  put: (uid, data) => setDoc(doc(db, 'users', uid), data),
  read: (uid) => getDoc(doc(db, 'progress', uid)).then((s) => (s.exists() ? s.data() : null)),
  /* read, decide and write in one transaction: step(current data or null, old copy or null) returns the new data, or null to
     write nothing. If another device saves in between, Firestore runs step again on the newer copy.
     The old copy (users/{uid}, versions before v59) is read when first = true or when there is no progress/{uid} yet.
     It is found with a query for the user's own document id, because the rules close the direct way that old versions use.
     If it cannot be read, everything stops here; an existing old copy is never taken for "no progress". */
  /* When two devices save at the same moment, the rules may refuse the second one (its number is taken): read again and retry. */
  save: (uid, first, step) => {
    const run = (left) => save(uid, first, step).catch((e) => {
      if (!left || !e || e.code !== 'permission-denied') throw e;
      return new Promise((ok) => setTimeout(ok, 200 + Math.random() * 600)).then(() => run(left - 1));
    });
    return run(3);
  },
  /* invites: refs/{inviter}/friends/{friend} = {c: cards on first day (max 200), d: that day} */
  /* first report: refd/{friend} marks the friend as counted for one inviter only; later reports only raise c */
  refPut: (inviter, friend, c, d, first) => {
    const r = doc(db, 'refs', inviter, 'friends', friend);
    if (!first) return updateDoc(r, { c: c });
    const b = writeBatch(db);
    b.set(doc(db, 'refd', friend), { by: inviter, t: serverTimestamp() });
    b.set(r, { c: c, d: d, t: serverTimestamp() });
    return b.commit();
  },
  /* promo codes: promo/{CODE} = {days, max, used, end} is made by the owner in the Firebase console;
     promoUse/{uid}/c/{CODE} = {t} says that this account has used it. Both change in one transaction or not at all.
     Answer: {no: why} or {days, t}; t = when this account used the code before (0 = just now). */
  promo: (code, uid) => {
    const c = doc(db, 'promo', code), m = doc(db, 'promoUse', uid, 'c', code);
    const run = (left) => runTransaction(db, (tx) => Promise.all([tx.get(c), tx.get(m)]).then(([a, b]) => {
      const d = a.exists() ? a.data() : null, days = d ? +d.days : 0, used = d ? +d.used || 0 : 0;
      if (!(days > 0)) return { no: 'none' };
      if (b.exists()) return { days: days, t: b.data().t.toMillis() };
      if (d.end && d.end.toMillis && d.end.toMillis() <= Date.now()) return { no: 'end' };
      if (used >= (d.max === undefined ? 1 : +d.max)) return { no: 'full' };
      tx.set(m, { t: serverTimestamp() }); tx.update(c, { used: used + 1 });
      return { days: days, t: 0 };
    })).catch((e) => {
      if (!left || !e || e.code !== 'permission-denied') throw e; /* somebody else used the code at the same moment */
      return new Promise((ok) => setTimeout(ok, 200 + Math.random() * 600)).then(() => run(left - 1));
    });
    return run(2);
  },
  /* league: league/{week}/p/{uid} = {n: nickname, c: cards this week}; fr/{owner}/l/{friend} = friend opened owner's link */
  leaguePut: (week, uid, data) => setDoc(doc(db, 'league', week, 'p', uid), data),
  leagueGet: (week, uids) => Promise.all(uids.map((u) => getDoc(doc(db, 'league', week, 'p', u)).then((s) => (s.exists() ? Object.assign({ id: u }, s.data()) : null), () => null))),
  /* global top lists: period = monday key (week) or 'd' + day key (day) */
  top: (period, n) => getDocs(query(collection(db, 'league', period, 'p'), orderBy('c', 'desc'), limit(n))).then((q) => q.docs.map((d) => Object.assign({ id: d.id }, d.data()))),
  rankOf: (period, c) => getCount(query(collection(db, 'league', period, 'p'), where('c', '>', c))).then((r) => r.data().count + 1),
  frAdd: (owner, me) => setDoc(doc(db, 'fr', owner, 'l', me), { t: Date.now() }),
  frList: (owner) => getDocs(collection(db, 'fr', owner, 'l')).then((q) => q.docs.map((d) => d.id)),
  feedback: (data) => addDoc(collection(db, 'feedback'), data),
  /* delete account: cloud data first (the rules need the signed-in user), then the sign-in account itself */
  wipe: (uid, refBy, periods) => wipeProgress(uid).then(() => {
    const jobs = [deleteDoc(doc(db, 'refd', uid))];
    periods.forEach((p) => jobs.push(deleteDoc(doc(db, 'league', p, 'p', uid))));
    if (refBy) jobs.push(deleteDoc(doc(db, 'refs', refBy, 'friends', uid)));
    jobs.push(getDocs(collection(db, 'refs', uid, 'friends')).then((q) => Promise.all(q.docs.map((x) => deleteDoc(x.ref)))));
    jobs.push(getDocs(collection(db, 'promoUse', uid, 'c')).then((q) => Promise.all(q.docs.map((x) => deleteDoc(x.ref)))));
    jobs.push(getDocs(collection(db, 'fr', uid, 'l')).then((q) => Promise.all(q.docs.map((x) => deleteDoc(x.ref)))));
    return Promise.all(jobs.map((j) => j.catch(() => null)));
  }),
  delUser: () => (auth.currentUser ? deleteUser(auth.currentUser) : Promise.resolve()),
  signedAt: () => { const u = auth.currentUser; return u && u.metadata && u.metadata.lastSignInTime ? Date.parse(u.metadata.lastSignInTime) : 0; },
  refs: (inviter) => getDocs(collection(db, 'refs', inviter, 'friends')).then((q) => q.docs.map((d) => Object.assign({ id: d.id }, d.data())))
};
window.dispatchEvent(new Event('wtfb'));

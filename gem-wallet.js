(() => {
  "use strict";

  function getUserRef() {
    let user = null;
    try { user = JSON.parse(localStorage.getItem("user") || "null"); }
    catch (_) {}
    if (!user?.docId || !window.db || !window.fs?.doc || !window.fs?.runTransaction) {
      throw new Error("ログインしてからプレイしてください。");
    }
    return window.fs.doc(window.db, "users", user.docId);
  }

  function normalizeBalance(data) {
    const value = Number(data?.gem ?? 0);
    return Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
  }

  async function transact(callback) {
    const userRef = getUserRef();
    return window.fs.runTransaction(window.db, async transaction => {
      const snapshot = await transaction.get(userRef);
      if (!snapshot.exists()) throw new Error("アカウント情報を取得できません。");
      return callback({ transaction, userRef, data: snapshot.data() });
    });
  }

  async function getBalance() {
    return transact(({ data }) => normalizeBalance(data));
  }

  async function credit(amount) {
    const value = Number(amount);
    if (!Number.isSafeInteger(value) || value <= 0) {
      throw new Error("加算するGemは正の整数で指定してください。");
    }
    return transact(({ transaction, userRef, data }) => {
      const balance = normalizeBalance(data);
      transaction.update(userRef, { gem: balance + value });
      return balance + value;
    }).then(async balance => {
      if (typeof window.refreshGemBalance === "function") await window.refreshGemBalance();
      return balance;
    });
  }

  async function spend(amount) {
    const value = Number(amount);
    if (!Number.isSafeInteger(value) || value <= 0) {
      throw new Error("消費するGemは正の整数で指定してください。");
    }
    const result = await transact(({ transaction, userRef, data }) => {
      const balance = normalizeBalance(data);
      if (balance < value) return { ok: false, balance };
      const nextBalance = balance - value;
      transaction.update(userRef, { gem: nextBalance });
      return { ok: true, balance: nextBalance };
    });
    if (result.ok && typeof window.refreshGemBalance === "function") {
      await window.refreshGemBalance();
    }
    return result;
  }


  const JACKPOT_REF = () => window.fs.doc(window.db, "gameState", "jackpot");
  const INITIAL_JACKPOT = 1000;

  async function contributeJackpot(amount) {
    const value = Number(amount);
    if (!Number.isSafeInteger(value) || value <= 0) throw new Error("JP加算額が不正です。");
    const ref = JACKPOT_REF();
    return window.fs.runTransaction(window.db, async transaction => {
      const snapshot = await transaction.get(ref);
      const current = snapshot.exists() ? Math.max(INITIAL_JACKPOT, Math.floor(Number(snapshot.data()?.balance) || INITIAL_JACKPOT)) : INITIAL_JACKPOT;
      const next = current + value;
      transaction.set(ref, { balance: next }, { merge: true });
      return next;
    });
  }

  async function getJackpot() {
    const ref = JACKPOT_REF();
    return window.fs.runTransaction(window.db, async transaction => {
      const snapshot = await transaction.get(ref);
      if (!snapshot.exists()) {
        transaction.set(ref, { balance: INITIAL_JACKPOT }, { merge: true });
        return INITIAL_JACKPOT;
      }
      return Math.max(INITIAL_JACKPOT, Math.floor(Number(snapshot.data()?.balance) || INITIAL_JACKPOT));
    });
  }

  async function claimJackpot() {
    const userRef = getUserRef();
    const jackpotRef = JACKPOT_REF();
    const result = await window.fs.runTransaction(window.db, async transaction => {
      const userSnapshot = await transaction.get(userRef);
      const jackpotSnapshot = await transaction.get(jackpotRef);
      if (!userSnapshot.exists()) throw new Error("アカウント情報を取得できません。");
      const jackpot = jackpotSnapshot.exists()
        ? Math.max(INITIAL_JACKPOT, Math.floor(Number(jackpotSnapshot.data()?.balance) || INITIAL_JACKPOT))
        : INITIAL_JACKPOT;
      const balance = normalizeBalance(userSnapshot.data());
      transaction.update(userRef, { gem: balance + jackpot });
      transaction.set(jackpotRef, { balance: INITIAL_JACKPOT }, { merge: true });
      return { jackpot, balance: balance + jackpot };
    });
    if (typeof window.refreshGemBalance === "function") await window.refreshGemBalance();
    return result;
  }

  window.SayGemWallet = Object.freeze({ transact, getBalance, credit, spend, normalizeBalance, contributeJackpot, getJackpot, claimJackpot });
})();

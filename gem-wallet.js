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

  window.SayGemWallet = Object.freeze({ transact, getBalance, credit, spend, normalizeBalance });
})();

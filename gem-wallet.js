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

  function toHundredths(value) {
    const number = Number(value);
    if (!Number.isFinite(number) || number < 0) return 0;
    return Math.round((number + Number.EPSILON) * 100);
  }

  function fromHundredths(value) {
    return value / 100;
  }

  function normalizeBalance(data) {
    return fromHundredths(toHundredths(data?.gem ?? 0));
  }

  function normalizeAmount(amount, label) {
    const value = Number(amount);
    const cents = toHundredths(value);
    if (!Number.isFinite(value) || value <= 0 || Math.abs(value * 100 - cents) > 1e-7 || !Number.isSafeInteger(cents)) {
      throw new Error(label + "は0.01 Gem単位の正の数で指定してください。");
    }
    return cents;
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
    const value = normalizeAmount(amount, "加算するGem");
    return transact(({ transaction, userRef, data }) => {
      const balance = toHundredths(data?.gem ?? 0);
      const nextBalance = balance + value;
      transaction.update(userRef, { gem: fromHundredths(nextBalance) });
      return fromHundredths(nextBalance);
    }).then(async balance => {
      if (typeof window.refreshGemBalance === "function") await window.refreshGemBalance();
      return balance;
    });
  }

  async function spend(amount) {
    const value = normalizeAmount(amount, "消費するGem");
    const result = await transact(({ transaction, userRef, data }) => {
      const balance = toHundredths(data?.gem ?? 0);
      if (balance < value) return { ok: false, balance: fromHundredths(balance) };
      const nextBalance = balance - value;
      transaction.update(userRef, { gem: fromHundredths(nextBalance) });
      return { ok: true, balance: fromHundredths(nextBalance) };
    });
    if (result.ok && typeof window.refreshGemBalance === "function") {
      await window.refreshGemBalance();
    }
    return result;
  }


  const JACKPOT_REF = () => window.fs.doc(window.db, "gameState", "jackpot");
  const INITIAL_JACKPOT_HUNDREDTHS = 1000000;
  const MAX_JACKPOT_HUNDREDTHS = 9999999;

  function readJackpotHundredths(data) {
    if (Number.isSafeInteger(data?.balanceHundredths)) {
      return Math.min(MAX_JACKPOT_HUNDREDTHS, Math.max(INITIAL_JACKPOT_HUNDREDTHS, data.balanceHundredths));
    }
    const legacyBalance = Number(data?.balance);
    const legacyHundredths = Number.isFinite(legacyBalance)
      ? Math.round(legacyBalance * 100)
      : INITIAL_JACKPOT_HUNDREDTHS;
    return Math.min(MAX_JACKPOT_HUNDREDTHS, Math.max(INITIAL_JACKPOT_HUNDREDTHS, legacyHundredths));
  }

  async function contributeJackpot(amount) {
    const value = normalizeAmount(amount, "JP加算額");
    const ref = JACKPOT_REF();
    return window.fs.runTransaction(window.db, async transaction => {
      const snapshot = await transaction.get(ref);
      const current = snapshot.exists()
        ? readJackpotHundredths(snapshot.data())
        : INITIAL_JACKPOT_HUNDREDTHS;
      const next = Math.min(MAX_JACKPOT_HUNDREDTHS, current + value);
      transaction.set(ref, {
        balance: fromHundredths(next),
        balanceHundredths: next
      }, { merge: true });
      return fromHundredths(next);
    });
  }

  async function getJackpot() {
    const ref = JACKPOT_REF();
    return window.fs.runTransaction(window.db, async transaction => {
      const snapshot = await transaction.get(ref);
      const current = snapshot.exists()
        ? readJackpotHundredths(snapshot.data())
        : INITIAL_JACKPOT_HUNDREDTHS;
      if (!snapshot.exists() || !Number.isSafeInteger(snapshot.data()?.balanceHundredths) ||
          snapshot.data().balanceHundredths !== current) {
        transaction.set(ref, {
          balance: fromHundredths(current),
          balanceHundredths: current
        }, { merge: true });
      }
      return fromHundredths(current);
    });
  }

  async function claimJackpot() {
    const userRef = getUserRef();
    const jackpotRef = JACKPOT_REF();
    const result = await window.fs.runTransaction(window.db, async transaction => {
      const userSnapshot = await transaction.get(userRef);
      const jackpotSnapshot = await transaction.get(jackpotRef);
      if (!userSnapshot.exists()) throw new Error("アカウント情報を取得できません。");
      const jackpotHundredths = jackpotSnapshot.exists()
        ? readJackpotHundredths(jackpotSnapshot.data())
        : INITIAL_JACKPOT_HUNDREDTHS;
      const balanceHundredths = toHundredths(userSnapshot.data()?.gem ?? 0);
      const nextBalanceHundredths = balanceHundredths + jackpotHundredths;
      transaction.update(userRef, { gem: fromHundredths(nextBalanceHundredths) });
      transaction.set(jackpotRef, {
        balance: fromHundredths(INITIAL_JACKPOT_HUNDREDTHS),
        balanceHundredths: INITIAL_JACKPOT_HUNDREDTHS
      }, { merge: true });
      return {
        jackpot: fromHundredths(jackpotHundredths),
        balance: fromHundredths(nextBalanceHundredths)
      };
    });
    if (typeof window.refreshGemBalance === "function") await window.refreshGemBalance();
    return result;
  }

  window.SayGemWallet = Object.freeze({ transact, getBalance, credit, spend, normalizeBalance, contributeJackpot, getJackpot, claimJackpot });
})();

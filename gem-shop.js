(() => {
  "use strict";
  const PRIZES = [
    { tier: "N", label: "粗品券", key: "consolationTickets", amount: 1, weight: 75000 },
    { tier: "R", label: "粗品券", key: "consolationTickets", amount: 5, weight: 23000 },
    { tier: "SR", label: "Y/N質問券", key: "ynQuestionTickets", amount: 1, weight: 1500 },
    { tier: "SSR", label: "フリー質問券", key: "freeQuestionTickets", amount: 2, weight: 300 },
    { tier: "UR", label: "命令券", key: "commandTickets", amount: 1, weight: 200 }
  ];
  let drawing = false;
  function getUser() { try { return JSON.parse(localStorage.getItem("user") || "null"); } catch (_) { return null; } }
  function drawPrize() {
    const roll = Math.floor(Math.random() * 100000);
    let total = 0;
    for (const prize of PRIZES) { total += prize.weight; if (roll < total) return prize; }
    return PRIZES[0];
  }
  function setBusy(busy) {
    ["gemGachaOneBtn", "gemGachaElevenBtn"].forEach(id => { const button = document.getElementById(id); if (button) button.disabled = busy; });
  }
  function renderResults(results) {
    const area = document.getElementById("gemGachaResults");
    if (!area) return;
    area.replaceChildren();
    results.forEach(prize => {
      const card = document.createElement("div"); card.className = "gemGachaResult gemRarity" + prize.tier;
      const tier = document.createElement("strong"); tier.textContent = prize.tier;
      const reward = document.createElement("span"); reward.textContent = prize.label + " ×" + prize.amount;
      card.append(tier, reward); area.appendChild(card);
    });
  }
  async function playGemGacha(count) {
    if (drawing) return;
    const user = getUser();
    if (!user?.docId) { alert("ガチャを引くにはログインしてください。"); window.showPage?.("accountPage"); return; }
    const price = count === 10 ? 4000 : 500;
    const results = Array.from({ length: count }, drawPrize);
    const status = document.getElementById("gemGachaStatus");
    drawing = true; setBusy(true);
    if (status) status.textContent = "抽選中…";
    try {
      const userRef = window.fs.doc(window.db, "users", user.docId);
      const outcome = await window.fs.runTransaction(window.db, async transaction => {
        const snapshot = await transaction.get(userRef);
        if (!snapshot.exists()) throw new Error("アカウント情報を取得できません。");
        const data = snapshot.data();
        const balance = Math.round(Number(data.gem || 0) * 100);
        const cost = price * 100;
        if (!Number.isSafeInteger(balance) || balance < cost) return { insufficient: true };
        const inventory = { ...(data.shopInventory || {}) };
        let gemReward = 0;
        results.forEach(prize => {
          if (prize.key) inventory[prize.key] = Math.max(0, Math.floor(Number(inventory[prize.key] || 0))) + prize.amount;
          else gemReward += prize.amount;
        });
        const nextBalance = balance - cost + gemReward * 100;
        transaction.update(userRef, { gem: nextBalance / 100, shopInventory: inventory });
        return { insufficient: false, balance: nextBalance / 100, inventory };
      });
      if (outcome.insufficient) {
        if (status) status.textContent = "Gemが不足しています（必要：" + price.toLocaleString("ja-JP") + " Gem）。";
        return;
      }
      user.gem = outcome.balance; user.shopInventory = outcome.inventory;
      localStorage.setItem("user", JSON.stringify(user));
      if (typeof window.refreshGemBalance === "function") await window.refreshGemBalance();
      if (typeof window.refreshProfileShopInventory === "function") await window.refreshProfileShopInventory();
      renderResults(results);
      if (status) status.textContent = count + "回の抽選が完了しました。" + price.toLocaleString("ja-JP") + " Gemを使用しました。";
    } catch (error) {
      console.error("Gemガチャエラー:", error);
      if (status) status.textContent = "抽選に失敗しました。残高を確認してください。";
    } finally { drawing = false; setBusy(false); }
  }
  function openGemShop() {
    if (!getUser()?.docId) { alert("Gem Shopを利用するにはログインしてください。"); window.showPage?.("accountPage"); return; }
    window.showPage?.("gemShopPage");
    const user = getUser();
    if (typeof window.refreshGemBalance === "function") window.refreshGemBalance();
  }
  window.playGemGacha = playGemGacha;
  window.openGemShop = openGemShop;
})();

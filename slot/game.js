(() => {
  "use strict";
  const canvas = document.querySelector("#reels");
  const ctx = canvas.getContext("2d");
  const status = document.querySelector("#status");
  const hint = document.querySelector("#key-hint-text");
  const rewardResult = document.querySelector("#reward-result");
  const sessionTotal = document.querySelector("#session-total");
  const steps = [1,2,3].map(n => document.querySelector("#step"+n));
  // ●は3連続、◇は2連続で配置。7は各リールに1つだけ配置する。
  const symbols = ["7","BAR","●","●","●","◆","◇","◇","BELL","CHERRY","BAR","◆"];
  const symbolColors = {"7":"#f5d56f","BAR":"#d8d1bf","◆":"#9cc6e8","●":"#ef8d82","BELL":"#f2c45d","◇":"#a9d6a5","CHERRY":"#ed7777"};
  const reels = [];
  const reelCenters = [150,450,750];
  const reelWidth = 258;
  const symbolHeight = 112;
  let stopped = 0;
  let finished = false;
  let roundStarted = false;
  let earnedGem = 0;
  const FREE_PLAY_MAX = 20;
  const FREE_PLAY_INTERVAL = 5 * 60 * 1000;
  const GEM_PLAY_COST = 25;
  let selectedPlayMode = "free";
  let currentRoundMode = null;
  let freePlayCount = 0;
  let nextFreePlayAt = 0;
  let walletBusy = false;
  let refillSyncPending = false;
  const freeModeButton = document.querySelector("#slotFreeMode");
  const gemModeButton = document.querySelector("#slotGemMode");
  const freeCountLabel = document.querySelector("#slotFreeCount");
  const playNotice = document.querySelector("#slotPlayNotice");

  function getStoredUser() {
    try { return JSON.parse(localStorage.getItem("user") || "null"); }
    catch (_) { return null; }
  }

  function getUserRef() {
    const user = getStoredUser();
    if (!user?.docId || !window.db || !window.fs?.doc || !window.fs?.runTransaction) {
      throw new Error("ログインしてからプレイしてください。");
    }
    return window.fs.doc(window.db, "users", user.docId);
  }

  function setPlayNotice(message, isError=false) {
    if (!playNotice) return;
    playNotice.textContent = message;
    playNotice.classList.toggle("is-error", isError);
  }

  function renderPlayModes() {
    if (freeCountLabel) freeCountLabel.textContent = freePlayCount + "/" + FREE_PLAY_MAX;
    if (freeModeButton) freeModeButton.classList.toggle("is-selected", selectedPlayMode === "free");
    if (gemModeButton) gemModeButton.classList.toggle("is-selected", selectedPlayMode === "gem");
    if (freeModeButton) freeModeButton.disabled = walletBusy;
    if (gemModeButton) gemModeButton.disabled = walletBusy;
  }

  function updateFreeCountdown() {
    if (selectedPlayMode !== "free" || !playNotice || walletBusy) return;
    if (freePlayCount >= FREE_PLAY_MAX) {
      setPlayNotice("フリープレイ満タン");
      return;
    }
    const remaining = Math.max(0, nextFreePlayAt - Date.now());
    if (remaining <= 0 && !refillSyncPending) {
      refillSyncPending = true;
      syncFreePlayState().catch(error => {
        console.error("フリープレイ回復の同期に失敗:", error);
      }).finally(() => { refillSyncPending = false; });
      return;
    }
    const minutes = Math.floor(remaining / 60000);
    const seconds = Math.floor((remaining % 60000) / 1000);
    setPlayNotice("次のフリープレイまで " + minutes + ":" + String(seconds).padStart(2,"0"));
  }

  async function syncFreePlayState() {
    const userRef = getUserRef();
    const now = Date.now();
    const result = await window.fs.runTransaction(window.db, async transaction => {
      const snap = await transaction.get(userRef);
      if (!snap.exists()) throw new Error("アカウント情報を取得できません。");
      const data = snap.data();
      let count = Number.isInteger(data.slotFreePlays) ? Math.max(0, Math.min(FREE_PLAY_MAX, data.slotFreePlays)) : FREE_PLAY_MAX;
      let updatedAt = Number.isFinite(Number(data.slotFreePlayUpdatedAt)) ? Number(data.slotFreePlayUpdatedAt) : now;
      if (count < FREE_PLAY_MAX) {
        const elapsed = Math.max(0, now - updatedAt);
        const gained = Math.floor(elapsed / FREE_PLAY_INTERVAL);
        if (gained > 0) {
          count = Math.min(FREE_PLAY_MAX, count + gained);
          updatedAt = count >= FREE_PLAY_MAX ? now : updatedAt + gained * FREE_PLAY_INTERVAL;
        }
      } else {
        updatedAt = now;
      }
      transaction.update(userRef, {slotFreePlays:count, slotFreePlayUpdatedAt:updatedAt});
      return {count, updatedAt};
    });
    freePlayCount = result.count;
    nextFreePlayAt = result.count >= FREE_PLAY_MAX ? 0 : result.updatedAt + FREE_PLAY_INTERVAL;
    renderPlayModes();
    updateFreeCountdown();
  }

  async function consumePlay(mode) {
    const userRef = getUserRef();
    const now = Date.now();
    const result = await window.fs.runTransaction(window.db, async transaction => {
      const snap = await transaction.get(userRef);
      if (!snap.exists()) throw new Error("アカウント情報を取得できません。");
      const data = snap.data();
      const balance = Math.max(0, Math.floor(Number(data.gem) || 0));
      let count = Number.isInteger(data.slotFreePlays) ? Math.max(0, Math.min(FREE_PLAY_MAX, data.slotFreePlays)) : FREE_PLAY_MAX;
      let updatedAt = Number.isFinite(Number(data.slotFreePlayUpdatedAt)) ? Number(data.slotFreePlayUpdatedAt) : now;
      if (count < FREE_PLAY_MAX) {
        const gained = Math.floor(Math.max(0, now - updatedAt) / FREE_PLAY_INTERVAL);
        if (gained > 0) {
          count = Math.min(FREE_PLAY_MAX, count + gained);
          updatedAt = count >= FREE_PLAY_MAX ? now : updatedAt + gained * FREE_PLAY_INTERVAL;
        }
      } else updatedAt = now;

      if (mode === "free") {
        if (count <= 0) {
          transaction.update(userRef, {slotFreePlays:count, slotFreePlayUpdatedAt:updatedAt});
          return {ok:false, reason:"free", count, updatedAt, balance};
        }
        count -= 1;
        transaction.update(userRef, {slotFreePlays:count, slotFreePlayUpdatedAt:updatedAt});
        return {ok:true, count, updatedAt, balance};
      }
      if (balance < GEM_PLAY_COST) {
        transaction.update(userRef, {slotFreePlays:count, slotFreePlayUpdatedAt:updatedAt});
        return {ok:false, reason:"gem", count, updatedAt, balance};
      }
      transaction.update(userRef, {gem:balance-GEM_PLAY_COST, slotFreePlays:count, slotFreePlayUpdatedAt:updatedAt});
      return {ok:true, count, updatedAt, balance:balance-GEM_PLAY_COST};
    });
    freePlayCount = result.count;
    nextFreePlayAt = result.count >= FREE_PLAY_MAX ? 0 : result.updatedAt + FREE_PLAY_INTERVAL;
    if (window.refreshGemBalance && mode === "gem" && result.ok) window.refreshGemBalance();
    renderPlayModes();
    return result;
  }

  async function creditReward(reward) {
    if (!reward) return;
    const userRef = getUserRef();
    await window.fs.runTransaction(window.db, async transaction => {
      const snap = await transaction.get(userRef);
      if (!snap.exists()) throw new Error("アカウント情報を取得できません。");
      const balance = Math.max(0, Math.floor(Number(snap.data().gem) || 0));
      transaction.update(userRef, {gem:balance + reward});
    });
    if (window.refreshGemBalance) await window.refreshGemBalance();
  }

  function choosePlayMode(mode) {
    if (roundStarted || walletBusy) return;
    selectedPlayMode = mode;
    renderPlayModes();
    if (mode === "free") updateFreeCountdown();
    else setPlayNotice("1プレイ " + GEM_PLAY_COST + " Gem");
  }

  if (freeModeButton) freeModeButton.addEventListener("click", () => choosePlayMode("free"));
  if (gemModeButton) gemModeButton.addEventListener("click", () => choosePlayMode("gem"));
  const payouts = {"●":1,"◇":2,"◆":5,"BAR":10,"CHERRY":15,"BELL":20,"7":50};
  let lastFrame = performance.now();

  function makeRound() {
    stopped = 0;
    finished = false;
    roundStarted = false;
    steps.forEach(el => el.classList.remove("done"));
    reels.length = 0;
    const now = performance.now();
    // Random starting phases and slightly different speeds; no target result is selected.
    for (let i=0;i<3;i++) {
      reels.push({
        phase: Math.random()*symbols.length,
        speed: symbols.length / 0.9, // 1周を0.9秒で回転
        running: false,
        stopIndex: null,
        stopFlash: 0,
        startedAt: now
      });
    }
    status.textContent = "";
    rewardResult.textContent = "今回の報酬：— Gem";
    sessionTotal.textContent = "累計獲得：" + earnedGem + " Gem";
    if (hint) hint.textContent = "SPACEでスタート";
    draw();
  }

  function beginRound() {
    if (roundStarted || finished) return;
    roundStarted = true;
    for (const reel of reels) reel.running = true;
    if (hint) hint.textContent = "押して停止";
    draw();
  }

  async function startPaidOrFreeRound() {
    if (roundStarted || finished || walletBusy) return;
    walletBusy = true;
    renderPlayModes();
    setPlayNotice("プレイを準備中...");
    try {
      const result = await consumePlay(selectedPlayMode);
      if (!result.ok) {
        if (result.reason === "free") {
          setPlayNotice("フリープレイがありません。回復を待つかGemプレイを選択してください。", true);
        } else {
          setPlayNotice("Gemが不足しています（25 Gem必要）。", true);
        }
        return;
      }
      currentRoundMode = selectedPlayMode;
      setPlayNotice(currentRoundMode === "free" ? "フリープレイでプレイ中" : "25 Gemでプレイ中");
      beginRound();
    } catch (error) {
      console.error("スロットのプレイ開始に失敗:", error);
      setPlayNotice(error.message || "プレイを開始できませんでした。", true);
    } finally {
      walletBusy = false;
      renderPlayModes();
    }
  }

  function drawSymbol(symbol, centerX, centerY) {
    const color = symbolColors[symbol] || "#ffffff";
    ctx.save();
    ctx.translate(centerX, centerY);

    // 7だけ背景も金色にし、ほかの図柄の配色は維持する。
    ctx.fillStyle = symbol === "7" ? "#ffd84d" : "#d9d2c3";
    ctx.strokeStyle = symbol === "7" ? "#fff2a6" : "#746b59";
    ctx.lineWidth = symbol === "7" ? 3 : 2;
    ctx.beginPath();
    ctx.roundRect(-112, -49, 224, 98, 12);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";

    if (symbol === "●") {
      ctx.fillStyle = "#d94b42";
      ctx.beginPath(); ctx.arc(0, 0, 34, 0, Math.PI*2); ctx.fill();
      ctx.strokeStyle = "#8e2925"; ctx.lineWidth = 3; ctx.stroke();
    } else if (symbol === "◆" || symbol === "◇") {
      ctx.beginPath();
      ctx.moveTo(0,-39); ctx.lineTo(39,0); ctx.lineTo(0,39); ctx.lineTo(-39,0); ctx.closePath();
      ctx.fillStyle = symbol === "◆" ? "#397fb4" : "#f4ecd8";
      ctx.fill();
      ctx.strokeStyle = symbol === "◇" ? "#398052" : "#205477";
      ctx.lineWidth = 6; ctx.stroke();
    } else if (symbol === "BELL") {
      ctx.fillStyle = "#d69a20";
      ctx.beginPath();
      ctx.moveTo(-32,18); ctx.lineTo(-26,-12);
      ctx.quadraticCurveTo(-22,-39,0,-39);
      ctx.quadraticCurveTo(22,-39,26,-12);
      ctx.lineTo(32,18); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.arc(0,22,7,0,Math.PI*2); ctx.fill();
      ctx.fillStyle = "#573b0c"; ctx.font = "900 16px system-ui,sans-serif"; ctx.fillText("BELL",0,-2);
    } else if (symbol === "CHERRY") {
      ctx.strokeStyle = "#397b43"; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(-2,4); ctx.quadraticCurveTo(-4,-39,27,-35); ctx.moveTo(2,4); ctx.quadraticCurveTo(9,-30,-23,-31); ctx.stroke();
      ctx.fillStyle = "#d94343";
      ctx.beginPath(); ctx.arc(-21,15,23,0,Math.PI*2); ctx.arc(22,15,23,0,Math.PI*2); ctx.fill();
      ctx.strokeStyle = "#922d2d"; ctx.lineWidth = 2; ctx.stroke();
    } else if (symbol === "BAR") {
      ctx.fillStyle = "#242424";
      ctx.fillRect(-76,-27,152,54);
      ctx.strokeStyle = "#c69b43"; ctx.lineWidth = 3; ctx.strokeRect(-76,-27,152,54);
      ctx.fillStyle = "#fff4d7"; ctx.font = "900 42px system-ui,sans-serif"; ctx.fillText("BAR",0,1);
    } else {
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = symbol === "7" ? "900 82px system-ui,sans-serif" : "900 42px system-ui,sans-serif";
      ctx.lineWidth = symbol === "7" ? 4 : 2;
      if (symbol === "7") {
        // 静的な淡い金色の光彩。点滅・アニメーションは使わない。
        ctx.shadowColor = "rgba(255, 222, 105, 0.95)";
        ctx.shadowBlur = 18;
        ctx.strokeStyle = "#80500a";
        ctx.strokeText(symbol, 0, 1);
        const gold = ctx.createLinearGradient(0, -42, 0, 42);
        gold.addColorStop(0, "#ffffff");
        gold.addColorStop(0.42, "#fff18a");
        gold.addColorStop(1, "#f2a900");
        ctx.fillStyle = gold;
        ctx.fillText(symbol, 0, 1);
        ctx.shadowBlur = 0;
      } else {
        ctx.strokeStyle = "#423b2c";
        ctx.strokeText(symbol, 0, 1);
        ctx.fillStyle = "#29251d";
        ctx.fillText(symbol, 0, 1);
      }
    }
    ctx.restore();
  }

  function drawReel(reel, centerX, now) {
    const x = centerX - reelWidth/2;
    const y = 16;
    const h = canvas.height - 32;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x,y,reelWidth,h,12);
    ctx.clip();
    const base = Math.floor(reel.phase);
    const fraction = reel.phase - base;

    // 上下に余分な図柄も描画し、画面端で次の図柄が突然現れるのを防ぐ。
    // 明暗をフレームごとに重ねず、全段を一定の明るさで描く。
    for (let row=-2;row<=2;row++) {
      const index = ((base + row) % symbols.length + symbols.length) % symbols.length;
      const symbol = symbols[index];
      const sy = canvas.height/2 + (row - fraction)*symbolHeight;
      drawSymbol(symbol, centerX, sy);
    }
    if (!reel.running) {
      ctx.fillStyle = "#f4d98e";
      ctx.font = "900 16px system-ui,sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("STOP",centerX,canvas.height-25);
    }
    ctx.restore();
    ctx.strokeStyle = reel.running ? "#89764e" : "#c5ad78";
    ctx.lineWidth = reel.running ? 2 : 3;
    ctx.beginPath();
    ctx.roundRect(x,y,reelWidth,h,12);
    ctx.stroke();
  }

  function draw(now=performance.now()) {
    ctx.clearRect(0,0,canvas.width,canvas.height);
    const bg = ctx.createLinearGradient(0,0,0,canvas.height);
    bg.addColorStop(0,"#211a10"); bg.addColorStop(.5,"#100d08"); bg.addColorStop(1,"#211a10");
    ctx.fillStyle=bg;ctx.fillRect(0,0,canvas.width,canvas.height);
    for(let i=0;i<3;i++) drawReel(reels[i],reelCenters[i],now);
  }

  function stopNext() {
    if (finished) {
      makeRound();
      startPaidOrFreeRound();
      return;
    }
    if (!roundStarted) {
      startPaidOrFreeRound();
      return;
    }
    if (stopped >= 3) return;
    const reel = reels[stopped];
    // Freeze the reel at the symbol closest to the center line.
    reel.phase = Math.round(reel.phase);
    reel.running = false;
    reel.stopIndex = ((reel.phase % symbols.length) + symbols.length) % symbols.length;
    reel.stopFlash = performance.now();
    steps[stopped].classList.add("done");
    stopped++;
    draw();
    if (stopped < 3) {
      status.textContent = "";
      if (hint) hint.textContent = "次を停止";
    } else {
      finished = true;
      const landed = reels.map(r => symbols[r.stopIndex]);
      const isTriple = landed.every(s => s === landed[0]);
      const reward = isTriple ? (payouts[landed[0]] || 0) : 0;
      earnedGem += reward;
      status.textContent = isTriple
        ? landed[0] + "揃い！" + reward + " Gemゲット！"
        : "はずれ";
      rewardResult.textContent = "今回の報酬：" + reward + " Gem";
      sessionTotal.textContent = "累計獲得：" + earnedGem + " Gem";
      if (hint) hint.textContent = "SPACEで次のラウンド";
      if (reward > 0) {
        creditReward(reward).then(() => {
          setPlayNotice(reward + " Gemを残高に反映しました。");
        }).catch(error => {
          console.error("報酬Gemの反映に失敗:", error);
          setPlayNotice("報酬の反映に失敗しました。再読み込みせず、管理者に連絡してください。", true);
        });
      }
    }
  }

  function frame(now) {
    const dt = Math.min((now-lastFrame)/1000,0.05);
    lastFrame = now;
    let changed = false;
    for (const reel of reels) {
      if (reel.running) {
        reel.phase = (reel.phase - reel.speed*dt + symbols.length) % symbols.length;
        changed = true;
      }
    }
    if (changed) draw(now);
    requestAnimationFrame(frame);
  }

  window.addEventListener("keydown", event => {
    const mount = document.querySelector("#slotGameMount");
    const gamePage = document.querySelector("#gamePage");
    if (!mount || mount.hidden || !gamePage || gamePage.style.display === "none") return;
    if (event.code !== "Space" || event.repeat || event.target?.matches("input,textarea,button,select")) return;
    event.preventDefault();
    stopNext();
  });
  window.addEventListener("blur", () => { lastFrame = performance.now(); });
  makeRound();
  renderPlayModes();
  syncFreePlayState().catch(error => {
    console.error("フリープレイ残数の取得に失敗:", error);
    setPlayNotice(error.message || "フリープレイ情報を取得できません。", true);
  });
  window.setInterval(updateFreeCountdown, 1000);
  requestAnimationFrame(frame);
})();
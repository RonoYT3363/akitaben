(() => {
  "use strict";
  const canvas = document.querySelector("#reels");
  const ctx = canvas.getContext("2d");
  const status = document.querySelector("#status");
  const hint = document.querySelector("#key-hint-text");
  const rewardResult = document.querySelector("#reward-result");
  const sessionTotal = document.querySelector("#session-total");
  const roundLabel = document.querySelector("#round-label");
  const steps = [1,2,3].map(n => document.querySelector("#step"+n));
  // ●は3連続、◇は2連続で配置。7は各リールに1つだけ配置する。
  const symbols = ["7","BAR","●","●","●","◆","◇","◇","BELL","CHERRY","BAR","◆"];
  const symbolColors = {"7":"#f5d56f","BAR":"#d8d1bf","◆":"#9cc6e8","●":"#ef8d82","BELL":"#f2c45d","◇":"#a9d6a5","CHERRY":"#ed7777"};
  const reels = [];
  const reelCenters = [150,450,750];
  const reelWidth = 258;
  const symbolHeight = 112;
  let stopped = 0;
  let round = 1;
  let finished = false;
  let earnedGem = 0;
  const payouts = {"●":1,"◇":2,"◆":5,"BAR":10,"CHERRY":15,"BELL":20,"7":50};
  let lastFrame = performance.now();

  function makeRound() {
    stopped = 0;
    finished = false;
    roundLabel.textContent = "ROUND " + round;
    steps.forEach(el => el.classList.remove("done"));
    reels.length = 0;
    const now = performance.now();
    // Random starting phases and slightly different speeds; no target result is selected.
    for (let i=0;i<3;i++) {
      reels.push({
        phase: Math.random()*symbols.length,
        speed: symbols.length / 0.9, // 1周を0.9秒で回転
        running: true,
        stopIndex: null,
        stopFlash: 0,
        startedAt: now
      });
    }
    status.textContent = "";
    rewardResult.textContent = "今回の報酬：— Gem";
    sessionTotal.textContent = "テスト累計：" + earnedGem + " Gem";
    if (hint) hint.textContent = "押して停止";
    draw();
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
      round++;
      makeRound();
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
      const sevens = landed.filter(s => s === "7").length;
      const isTriple = landed.every(s => s === landed[0]);
      const reward = isTriple ? (payouts[landed[0]] || 0) : 0;
      earnedGem += reward;
      if (isTriple) {
        status.textContent = landed[0] === "7" ? "大成功！ 777 が揃った！" : "おめでとう！ " + landed.join("・") + " が揃った！";
      } else if (sevens === 2) status.textContent = "惜しい！ 7が2つ揃った！";
      else if (sevens === 1) status.textContent = "7を1つ捕まえた！ もう一度挑戦！";
      else status.textContent = "今回は3連ならず。もう一度挑戦！";
      rewardResult.textContent = "今回の報酬：" + reward + " Gem";
      sessionTotal.textContent = "テスト累計：" + earnedGem + " Gem";
      if (hint) hint.textContent = "SPACEで次のラウンド";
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
  requestAnimationFrame(frame);
})();
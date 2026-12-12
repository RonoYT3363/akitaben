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
  const symbolHeight = 104;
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
    status.textContent = "スペースキーで左のリールを止めよう！";
    rewardResult.textContent = "今回の報酬：— Gem";
    sessionTotal.textContent = "テスト累計：" + earnedGem + " Gem";
    hint.textContent = "押して停止";
    draw();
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
    for (let row=-2;row<=2;row++) {
      const index = ((base + row) % symbols.length + symbols.length) % symbols.length;
      const symbol = symbols[index];
      const sy = canvas.height/2 + (row - fraction)*symbolHeight;
      const isSeven = symbol === "7";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = isSeven ? "900 76px system-ui,sans-serif" : "800 42px system-ui,sans-serif";
      ctx.fillStyle = symbolColors[symbol] || "#eee";
      ctx.shadowColor = isSeven ? "#ffdc72" : "transparent";
      ctx.shadowBlur = isSeven ? 13 : 0;
      ctx.fillText(symbol,centerX,sy);
      ctx.shadowBlur = 0;
      if (row !== 0) {
        ctx.fillStyle = "#090806";
        ctx.globalAlpha = .55;
        ctx.fillRect(x,sy-symbolHeight/2,reelWidth,symbolHeight);
        ctx.globalAlpha = 1;
      }
    }
    if (!reel.running) {
      ctx.fillStyle = "#f4d98e";
      ctx.font = "700 14px system-ui,sans-serif";
      ctx.fillText("STOP",centerX,canvas.height-29);
    }
    ctx.restore();
    ctx.strokeStyle = reel.running ? "#9c7a3b" : "#f4d98e";
    ctx.lineWidth = reel.running ? 3 : 5;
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
      status.textContent = ["左","中央","右"][stopped] + "のリールを止めよう！";
      hint.textContent = "次を停止";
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
      hint.textContent = "SPACEで次のラウンド";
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
    if (event.code !== "Space" || event.repeat || event.target?.matches("input,textarea,button,select")) return;
    event.preventDefault();
    stopNext();
  });
  window.addEventListener("blur", () => { lastFrame = performance.now(); });
  makeRound();
  requestAnimationFrame(frame);
})();
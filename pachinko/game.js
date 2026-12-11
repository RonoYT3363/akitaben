const canvas = document.querySelector("#bowl");
const ctx = canvas.getContext("2d");
const launchButton = document.querySelector("#launch-button");
const message = document.querySelector("#machine-message");
const prizes = ["景品 A", "景品 B", "景品 C", "景品 D", "景品 E", "景品 F", "景品 G", "景品 H", "景品 I", "景品 J"];

let busy = false;
let plays = 0;
let prizeHits = 0;
let currentStage = 0;
let history = [];
let activeBall = null;
let highlightedHole = -1;

const CENTER = { x: 360, y: 232 };
const HOLE_RADIUS = 29;
const WALL_RADIUS = 0.91;
const HOLE_ANGLE_WIDTH = 0.105;

function holeAngle(index) {
  return -Math.PI / 2 + index * Math.PI * 2 / 10;
}

function holePosition(index) {
  const angle = holeAngle(index);
  return { x: CENTER.x + Math.cos(angle) * 238, y: CENTER.y + Math.sin(angle) * 155 };
}

function toCanvas(x, y) {
  return { x: CENTER.x + x * 238, y: CENTER.y + y * 155 };
}

function angleDifference(a, b) {
  return Math.atan2(Math.sin(a - b), Math.cos(a - b));
}

function drawBowl() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const gradient = ctx.createRadialGradient(360,205,30,360,230,300);
  gradient.addColorStop(0,"#4c3b1d");
  gradient.addColorStop(.72,"#251d10");
  gradient.addColorStop(1,"#100d08");
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.ellipse(360,232,300,190,0,0,Math.PI*2);
  ctx.fill();
  ctx.strokeStyle="#d2ad5c"; ctx.lineWidth=8; ctx.stroke();
  ctx.strokeStyle="#8c7138"; ctx.lineWidth=2;
  ctx.beginPath(); ctx.ellipse(360,232,278,171,0,0,Math.PI*2); ctx.stroke();

  // Bowl surface rings make the overhead depth readable without 3D rendering.
  ctx.strokeStyle = "#6f572c";
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.ellipse(360,232,190,124,0,0,Math.PI*2); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(360,232,105,69,0,0,Math.PI*2); ctx.stroke();

  for(let i=0;i<10;i++){
    const p=holePosition(i);
    ctx.beginPath(); ctx.arc(p.x,p.y,HOLE_RADIUS,0,Math.PI*2);
    ctx.fillStyle = i===highlightedHole ? "#f5d982" : "#090806";
    ctx.fill();
    ctx.strokeStyle = i===highlightedHole ? "#fff0b5" : "#a88a4b";
    ctx.lineWidth=3; ctx.stroke();
    ctx.fillStyle = i===highlightedHole ? "#261b07" : "#e8d6a8";
    ctx.font="bold 16px sans-serif"; ctx.textAlign="center"; ctx.textBaseline="middle";
    const label = currentStage < 2 ? (i===0 ? "NEXT" : "OUT") : String.fromCharCode(65+i);
    ctx.fillText(label,p.x,p.y);
  }

  ctx.fillStyle="#f0d38a"; ctx.font="bold 18px sans-serif"; ctx.textAlign="center";
  ctx.fillText(currentStage===2 ? "PRIZE DRAW" : "NEXT CHALLENGE",360,232);

  if(activeBall){
    const points = activeBall.trail;
    if(points.length > 1){
      ctx.beginPath();
      points.forEach((point,index)=>{
        const p=toCanvas(point.x,point.y);
        if(index===0) ctx.moveTo(p.x,p.y); else ctx.lineTo(p.x,p.y);
      });
      ctx.strokeStyle="#f4d98e88"; ctx.lineWidth=3; ctx.lineCap="round"; ctx.stroke();
    }
    const p=toCanvas(activeBall.x,activeBall.y);
    ctx.beginPath(); ctx.arc(p.x,p.y,13,0,Math.PI*2);
    ctx.fillStyle="#fff3c4"; ctx.shadowColor="#ffe39a"; ctx.shadowBlur=18; ctx.fill(); ctx.shadowBlur=0;
    ctx.strokeStyle="#b88b37"; ctx.lineWidth=2; ctx.stroke();
  }
}

function updateTrack(stage, done=false){
  for(let i=1;i<=3;i++){
    const el=document.querySelector("#track-"+i);
    el.classList.toggle("is-current",i-1===stage && !done);
    el.classList.toggle("is-done",i-1<stage || done && i-1===stage);
  }
  document.querySelector("#stage-kicker").textContent = "STAGE "+(stage+1)+" / 3";
  document.querySelector("#stage-title").textContent = ["第1クルーン","第2クルーン","景品抽選"][stage];
  document.querySelector("#stage-probability").textContent = stage<2 ? "物理抽選" : "10種類の景品";
}

function simulatePhysicalDrop() {
  return new Promise(resolve => {
    // 結果の穴番号は事前に抽選しない。初速と微小な回転力から軌道を計算する。
    const direction = Math.random() * Math.PI * 2;
    const speed = 0.34 + Math.random() * 0.18;
    const spin = (Math.random() - 0.5) * 0.24;
    const ball = {
      x: (Math.random() - 0.5) * 0.025,
      y: (Math.random() - 0.5) * 0.025,
      vx: Math.cos(direction) * speed,
      vy: Math.sin(direction) * speed,
      spin,
      trail: []
    };
    activeBall = ball;
    highlightedHole = -1;
    let lastTime = performance.now();
    let elapsed = 0;

    function frame(now) {
      const dt = Math.min((now - lastTime) / 1000, 0.032);
      lastTime = now;
      elapsed += dt;

      // Small fixed substeps keep wall collisions stable at varying frame rates.
      const steps = 2;
      const step = dt / steps;
      for(let s=0;s<steps;s++){
        const radius = Math.hypot(ball.x,ball.y) || 0.0001;
        const nx = ball.x / radius;
        const ny = ball.y / radius;

        // The sloped bowl pulls the ball outward; spin adds a gentle sideways drift.
        ball.vx += (nx * 0.58 - ny * ball.spin) * step;
        ball.vy += (ny * 0.58 + nx * ball.spin) * step;
        const damping = Math.exp(-0.30 * step);
        ball.vx *= damping;
        ball.vy *= damping;
        ball.x += ball.vx * step;
        ball.y += ball.vy * step;

        const r = Math.hypot(ball.x,ball.y);
        if(r >= WALL_RADIUS){
          const angle = Math.atan2(ball.y,ball.x);
          let nearest = -1;
          let nearestDiff = Infinity;
          for(let i=0;i<10;i++){
            const diff = Math.abs(angleDifference(angle,holeAngle(i)));
            if(diff < nearestDiff){ nearestDiff = diff; nearest = i; }
          }

          // A hole catches the ball only when its simulated path physically reaches the opening.
          if(nearestDiff < HOLE_ANGLE_WIDTH){
            activeBall = null;
            highlightedHole = nearest;
            drawBowl();
            setTimeout(()=>{
              highlightedHole = -1;
              drawBowl();
              resolve(nearest);
            },520);
            return;
          }

          // Otherwise the rim redirects the ball with a little energy loss.
          const nxWall = ball.x / r;
          const nyWall = ball.y / r;
          const outwardSpeed = ball.vx * nxWall + ball.vy * nyWall;
          if(outwardSpeed > 0){
            ball.vx -= 1.62 * outwardSpeed * nxWall;
            ball.vy -= 1.62 * outwardSpeed * nyWall;
          }
          ball.x = nxWall * (WALL_RADIUS - 0.002);
          ball.y = nyWall * (WALL_RADIUS - 0.002);
        }
      }

      ball.trail.push({x:ball.x,y:ball.y});
      if(ball.trail.length > 34) ball.trail.shift();
      drawBowl();

      // A stalled run is reported as a jam, never converted into a fabricated winning hole.
      if(elapsed >= 14){
        activeBall = null;
        drawBowl();
        message.textContent = "玉が穴に入らず停止しました。もう一度試してね。";
        resolve(null);
        return;
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  });
}

function addHistory(text){
  const now=new Date();
  history.unshift({text,time:now.toLocaleTimeString("ja-JP",{hour:"2-digit",minute:"2-digit",second:"2-digit"})});
  history=history.slice(0,10);
  const list=document.querySelector("#history");
  list.replaceChildren();
  history.forEach(item=>{
    const li=document.createElement("li");
    const span=document.createElement("span"); span.textContent=item.text;
    const time=document.createElement("time"); time.textContent=item.time;
    li.append(span,time); list.append(li);
  });
}

async function play(){
  if(busy) return;
  busy=true; launchButton.disabled=true;
  plays++; document.querySelector("#play-count").textContent=plays+"回";
  try{
    for(let stage=0;stage<3;stage++){
      currentStage=stage; updateTrack(stage);
      message.textContent=stage===0 ? "第1クルーン、玉が転がっています…" : stage===1 ? "NEXT突破！第2クルーンへ…" : "最終段階！景品抽選中…";
      const result=await simulatePhysicalDrop();
      if(result===null){
        addHistory("第"+(stage+1)+"クルーン：停止（再試行）");
        updateTrack(stage,true);
        return;
      }
      if(stage<2){
        if(result!==0){
          message.textContent="OUT… また挑戦してね。";
          addHistory("第"+(stage+1)+"クルーン："+(result+1)+"番穴（OUT）");
          updateTrack(stage,true);
          return;
        }
        message.textContent="NEXT！ 次のクルーンへ！";
        addHistory("第"+(stage+1)+"クルーン：NEXT");
        await new Promise(resolve=>setTimeout(resolve,650));
      }else{
        const prize=prizes[result];
        prizeHits++; document.querySelector("#prize-count").textContent=prizeHits+"回";
        message.textContent="景品獲得！ "+prize+"！";
        addHistory("景品抽選："+prize+"（"+(result+1)+"番穴）");
        updateTrack(2,true);
      }
    }
  }finally{
    activeBall=null;
    busy=false; launchButton.disabled=false;
    drawBowl();
  }
}

launchButton.addEventListener("click",play);
updateTrack(0);
drawBowl();

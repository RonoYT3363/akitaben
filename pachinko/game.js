const canvas = document.querySelector("#bowl");
const ctx = canvas.getContext("2d");
const launchButton = document.querySelector("#launch-button");
const testStageSelect = document.querySelector("#test-stage");
const message = document.querySelector("#machine-message");
const prizes = ["景品 A", "景品 B", "景品 C", "景品 D", "景品 E", "景品 F", "景品 G", "景品 H", "景品 I", "景品 J"];

let busy = false;
let plays = 0;
let prizeHits = 0;
let earnedGem = 0;
let currentStage = 0;
const stage2Rewards = [null, 1, 1, 1, 1, 50, 1, 1, 1, 1]; // Remove 5/20 Gem pockets; keep 50 opposite NEXT
let history = [];
let activeBall = null;
let highlightedHole = -1;
let lastCarouselAngle = 0;

const CENTER = { x: 360, y: 232 };
const INNER_PARTITION_RADIUS = 0.70;
const INNER_GATE_WIDTH = 0.155; // visible opening wide enough for the ball
const BASE_POCKET_COUNT = 10;
const JPC_POCKET_COUNT = 6;
const jpcRewards = ["JP", 100, 200, 500, 200, 100];
const GATE_ANGLE = Math.PI / 2; // fixed exit at the bottom, in the gravity direction
const GATE_WIDTH = 0.115; // visible outer opening sized for the ball
const ROTATION_SPEED = 3.00; // Half the previous continuous carousel speed // Slower continuous carousel; not reset per play
const SIM_SPEED = 1.0;

function normAngle(a) {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

// Gate-angle conversion is shared by the inner and outer walls.
// The canvas draws openings using an ellipse's parametric angle, while
// collision angles come from atan2(y, x). Convert the visible gate edges
// into the same polar-angle space used by the physics.
function ellipseGateHalfAngle(a, b, halfWidth) {
  const toPolar = (t) => Math.atan2(b * Math.sin(t), a * Math.cos(t));
  const upper = Math.abs(normAngle(toPolar(GATE_ANGLE + halfWidth) - GATE_ANGLE));
  const lower = Math.abs(normAngle(toPolar(GATE_ANGLE - halfWidth) - GATE_ANGLE));
  return Math.max(upper, lower);
}

function carouselAngle(now) {
  return (now / 1000) * ROTATION_SPEED;
}

function pocketCount() { return currentStage === 3 ? JPC_POCKET_COUNT : BASE_POCKET_COUNT; }

function pocketAngle(index, rotation) {
  return GATE_ANGLE + rotation + index * Math.PI * 2 / pocketCount();
}

function pocketPosition(index, rotation) {
  const a = pocketAngle(index, rotation);
  return { x: CENTER.x + Math.cos(a) * 238, y: CENTER.y + Math.sin(a) * 155 };
}

function toCanvas(x, y) {
  return { x: CENTER.x + x * 238, y: CENTER.y + y * 155 };
}

function getPocketAtGate(rotation) {
  // The fixed exit sits at GATE_ANGLE. Whichever rotating pocket is aligned
  // with it at the instant of arrival receives the ball.
  const relative = normAngle(GATE_ANGLE - (GATE_ANGLE + rotation));
  const count = pocketCount();
  const slot = Math.round(relative / (Math.PI * 2 / count));
  return ((slot % count) + count) % count;
}

function drawBowl(now = performance.now()) {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const rotation = carouselAngle(now);
  const gradient = ctx.createRadialGradient(360,205,30,360,230,300);
  gradient.addColorStop(0,"#4c3b1d");
  gradient.addColorStop(.72,"#251d10");
  gradient.addColorStop(1,"#100d08");
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.ellipse(360,232,300,190,0,0,Math.PI*2);
  ctx.fill();
  // Raised retaining wall around the bowl, with one opening at the bottom.
  ctx.strokeStyle="#d2ad5c"; ctx.lineWidth=9; ctx.lineCap="round";
  ctx.beginPath();
  ctx.ellipse(360,232,300,190,0,GATE_ANGLE+GATE_WIDTH,GATE_ANGLE+Math.PI*2-GATE_WIDTH);
  ctx.stroke();
  // Small gold lips make the single opening visible.
  for (const side of [-1,1]) {
    const a = GATE_ANGLE + side * GATE_WIDTH;
    ctx.beginPath();
    ctx.moveTo(360 + Math.cos(a)*288, 232 + Math.sin(a)*181);
    ctx.lineTo(360 + Math.cos(a)*307, 232 + Math.sin(a)*196);
    ctx.stroke();
  }
  ctx.strokeStyle="#8c7138"; ctx.lineWidth=2;
  ctx.beginPath(); ctx.ellipse(360,232,278,171,0,0,Math.PI*2); ctx.stroke();

  // Inner retaining partition: a raised circular wall with one passage aligned
  // to the fixed exit. The ball must physically pass this boundary to reach
  // the rotating pocket lane.
  ctx.strokeStyle = "#e0bd70";
  ctx.lineWidth = 8;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.ellipse(
    CENTER.x, CENTER.y,
    238 * INNER_PARTITION_RADIUS,
    155 * INNER_PARTITION_RADIUS,
    0,
    GATE_ANGLE + INNER_GATE_WIDTH,
    GATE_ANGLE + Math.PI * 2 - INNER_GATE_WIDTH
  );
  ctx.stroke();
  // Bowl surface rings.
  ctx.strokeStyle = "#6f572c";
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.ellipse(360,232,190,124,0,0,Math.PI*2); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(360,232,105,69,0,0,Math.PI*2); ctx.stroke();

  // Rotating central cross (visual-only prototype; no ball collision yet).

  // Ten pockets in the three main stages; six pockets in the JPC stage.
  const count = pocketCount();
  for(let i=0;i<count;i++){
    const p=pocketPosition(i,rotation);
    const isNext = (currentStage === 0 || currentStage === 1) && i === 0;
    const isJpc = currentStage === 2 && (i === 0 || i === 5);
    const isJp = currentStage === 3 && jpcRewards[i] === "JP";
    const gemReward = currentStage === 1 ? stage2Rewards[i] :
      currentStage === 2 && !isJpc ? 20 :
      currentStage === 3 && !isJp ? jpcRewards[i] : null;
    const isJackpot = currentStage === 1 && gemReward === 50;

    ctx.beginPath(); ctx.arc(p.x,p.y,27,0,Math.PI*2);
    if (isJackpot || isJp) {
      ctx.save();
      ctx.shadowColor = isJp ? "#ff55df" : "#ffd84d";
      ctx.shadowBlur = isJp ? 30 : 26;
    }
    if (isJp) {
      const rainbow = ctx.createLinearGradient(p.x-25,p.y-25,p.x+25,p.y+25);
      rainbow.addColorStop(0,"#ff4b4b");
      rainbow.addColorStop(.2,"#ffb84b");
      rainbow.addColorStop(.4,"#fff45b");
      rainbow.addColorStop(.6,"#55e879");
      rainbow.addColorStop(.8,"#4bbcff");
      rainbow.addColorStop(1,"#c45bff");
      ctx.fillStyle = rainbow;
    } else {
      const jpcGemColor = gemReward === 100 ? "#1976d2" :
        gemReward === 200 ? "#239b56" :
        gemReward === 500 ? "#e53935" : "#090806";
      ctx.fillStyle = i===highlightedHole ? "#f5d982" : isJpc ? "#e53935" :
        isNext ? "#e53935" : isJackpot ? "#d99b16" :
        currentStage === 1 && gemReward === 1 ? "#111111" :
        currentStage === 3 && gemReward !== null ? jpcGemColor :
        currentStage === 2 && gemReward !== null ? "#239b56" : "#090806";
    }
    ctx.fill();
    const jpcGemBorder = gemReward === 100 ? "#90caf9" :
      gemReward === 200 ? "#9ce8b8" :
      gemReward === 500 ? "#ffb0ae" : "#a88a4b";
    ctx.strokeStyle = isJp ? "#ffffff" : i===highlightedHole ? "#fff0b5" :
      isJpc || isNext ? "#ffb0ae" : isJackpot ? "#fff0a6" :
      currentStage === 1 && gemReward === 1 ? "#777777" :
      currentStage === 3 && gemReward !== null ? jpcGemBorder :
      currentStage === 2 && gemReward !== null ? "#9ce8b8" : "#a88a4b";
    ctx.lineWidth = isJackpot || isJp ? 4 : 3;
    ctx.stroke();
    if (isJackpot || isJp) ctx.restore();

    ctx.fillStyle = isJp ? "#fffbe8" : i===highlightedHole ? "#261b07" : isNext || isJpc || gemReward !== null ? "#fff4d3" : "#e8d6a8";
    ctx.font = isJp ? "900 21px sans-serif" : "bold " + ((currentStage === 1 && gemReward >= 20) || currentStage === 3 ? "12px" : "15px") + " sans-serif";
    ctx.textAlign="center"; ctx.textBaseline="middle";
    const label = currentStage === 0 ? (isNext ? "NEXT" : "OUT") :
      currentStage === 1 ? (isNext ? "NEXT" : gemReward + "G") :
      currentStage === 2 ? (isJpc ? "JPC" : "20G") :
      (isJp ? "JP" : gemReward + "G");
    if(isJp){
      ctx.save();
      ctx.lineJoin="round";
      ctx.lineWidth=4;
      ctx.strokeStyle="#42105f";
      ctx.shadowColor="#ffe66d";
      ctx.shadowBlur=12;
      ctx.strokeText(label,p.x,p.y);
      ctx.fillText(label,p.x,p.y);
      ctx.restore();
    }else{
      ctx.fillText(label,p.x,p.y);
    }
  }

  // The exit itself never rotates.
  ctx.save();
  ctx.translate(CENTER.x,CENTER.y);
  ctx.rotate(GATE_ANGLE);
  ctx.strokeStyle="#fff0b5";
  ctx.lineWidth=3;
  ctx.beginPath(); ctx.moveTo(222,-17); ctx.lineTo(254,-17); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(222,17); ctx.lineTo(254,17); ctx.stroke();
  ctx.fillStyle="#f5d982";
  ctx.font="bold 12px sans-serif";
  ctx.textAlign="center";
  ctx.fillText("固定出口",238,0);
  ctx.restore();

  ctx.fillStyle="#f0d38a"; ctx.font="bold 18px sans-serif"; ctx.textAlign="center";
  ctx.fillText(currentStage===2 ? "PRIZE DRAW" : "NEXT CHALLENGE",360,232);
  ctx.fillStyle="#d8bd7c"; ctx.font="12px sans-serif";
  ctx.fillText("重力 ↓",360,266);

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
  for(let i=1;i<=4;i++){
    const el=document.querySelector("#track-"+i);
    el.classList.toggle("is-current",i-1===stage && !done);
    el.classList.toggle("is-done",i-1<stage || done && i-1===stage);
  }
  document.querySelector("#stage-kicker").textContent = "STAGE "+(stage+1)+" / 4";
  document.querySelector("#stage-title").textContent = ["第1クルーン","第2クルーン","第3クルーン","JPC"][stage];
  document.querySelector("#stage-probability").textContent =
    stage === 0 ? "NEXT 1・OUT 9 / 10" : stage === 1 ? "NEXT 1・Gem 9 / 10" : stage === 2 ? "JPC 2・20 Gem 8 / 10" : "JP 1・100/200/500 Gem";
}

function simulatePhysicalDrop() {
  return new Promise(resolve => {
    // No pocket is selected in advance. The ball's arrival time at the
    // stationary exit determines which rotating pocket is aligned there.
    // Vary the launch impulse and spin on every attempt. Vertical drops remain
    // possible, but are no longer the dominant outcome of a downward gravity field.
    const direction = Math.random() * Math.PI * 2;
    const speed = 0.38 + Math.random() * 0.30;
    const spin = (Math.random() < 0.5 ? -1 : 1) * (0.55 + Math.random() * 0.95);
    const ball = {
      x: (Math.random() - 0.5) * 0.045,
      y: (Math.random() - 0.5) * 0.045,
      vx: Math.cos(direction) * speed + (Math.random() - 0.5) * 0.24,
      vy: Math.sin(direction) * speed + (Math.random() - 0.5) * 0.12,
      spin,
      trail: []
    };
    activeBall = ball;
    highlightedHole = -1;
    let lastTime = performance.now();
    let elapsed = 0;

    function frame(now) {
      const dt = Math.min((now - lastTime) / 1000, 0.032) * SIM_SPEED;
      lastTime = now;
      elapsed += dt;

      const steps = 3;
      const step = dt / steps;
      for(let s=0;s<steps;s++){
        const radius = Math.hypot(ball.x,ball.y) || 0.0001;
        const nx = ball.x / radius;
        const ny = ball.y / radius;

        // Downward gravity is deliberately moderate. A Magnus-like sideways
        // force from spin curves the trajectory; its direction depends on the
        // ball's current velocity, so the path changes naturally after rebounds.
        const magnus = 0.48 * ball.spin;
        ball.vx += (-ball.vy * magnus) * step;
        ball.vy += (2.20 + ball.vx * magnus * 0.12) * step;
        const damping = Math.exp(-0.045 * step);
        ball.vx *= damping;
        ball.vy *= damping;
        ball.spin *= Math.exp(-0.025 * step);
        const oldRadius = Math.hypot(ball.x, ball.y);
        ball.x += ball.vx * step;
        ball.y += ball.vy * step;

        const r = Math.hypot(ball.x,ball.y);
        const angle = Math.atan2(ball.y, ball.x);
        const nxWall = ball.x / (r || 0.0001);
        const nyWall = ball.y / (r || 0.0001);
        const radialPixels = Math.hypot(nxWall * 238, nyWall * 155);
        const wallContact = (a, b) => {
          // Exact ellipse dimensions from the drawing, converted to the
          // normalized physics coordinates used by the ball.
          const ellipseRadius = 1 / Math.sqrt(
            Math.pow(Math.cos(angle) * 238 / a, 2) +
            Math.pow(Math.sin(angle) * 155 / b, 2)
          );
          return ellipseRadius - 17 / radialPixels;
        };
        const innerContactRadius = wallContact(
          238 * INNER_PARTITION_RADIUS, 155 * INNER_PARTITION_RADIUS
        );
        const outerContactRadius = wallContact(300, 190);

        // Inner wall collision follows the actual drawn ellipse, including
        // the ball radius and half of the wall stroke.
        const crossedInnerWall =
          (oldRadius < innerContactRadius && r >= innerContactRadius) ||
          (oldRadius > innerContactRadius && r <= innerContactRadius);
        if (crossedInnerWall) {
          const innerGateDiff = Math.abs(normAngle(angle - GATE_ANGLE));
          const innerGateHalfAngle = ellipseGateHalfAngle(
            238 * INNER_PARTITION_RADIUS, 155 * INNER_PARTITION_RADIUS, INNER_GATE_WIDTH
          );
          const innerClearance = Math.asin(Math.min(0.99, 17 / radialPixels));
          const canPassInnerGate = innerGateDiff < innerGateHalfAngle - innerClearance;
          if (!canPassInnerGate) {
            const radialSpeed = ball.vx * nxWall + ball.vy * nyWall;
            if ((oldRadius < innerContactRadius && radialSpeed > 0) ||
                (oldRadius > innerContactRadius && radialSpeed < 0)) {
              const restitution = 0.78;
              ball.vx -= (1 + restitution) * radialSpeed * nxWall;
              ball.vy -= (1 + restitution) * radialSpeed * nyWall;
            }
            const correctedRadius = oldRadius < innerContactRadius
              ? innerContactRadius - 0.001
              : innerContactRadius + 0.001;
            ball.x = nxWall * correctedRadius;
            ball.y = nyWall * correctedRadius;
          }
        }

        // Recalculate after any inner-wall correction so the outer-wall
        // decision never uses stale coordinates from before the collision.
        const currentRadius = Math.hypot(ball.x, ball.y);
        const outerAngle = Math.atan2(ball.y, ball.x);
        const outerNx = ball.x / (currentRadius || 0.0001);
        const outerNy = ball.y / (currentRadius || 0.0001);
        const outerRadialPixels = Math.hypot(outerNx * 238, outerNy * 155);
        const outerEllipseRadius = 1 / Math.sqrt(
          Math.pow(Math.cos(outerAngle) * 238 / 300, 2) +
          Math.pow(Math.sin(outerAngle) * 155 / 190, 2)
        );
        const actualOuterContactRadius = outerEllipseRadius - 17 / outerRadialPixels;
        if (currentRadius >= actualOuterContactRadius) {
          const outerGateDiff = Math.abs(normAngle(outerAngle - GATE_ANGLE));
          const outerGateHalfAngle = ellipseGateHalfAngle(300, 190, GATE_WIDTH);
          const outerClearance = Math.asin(Math.min(0.99, 17 / outerRadialPixels));
          const outwardSpeed = ball.vx * outerNx + ball.vy * outerNy;
          const canPassOuterGate = outerGateDiff < outerGateHalfAngle - outerClearance;

          if (canPassOuterGate && outwardSpeed > 0) {
            if (outwardSpeed <= 1.65) {
              const rotation = carouselAngle(now);
              const pocket = getPocketAtGate(rotation);
              activeBall = null;
              highlightedHole = pocket;
              drawBowl(now);
              setTimeout(() => {
                highlightedHole = -1;
                drawBowl();
                resolve(pocket);
              }, 520);
              return;
            }
            const tangentX = -outerNy;
            const tangentY = outerNx;
            const tangentSpeed = ball.vx * tangentX + ball.vy * tangentY;
            const softenedOutward = -outwardSpeed * 0.20;
            const softenedTangent = tangentSpeed * 0.78;
            ball.vx = softenedOutward * outerNx + softenedTangent * tangentX;
            ball.vy = softenedOutward * outerNy + softenedTangent * tangentY;
            ball.x = outerNx * (actualOuterContactRadius - 0.001);
            ball.y = outerNy * (actualOuterContactRadius - 0.001);
            continue;
          }

          if (outwardSpeed > 0) {
            const restitution = 0.82;
            ball.vx -= (1 + restitution) * outwardSpeed * outerNx;
            ball.vy -= (1 + restitution) * outwardSpeed * outerNy;
            const tangentSpeed = ball.vx * -outerNy + ball.vy * outerNx;
            ball.vx += (-outerNy * tangentSpeed) * 0.012;
            ball.vy += ( outerNx * tangentSpeed) * 0.012;
            const spinImpulse = Math.max(-0.045, Math.min(0.045, ball.spin * 0.018));
            ball.vx += -outerNy * spinImpulse;
            ball.vy +=  outerNx * spinImpulse;
          }
          ball.x = outerNx * (actualOuterContactRadius - 0.001);
          ball.y = outerNy * (actualOuterContactRadius - 0.001);
        }
      }

      ball.trail.push({x:ball.x,y:ball.y});
      if(ball.trail.length > 34) ball.trail.shift();
      drawBowl(now);

      // A jam is shown honestly; it is never assigned a made-up result.
      if(elapsed >= 45){
        activeBall = null;
        drawBowl(now);
        message.textContent = "玉が出口に到達しませんでした。もう一度試してね。";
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
  busy=true; launchButton.disabled=true; testStageSelect.disabled=true;
  plays++; document.querySelector("#play-count").textContent=plays+"回";
  const stage = Number(testStageSelect.value);
  currentStage = stage;
  updateTrack(stage);
  try{
    message.textContent = ["第1クルーンをテスト中…","第2クルーンをテスト中…","第3クルーンをテスト中…","JPCクルーンをテスト中…"][stage];
    const result = await simulatePhysicalDrop();
    if(result === null){
      addHistory("第"+(stage+1)+"クルーン：停止（再試行）");
      message.textContent = "玉が出口に届かなかったよ。もう一度試してね。";
      return;
    }
    if(stage === 0){
      const outcome = result === 0 ? "NEXT" : "OUT";
      message.textContent = "第1クルーン："+outcome;
      addHistory("第1クルーン："+outcome+"（"+(result+1)+"番穴）");
    }else if(stage === 1){
      if(result === 0){
        message.textContent = "第2クルーン：NEXT！";
        addHistory("第2クルーン：NEXT");
      }else{
        const reward = stage2Rewards[result];
        earnedGem += reward;
        document.querySelector("#gem-count").textContent = earnedGem+" Gem";
        message.textContent = reward+" Gem獲得！";
        addHistory("第2クルーン："+reward+" Gem（"+(result+1)+"番穴）");
      }
    }else if(stage === 2){
      if(result === 0 || result === 5){
        message.textContent = "JPC突入！";
        addHistory("第3クルーン：JPC（"+(result+1)+"番穴）");
        await new Promise(resolve=>setTimeout(resolve,700));
        currentStage = 3;
        updateTrack(3);
        message.textContent = "JPCクルーン抽選中…";
        const jpcResult = await simulatePhysicalDrop();
        if(jpcResult === null){
          message.textContent = "JPCで玉が出口に届きませんでした。JPCを再テストしてね。";
          addHistory("JPC：停止（再試行）");
          return;
        }
        const jpcReward = jpcRewards[jpcResult];
        if(jpcReward === "JP"){
          message.textContent = "JP獲得！";
          addHistory("JPC：JP獲得！");
        }else{
          earnedGem += jpcReward;
          document.querySelector("#gem-count").textContent = earnedGem+" Gem";
          message.textContent = jpcReward+" Gem獲得！";
          addHistory("JPC："+jpcReward+" Gem（"+(jpcResult+1)+"番穴）");
        }
        updateTrack(3,true);
      }else{
        earnedGem += 20;
        document.querySelector("#gem-count").textContent = earnedGem+" Gem";
        message.textContent = "20 Gem獲得！";
        addHistory("第3クルーン：20 Gem（"+(result+1)+"番穴）");
        updateTrack(stage,true);
      }
      return;
    }else{
      const reward = jpcRewards[result];
      if(reward === "JP"){
        message.textContent = "JP獲得！";
        addHistory("JPC：JP獲得！");
      }else{
        earnedGem += reward;
        document.querySelector("#gem-count").textContent = earnedGem+" Gem";
        message.textContent = reward+" Gem獲得！";
        addHistory("JPC："+reward+" Gem（"+(result+1)+"番穴）");
      }
    }
    updateTrack(stage,true);
  }finally{
    activeBall=null;
    busy=false; launchButton.disabled=false; testStageSelect.disabled=false;
    drawBowl();
  }
}

launchButton.addEventListener("click",play);
testStageSelect.addEventListener("change",()=>{ if(!busy){ currentStage=Number(testStageSelect.value); updateTrack(currentStage); drawBowl(); message.textContent=(currentStage===3?"JPCクルーン": "第"+(currentStage+1)+"クルーン")+"をテストできます。"; }});
updateTrack(0);
drawBowl();

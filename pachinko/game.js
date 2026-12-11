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

function uniformIndex(count) {
  // 32bit乱数の余りによる偏りを避ける棄却サンプリング。
  const range = 0x100000000;
  const limit = Math.floor(range / count) * count;
  const values = new Uint32Array(1);
  let value;
  do {
    crypto.getRandomValues(values);
    value = values[0];
  } while (value >= limit);
  return value % count;
}

function holePosition(index) {
  const angle = -Math.PI / 2 + index * Math.PI * 2 / 10;
  return { x: 360 + Math.cos(angle) * 238, y: 232 + Math.sin(angle) * 155 };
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

  for(let i=0;i<10;i++){
    const p=holePosition(i);
    ctx.beginPath(); ctx.arc(p.x,p.y,29,0,Math.PI*2);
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
    const p=holePosition(activeBall.hole);
    const t=activeBall.progress;
    const start={x:360,y:232};
    const x=start.x+(p.x-start.x)*t;
    const y=start.y+(p.y-start.y)*t- Math.sin(t*Math.PI)*75;
    ctx.beginPath(); ctx.arc(x,y,13,0,Math.PI*2);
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
  document.querySelector("#stage-probability").textContent = stage<2 ? "NEXT 1 / 10" : "各景品 1 / 10";
}

function animateToHole(hole){
  return new Promise(resolve=>{
    const duration=1150, start=performance.now();
    highlightedHole=-1;
    function frame(now){
      const t=Math.min(1,(now-start)/duration);
      const eased=1-Math.pow(1-t,3);
      activeBall={hole,progress:eased};
      drawBowl();
      if(t<1) requestAnimationFrame(frame);
      else {
        activeBall=null; highlightedHole=hole; drawBowl();
        setTimeout(()=>{ highlightedHole=-1; resolve(); },420);
      }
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
      message.textContent=stage===0 ? "第1クルーン、発射！" : stage===1 ? "NEXT突破！第2クルーンへ！" : "最終段階！景品抽選！";
      const result=uniformIndex(10);
      await animateToHole(result);
      if(stage<2){
        if(result!==0){
          message.textContent="OUT… また挑戦してね。";
          addHistory("第"+(stage+1)+"クルーン："+(result+1)+"番穴（OUT）");
          updateTrack(stage,true);
          return;
        }
        message.textContent="NEXT！ 次のクルーンへ！";
        await new Promise(resolve=>setTimeout(resolve,550));
      }else{
        const prize=prizes[result];
        prizeHits++; document.querySelector("#prize-count").textContent=prizeHits+"回";
        message.textContent="景品獲得！ "+prize+"！";
        addHistory("景品抽選："+prize+"（"+(result+1)+"番穴）");
        updateTrack(2,true);
      }
    }
  }finally{
    busy=false; launchButton.disabled=false;
    drawBowl();
  }
}

launchButton.addEventListener("click",play);
updateTrack(0);
drawBowl();

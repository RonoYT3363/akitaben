(() => {
"use strict";
const $=id=>document.getElementById(id);
const reels=[$("left"),$("center"),$("right")];
const stopOrder=[0,2,1];
const allSymbols=["1","2","3","4","5","6","7","8","9","S"];
let mode="normal",busy=false,challengeLeft=0,recoveryChallenge=false,autoTimer=null;
const reward={"1":1500,"2":500,"3":4500,"4":500,"5":1500,"6":500,"7":4500,"8":500,"9":1500,"S":7500};
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const pick=list=>list[Math.floor(Math.random()*list.length)];
const chance=d=>Math.random()<1/d;
function setMode(next){
 mode=next;
 $("mode").textContent=({normal:"通常時",rush:"RUSH",lt:"LT",challenge:"RUSH CHALLENGE"})[mode];
 if($("lcdMode"))$("lcdMode").textContent=({normal:"NORMAL",rush:"RUSH",lt:"LIMIT BREAK",challenge:"CHALLENGE"})[mode];
 if($("modeInfo"))$("modeInfo").textContent=({normal:"NORMAL",rush:"RUSH",lt:"LIMIT BREAK",challenge:"CHALLENGE"})[mode];
 $("roundInfo").textContent=({normal:"通常時・1/199",rush:"Rush・大当たり1/14／偶数転落1/43",lt:"LT・大当たり1/14／転落1/71.8",challenge:"チャレンジ・最大5回転／1回転1/9.9"})[mode];
 $("spin").textContent=mode==="normal"?"START":mode==="challenge"?"CHALLENGE IN PROGRESS":"AUTO PLAY";
 $("spin").disabled=mode!=="normal"||busy;
 $("challengeInfo").textContent=mode==="challenge"?"残り "+challengeLeft+" 回転":({normal:"通常時：大当たり確率 1/199",rush:"偶数揃いでチャレンジへ",lt:"3・7・Sで大当たり",challenge:"5回転以内の当たりで成功"})[mode];
 if($("attemptInfo"))$("attemptInfo").textContent=mode==="challenge"?challengeLeft+" SPINS":"—";
}
async function credit(amount){
 if(!amount)return;
 if(!parent.SayIsLoggedIn?.()||!parent.SayGemWallet?.credit)throw new Error("ログイン状態またはGemウォレットを確認できません。");
 await parent.SayGemWallet.credit(amount);
}
async function stopReels(symbols){
 busy=true;$("spin").disabled=true;reels.forEach(el=>el.classList.add("spinning"));
 await sleep(450);
 for(const index of stopOrder){const el=reels[index];el.classList.remove("spinning");el.classList.add("stopping");await sleep(340);el.textContent=symbols[index];el.classList.remove("stopping");}
 busy=false;
}
async function finish(symbols,message,hit=false){
 await stopReels(symbols);reels.forEach(el=>el.classList.toggle("hit",hit));$("status").textContent=message;if($("resultInfo"))$("resultInfo").textContent=hit?"HIT":"MISS";
}
function startAuto(){clearTimeout(autoTimer);autoTimer=setTimeout(autoStep,1050);}
function enterChallenge(recovery){
 clearTimeout(autoTimer);recoveryChallenge=recovery;challengeLeft=5;setMode("challenge");
 $("history").textContent=recovery?"LT転落後の専用チャレンジ。当たり図柄は3・7・Sのみ。":"Rushチャレンジ。当たりならRush復帰、3・7・SならLT昇格。";
 $("status").textContent="チャレンジ開始";startAuto();
}
async function challengeStep(){
 challengeLeft--;setMode("challenge");
 if(chance(9.9)){
  const symbol=pick(recoveryChallenge?["3","7","S"]:allSymbols);
  await credit(reward[symbol]);
  await finish([symbol,symbol,symbol],symbol+"揃い！ "+reward[symbol].toLocaleString("ja-JP")+" Gem獲得。"+(recoveryChallenge?"LT復帰！":"3・7・SのためLT昇格！"),true);
  const promote=recoveryChallenge||["3","7","S"].includes(symbol);
  setMode(promote?"lt":"rush");
  $("history").textContent=promote?"チャレンジ成功。LTへ移行しました。":"チャレンジ成功。Rushへ復帰しました。";
  startAuto();return;
 }
 const miss=pick(allSymbols);await finish([miss,pick(allSymbols),pick(allSymbols)],"はずれ。残り "+challengeLeft+" 回");
 if(challengeLeft>0){startAuto();return;}
 setMode("normal");$("status").textContent="チャレンジ失敗。通常時へ戻ります。";
 $("history").textContent="5回転すべてハズレ。通常時へ戻りました。";$("spin").disabled=false;
}
async function normalStep(){
 if(chance(199)){
  const symbol=pick(allSymbols);await credit(reward[symbol]);
  await finish([symbol,symbol,symbol],symbol+"揃い！ "+reward[symbol].toLocaleString("ja-JP")+" Gem獲得",true);
  if(symbol==="3"||symbol==="7"){setMode("rush");$("history").textContent="3・7揃いからRush直行。自動回転を開始します。";startAuto();}
  else if(symbol==="S"){setMode("lt");$("history").textContent="S揃いからLT直行。自動回転を開始します。";startAuto();}
  else enterChallenge(false);
 }else{
  await finish([pick(allSymbols),pick(allSymbols),pick(allSymbols)],"はずれ");
  $("spin").disabled=false;
 }
}
async function rushStep(){
 if(chance(43)){
  const even=pick(["2","4","6","8"]);await credit(500);await finish([even,even,even],"偶数ぞろい！ 500 Gem獲得。Rushチャレンジへ",true);
  enterChallenge(false);return;
 }
 if(chance(14)){
  const symbol=pick(["1","5","9","3","7"]);await credit(reward[symbol]);
  await finish([symbol,symbol,symbol],symbol+"揃い！ "+reward[symbol].toLocaleString("ja-JP")+" Gem獲得。Rush継続",true);
 }else await finish([pick(["1","3","5","7","9"]),pick(["1","3","5","7","9"]),pick(["1","3","5","7","9"])],"Rush継続");
 startAuto();
}
async function ltStep(){
 if(chance(71.8)){await finish(["転","落","!"],"LT転落。専用Rushチャレンジへ");enterChallenge(true);return;}
 if(chance(14)){
  const symbol=pick(["3","7","S"]);await credit(reward[symbol]);
  await finish([symbol,symbol,symbol],symbol+"揃い！ "+reward[symbol].toLocaleString("ja-JP")+" Gem獲得。LT継続",true);
 }else{const symbols=Array.from({length:3},()=>pick(["3","7","S"]));await finish(symbols,"LT継続");}
 startAuto();
}
async function autoStep(){
 if(busy)return;
 try{if(mode==="rush")await rushStep();else if(mode==="lt")await ltStep();else if(mode==="challenge")await challengeStep();}
 catch(error){clearTimeout(autoTimer);$("status").textContent="抽選処理エラー："+error.message;setMode("normal");}
}
$("spin").addEventListener("click",async()=>{
 if(mode!=="normal"||busy)return;
 $("status").textContent="回転中…";
 try{await normalStep();}catch(error){$("status").textContent=error.message;$("spin").disabled=false;}
});
setMode("normal");
})();
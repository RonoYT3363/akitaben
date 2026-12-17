const toggle = document.getElementById("crune-chat-toggle");
const panel = document.getElementById("crune-chat-panel");
const closeButton = document.getElementById("crune-chat-close");
const messagesEl = document.getElementById("crune-chat-messages");
const form = document.getElementById("crune-chat-form");
const input = document.getElementById("crune-chat-input");
const sendButton = document.getElementById("crune-chat-send");
const note = document.getElementById("crune-chat-note");

let unsubscribeMessages = null;
let lastSentAt = 0;
const CHAT_COLLECTION = "cruneChatMessages";
const MAX_MESSAGE_LENGTH = 200;

function setChatOpen(open) {
  panel.hidden = !open;
  toggle.setAttribute("aria-expanded", String(open));
  toggle.textContent = open ? "チャットを閉じる" : "チャット";
  if (open) {
    input.focus();
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }
}
toggle.addEventListener("click", () => setChatOpen(panel.hidden));
closeButton.addEventListener("click", () => setChatOpen(false));

function getUser() {
  try {
    if (window.parent && typeof window.parent.SayIsLoggedIn === "function" && !window.parent.SayIsLoggedIn()) return null;
    const raw = window.localStorage.getItem("user");
    const user = raw ? JSON.parse(raw) : null;
    return user && user.docId && user.nickname ? user : null;
  } catch (_) {
    return null;
  }
}

function showNotice(message) {
  note.textContent = message;
}

function renderMessages(snapshot) {
  const entries = [];
  snapshot.forEach(docSnap => entries.push(docSnap.data()));
  entries.reverse();
  messagesEl.replaceChildren();
  if (!entries.length) {
    const empty = document.createElement("p");
    empty.className = "crune-chat-placeholder";
    empty.textContent = "まだメッセージはありません。";
    messagesEl.appendChild(empty);
    return;
  }
  for (const entry of entries) {
    const line = document.createElement("p");
    line.className = "crune-chat-line";
    const name = document.createElement("span");
    name.className = "crune-chat-name";
    name.textContent = String(entry.nickname || "名無し");
    const body = document.createTextNode("：" + String(entry.text || ""));
    line.append(name, body);
    messagesEl.appendChild(line);
  }
  messagesEl.scrollTop = messagesEl.scrollHeight;
}

async function waitForFirebase() {
  for (let attempt = 0; attempt < 40; attempt++) {
    try {
      const host = window.parent;
      if (host && host.db && host.fs && host.fs.onSnapshot && host.fs.addDoc) return host;
    } catch (_) {}
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  throw new Error("Firebaseに接続できませんでした。");
}

async function initializeChat() {
  const user = getUser();
  if (!user) {
    messagesEl.textContent = "チャットに参加するにはSAYへログインしてください。";
    input.disabled = true;
    sendButton.disabled = true;
    showNotice("ログイン後にチャットを利用できます。");
    return;
  }
  try {
    const host = await waitForFirebase();
    const fs = host.fs;
    const q = fs.query(
      fs.collection(host.db, CHAT_COLLECTION),
      fs.orderBy("createdAt", "desc"),
      fs.limit(60)
    );
    unsubscribeMessages = fs.onSnapshot(q, renderMessages, error => {
      console.error("クルーンチャットの読み込みに失敗:", error);
      showNotice("メッセージを読み込めませんでした。");
    });
    showNotice("ニックネーム：メッセージ（最大200文字）");
  } catch (error) {
    console.error("クルーンチャット初期化エラー:", error);
    messagesEl.textContent = "チャットに接続できませんでした。";
    showNotice("通信状態を確認してください。");
    input.disabled = true;
    sendButton.disabled = true;
  }
}

form.addEventListener("submit", async event => {
  event.preventDefault();
  const text = input.value.trim().slice(0, MAX_MESSAGE_LENGTH);
  if (!text) return;
  const user = getUser();
  if (!user) {
    showNotice("送信するにはログインしてください。");
    return;
  }
  const now = Date.now();
  if (now - lastSentAt < 900) {
    showNotice("少し待ってから送信してください。");
    return;
  }
  const host = window.parent;
  if (!host?.db || !host?.fs) {
    showNotice("チャットに接続できません。");
    return;
  }
  sendButton.disabled = true;
  try {
    await host.fs.addDoc(host.fs.collection(host.db, CHAT_COLLECTION), {
      authorId: String(user.docId),
      nickname: String(user.nickname).slice(0, 30),
      text,
      createdAt: host.fs.serverTimestamp()
    });
    lastSentAt = Date.now();
    input.value = "";
    input.focus();
    showNotice("送信しました。");
  } catch (error) {
    console.error("クルーンチャット送信エラー:", error);
    showNotice("送信できませんでした。");
  } finally {
    sendButton.disabled = false;
  }
});

initializeChat();
window.addEventListener("pagehide", () => {
  if (unsubscribeMessages) unsubscribeMessages();
});

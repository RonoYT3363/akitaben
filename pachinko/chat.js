// SAY クルーン共通コメント欄（親ページで動作）
const messagesEl = document.getElementById("crune-chat-messages");
const form = document.getElementById("crune-chat-form");
const input = document.getElementById("crune-chat-input");
const sendButton = document.getElementById("crune-chat-send");
const note = document.getElementById("crune-chat-note");

const CHAT_COLLECTION = "cruneChatMessages";
const MAX_MESSAGE_LENGTH = 200;
let unsubscribeMessages = null;
let initializing = false;
let activeUserId = "";
let lastSentAt = 0;

function getUser() {
  try {
    if (typeof window.SayIsLoggedIn === "function" && !window.SayIsLoggedIn()) return null;
    const raw = window.localStorage.getItem("user");
    const user = raw ? JSON.parse(raw) : null;
    if (!user?.docId || !user?.nickname) return null;
    return { id: String(user.docId), nickname: String(user.nickname).slice(0, 30) };
  } catch {
    return null;
  }
}

function setNotice(message) {
  if (note) note.textContent = message;
}

function setSendingEnabled(enabled) {
  if (input) input.disabled = !enabled;
  if (sendButton) sendButton.disabled = !enabled;
}

function renderMessages(snapshot) {
  if (!messagesEl) return;
  const entries = [];
  snapshot.forEach(docSnap => entries.push({ id: docSnap.id, ...docSnap.data() }));
  entries.reverse();

  const wasNearBottom =
    messagesEl.scrollHeight - messagesEl.scrollTop - messagesEl.clientHeight < 80;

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

    line.append(name, document.createTextNode("：" + String(entry.text || "")));
    messagesEl.appendChild(line);
  }

  if (wasNearBottom) messagesEl.scrollTop = messagesEl.scrollHeight;
}

async function waitForFirebase() {
  for (let attempt = 0; attempt < 60; attempt++) {
    if (window.db && window.fs?.collection && window.fs?.onSnapshot && window.fs?.addDoc) {
      return { db: window.db, fs: window.fs };
    }
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  throw new Error("Firebaseに接続できませんでした。");
}

async function initializeChat() {
  const user = getUser();
  if (!user) {
    if (unsubscribeMessages) unsubscribeMessages();
    unsubscribeMessages = null;
    activeUserId = "";
    if (messagesEl) messagesEl.textContent = "チャットに参加するにはSAYへログインしてください。";
    setSendingEnabled(false);
    setNotice("ログイン後にコメントできます。");
    return;
  }

  if (unsubscribeMessages && activeUserId === user.id) {
    setSendingEnabled(true);
    return;
  }
  if (initializing) return;
  initializing = true;

  try {
    if (unsubscribeMessages) unsubscribeMessages();
    unsubscribeMessages = null;

    const { db, fs } = await waitForFirebase();
    const latestUser = getUser();
    if (!latestUser) {
      initializing = false;
      return initializeChat();
    }

    const q = fs.query(
      fs.collection(db, CHAT_COLLECTION),
      fs.orderBy("createdAt", "desc"),
      fs.limit(60)
    );

    unsubscribeMessages = fs.onSnapshot(
      q,
      renderMessages,
      error => {
        console.error("クルーンチャット読み込みエラー:", error);
        setNotice("読み込みに失敗しました。Firestoreの読み取りルールを確認してください。");
      }
    );
    activeUserId = latestUser.id;
    setSendingEnabled(true);
    setNotice("全員に公開されるコメントです（最大200文字）。");
  } catch (error) {
    console.error("クルーンチャット初期化エラー:", error);
    if (messagesEl) messagesEl.textContent = "チャットに接続できませんでした。";
    setSendingEnabled(false);
    setNotice("接続できません。時間をおいて再度開いてください。");
  } finally {
    initializing = false;
  }
}

form?.addEventListener("submit", async event => {
  event.preventDefault();
  const text = String(input?.value || "").trim().slice(0, MAX_MESSAGE_LENGTH);
  if (!text) return;

  const user = getUser();
  if (!user) {
    setSendingEnabled(false);
    setNotice("送信するにはログインしてください。");
    return;
  }

  const now = Date.now();
  if (now - lastSentAt < 800) {
    setNotice("少し待ってから送信してください。");
    return;
  }

  if (!window.db || !window.fs?.addDoc) {
    setNotice("チャットに接続できません。");
    return;
  }

  sendButton.disabled = true;
  try {
    await window.fs.addDoc(window.fs.collection(window.db, CHAT_COLLECTION), {
      authorId: user.id,
      nickname: user.nickname,
      text,
      createdAt: window.fs.serverTimestamp()
    });
    lastSentAt = Date.now();
    input.value = "";
    input.focus();
    setNotice("送信しました。");
  } catch (error) {
    console.error("クルーンチャット送信エラー:", error);
    setNotice("送信できませんでした。Firestoreの書き込みルールを確認してください。");
  } finally {
    sendButton.disabled = false;
  }
});

// チャットを開いた時に初期化。未ログイン状態からログインした場合も再試行できる。
window.addEventListener("say:crune-chat-open", initializeChat);
window.addEventListener("pagehide", () => {
  if (unsubscribeMessages) unsubscribeMessages();
});

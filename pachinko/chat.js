// SAY クルーン共通コメント欄（SAY本体で動作）
(() => {
  const messagesEl = document.getElementById("crune-chat-messages");
  const form = document.getElementById("crune-chat-form");
  const input = document.getElementById("crune-chat-input");
  const sendButton = document.getElementById("crune-chat-send");
  const note = document.getElementById("crune-chat-note");

  if (!messagesEl || !form || !input || !sendButton) return;

  const CHAT_COLLECTION = "cruneChatMessages";
  const MAX_MESSAGE_LENGTH = 200;
  const MESSAGE_LIMIT = 60;
  const SEND_INTERVAL_MS = 800;

  let unsubscribeMessages = null;
  let firebaseReadyPromise = null;
  let initializing = false;
  let activeUserId = "";
  let lastSentAt = 0;
  let sending = false;

  function getUser() {
    try {
      if (typeof window.SayIsLoggedIn === "function" && !window.SayIsLoggedIn()) return null;
      const raw = window.localStorage.getItem("user");
      const user = raw ? JSON.parse(raw) : null;
      if (!user?.docId || !user?.nickname) return null;
      return {
        id: String(user.docId),
        nickname: String(user.nickname).trim().slice(0, 30)
      };
    } catch {
      return null;
    }
  }

  function setNotice(message) {
    if (note) note.textContent = message;
  }

  function setSendingEnabled(enabled) {
    input.disabled = !enabled || sending;
    sendButton.disabled = !enabled || sending;
  }

  function showMessage(message) {
    messagesEl.replaceChildren();
    const line = document.createElement("p");
    line.className = "crune-chat-placeholder";
    line.textContent = message;
    messagesEl.appendChild(line);
  }

  function stopListening() {
    if (typeof unsubscribeMessages === "function") unsubscribeMessages();
    unsubscribeMessages = null;
    activeUserId = "";
  }

  function renderMessages(snapshot) {
    const wasNearBottom =
      messagesEl.scrollHeight - messagesEl.scrollTop - messagesEl.clientHeight < 80;

    const entries = [];
    snapshot.forEach(docSnap => {
      const data = docSnap.data() || {};
      if (typeof data.text !== "string" || !data.text.trim()) return;
      entries.push({
        nickname: String(data.nickname || "名無し").slice(0, 30),
        text: data.text.slice(0, MAX_MESSAGE_LENGTH)
      });
    });
    entries.reverse();

    messagesEl.replaceChildren();
    if (!entries.length) {
      showMessage("まだメッセージはありません。");
      return;
    }

    for (const entry of entries) {
      const line = document.createElement("p");
      line.className = "crune-chat-line";

      const name = document.createElement("span");
      name.className = "crune-chat-name";
      name.textContent = entry.nickname;

      line.append(name, document.createTextNode("：" + entry.text));
      messagesEl.appendChild(line);
    }

    if (wasNearBottom) messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  function waitForFirebase() {
    if (!firebaseReadyPromise) {
      firebaseReadyPromise = (async () => {
        for (let attempt = 0; attempt < 60; attempt++) {
          const fs = window.fs;
          if (
            window.db &&
            typeof fs?.collection === "function" &&
            typeof fs?.query === "function" &&
            typeof fs?.orderBy === "function" &&
            typeof fs?.limit === "function" &&
            typeof fs?.onSnapshot === "function" &&
            typeof fs?.addDoc === "function" &&
            typeof fs?.serverTimestamp === "function"
          ) {
            return { db: window.db, fs };
          }
          await new Promise(resolve => setTimeout(resolve, 200));
        }
        throw new Error("Firebaseの初期化を確認できませんでした。");
      })().catch(error => {
        firebaseReadyPromise = null;
        throw error;
      });
    }
    return firebaseReadyPromise;
  }

  async function initializeChat() {
    const user = getUser();
    if (!user) {
      stopListening();
      showMessage("チャットに参加するにはSAYへログインしてください。");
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
    setSendingEnabled(false);
    setNotice("チャットに接続しています...");

    try {
      stopListening();
      const { db, fs } = await waitForFirebase();

      // 全員共通のコレクションを購読。ユーザーIDによる絞り込みは行わない。
      const messagesQuery = fs.query(
        fs.collection(db, CHAT_COLLECTION),
        fs.orderBy("createdAt", "desc"),
        fs.limit(MESSAGE_LIMIT)
      );

      const latestUser = getUser();
      if (!latestUser) {
        showMessage("チャットに参加するにはSAYへログインしてください。");
        setNotice("ログイン後にコメントできます。");
        return;
      }

      activeUserId = latestUser.id;
      unsubscribeMessages = fs.onSnapshot(
        messagesQuery,
        renderMessages,
        error => {
          console.error("クルーンチャット読み込みエラー:", error);
          setNotice("読み込みに失敗しました。Firestoreの読み取りルールを確認してください。");
        }
      );

      setSendingEnabled(true);
      setNotice("全員共通のコメント欄です（最大200文字）。");
    } catch (error) {
      console.error("クルーンチャット初期化エラー:", error);
      showMessage("チャットに接続できませんでした。");
      setSendingEnabled(false);
      setNotice("接続できません。もう一度チャットを開いてください。");
    } finally {
      initializing = false;
    }
  }

  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (sending) return;

    const text = String(input.value || "").trim().slice(0, MAX_MESSAGE_LENGTH);
    if (!text) return;

    const user = getUser();
    if (!user) {
      setSendingEnabled(false);
      setNotice("送信するにはログインしてください。");
      return;
    }

    const now = Date.now();
    if (now - lastSentAt < SEND_INTERVAL_MS) {
      setNotice("少し待ってから送信してください。");
      return;
    }

    const fs = window.fs;
    if (!window.db || typeof fs?.addDoc !== "function") {
      setNotice("チャットに接続できません。");
      return;
    }

    sending = true;
    setSendingEnabled(false);
    try {
      await fs.addDoc(fs.collection(window.db, CHAT_COLLECTION), {
        authorId: user.id,
        nickname: user.nickname,
        text,
        createdAt: fs.serverTimestamp()
      });
      lastSentAt = Date.now();
      input.value = "";
      input.focus();
      setNotice("送信しました。");
    } catch (error) {
      console.error("クルーンチャット送信エラー:", error);
      setNotice("送信できませんでした。Firestoreの書き込みルールを確認してください。");
    } finally {
      sending = false;
      setSendingEnabled(!!getUser());
    }
  });

  // チャットを開くたびにログイン状態を確認し、必要なら購読を開始する。
  window.addEventListener("say:crune-chat-open", initializeChat);
  window.addEventListener("storage", event => {
    if (event.key === "user" && document.getElementById("say-crune-chat")?.hidden === false) {
      initializeChat();
    }
  });
  window.addEventListener("pagehide", stopListening);
})();

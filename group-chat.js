(() => {
    "use strict";

    let mode = "direct";
    let groups = [];
    let selectedGroupId = "";
    let groupListUnsubscribe = null;
    let groupMessagesUnsubscribe = null;
    let groupMessages = [];
    let groupMembersCache = [];
    let originalOpenDmPage = null;
    let originalRenderDmConversation = null;
    let originalSendDirectMessage = null;

    const byId = id => document.getElementById(id);
    const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({
        "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
    })[c]);

    function setMode(nextMode) {
        mode = nextMode;
        const direct = mode === "direct";
        byId("dmDirectTab")?.classList.toggle("isActive", direct);
        byId("dmGroupTab")?.classList.toggle("isActive", !direct);
        byId("dmDirectTab")?.setAttribute("aria-selected", String(direct));
        byId("dmGroupTab")?.setAttribute("aria-selected", String(!direct));
        if (byId("dmUserList")) byId("dmUserList").hidden = !direct;
        if (byId("dmGroupList")) byId("dmGroupList").hidden = direct;
        if (byId("dmGroupToolbar")) byId("dmGroupToolbar").hidden = direct;
        const recipient = byId("dmRecipient");
        if (recipient) recipient.hidden = true;
        const status = byId("dmActiveStatus");
        if (status) { status.hidden = true; status.textContent = ""; }
        if (direct) {
            stopGroupMessages();
            if (originalRenderDmConversation) originalRenderDmConversation();
        } else {
            if (typeof stopDmTyping === "function") stopDmTyping();
            renderGroupList();
            renderGroupConversation();
        }
    }

    function stopGroupMessages() {
        if (groupMessagesUnsubscribe) {
            groupMessagesUnsubscribe();
            groupMessagesUnsubscribe = null;
        }
        groupMessages = [];
    }

    function loadGroups() {
        if (!window.currentUser && typeof currentUser === "undefined") return;
        const user = typeof currentUser !== "undefined" ? currentUser : null;
        if (!user?.docId || !window.fs?.where) return;
        if (groupListUnsubscribe) groupListUnsubscribe();
        const q = fs.query(
            fs.collection(db, "dmGroups"),
            fs.where("memberIds", "array-contains", user.docId)
        );
        groupListUnsubscribe = fs.onSnapshot(q, snapshot => {
            groups = [];
            snapshot.forEach(docSnap => groups.push({ id: docSnap.id, ...docSnap.data() }));
            groups.sort((a,b) => {
                const at = a.updatedAt?.toMillis?.() || a.createdAt?.toMillis?.() || 0;
                const bt = b.updatedAt?.toMillis?.() || b.createdAt?.toMillis?.() || 0;
                return bt - at;
            });
            renderGroupList();
            if (selectedGroupId && !groups.some(group => group.id === selectedGroupId)) {
                selectedGroupId = "";
                stopGroupMessages();
                renderGroupConversation();
            } else if (selectedGroupId) {
                renderGroupConversation();
            }
        }, error => {
            console.error("グループ一覧の取得に失敗しました:", error);
            const list = byId("dmGroupList");
            if (list) list.textContent = "グループを読み込めませんでした。";
        });
    }

    function renderGroupList() {
        const list = byId("dmGroupList");
        if (!list) return;
        list.replaceChildren();
        if (!groups.length) {
            const empty = document.createElement("p");
            empty.className = "dmListHint";
            empty.textContent = "まだグループがありません。＋から作成できます。";
            list.appendChild(empty);
            return;
        }
        groups.forEach(group => {
            const button = document.createElement("button");
            button.type = "button";
            button.className = "dmUserItem" + (group.id === selectedGroupId ? " isActive" : "");
            const avatar = document.createElement("span");
            avatar.className = "dmUserAvatar dmGroupAvatar";
            avatar.textContent = "G";
            const details = document.createElement("span");
            details.className = "dmUserDetails";
            const name = document.createElement("span");
            name.className = "dmUserName";
            name.textContent = group.name || "グループ";
            const sub = document.createElement("span");
            sub.className = "dmUserAccount";
            sub.textContent = (group.memberIds?.length || 0) + "人";
            details.append(name, sub);
            button.append(avatar, details);
            button.addEventListener("click", () => selectGroup(group.id));
            list.appendChild(button);
        });
    }

    function selectGroup(groupId) {
        selectedGroupId = groupId;
        stopGroupMessages();
        if (typeof stopDmTyping === "function") stopDmTyping();
        if (typeof dmTypingUnsubscribe !== "undefined" && dmTypingUnsubscribe) {
            dmTypingUnsubscribe();
            dmTypingUnsubscribe = null;
        }
        const group = groups.find(item => item.id === groupId);
        if (!group) return;
        const user = typeof currentUser !== "undefined" ? currentUser : null;
        if (!user?.docId || !Array.isArray(group.memberIds) || !group.memberIds.includes(user.docId)) return;
        const q = fs.query(
            fs.collection(db, "dmGroupMessages"),
            fs.where("groupId", "==", groupId)
        );
        groupMessagesUnsubscribe = fs.onSnapshot(q, snapshot => {
            groupMessages = [];
            snapshot.forEach(docSnap => groupMessages.push({ id: docSnap.id, ...docSnap.data() }));
            groupMessages.sort((a,b) => {
                const at = a.createdAt?.toMillis?.() || 0;
                const bt = b.createdAt?.toMillis?.() || 0;
                return at - bt;
            });
            if (groupMessages.length > 100) groupMessages = groupMessages.slice(-100);
            renderGroupConversation();
        }, error => {
            console.error("グループメッセージの取得に失敗しました:", error);
            const area = byId("dmConversation");
            if (area) area.textContent = "メッセージを読み込めませんでした。";
        });
        renderGroupList();
        renderGroupConversation();
        document.getElementById("dmPage")?.classList.add("dmHasSelection");
        byId("dmMessageInput")?.focus();
    }

    function renderGroupConversation() {
        if (mode !== "group") return;
        const area = byId("dmConversation");
        if (!area) return;
        area.replaceChildren();
        const group = groups.find(item => item.id === selectedGroupId);
        if (!group) {
            const empty = document.createElement("p");
            empty.className = "dmEmpty";
            empty.textContent = "グループを選択するか、新しく作成してください。";
            area.appendChild(empty);
            if (byId("dmActiveName")) byId("dmActiveName").textContent = "グループを選択";
            return;
        }
        if (byId("dmActiveName")) byId("dmActiveName").textContent = group.name || "グループ";
        const avatar = document.querySelector("#dmPage .dmActiveAvatar");
        if (avatar) {
            avatar.className = "dmActiveAvatar dmGroupAvatar";
            avatar.textContent = "G";
        }
        const status = byId("dmActiveStatus");
        if (status) {
            status.hidden = false;
            status.textContent = (group.memberIds?.length || 0) + "人のメンバー";
        }
        if (!groupMessages.length) {
            const empty = document.createElement("p");
            empty.className = "dmEmpty";
            empty.textContent = "このグループの最初のメッセージを送ってみましょう。";
            area.appendChild(empty);
            return;
        }
        const user = typeof currentUser !== "undefined" ? currentUser : null;
        groupMessages.forEach(message => {
            const mine = message.fromId === user?.docId;
            const bubble = document.createElement("div");
            bubble.className = "dmBubble" + (mine ? " dmMine" : " dmTheirs");
            if (!mine) {
                const sender = document.createElement("div");
                sender.className = "dmSender";
                sender.textContent = message.fromNickname || "名無し";
                bubble.appendChild(sender);
            }
            if (message.image?.url) {
                const imageButton = document.createElement("button");
                imageButton.type = "button";
                imageButton.className = "dmPhotoMessage";
                imageButton.dataset.photoUrl = message.image.url;
                imageButton.setAttribute("aria-label", "写真を拡大表示");
                const image = document.createElement("img");
                image.src = message.image.url;
                image.alt = "グループで送信された写真";
                image.loading = "lazy";
                imageButton.appendChild(image);
                bubble.appendChild(imageButton);
            }
            if (message.text) {
                const body = document.createElement("div");
                body.className = "dmBody";
                body.textContent = message.text;
                bubble.appendChild(body);
            }
            const time = document.createElement("div");
            time.className = "dmTime";
            time.textContent = message.createdAt?.toDate
                ? message.createdAt.toDate().toLocaleString("ja-JP", { dateStyle:"short", timeStyle:"short" })
                : "送信直後";
            bubble.appendChild(time);
            area.appendChild(bubble);
        });
        area.scrollTop = area.scrollHeight;
    }

    async function showCreateGroupDialog() {
        const user = typeof currentUser !== "undefined" ? currentUser : null;
        if (!user?.docId) { alert("グループを作成するにはログインしてください。"); return; }
        const createButton = byId("dmCreateGroupBtn");
        if (createButton) createButton.disabled = true;
        try {
            // グループ作成を開く時点で最新のusersを取得する。
            // DM一覧の初回読み込み完了タイミングに依存させない。
            const snapshot = await fs.getDocs(fs.collection(db, "users"));
            dmCachedUsers = [];
            snapshot.forEach(userDoc => {
                const data = userDoc.data();
                if (userDoc.id !== user.docId) {
                    dmCachedUsers.push({
                        id: userDoc.id,
                        accountId: String(data.accountId || ""),
                        nickname: String(data.nickname || "名無し"),
                        profileImage: data.profileImage || null
                    });
                }
            });
            dmCachedUsers.sort((a,b) => a.nickname.localeCompare(b.nickname, "ja"));
        } catch (error) {
            console.error("グループメンバー一覧の取得に失敗しました:", error);
            alert("ユーザー一覧を読み込めませんでした。通信状況やFirestoreの設定を確認してください。");
            if (createButton) createButton.disabled = false;
            return;
        } finally {
            if (createButton) createButton.disabled = false;
        }
        let modal = byId("dmCreateGroupModal");
        if (!modal) {
            modal = document.createElement("div");
            modal.id = "dmCreateGroupModal";
            modal.className = "dmGroupModal";
            modal.innerHTML = '<div class="dmGroupDialog" role="dialog" aria-modal="true" aria-labelledby="dmGroupDialogTitle"><div class="dmGroupDialogHeader"><strong id="dmGroupDialogTitle">グループを作成</strong><button type="button" id="dmGroupDialogClose" aria-label="閉じる">×</button></div><label class="dmGroupNameLabel" for="dmGroupNameInput">グループ名</label><input id="dmGroupNameInput" maxlength="40" placeholder="例：クラスの連絡"><div class="dmGroupMemberHeading">メンバーを追加</div><div id="dmGroupMemberChoices" class="dmGroupMemberChoices"></div><div class="dmGroupDialogActions"><button type="button" class="dmGroupCancel" id="dmGroupCancel">キャンセル</button><button type="button" class="dmGroupCreate" id="dmGroupCreate">作成</button></div></div>';
            document.body.appendChild(modal);
            const close = () => { modal.hidden = true; };
            byId("dmGroupDialogClose").addEventListener("click", close);
            byId("dmGroupCancel").addEventListener("click", close);
            modal.addEventListener("click", event => { if (event.target === modal) close(); });
            byId("dmGroupCreate").addEventListener("click", createGroup);
        }
        const choices = byId("dmGroupMemberChoices");
        choices.replaceChildren();
        const members = Array.isArray(dmCachedUsers) ? dmCachedUsers : [];
        if (!members.length) {
            const note = document.createElement("p");
            note.className = "dmGroupNoMembers";
            note.textContent = "追加できるユーザーがいません。";
            choices.appendChild(note);
        }
        members.forEach(member => {
            const label = document.createElement("label");
            label.className = "dmGroupMemberChoice";
            const checkbox = document.createElement("input");
            checkbox.type = "checkbox";
            checkbox.value = member.id;
            const name = document.createElement("span");
            name.textContent = member.nickname + (member.accountId ? "  @" + member.accountId : "");
            label.append(checkbox, name);
            choices.appendChild(label);
        });
        byId("dmGroupNameInput").value = "";
        modal.hidden = false;
        byId("dmGroupNameInput").focus();
    }

    async function createGroup() {
        const user = typeof currentUser !== "undefined" ? currentUser : null;
        const name = byId("dmGroupNameInput")?.value.trim() || "";
        const selected = Array.from(document.querySelectorAll("#dmGroupMemberChoices input:checked")).map(input => input.value);
        if (!name) { alert("グループ名を入力してください。"); return; }
        if (!selected.length) { alert("自分以外に1人以上のメンバーを選択してください。"); return; }
        if (selected.length > 49) { alert("追加できるメンバーは49人までです。"); return; }
        const memberIds = [...new Set([user.docId, ...selected])];
        const memberSnapshots = [
            { id:user.docId, nickname:user.nickname || "名無し", accountId:user.accountId || "", profileImage:user.profileImage || null },
            ...dmCachedUsers.filter(member => selected.includes(member.id))
        ];
        const button = byId("dmGroupCreate");
        if (button) button.disabled = true;
        try {
            const ref = await fs.addDoc(fs.collection(db, "dmGroups"), {
                name: name.slice(0,40),
                memberIds,
                members: memberSnapshots,
                createdBy: user.docId,
                createdAt: fs.serverTimestamp(),
                updatedAt: fs.serverTimestamp(),
                lastMessage: ""
            });
            byId("dmCreateGroupModal").hidden = true;
            setMode("group");
            loadGroups();
            selectedGroupId = ref.id;
            renderGroupConversation();
            document.getElementById("dmPage")?.classList.add("dmHasSelection");
        } catch (error) {
            console.error("グループ作成エラー:", error);
            alert("グループを作成できませんでした。Firestoreの設定を確認してください。");
        } finally {
            if (button) button.disabled = false;
        }
    }

    async function sendGroupChatMessage() {
        const user = typeof currentUser !== "undefined" ? currentUser : null;
        const group = groups.find(item => item.id === selectedGroupId);
        const input = byId("dmMessageInput");
        if (!user?.docId) { alert("送信するにはログインしてください。"); return; }
        if (!group || !group.memberIds?.includes(user.docId)) { alert("グループを選択してください。"); return; }
        const text = input?.value.trim() || "";
        const photoFile = typeof selectedDmFile !== "undefined" ? selectedDmFile : null;
        if (!text && !photoFile) { alert("メッセージまたは写真を入力してください。"); return; }
        if (text.length > 2000) { alert("メッセージは2,000文字以内にしてください。"); return; }
        const button = byId("dmSendBtn");
        if (button) button.disabled = true;
        if (typeof stopDmTyping === "function") stopDmTyping();
        try {
            let uploadedImage = null;
            if (photoFile) uploadedImage = await uploadPhotoToCloudinary(photoFile);
            await fs.addDoc(fs.collection(db, "dmGroupMessages"), {
                groupId: group.id,
                fromId: user.docId,
                fromNickname: user.nickname || "名無し",
                fromProfileImage: user.profileImage || null,
                text,
                ...(uploadedImage ? { image: uploadedImage } : {}),
                createdAt: fs.serverTimestamp()
            });
            await fs.updateDoc(fs.doc(db, "dmGroups", group.id), {
                lastMessage: text || "写真",
                updatedAt: fs.serverTimestamp()
            });
            if (input) input.value = "";
            if (typeof clearDmPhoto === "function") clearDmPhoto();
        } catch (error) {
            console.error("グループメッセージ送信エラー:", error);
            alert("送信できませんでした。通信状況やFirestore・Cloudinaryの設定を確認してください。");
        } finally {
            if (button) button.disabled = false;
        }
    }

    function init() {
        if (!byId("dmPage") || !window.fs) return;
        byId("dmDirectTab")?.addEventListener("click", () => setMode("direct"));
        byId("dmGroupTab")?.addEventListener("click", () => {
            setMode("group");
            loadGroups();
        });
        byId("dmCreateGroupBtn")?.addEventListener("click", showCreateGroupDialog);
        originalOpenDmPage = window.openDmPage;
        originalRenderDmConversation = window.renderDmConversation;
        originalSendDirectMessage = window.sendDirectMessage;
        if (originalOpenDmPage) {
            window.openDmPage = function() {
                const result = originalOpenDmPage.apply(this, arguments);
                if (typeof currentUser !== "undefined" && currentUser?.docId) loadGroups();
                return result;
            };
        }
        if (originalRenderDmConversation) {
            window.renderDmConversation = function() {
                if (mode === "group") return renderGroupConversation();
                return originalRenderDmConversation.apply(this, arguments);
            };
        }
        if (originalSendDirectMessage) {
            window.sendDirectMessage = function() {
                if (mode === "group") return sendGroupChatMessage();
                return originalSendDirectMessage.apply(this, arguments);
            };
        }
        byId("dmMobileBack")?.addEventListener("click", () => {
            document.getElementById("dmPage")?.classList.remove("dmHasSelection");
        });
    }

    document.addEventListener("DOMContentLoaded", init);
    window.addEventListener("pagehide", () => {
        if (groupListUnsubscribe) groupListUnsubscribe();
        stopGroupMessages();
    });
})();
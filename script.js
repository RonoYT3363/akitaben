let currentUser = null;

// =====================
// Cloudinary 写真アップロード（投稿）
// =====================
const CLOUDINARY_CLOUD_NAME = "h0rkzckh";
const CLOUDINARY_UPLOAD_PRESET = "say_upload";
const PHOTO_MAX_BYTES = 5 * 1024 * 1024;
const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
let selectedPostFiles = [];

function escapePhotoHtml(value) {
    return String(value || "").replace(/[&<>"']/g, char => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[char]);
}

function renderPhotoHtml(images) {
    if (!Array.isArray(images) || !images.length) return "";
    return '<div class="postPhotoGrid">' + images.map((photo, index) => {
        const url = escapePhotoHtml(photo && photo.url);
        if (!url) return "";
        return '<button type="button" class="postPhotoThumb" data-photo-url="' + url +
            '" aria-label="写真を拡大表示"><img src="' + url +
            '" alt="投稿写真 ' + (index + 1) + '" loading="lazy"></button>';
    }).join("") + "</div>";
}

async function uploadPhotoToCloudinary(file) {
    const body = new FormData();
    body.append("file", file);
    body.append("upload_preset", CLOUDINARY_UPLOAD_PRESET);
    const response = await fetch(
        "https://api.cloudinary.com/v1_1/" + CLOUDINARY_CLOUD_NAME + "/image/upload",
        { method: "POST", body }
    );
    const result = await response.json();
    if (!response.ok || !result.secure_url) {
        throw new Error(result.error?.message || "写真をアップロードできませんでした。");
    }
    return { url: result.secure_url, publicId: result.public_id || "" };
}

function updatePostPhotoPreview() {
    const preview = document.getElementById("postPhotoPreview");
    if (!preview) return;
    preview.replaceChildren();
    selectedPostFiles.forEach((file, index) => {
        const item = document.createElement("div");
        item.className = "photoPreviewItem";
        const image = document.createElement("img");
        image.src = URL.createObjectURL(file);
        image.alt = "選択した写真 " + (index + 1);
        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "photoPreviewRemove";
        remove.textContent = "×";
        remove.setAttribute("aria-label", "この写真を外す");
        remove.addEventListener("click", () => {
            selectedPostFiles.splice(index, 1);
            updatePostPhotoPreview();
        });
        item.append(image, remove);
        preview.appendChild(item);
    });
}

function setupPostPhotoPicker() {
    const input = document.getElementById("postPhotoInput");
    if (!input || input.dataset.ready) return;
    input.dataset.ready = "1";
    input.addEventListener("change", () => {
        const incoming = Array.from(input.files || []);
        for (const file of incoming) {
            if (!PHOTO_TYPES.includes(file.type)) {
                alert("JPEG・PNG・WebP形式の写真を選んでください。");
                continue;
            }
            if (file.size > PHOTO_MAX_BYTES) {
                alert("写真は1枚5MB以内にしてください。");
                continue;
            }
            if (selectedPostFiles.length >= 4) {
                alert("投稿に添付できる写真は最大4枚です。");
                break;
            }
            selectedPostFiles.push(file);
        }
        input.value = "";
        updatePostPhotoPreview();
    });
}

function setupPhotoLightbox() {
    if (document.getElementById("photoLightbox")) return;
    const modal = document.createElement("div");
    modal.id = "photoLightbox";
    modal.className = "photoLightbox";
    modal.hidden = true;
    modal.innerHTML = '<button type="button" class="photoLightboxClose" aria-label="閉じる">×</button><img alt="拡大写真">';
    document.body.appendChild(modal);
    modal.addEventListener("click", event => {
        if (event.target === modal || event.target.closest(".photoLightboxClose")) {
            modal.hidden = true;
            modal.querySelector("img").src = "";
        }
    });
    document.addEventListener("click", event => {
        const button = event.target.closest("[data-photo-url]");
        if (!button) return;
        const image = modal.querySelector("img");
        image.src = button.dataset.photoUrl;
        modal.hidden = false;
    });
    document.addEventListener("keydown", event => {
        if (event.key === "Escape" && !modal.hidden) modal.hidden = true;
    });
}


// =====================
// テーマ切り替え
// =====================
function applyTheme(theme) {
    const selectedTheme = theme === "dark" ? "dark" : "light";
    document.documentElement.dataset.theme = selectedTheme;

    const button = document.getElementById("themeToggle");
    const label = document.getElementById("themeToggleLabel");
    const icon = document.getElementById("themeToggleIcon");
    const nextLabel = selectedTheme === "dark" ? "ライトモード" : "ダークモード";
    const nextAria = selectedTheme === "dark" ? "ライトモードに切り替える" : "ダークモードに切り替える";
    if (label) label.textContent = nextLabel;
    if (button) {
        button.setAttribute("aria-label", nextAria);
        button.title = nextAria;
    }
    if (icon) {
        icon.src = selectedTheme === "dark"
            ? "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23cbd5e1' stroke-width='1.8' stroke-linecap='round'%3E%3Ccircle cx='12' cy='12' r='4'/%3E%3Cpath d='M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42'/%3E%3C/svg%3E"
            : "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23777e79' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M20.9 13A9 9 0 0 1 11 3.1 9 9 0 1 0 20.9 13Z'/%3E%3C/svg%3E";
    }

    const themeColor = document.querySelector('meta[name="theme-color"]');
    if (themeColor) {
        themeColor.content = selectedTheme === "dark" ? "#0f172a" : "#f8fafc";
    }
}

function toggleTheme() {
    const currentTheme = document.documentElement.dataset.theme || "light";
    const nextTheme = currentTheme === "dark" ? "light" : "dark";

    applyTheme(nextTheme);
    try {
        localStorage.setItem("akitaben-theme", nextTheme);
    } catch (error) {
        console.warn("テーマ設定を保存できませんでした:", error);
    }
}

document.addEventListener("DOMContentLoaded", () => {
    const savedTheme = (() => {
        try {
            return localStorage.getItem("akitaben-theme");
        } catch (error) {
            return null;
        }
    })();
    const preferredTheme = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    applyTheme(savedTheme || document.documentElement.dataset.theme || preferredTheme);
    // 起動時は必ずホームから開始する
    showPage("homePage");

    const button = document.getElementById("themeToggle");
    if (button) button.addEventListener("click", toggleTheme);
});



// =====================
// 初期化
// =====================
window.addEventListener("load", () => {
    try {
        loadUser();
        updateTopRight();
        setupPostPhotoPicker();
        setupPhotoLightbox();
        loadPosts();
    } catch (e) {
        console.error("初期化エラー:", e);
    }
});

// =====================
// 投稿作成
// =====================
async function addPost() {
    if (!currentUser?.docId) { alert("投稿するにはログインしてください。"); return; }
    const input = document.getElementById("postInput");
    const text = input ? input.value.trim() : "";
    if (!text && selectedPostFiles.length === 0) return;
    const button = document.querySelector("#homePage .postButton");
    if (button) button.disabled = true;
    try {
        const uploadedPhotos = await Promise.all(selectedPostFiles.map(uploadPhotoToCloudinary));
        await fs.addDoc(fs.collection(db, "posts"), {
            text,
            images: uploadedPhotos,
            nickname: currentUser?.nickname || "名無し",
            accountId: currentUser?.accountId || "",
            role: currentUser?.role || "user",
            authorId: currentUser?.docId || "",
            profileImage: currentUser?.profileImage || null,
            createdAt: fs.serverTimestamp()
        });
        if (input) input.value = "";
        selectedPostFiles = [];
        updatePostPhotoPreview();
    } catch (e) {
        console.error("投稿の作成に失敗しました:", e);
        alert("投稿できませんでした。写真のアップロード状況や通信環境を確認してください。");
    } finally {
        if (button) button.disabled = false;
    }
}

// =====================
// // ロールに応じたバッジ（タグ）のHTMLを生成する関数
// =====================
function getRoleBadge(role) {
    if (!role) return "";
    
    const cleanRole = String(role).trim().toLowerCase();
    
    if (cleanRole === "owner") {
        return `<span style="background-color: #FFD700; color: #333; padding: 2px 6px; border-radius: 4px; font-size: 11px; margin-left: 6px; font-weight: bold; border: 1px solid #DAA520; display: inline-block; vertical-align: middle;">OWNER</span>`;
    } else if (cleanRole === "smod") {
        return `<span style="background-color: #FF4500; color: #fff; padding: 2px 6px; border-radius: 4px; font-size: 11px; margin-left: 6px; font-weight: bold; display: inline-block; vertical-align: middle;">SMOD</span>`;
    } else if (cleanRole === "jmod") {
        return `<span style="background-color: #FF6347; color: #fff; padding: 2px 6px; border-radius: 4px; font-size: 11px; margin-left: 6px; font-weight: bold; display: inline-block; vertical-align: middle;">JMOD</span>`;
    }
    return "";
}

// =====================
// 投稿取得（最新10件制限版）
// =====================
function loadPosts() {
    try {
        const posts = document.getElementById("posts");
        if (!posts) return;

        let q;
        if (window.fs && typeof fs.limit === "function") {
            q = fs.query(
                fs.collection(db, "posts"),
                fs.orderBy("createdAt", "desc"),
                fs.limit(10)
            );
        } else {
            q = fs.query(
                fs.collection(db, "posts"),
                fs.orderBy("createdAt", "desc")
            );
        }

        fs.onSnapshot(q, (snap) => {
            console.log("posts:", snap.size);
            posts.innerHTML = "";

            snap.forEach(doc => {
                const p = doc.data();
                let timeText = "送信中...";

                if (p.createdAt) {
                    const date = p.createdAt.toDate();
                    const yyyy = date.getFullYear();
                    const mm = String(date.getMonth() + 1).padStart(2, "0");
                    const dd = String(date.getDate()).padStart(2, "0");
                    const hh = String(date.getHours()).padStart(2, "0");
                    const mi = String(date.getMinutes()).padStart(2, "0");
                    timeText = `${yyyy}/${mm}/${dd} ${hh}:${mi}`;
                }

                const badgeHtml = getRoleBadge(p.role);

                const div = document.createElement("div");
                div.className = "post";
                div.innerHTML = `
                    <div class="postHeader">
                        <b>${p.nickname || "名無し"}</b>${badgeHtml}
                    </div>
                    <div class="postText">
                        ${p.text || ""}
                    </div>
                    ${renderPhotoHtml(p.images)}
                    <div class="postTime">
                        ${timeText}
                    </div>
                `;
                div.querySelector(".postHeader")?.prepend(createProfileAvatar(p.profileImage,p.nickname,"postAuthorAvatar"));
                posts.appendChild(div);
            });
        });
    } catch (e) {
        console.error("タイムライン読み込みエラー:", e);
    }
}

// =====================
// 投稿検索
// =====================
async function searchPosts() {
    const input = document.getElementById("searchInput");
    const resultsDiv = document.getElementById("searchResults");
    
    if (!input || !resultsDiv) return;

    const keyword = input.value.trim();
    if (!keyword) {
        alert("キーワードを入力してください。");
        return;
    }

    resultsDiv.innerHTML = "<p style='color: #65676b;'>検索中...</p>";

    try {
        const q = fs.query(
            fs.collection(db, "posts"),
            fs.orderBy("createdAt", "desc"),
            fs.limit(50)
        );
        
        const snap = await fs.getDocs(q);
        resultsDiv.innerHTML = "";
        let count = 0;

        snap.forEach(doc => {
            const p = doc.data();
            
            if (p.text && p.text.includes(keyword)) {
                count++;

                let timeText = "不明な時間";
                if (p.createdAt) {
                    const date = p.createdAt.toDate();
                    const yyyy = date.getFullYear();
                    const mm = String(date.getMonth() + 1).padStart(2, "0");
                    const dd = String(date.getDate()).padStart(2, "0");
                    const hh = String(date.getHours()).padStart(2, "0");
                    const mi = String(date.getMinutes()).padStart(2, "0");
                    timeText = `${yyyy}/${mm}/${dd} ${hh}:${mi}`;
                }

                const badgeHtml = getRoleBadge(p.role);
                const div = document.createElement("div");
                div.className = "post";
                div.innerHTML = `
                    <div class="postHeader">
                        <b>${p.nickname || "名無し"}</b>${badgeHtml}
                    </div>
                    <div class="postText">
                        ${p.text || ""}
                    </div>
                    ${renderPhotoHtml(p.images)}
                    <div class="postTime">
                        ${timeText}
                    </div>
                `;
                div.querySelector(".postHeader")?.prepend(createProfileAvatar(p.profileImage,p.nickname,"postAuthorAvatar"));
                resultsDiv.appendChild(div);
            }
        });

        if (count === 0) {
            resultsDiv.innerHTML = `<p style='color: #65676b;'>「${keyword}」が含まれる投稿は見つかりませんでした。</p>`;
        }

    } catch (error) {
        console.error("検索エラー:", error);
        resultsDiv.innerHTML = "<p style='color: red;'>エラーが発生したため検索できませんでした。</p>";
    }
}

// =====================
// アカウント統合フロー
// =====================
let accountFlowStage = "initial";
let accountPending = null;

function resetAccountFlow() {
    accountFlowStage = "initial";
    accountPending = null;
    const credentials = document.getElementById("accountCredentialsStep");
    const registration = document.getElementById("accountRegistrationStep");
    const confirm = document.getElementById("accountConfirmWrap");
    const continueBtn = document.getElementById("accountContinueBtn");
    const status = document.getElementById("accountStatus");
    const nickname = document.getElementById("accountNicknameInput");
    const password = document.getElementById("accountPasswordInput");
    if (credentials) credentials.hidden = false;
    if (registration) registration.hidden = true;
    if (confirm) confirm.hidden = true;
    if (continueBtn) continueBtn.disabled = false;
    if (status) status.textContent = "";
    if (nickname) nickname.value = "";
    if (password) { password.value = ""; password.autocomplete = "current-password"; }
}

function backToAccountDetails() {
    accountFlowStage = "nickname";
    const registration = document.getElementById("accountRegistrationStep");
    const confirm = document.getElementById("accountConfirmWrap");
    if (confirm) confirm.hidden = true;
    if (registration) registration.hidden = false;
}

async function continueAccount() {
    const idInput = document.getElementById("accountIdInput");
    const passwordInput = document.getElementById("accountPasswordInput");
    const credentials = document.getElementById("accountCredentialsStep");
    const registration = document.getElementById("accountRegistrationStep");
    const nicknameInput = document.getElementById("accountNicknameInput");
    const continueBtn = document.getElementById("accountContinueBtn");
    const registrationContinueBtn = document.getElementById("accountRegistrationContinueBtn");
    const status = document.getElementById("accountStatus");
    if (!idInput || !passwordInput) return;

    if (accountFlowStage === "nickname") {
        const name = nicknameInput ? nicknameInput.value.trim() : "";
        if (!name) { alert("ニックネームを入力してください。"); return; }
        accountPending = { id: idInput.value.trim(), pw: passwordInput.value, name };
        document.getElementById("accountConfirmId").textContent = accountPending.id;
        document.getElementById("accountConfirmName").textContent = name;
        if (registration) registration.hidden = true;
        document.getElementById("accountConfirmWrap").hidden = false;
        return;
    }

    const id = idInput.value.trim();
    const pw = passwordInput.value;
    if (!id || !pw) { alert("ユーザーIDとパスワードを入力してください。"); return; }

    if (continueBtn) continueBtn.disabled = true;
    if (status) status.textContent = "アカウントを確認しています…";
    try {
        const snap = await fs.getDocs(fs.collection(db, "users"));
        let found = null;
        snap.forEach(userDoc => {
            const user = userDoc.data();
            if (String(user.accountId || "") === id) found = { docId: userDoc.id, ...user };
        });
        if (found) {
            if (found.password !== pw) { if (status) status.textContent = ""; alert("パスワードが違います。"); return; }
            currentUser = { ...found, gem: Number.isFinite(Number(found.gem)) ? Math.max(0, Math.floor(Number(found.gem))) : 0 };
            localStorage.setItem("user", JSON.stringify(currentUser));
            updateTopRight();
            resetAccountFlow();
            showPage("homePage");
            alert("ログインしました。");
            return;
        }

        accountFlowStage = "nickname";
        const idSummary = document.getElementById("accountStepIdValue");
        if (idSummary) idSummary.textContent = id;
        if (credentials) credentials.hidden = true;
        if (registration) registration.hidden = false;
        passwordInput.autocomplete = "new-password";
        if (status) status.textContent = "";
        if (nicknameInput) nicknameInput.focus();
    } catch (error) {
        console.error("アカウント確認エラー:", error);
        alert("アカウントを確認できませんでした。時間をおいて再度お試しください。");
    } finally {
        if (continueBtn) continueBtn.disabled = false;
        if (registrationContinueBtn) registrationContinueBtn.disabled = false;
    }
}

async function createAccount() {
    if (!accountPending) return;
    const createBtn = document.getElementById("accountCreateBtn");
    if (createBtn) createBtn.disabled = true;
    try {
        const snap = await fs.getDocs(fs.collection(db, "users"));
        let duplicate = false;
        snap.forEach(userDoc => { if (String(userDoc.data().accountId || "") === accountPending.id) duplicate = true; });
        if (duplicate) {
            alert("このユーザーIDはすでに登録されています。最初からやり直してください。");
            resetAccountFlow();
            return;
        }
        const newUser = { accountId: accountPending.id, nickname: accountPending.name, password: accountPending.pw, role: "user", gem: 0 };
        const created = await fs.addDoc(fs.collection(db, "users"), newUser);
        currentUser = { docId: created.id, ...newUser };
        localStorage.setItem("user", JSON.stringify(currentUser));
        updateTopRight();
        resetAccountFlow();
        showPage("homePage");
        alert("アカウントを作成しました。");
    } catch (error) {
        console.error("アカウント作成エラー:", error);
        alert("アカウントを作成できませんでした。時間をおいて再度お試しください。");
    } finally {
        if (createBtn) createBtn.disabled = false;
    }
}

// 旧画面との互換用
async function register() { return continueAccount(); }
async function login() { return continueAccount(); }

// =====================
// ユーザー読込
// =====================
function loadUser() {
    try {
        const u = localStorage.getItem("user");
        if (u) {
            currentUser = JSON.parse(u);
            currentUser.gem = Number.isFinite(Number(currentUser.gem)) ? Math.max(0, Math.floor(Number(currentUser.gem))) : 0;
        }
    } catch (e) {
        console.error("ユーザー読み込みエラー:", e);
        localStorage.removeItem("user");
        currentUser = null;
    }
}

// =====================
// トークン加算およびFirestore更新関数
// =====================
// 右上ボタンおよびメニュー表示の更新
// =====================
function openAccountEntry() {
    if (currentUser) {
        showPage("profilePage");
    } else {
        resetAccountFlow();
        showPage("accountPage");
    }
}

// =====================
// 右上ボタンおよびメニュー表示の更新
// =====================
function createProfileAvatar(profileImage, nickname, className) {
    const avatar=document.createElement("span");
    avatar.className=className;
    avatar.setAttribute("aria-hidden","true");
    if(profileImage && profileImage.url) {
        const image=document.createElement("img");
        image.src=profileImage.url;
        image.alt="";
        image.loading="lazy";
        avatar.appendChild(image);
    } else {
        avatar.textContent=(nickname||"？").trim().charAt(0)||"？";
    }
    return avatar;
}

function updateTopRight() {
    try {
        const btn = document.getElementById("accountBtn");
        const userName = document.getElementById("accountUserName");
        const menuBtn = document.getElementById("accountMenuBtn");
        if (btn) {
            btn.onclick = openAccountEntry;
            btn.setAttribute("aria-label", currentUser?.nickname
                ? `アカウントを開く：${currentUser.nickname}`
                : "ログイン");
            btn.title = currentUser?.nickname || "ログイン";
            const displayName = currentUser?.nickname || "ログイン";
            if (userName) userName.textContent = displayName;
            const avatarWrap=btn.querySelector(".accountAvatar");
            if(avatarWrap) {
                avatarWrap.replaceChildren();
                if(currentUser?.profileImage?.url) {
                    const image=document.createElement("img"); image.src=currentUser.profileImage.url; image.alt=""; avatarWrap.appendChild(image);
                } else {
                    avatarWrap.innerHTML='<svg viewBox="0 0 24 24" focusable="false"><circle cx="12" cy="8" r="3.5"></circle><path d="M4.8 20c.5-3.5 3.3-5.5 7.2-5.5s6.7 2 7.2 5.5"></path></svg>';
                }
            }
        }
        if (menuBtn) {
            // Keep the sidebar icon markup; do not replace the button contents.
            menuBtn.onclick = openAccountEntry;
            menuBtn.style.display = "block";
        }
        if (currentUser) {
            renderProfile();
            refreshGemBalance();
        }
        const gemDisplay = document.getElementById("gemBalance");
        if (gemDisplay) gemDisplay.textContent = currentUser ? `${Number(currentUser.gem || 0).toLocaleString("ja-JP")} Gem` : "— Gem";
    } catch (e) { console.error("UI更新エラー:", e); }
}


window.refreshGemBalance = refreshGemBalance;

async function refreshGemBalance() {
    if (!currentUser?.docId || !window.fs || !window.db) return;
    try {
        const snap = await fs.getDoc(fs.doc(db, "users", currentUser.docId));
        if (!snap.exists()) return;
        const value = Number(snap.data().gem ?? 0);
        currentUser.gem = Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
        localStorage.setItem("user", JSON.stringify(currentUser));
        const formatted = currentUser.gem.toLocaleString("ja-JP") + " Gem";
        const top = document.getElementById("gemBalance");
        const profile = document.getElementById("profileGemBalance");
        if (top) top.textContent = formatted;
        if (profile) profile.textContent = formatted;
    } catch (error) { console.error("Gem残高の取得に失敗:", error); }
}

// =====================
// Gem Shop所持アイテム（本人プロフィールのみ）
// =====================
async function refreshProfileShopInventory() {
    const area = document.getElementById("profileShopInventory");
    if (!currentUser?.docId || !area || !window.fs || !window.db) return;
    try {
        const snap = await fs.getDoc(fs.doc(db, "users", currentUser.docId));
        if (!snap.exists()) return;
        currentUser.shopInventory = snap.data().shopInventory || {};
        localStorage.setItem("user", JSON.stringify(currentUser));
        const items = [["粗品券", "consolationTickets"], ["Y/N質問券", "ynQuestionTickets"], ["フリー質問券", "freeQuestionTickets"], ["命令券", "commandTickets"]];
        area.replaceChildren();
        items.forEach(([label, key]) => {
            const row = document.createElement("div"); row.className = "profileShopInventoryRow";
            const name = document.createElement("span"); name.textContent = label;
            const count = document.createElement("strong");
            const value = Number(currentUser.shopInventory[key] || 0);
            count.textContent = (Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0).toLocaleString("ja-JP") + "枚";
            row.append(name, count); area.appendChild(row);
        });
    } catch (error) { console.error("所持アイテムの取得に失敗:", error); area.textContent = "所持アイテムを読み込めませんでした。"; }
}

// =====================
// プロフィール表示
// =====================
function renderProfile() {
    try {
        const el = document.getElementById("profileInfo");
        if (!el || !currentUser) return;

        const badgeHtml = getRoleBadge(currentUser.role);
        el.innerHTML = `
            <div class="profilePhotoEditor">
                <div id="profileAvatarPreview" class="profileAvatarPreview"></div>
                <label class="profilePhotoButton" for="profilePhotoInput">プロフィール画像を変更</label>
                <p class="profilePhotoHint">JPEG・PNG・WebP／5MBまで</p>
            </div>
            <p style="font-size: 16px; margin: 8px 0;"><b>ID:</b> ${currentUser.accountId}</p>
            <p style="font-size: 16px; margin: 8px 0; display: flex; align-items: center;">
                <b>名前:</b> <span style="margin-left: 6px;">${currentUser.nickname}</span> ${badgeHtml}
            </p>
            <p style="font-size: 16px; margin: 8px 0;"><b>所持Gem:</b> <span id="profileGemBalance">${Number(currentUser.gem || 0).toLocaleString("ja-JP")} Gem</span></p>
            <section class="profileItemInventory"><h3>所持アイテム</h3><div id="profileShopInventory" class="profileShopInventory"><p>読み込み中...</p></div><p class="profileInventoryNotice">注意事項：金銭的な利益を目的とする内容、または法令に抵触するおそれのある命令・質問は禁止されています。また、命令券を使用する場合は、関係者全員の同意が必要です。同意が得られていない場合、命令は実行できません。</p></section>
            <p style="font-size: 16px; margin: 8px 0;"><b>権限:</b> ${currentUser.role || "user"}</p>
            <button id="logoutBtn" style="background-color: #ff4d4d; color: white; border: none; padding: 12px 20px; border-radius: 6px; font-size: 16px; font-weight: bold; cursor: pointer; width: 100%; margin-top: 20px; transition: background-color 0.2s;">
                ログアウト
            </button>
        `;

        const avatarPreview=document.getElementById("profileAvatarPreview");
        if(avatarPreview) avatarPreview.replaceWith(createProfileAvatar(currentUser.profileImage,currentUser.nickname,"profileAvatarPreview"));
        setupProfilePhotoPicker();

        refreshProfileShopInventory();

        const logoutBtn = document.getElementById("logoutBtn");
        if (logoutBtn) {
            logoutBtn.onmouseenter = () => logoutBtn.style.backgroundColor = "#e60000";
            logoutBtn.onmouseleave = () => logoutBtn.style.backgroundColor = "#ff4d4d";
            
            logoutBtn.onclick = () => {
                if (confirm("本当にログアウトしますか？")) {
                    localStorage.removeItem("user");
                    currentUser = null;
                    alert("ログアウトしました。");
                    window.location.reload();
                }
            };
        }
    } catch (e) {
        console.error("プロフィールレンダリングエラー:", e);
    }
}


let profilePhotoPickerReady=false;
let profileCropState=null;

function closeProfileCropper() {
    const modal=document.getElementById("profileCropModal");
    if(modal) modal.remove();
    if(profileCropState?.imageUrl) URL.revokeObjectURL(profileCropState.imageUrl);
    profileCropState=null;
}

function openProfileCropper(file) {
    closeProfileCropper();
    const imageUrl=URL.createObjectURL(file);
    const modal=document.createElement("div");
    modal.id="profileCropModal";
    modal.className="profileCropModal";
    modal.innerHTML=[
        '<div class="profileCropBackdrop"></div>',
        '<section class="profileCropDialog" role="dialog" aria-modal="true" aria-labelledby="profileCropTitle">',
        '<div class="profileCropHeader"><div><h3 id="profileCropTitle">プロフィール画像を調整</h3><p>写真をドラッグして位置を調整できます。</p></div><button type="button" class="profileCropClose" aria-label="閉じる">×</button></div>',
        '<div class="profileCropViewport"><img class="profileCropImage" alt="切り抜き位置の調整"></div>',
        '<label class="profileCropZoomLabel" for="profileCropZoom"><span>拡大・縮小</span><input id="profileCropZoom" type="range" min="1" max="3" step="0.01" value="1"></label>',
        '<div class="profileCropActions"><button type="button" class="profileCropReset">リセット</button><div><button type="button" class="profileCropCancel">キャンセル</button><button type="button" class="profileCropSave">この範囲で保存</button></div></div>',
        '<p class="profileCropHint">円形のアイコンとして表示されます。</p></section>'
    ].join("");
    document.body.appendChild(modal);
    const viewport=modal.querySelector(".profileCropViewport");
    const image=modal.querySelector(".profileCropImage");
    const zoom=modal.querySelector("#profileCropZoom");
    profileCropState={file,imageUrl,image,viewport,baseWidth:0,baseHeight:0,offsetX:0,offsetY:0,zoom:1,dragging:false,pointerX:0,pointerY:0};

    function clampCropOffsets() {
        const state=profileCropState;
        if(!state) return;
        const size=state.viewport.clientWidth;
        state.offsetX=Math.min(0,Math.max(size-state.baseWidth*state.zoom,state.offsetX));
        state.offsetY=Math.min(0,Math.max(size-state.baseHeight*state.zoom,state.offsetY));
    }
    function updateProfileCropPosition() {
        const state=profileCropState;
        if(!state) return;
        const size=state.viewport.clientWidth;
        const width=state.baseWidth*state.zoom;
        const height=state.baseHeight*state.zoom;
        clampCropOffsets();
        state.image.style.width=width+"px";
        state.image.style.height=height+"px";
        state.image.style.left=((size-width)/2+state.offsetX)+"px";
        state.image.style.top=((size-height)/2+state.offsetY)+"px";
    }
    image.onload=()=>{
        const size=viewport.clientWidth;
        const scale=Math.max(size/image.naturalWidth,size/image.naturalHeight);
        profileCropState.baseWidth=image.naturalWidth*scale;
        profileCropState.baseHeight=image.naturalHeight*scale;
        updateProfileCropPosition();
    };
    image.src=imageUrl;

    zoom.addEventListener("input",()=>{
        const state=profileCropState;
        if(!state) return;
        const ratio=Number(zoom.value)/state.zoom;
        state.zoom=Number(zoom.value);
        state.offsetX*=ratio;
        state.offsetY*=ratio;
        updateProfileCropPosition();
    });
    modal.querySelector(".profileCropReset").addEventListener("click",()=>{
        if(!profileCropState) return;
        profileCropState.zoom=1;
        profileCropState.offsetX=0;
        profileCropState.offsetY=0;
        zoom.value="1";
        updateProfileCropPosition();
    });
    modal.querySelector(".profileCropClose").addEventListener("click",closeProfileCropper);
    modal.querySelector(".profileCropCancel").addEventListener("click",closeProfileCropper);
    modal.querySelector(".profileCropBackdrop").addEventListener("click",closeProfileCropper);
    image.addEventListener("pointerdown",event=>{
        if(!profileCropState) return;
        profileCropState.dragging=true;
        profileCropState.pointerX=event.clientX;
        profileCropState.pointerY=event.clientY;
        image.setPointerCapture(event.pointerId);
    });
    image.addEventListener("pointermove",event=>{
        const state=profileCropState;
        if(!state?.dragging) return;
        state.offsetX+=event.clientX-state.pointerX;
        state.offsetY+=event.clientY-state.pointerY;
        state.pointerX=event.clientX;
        state.pointerY=event.clientY;
        updateProfileCropPosition();
    });
    const stopDragging=()=>{if(profileCropState) profileCropState.dragging=false;};
    image.addEventListener("pointerup",stopDragging);
    image.addEventListener("pointercancel",stopDragging);

    modal.querySelector(".profileCropSave").addEventListener("click",async event=>{
        const state=profileCropState;
        if(!state||!state.image.naturalWidth) return;
        const saveButton=event.currentTarget;
        saveButton.disabled=true;
        saveButton.textContent="準備中…";
        try {
            const size=state.viewport.clientWidth;
            const width=state.baseWidth*state.zoom;
            const left=(size-width)/2+state.offsetX;
            const top=(size-state.baseHeight*state.zoom)/2+state.offsetY;
            const scale=width/state.image.naturalWidth;
            const sourceX=Math.max(0,-left/scale);
            const sourceY=Math.max(0,-top/scale);
            const sourceSize=size/scale;
            const canvas=document.createElement("canvas");
            canvas.width=512;
            canvas.height=512;
            canvas.getContext("2d").drawImage(state.image,sourceX,sourceY,sourceSize,sourceSize,0,0,512,512);
            const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/jpeg",0.92));
            if(!blob) throw new Error("画像を加工できませんでした。");
            const croppedFile=new File([blob],"say-profile.jpg",{type:"image/jpeg"});
            if(croppedFile.size>PHOTO_MAX_BYTES) throw new Error("調整後の画像が5MBを超えています。");
            closeProfileCropper();
            await saveProfilePhoto(croppedFile);
        } catch(error) {
            console.error("プロフィール画像の調整エラー:",error);
            alert(error.message||"画像を調整できませんでした。");
            saveButton.disabled=false;
            saveButton.textContent="この範囲で保存";
        }
    });
}

async function saveProfilePhoto(file) {
    const button=document.querySelector(".profilePhotoButton");
    if(button){button.textContent="アップロード中…";button.style.pointerEvents="none";}
    try {
        const uploaded=await uploadPhotoToCloudinary(file);
        await fs.updateDoc(fs.doc(db,"users",currentUser.docId),{profileImage:uploaded});
        currentUser.profileImage=uploaded;
        localStorage.setItem("user",JSON.stringify(currentUser));
        await updateExistingPostAvatars(uploaded);
        updateTopRight();
        if(typeof dmCachedUsers!=="undefined") {
            dmCachedUsers=dmCachedUsers.map(user=>user.id===currentUser.docId?{...user,profileImage:uploaded}:user);
            renderDmUserList();
        }
        alert("プロフィール画像を更新しました。");
    } catch(error) {
        console.error("プロフィール画像更新エラー:",error);
        alert(error.message||"プロフィール画像を更新できませんでした。");
    } finally {
        if(button){button.textContent="プロフィール画像を変更";button.style.pointerEvents="";}
    }
}

async function updateExistingPostAvatars(profileImage) {
    try {
        const snapshot=await fs.getDocs(fs.collection(db,"posts"));
        const updates=[];
        snapshot.forEach(postDoc=>{
            if(postDoc.data().authorId===currentUser.docId) {
                updates.push(fs.updateDoc(fs.doc(db,"posts",postDoc.id),{profileImage}));
            }
        });
        await Promise.all(updates);
    } catch(error) {
        console.warn("過去の投稿へのプロフィール画像反映を一部完了できませんでした:",error);
    }
}

function setupProfilePhotoPicker() {
    const input=document.getElementById("profilePhotoInput");
    if(!input||profilePhotoPickerReady) return;
    profilePhotoPickerReady=true;
    input.addEventListener("change",()=>{
        const file=input.files&&input.files[0];
        input.value="";
        if(!file) return;
        if(!PHOTO_TYPES.includes(file.type)){alert("JPEG・PNG・WebP形式の画像を選んでください。");return;}
        if(file.size>PHOTO_MAX_BYTES){alert("画像は5MB以内にしてください。");return;}
        openProfileCropper(file);
    });
}


let activeMiniGame = "slot";
let cruneChatOpen = false;
function toggleCruneChat() {
    if (activeMiniGame !== "crune") return;
    cruneChatOpen = !cruneChatOpen;
    const gamePage = document.getElementById("gamePage");
    const chat = document.getElementById("say-crune-chat");
    const toggle = document.getElementById("cruneChatToggle");
    if (gamePage) gamePage.classList.toggle("chat-open", cruneChatOpen);
    if (chat) chat.hidden = !cruneChatOpen;
    if (toggle) {
        toggle.textContent = cruneChatOpen ? "チャットを閉じる" : "チャットを表示";
        toggle.setAttribute("aria-pressed", String(cruneChatOpen));
    }
    if (cruneChatOpen) window.dispatchEvent(new Event("say:crune-chat-open"));
}
function switchMiniGame(game) {
    if (game !== "slot" && game !== "crune") return;
    activeMiniGame = game;
    const slotMount = document.getElementById("slotGameMount");
    const frame = document.getElementById("miniGameFrame");
    const cruneChat = document.getElementById("say-crune-chat");
    const slotTab = document.getElementById("sidebarSlotButton");
    const cruneTab = document.getElementById("sidebarCruneButton");
    if (slotMount) slotMount.hidden = game !== "slot";
    if (frame) frame.hidden = game !== "crune";
    const gamePage = document.getElementById("gamePage");
    if (gamePage) {
        gamePage.classList.toggle("is-crune-layout", game === "crune");
        gamePage.classList.remove("chat-open");
    }
    cruneChatOpen = false;
    if (cruneChat) cruneChat.hidden = true;
    const chatToggle = document.getElementById("cruneChatToggle");
    if (chatToggle) {
        chatToggle.hidden = game !== "crune";
        chatToggle.textContent = "チャットを表示";
        chatToggle.setAttribute("aria-pressed", "false");
    }
    if (frame && game === "crune" && !frame.src.endsWith("pachinko/index.html?embedded=1")) {
        frame.src = "pachinko/index.html?embedded=1";
    }
    if (slotTab) {
        const active = game === "slot";
        slotTab.classList.toggle("is-active", active);
        slotTab.setAttribute("aria-selected", String(active));
    }
    if (cruneTab) {
        const active = game === "crune";
        cruneTab.classList.toggle("is-active", active);
        cruneTab.setAttribute("aria-selected", String(active));
    }
}

// =====================
// ゲームメニュー
// =====================
function toggleGameSubmenu() {
    if (!currentUser?.docId) { alert("ゲームをプレイするにはログインしてください。"); return; }
    const submenu = document.getElementById("gameSubmenu");
    const toggle = document.getElementById("gameMenuToggle");
    if (!submenu || !toggle) return;
    const expanded = toggle.getAttribute("aria-expanded") === "true";
    submenu.hidden = expanded;
    toggle.setAttribute("aria-expanded", String(!expanded));
    toggle.classList.toggle("is-expanded", !expanded);
}

function openMiniGame(game) {
    if (!currentUser?.docId) { alert("ゲームをプレイするにはログインしてください。"); showPage("accountPage"); return; }
    if (game !== "slot" && game !== "crune") return;
    const submenu = document.getElementById("gameSubmenu");
    const toggle = document.getElementById("gameMenuToggle");
    if (submenu) submenu.hidden = false;
    if (toggle) {
        toggle.setAttribute("aria-expanded", "true");
        toggle.classList.add("is-expanded");
    }
    showPage("gamePage");
    switchMiniGame(game);
}

// =====================
// ページ切替
// =====================
function showPage(id) {
    if (id === "gemShopPage" && !currentUser?.docId) { alert("Gem Shopを利用するにはログインしてください。"); id = "accountPage"; }
    if (id === "gamePage" && !currentUser?.docId) { alert("ゲームをプレイするにはログインしてください。"); id = "accountPage"; }
    if(id!=="dmPage") {
        stopDmTyping();
        if(dmTypingUnsubscribe){dmTypingUnsubscribe();dmTypingUnsubscribe=null;}
    }
    document.body.classList.toggle("game-page-active", id === "gamePage");
    if (id !== "gamePage") {
        const gamePage = document.getElementById("gamePage");
        if (gamePage) gamePage.classList.remove("is-crune-layout");
        const cruneChat = document.getElementById("say-crune-chat");
        if (cruneChat) cruneChat.hidden = true;
        const chatToggle = document.getElementById("cruneChatToggle");
        if (chatToggle) chatToggle.hidden = true;
    }
    document.querySelectorAll(".page").forEach(page => {
        page.style.display = "none";
    });

    const target = document.getElementById(id);
    if (target) {
        target.style.display = "block";
    }

}

// =====================
// Enterキーで投稿
// =====================
document.addEventListener("DOMContentLoaded", () => {
    const input = document.getElementById("postInput");
    if (!input) return;

    input.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            addPost();
        }
    });
});

// =====================
// グローバル公開
// =====================
window.SayIsLoggedIn = () => !!currentUser?.docId;
window.refreshProfileShopInventory = refreshProfileShopInventory;
window.addPost = addPost;
window.register = register;
window.login = login;
window.continueAccount = continueAccount;
window.createAccount = createAccount;
window.resetAccountFlow = resetAccountFlow;
window.backToAccountDetails = backToAccountDetails;
window.showPage = showPage;
window.toggleGameSubmenu = toggleGameSubmenu;
window.openMiniGame = openMiniGame;
window.searchPosts = searchPosts;

// =====================
// DM 試験版（dm-test ブランチ専用）
// =====================
let dmUnsubscribe = null;
let dmSelectedUserId = "";
let dmCachedUsers = [];
let dmMessages = [];
let selectedDmFile = null;
let selectedDmPreviewUrl = "";
let dmTypingUnsubscribe = null;
let dmTypingTimer = null;
let dmTypingLastWrite = 0;
let dmTypingActive = false;
const dmReadPending = new Set();

function openDmPage() {
    showPage("dmPage");
    if (!currentUser) {
        const conversation = document.getElementById("dmConversation");
        if (conversation) conversation.textContent = "DMを使うにはログインしてください。";
        return;
    }
    loadDmUsers();
    if (!dmUnsubscribe) subscribeDmMessages();
}

async function loadDmUsers() {
    const select = document.getElementById("dmRecipient");
    if (!select) return;
    if (!currentUser) {
        select.innerHTML = '<option value="">ログインしてください</option>';
        return;
    }
    select.innerHTML = '<option value="">ユーザーを読み込み中...</option>';
    try {
        const snap = await fs.getDocs(fs.collection(db, "users"));
        dmCachedUsers = [];
        snap.forEach(userDoc => {
            const user = userDoc.data();
            if (userDoc.id !== currentUser.docId) {
                dmCachedUsers.push({id:userDoc.id,accountId:String(user.accountId||""),nickname:String(user.nickname||"名無し"),profileImage:user.profileImage||null});
            }
        });
        dmCachedUsers.sort((a,b)=>a.nickname.localeCompare(b.nickname,"ja"));
        select.replaceChildren();
        const placeholder=document.createElement("option");
        placeholder.value="";
        placeholder.textContent=dmCachedUsers.length?"送信先を選択":"ほかのユーザーはいません";
        select.appendChild(placeholder);
        dmCachedUsers.forEach(user=>{
            const option=document.createElement("option");
            option.value=user.id;
            option.textContent=user.nickname+(user.accountId?" (@"+user.accountId+")":"");
            select.appendChild(option);
        });
        if(dmSelectedUserId&&dmCachedUsers.some(user=>user.id===dmSelectedUserId)) select.value=dmSelectedUserId;
        else { dmSelectedUserId=""; select.value=""; }
        subscribeDmTyping();
        renderDmUserList();
        renderDmConversation();
    } catch(error) {
        console.error("DMユーザー取得エラー:",error);
        select.innerHTML='<option value="">ユーザーを読み込めませんでした</option>';
    }
}

function renderDmUserList() {
    const list=document.getElementById("dmUserList");
    if(!list) return;
    list.replaceChildren();
    if(!dmCachedUsers.length) {
        const empty=document.createElement("p");
        empty.className="dmListHint";
        empty.textContent="ほかのユーザーはいません";
        list.appendChild(empty);
        return;
    }
    dmCachedUsers.forEach(user=>{
        const button=document.createElement("button");
        button.type="button";
        button.className="dmUserItem"+(user.id===dmSelectedUserId?" isActive":"");
        button.setAttribute("aria-pressed",user.id===dmSelectedUserId?"true":"false");
        const avatar=createProfileAvatar(user.profileImage,user.nickname,"dmUserAvatar");
        const details=document.createElement("span");
        details.className="dmUserDetails";
        const name=document.createElement("span");
        name.className="dmUserName";
        name.textContent=user.nickname||"名無し";
        const account=document.createElement("span");
        account.className="dmUserAccount";
        account.textContent=user.accountId?"@"+user.accountId:"SAY";
        details.append(name,account);
        button.append(avatar,details);
        button.addEventListener("click",()=>{
            const select=document.getElementById("dmRecipient");
            if(select) select.value=user.id;
            stopDmTyping();
            dmSelectedUserId=user.id;
            subscribeDmTyping();
            renderDmUserList();
            renderDmConversation();
            document.getElementById("dmPage")?.classList.add("dmHasSelection");
            document.getElementById("dmMessageInput")?.focus();
        });
        list.appendChild(button);
    });
}

function dmTypingDocId(fromId,toId) {
    return String(fromId)+"_"+String(toId);
}
async function writeDmTyping(active,recipientId=dmSelectedUserId) {
    if(!currentUser?.docId||!recipientId) return;
    try {
        await fs.setDoc(fs.doc(db,"dmTyping",dmTypingDocId(currentUser.docId,recipientId)),{
            fromId:currentUser.docId,toId:recipientId,active:Boolean(active),
            expiresAt:active?Date.now()+5000:0,updatedAt:fs.serverTimestamp()
        });
    } catch(error) { console.warn("DM入力状態を更新できませんでした:",error); }
}
function stopDmTyping() {
    if(dmTypingTimer) clearTimeout(dmTypingTimer);
    dmTypingTimer=null;
    if(dmTypingActive){dmTypingActive=false;writeDmTyping(false);}
}
function handleDmTyping() {
    if(!currentUser?.docId||!dmSelectedUserId) return;
    dmTypingActive=true;
    const now=Date.now();
    if(now-dmTypingLastWrite>=2000){dmTypingLastWrite=now;writeDmTyping(true);}
    if(dmTypingTimer) clearTimeout(dmTypingTimer);
    dmTypingTimer=setTimeout(()=>{
        dmTypingTimer=null;
        if(dmTypingActive){dmTypingActive=false;writeDmTyping(false);}
    },1500);
}
function subscribeDmTyping() {
    if(dmTypingUnsubscribe){dmTypingUnsubscribe();dmTypingUnsubscribe=null;}
    const status=document.getElementById("dmActiveStatus");
    if(status){status.textContent="";status.hidden=true;}
    if(!currentUser?.docId||!dmSelectedUserId) return;
    const peerId=dmSelectedUserId;
    dmTypingUnsubscribe=fs.onSnapshot(fs.doc(db,"dmTyping",dmTypingDocId(peerId,currentUser.docId)),snapshot=>{
        const data=snapshot.exists()?snapshot.data():null;
        const active=Boolean(data&&data.active&&Number(data.expiresAt)>Date.now());
        const peer=dmCachedUsers.find(user=>user.id===peerId);
        if(status){status.textContent=active?(peer?.nickname||"User")+" is typing...":"";status.hidden=!active;}
    },error=>console.warn("DM入力状態を受信できませんでした:",error));
}
function markDmMessagesAsRead(conversation) {
    if(!currentUser?.docId||!dmSelectedUserId) return;
    conversation.forEach(message=>{
        if(message.toId!==currentUser.docId||message.fromId!==dmSelectedUserId||message.readAt||dmReadPending.has(message.id)) return;
        dmReadPending.add(message.id);
        fs.updateDoc(fs.doc(db,"dmMessages",message.id),{readAt:fs.serverTimestamp()})
            .catch(error=>console.warn("DM既読状態を更新できませんでした:",error))
            .finally(()=>dmReadPending.delete(message.id));
    });
}
function subscribeDmMessages() {
    if(dmUnsubscribe||!currentUser) return;
    try {
        const q=fs.query(fs.collection(db,"dmMessages"),fs.orderBy("createdAt","desc"),fs.limit(100));
        dmUnsubscribe=fs.onSnapshot(q,snapshot=>{
            dmMessages=[];
            snapshot.forEach(messageDoc=>dmMessages.push({id:messageDoc.id,...messageDoc.data()}));
            renderDmConversation();
        },error=>{
            console.error("DM受信エラー:",error);
            const area=document.getElementById("dmConversation");
            if(area) area.textContent="メッセージを読み込めませんでした。";
        });
    } catch(error) {
        console.error("DM初期化エラー:",error);
    }
}

function renderDmConversation() {
    const area=document.getElementById("dmConversation");
    const select=document.getElementById("dmRecipient");
    if(!area||!currentUser) return;
    if(select&&select.value!==dmSelectedUserId) dmSelectedUserId=select.value;
    area.replaceChildren();
    if(!dmSelectedUserId) {
        const empty=document.createElement("p");
        empty.className="dmEmpty";
        empty.textContent="送信先を選ぶと会話が表示されます。";
        area.appendChild(empty);
        return;
    }
    const selected=dmCachedUsers.find(user=>user.id===dmSelectedUserId);
    if(!selected) {
        area.textContent="送信先が見つかりません。ユーザーを再読み込みしてください。";
        return;
    }
    const activeName=document.getElementById("dmActiveName");
    if(activeName) activeName.textContent=selected.nickname||"名無し";
    const activeAvatar=document.querySelector("#dmPage .dmActiveAvatar");
    if(activeAvatar) {
        const nextAvatar=createProfileAvatar(selected.profileImage,selected.nickname,"dmActiveAvatar");
        activeAvatar.replaceWith(nextAvatar);
    }
    document.getElementById("dmPage")?.classList.add("dmHasSelection");
    renderDmUserList();
    const conversation=dmMessages.filter(message=>
        (message.fromId===currentUser.docId&&message.toId===dmSelectedUserId)||
        (message.fromId===dmSelectedUserId&&message.toId===currentUser.docId)
    ).reverse();
    markDmMessagesAsRead(conversation);
    const latestReadMessageId=[...conversation].reverse().find(message=>
        message.fromId===currentUser.docId&&message.readAt
    )?.id||"";
    if(!conversation.length) {
        const empty=document.createElement("p");
        empty.className="dmEmpty";
        empty.textContent=selected.nickname+" さんとのメッセージはまだありません。";
        area.appendChild(empty);
        return;
    }
    conversation.forEach(message=>{
        const bubble=document.createElement("div");
        bubble.className="dmBubble"+(message.fromId===currentUser.docId?" dmMine":" dmTheirs");
        const sender=document.createElement("div");
        sender.className="dmSender";
        sender.textContent=message.fromNickname||"名無し";
        if(message.image&&message.image.url) {
            const imageButton=document.createElement("button");
            imageButton.type="button";
            imageButton.className="dmPhotoMessage";
            imageButton.dataset.photoUrl=message.image.url;
            imageButton.setAttribute("aria-label","写真を拡大表示");
            const image=document.createElement("img");
            image.src=message.image.url;
            image.alt="DMで送信された写真";
            image.loading="lazy";
            imageButton.appendChild(image);
            bubble.appendChild(imageButton);
        }
        bubble.appendChild(sender);
        if(message.text) {
            const body=document.createElement("div");
            body.className="dmBody";
            body.textContent=message.text;
            bubble.appendChild(body);
        }
        const time=document.createElement("div");
        time.className="dmTime";
        if(message.createdAt&&typeof message.createdAt.toDate==="function") {
            time.textContent=message.createdAt.toDate().toLocaleString("ja-JP",{dateStyle:"short",timeStyle:"short"});
        } else time.textContent="送信直後";
        bubble.appendChild(time);
        if(message.id===latestReadMessageId) {
            const receipt=document.createElement("div");
            receipt.className="dmReadReceipt";
            receipt.textContent="Read";
            bubble.appendChild(receipt);
        }
        area.appendChild(bubble);
    });
    area.scrollTop=area.scrollHeight;
}

function updateDmPhotoPreview() {
    const preview=document.getElementById("dmPhotoPreview");
    if(!preview) return;
    preview.replaceChildren();
    if(!selectedDmFile||!selectedDmPreviewUrl) return;
    const item=document.createElement("div");
    item.className="photoPreviewItem dmPhotoPreviewItem";
    const image=document.createElement("img");
    image.src=selectedDmPreviewUrl;
    image.alt="送信する写真のプレビュー";
    const remove=document.createElement("button");
    remove.type="button";
    remove.className="photoPreviewRemove";
    remove.textContent="×";
    remove.setAttribute("aria-label","この写真を外す");
    remove.addEventListener("click",clearDmPhoto);
    item.append(image,remove);
    preview.appendChild(item);
}

function clearDmPhoto() {
    if(selectedDmPreviewUrl) URL.revokeObjectURL(selectedDmPreviewUrl);
    selectedDmFile=null;
    selectedDmPreviewUrl="";
    const input=document.getElementById("dmPhotoInput");
    if(input) input.value="";
    updateDmPhotoPreview();
}

function setupDmPhotoPicker() {
    const input=document.getElementById("dmPhotoInput");
    if(!input||input.dataset.ready) return;
    input.dataset.ready="1";
    input.addEventListener("change",()=>{
        const file=input.files&&input.files[0];
        if(!file) return;
        if(!PHOTO_TYPES.includes(file.type)) {
            alert("JPEG・PNG・WebP形式の写真を選んでください。");
            input.value="";
            return;
        }
        if(file.size>PHOTO_MAX_BYTES) {
            alert("写真は1枚5MB以内にしてください。");
            input.value="";
            return;
        }
        if(selectedDmPreviewUrl) URL.revokeObjectURL(selectedDmPreviewUrl);
        selectedDmFile=file;
        selectedDmPreviewUrl=URL.createObjectURL(file);
        input.value="";
        updateDmPhotoPreview();
    });
}

async function sendDirectMessage() {
    if(!currentUser||!currentUser.docId) {alert("DMを送るにはログインしてください。");return;}
    const select=document.getElementById("dmRecipient");
    const input=document.getElementById("dmMessageInput");
    if(!select||!input) return;
    const recipientId=select.value;
    const text=input.value.trim();
    const photoFile=selectedDmFile;
    if(!recipientId) {alert("送信先を選択してください。");return;}
    if(!text&&!photoFile) {alert("メッセージまたは写真を入力してください。");return;}
    if(text.length>2000) {alert("メッセージは2,000文字以内にしてください。");return;}
    const recipient=dmCachedUsers.find(user=>user.id===recipientId);
    if(!recipient) {alert("送信先を再読み込みしてください。");return;}
    const button=document.getElementById("dmSendBtn");
    if(button) button.disabled=true;
    stopDmTyping();
    try {
        let uploadedImage=null;
        if(photoFile) uploadedImage=await uploadPhotoToCloudinary(photoFile);
        await fs.addDoc(fs.collection(db,"dmMessages"),{
            fromId:currentUser.docId,
            fromAccountId:currentUser.accountId||"",
            fromNickname:currentUser.nickname||"名無し",
            fromProfileImage:currentUser.profileImage||null,
            toId:recipientId,
            toAccountId:recipient.accountId,
            toNickname:recipient.nickname,
            toProfileImage:recipient.profileImage||null,
            text,
            ...(uploadedImage?{image:uploadedImage}:{}),
            createdAt:fs.serverTimestamp()
        });
        input.value="";
        clearDmPhoto();
    } catch(error) {
        console.error("DM送信エラー:",error);
        alert("送信できませんでした。通信状況やCloudinary・Firestoreの設定を確認してください。");
    } finally {
        if(button) button.disabled=false;
    }
}

document.addEventListener("DOMContentLoaded",()=>{
    const select=document.getElementById("dmRecipient");
    const input=document.getElementById("dmMessageInput");
    setupDmPhotoPicker();
    if(select) select.addEventListener("change",()=>{
        stopDmTyping();dmSelectedUserId=select.value;subscribeDmTyping();renderDmUserList();renderDmConversation();
    });
    const mobileBack=document.getElementById("dmMobileBack");
    if(mobileBack) mobileBack.addEventListener("click",()=>{
        stopDmTyping();
        if(dmTypingUnsubscribe){dmTypingUnsubscribe();dmTypingUnsubscribe=null;}
        document.getElementById("dmPage")?.classList.remove("dmHasSelection");
    });
    if(input) {
        input.addEventListener("input",handleDmTyping);
        input.addEventListener("blur",stopDmTyping);
        input.addEventListener("keydown",event=>{
            if(event.key==="Enter"&&!event.shiftKey){event.preventDefault();sendDirectMessage();}
        });
    }
    window.addEventListener("pagehide",stopDmTyping);
});


// =====================
// サイト全体のフォント選択・プレビュー
// =====================
(() => {
    const STORAGE_KEY = "say-font-family";
    const DEFAULT_FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", "Yu Gothic UI", Meiryo, sans-serif';
    const modal = () => document.getElementById("fontPickerModal");
    const select = () => document.getElementById("fontPickerSelect");
    const sample = () => document.getElementById("fontPickerSample");
    const currentLabel = () => document.getElementById("fontPickerCurrent");

    function familyStack(name) {
        return '"' + name.replace(/"/g, "") + '", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    }
    function applyFont(name, save) {
        const family = name ? familyStack(name) : DEFAULT_FONT;
        document.documentElement.style.setProperty("--say-font-family", family);
        if (save) {
            try {
                if (name) localStorage.setItem(STORAGE_KEY, name);
                else localStorage.removeItem(STORAGE_KEY);
            } catch (error) {
                console.warn("フォント設定を保存できませんでした:", error);
            }
        }
        if (currentLabel()) currentLabel().textContent = name || "標準フォント";
    }
    function previewFont(name) {
        if (sample()) sample().style.fontFamily = name ? familyStack(name) : DEFAULT_FONT;
        if (currentLabel()) currentLabel().textContent = name || "標準フォント";
    }
    function openPicker() {
        const panel = modal();
        if (!panel) return;
        let saved = "";
        try { saved = localStorage.getItem(STORAGE_KEY) || ""; } catch (error) {}
        if (select()) select().value = saved;
        previewFont(saved);
        panel.hidden = false;
        panel.setAttribute("aria-hidden", "false");
        document.body.style.overflow = "hidden";
        if (select()) select().focus();
    }
    function closePicker() {
        const panel = modal();
        if (!panel) return;
        panel.hidden = true;
        panel.setAttribute("aria-hidden", "true");
        document.body.style.overflow = "";
        let saved = "";
        try { saved = localStorage.getItem(STORAGE_KEY) || ""; } catch (error) {}
        applyFont(saved, false);
        const opener = document.getElementById("fontPickerOpen");
        if (opener) opener.focus();
    }

    document.addEventListener("DOMContentLoaded", () => {
        let saved = "";
        try { saved = localStorage.getItem(STORAGE_KEY) || ""; } catch (error) {}
        applyFont(saved, false);

        const opener = document.getElementById("fontPickerOpen");
        const picker = select();
        const done = document.getElementById("fontPickerDone");
        const reset = document.getElementById("fontPickerReset");
        if (opener) opener.addEventListener("click", openPicker);
        if (picker) picker.addEventListener("change", () => {
            previewFont(picker.value);
            applyFont(picker.value, false);
        });
        if (done) done.addEventListener("click", () => {
            applyFont(picker ? picker.value : "", true);
            closePicker();
        });
        if (reset) reset.addEventListener("click", () => {
            if (picker) picker.value = "";
            previewFont("");
            applyFont("", true);
        });
        document.querySelectorAll("[data-font-close]").forEach(button => {
            button.addEventListener("click", closePicker);
        });
        document.addEventListener("keydown", event => {
            if (event.key === "Escape" && modal() && !modal().hidden) closePicker();
        });
    });
})();


// ==========================================
// GitHub連携：装備品管理（オーナー用）
// ==========================================
function isEquipmentOwner() {
    return !!currentUser && String(currentUser.role || "").toLowerCase() === "owner";
}

function updateEquipmentAdminAccess() {
    const button = document.getElementById("equipmentAdminMenuBtn");
    if (button) button.style.display = isEquipmentOwner() ? "block" : "none";
}

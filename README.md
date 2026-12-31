# 中文

## 全心日記 — 網站與管理後台

日記 App「全心日記」的網站（首頁、使用者條款、隱私權政策、APK 下載）與管理後台。純靜態網頁，部署在 GitHub Pages。這份文件分成兩個獨立的部分，請依需求閱讀：

- **[專案報告](#專案報告)**：網站有哪些頁面、後台怎麼登入、為什麼這樣設計。
- **[架設 SOP](#架設-sop)**：在本機預覽、部署到 GitHub Pages、設定值。

這兩部分刻意分開，不要交叉閱讀；報告是背景知識，SOP 是操作手冊。

---

## 專案報告

### 這是什麼

| 頁面 | 內容 |
|---|---|
| `index.html` | 首頁：App 介紹、「你的日記只在你手上」、下載、字體（App 提供的字體與各自的來源，授權要求標示來源的字體在這裡照原文標示）。上方的頁籤可以在同一頁切換到使用者條款、隱私權政策（網址會帶 `?doc=terms` / `?doc=privacy`，可以直接分享）。「看我的日記」連到 `cloud.html`。右上角的 Google 登入給管理員用，登入後才出現「管理後台」的入口。 |
| `legal.html?doc=terms` / `privacy` | 條款與政策的單獨頁面，內容和首頁頁籤是同一份。Google 同意畫面連的是這個網址，所以保留。 |
| `cloud.html` | 看雲端的日記：使用者用 Google 登入，瀏覽器直接讀他自己的雲端硬碟，顯示 App 備份在那裡的日記。只能看，不能改；不經過後端。 |
| `admin.html` | 管理後台，六個分頁：字體（字體清單的編輯，包含每個字體的來源／授權說明；上傳字體檔、發布）、App 版本（強制更新門檻、原因、公告）、意見回饋、管理員、操作紀錄（誰在後台做了什麼、有沒有成功，只能看）、系統（快取與資料庫的版本、重新載入快取、登出所有裝置）。 |
| `moods/` | 心情的表情圖，檔名是心情的代號（`none.png` 是沒選心情），取自 Noto Color Emoji，授權在 `moods/OFL.txt`。跟 App 的 `assets/moods/` 是同一份。 |
| `demo/`、`demo-en/` | 首頁與管理後台的示範版（中文、英文），不連後端，見 [`demo/README.md`](demo/README.md)。 |

### 系統架構

```
all-mo-diary/                    ← meta repo，本機開發統一入口，本身不部署
├── all-mo-diary-app/            ← Flutter Android App
├── all-mo-diary-web/            ← 本 repo，部署到 GitHub Pages（純靜態 HTML/CSS/JS）
└── router-backend/              ← 共用後端（Render），全心日記的 API 掛在 /all-mo-diary 底下
```

沒有任何前端框架或建置流程，`.html`、`.css`、`.js` 直接交給 GitHub Pages。唯一的外部 script 是 Google Identity Services（Google 登入按鈕）；管理後台的資料都向後端的 `/api/admin/*` 讀寫。

### 前端的鎖只是方便，權限在後端

首頁只有管理員登入後才顯示「管理後台」的入口，但這只是方便，不是安全措施：任何人都能直接打開 `admin.html`（沒有登入狀態時會直接跳回首頁；登入只在首頁做，按「登出」也回到首頁）。真正的檢查在後端：`/api/admin/*` 每一個請求都要帶管理員的 session，後端每次都確認「這個 Email 現在還是不是管理員」。後端的 CORS 也只允許這個網站的網址呼叫。

### 看自己的備份：瀏覽器直接讀雲端硬碟

`cloud.html` 不需要後端：用 Google Identity Services 拿到一小時有效的授權之後，直接呼叫 Google Drive API，讀 App 的隱藏區（`amd_*`）與看得到的資料夾。讀法跟 App 一樣（同名的檔案用較新的、刪除的不顯示），所以 App 改了雲端的檔案格式時，`js/cloud.js` 要一起改。

- **只有讀取。** Google 沒有唯讀版的 `drive.appdata` 與 `drive.file`，拿到的授權其實也能寫入。所以整個網站只有 `js/drive.js` 的 `get()` 會連雲端硬碟，而且只送 GET。
- **登入撐得過關掉再打開，最多一小時。** Google 給沒有伺服器的網頁的授權就這麼長，也沒有辦法自己續期。授權與帳號存在 `localStorage`；過了一小時還記得是誰，使用者按一下「繼續」就好。由後端代為續期可以省掉這一下，但伺服器就會經手能讀寫使用者雲端硬碟的授權，所以不做。
- **登出不向 Google 撤銷授權。** 撤銷的是整個 Google Cloud 專案的授權，手機 App 的同步會跟著停掉。
- **讀到的內容只在記憶體**，不存進瀏覽器。內容一律當文字放進畫面，不組 HTML；頁面的安全政策只准連自己、Google 登入與雲端硬碟，就算混進奇怪的內容，也送不出去。
- 每一篇是一個小檔案，讀一個大約要一秒，所以同時讀 16 個，正在看的與最近的排前面，邊讀邊顯示。

### 登入：Google 的憑證只用一次

Google 的 ID token 大約一小時就過期，不能當長期憑證，否則後台開著超過一小時就會在操作中途失效。所以：

- 管理員登入時，網頁把 Google 的憑證送到後端，後端驗證後發一張我們自己的 session token；之後的請求都帶這張（`js/api.js`）。
- session token 存在這個瀏覽器的 `localStorage`，關掉分頁、重新整理、重開瀏覽器都還是登入狀態；滑動式有效期，連續 90 天沒用就過期，而且不論多常用，登入 180 天後都要重新登入。後端回 401 時才清掉，讓使用者重新登入。
- 首頁的 Google 登入，憑證也只送到後端確認是不是管理員，用完即丟。登入沒有成功時，不動已經存著的 session token：可能是另一個分頁剛登入的。
- 按「登出」時先清掉這個瀏覽器的 session token，再告訴後端，最多等 10 秒：後端沒有回應時，這個瀏覽器也不會還留著登入狀態。

### 下載點：APK 放在 App repo 的 GitHub Release

App 還沒上架 Google Play，首頁的「下載最新版全心日記」連到 `all-mo-diary-app` 的 GitHub Release：`v<版本號>` 這個 tag 上的 `all-mo-diary-<版本號>.apk`。網址由 `js/config.js` 的 `apkVersion` 組出來，所以發新版只要改一個值；`apkVersion` 空白時整個按鈕不顯示，不會出現連到不存在檔案的連結。上架後填 `playUrl`，首頁就改成「到 Google Play 下載」。

### 條款與政策和 App 內建的是同一份

`legal/*.md` 由 meta repo 的 `tools/sync_texts.sh` 從 App 的 `assets/texts/` 複製過來，網站與 App 不會說兩套話。不要直接改這裡的檔案，改 App 那份再複製。Markdown 由 `js/md.js` 轉成 HTML（只支援條款用到的語法：標題、段落、清單、表格、粗體、連結）。

### 慢回應不能蓋掉新畫面

後台每次讀取都拿一個編號，比較慢的舊回應晚回來時直接丟掉，不覆蓋比較新的畫面。字體上傳中的狀態記在模組層級（`uploading`），不記在畫面上：上傳期間任何編輯、發布、切換頁籤都會重畫字體清單，重畫後的那個字體仍然要顯示進度、不能再開第二次上傳。上傳請求的每一種結束方式（成功、網路錯誤、逾時、中斷）都會解除鎖定。

### 兩個人同時改，或同一個人連續改

- 「App 版本」與意見回饋的狀態、備註，只送出這次改過的欄位，並附上打開時的內容（`was`）。那個欄位已經被別人改成別的內容時，後端回 409、不儲存，畫面上打的字留著。沒動過的欄位不送，所以開著很久的頁面不會把舊的內容寫回去。
- 字體的每個欄位離開時各自儲存，照順序一個一個送；按「發布」會先等剛才的修改、新增與刪除都做完，有一個沒成功就不發布。同時送出的請求，到達的順序不一定，不排隊的話，舊的內容可能蓋掉新的，發布出去的清單也可能少了剛才的修改。
- 每存好一個，字體清單就用後端的資料整頁重畫。正在打字的欄位等離開了才重畫；還在存的修改、被拒絕的文字、「新增字體」還沒送出的內容，重畫之後放回原處。沒有存成功的文字用紅框標出來，改對了才不標；連不上後端的話，再離開一次那個欄位就會重試。勾選沒有存成功時，回到實際存著的樣子，不然看起來會像存好了。

### 強制更新要寫原因

手機的強制更新畫面會顯示「App 版本」裡寫的原因。把最低可用版本調高，或把原本的原因清掉，而存好之後原因會是空白時，儲存前再問一次。這只是提醒，後端不擋。

### 後端在休眠時

Render 免費方案閒置 15 分鐘會休眠，喚醒約一分鐘。所以第一次請求給 75 秒，連不上時顯示「可能正在喚醒」；後台打不開時保留登入狀態，重新整理即可重試，不會把管理員登出。

### 後台的版面：每個欄位都有名稱，窄螢幕不用左右捲動

- 意見回饋、管理員、操作紀錄在寬螢幕是表格。視窗寬度 880px 以下（五欄的操作紀錄開始放不下的寬度），每一列改排成一塊：最重要的那一欄在第一行，其餘各佔一行。表格硬塞進手機寬度時，不是要左右捲動，就是每一欄被擠到一個字一行。
- 意見回饋的版本與機型寫在描述的下面，不另外佔兩欄：描述是唯一的長文字，欄位越多它越窄。
- 字體清單不用表格，一個字體一塊，每個欄位上面寫名稱。一個字體有名稱、排序、有授權、停用、來源／授權說明、檔案；表格的格子裡放不下欄位名稱，也放不下好幾行的說明。
- 沒有空白的長字串（意見回饋裡的網址、很長的 Email、頁首的帳號）放不下時換行，不把整頁撐寬。
- 這些樣式只套在 `admin.html`（`<body class="console">`）。首頁與條款頁和後台共用同一份 `css/style.css`，維持比較窄的閱讀寬度與有格線的表格。

### 檔案結構

```
all-mo-diary-web/
├── index.html          首頁（介紹／條款／政策頁籤、下載、管理員登入）
├── legal.html          條款與政策的單獨頁面
├── admin.html          管理後台
├── cloud.html          看雲端的日記
├── css/style.css       全站樣式（跟著系統深淺色）
├── css/cloud.css       看備份那一頁的樣式
├── js/config.js        設定值（後端網址、Google 用戶端 ID、APK 版本、Google Play 網址）
├── js/api.js           呼叫後端、保存 session token、上傳檔案
├── js/home.js          首頁：頁籤、下載按鈕、管理員登入
├── js/admin.js         管理後台
├── js/md.js            Markdown → HTML
├── js/drive.js         登入與讀取雲端硬碟（只送 GET）
├── js/cloud_view.js    看備份那一頁的框架，以及圖片與影片
├── js/delta.js         把 App 編輯器的內文畫成網頁
├── js/month.js         月曆
├── js/cloud.js         看雲端的日記
├── legal/              條款與政策（從 App 複製）
├── moods/              心情的表情圖
├── demo/、demo-en/     示範版
└── favicon.png、apple-touch-icon.png、icon_256.png
```

### 已知限制

- 下載的 APK 不經過 Google Play，第一次安裝時手機會要求允許瀏覽器「安裝不明應用程式」。
- GitHub Pages 免費方案只能用在公開的 repo。

---

# 架設 SOP / Setup Guide

## Part A. 在本機預覽

### 1. 啟動本機網頁伺服器

```bash
cd all-mo-diary-web
python3 -m http.server 8010
```

瀏覽器打開 `http://localhost:8010`。首頁、條款與政策、示範版（`/demo/`、`/demo-en/`）都不需要後端。

要在本機試 Google 登入時，另外建一個測試用的 OAuth 用戶端，把 `http://localhost:8010` 加進它的「已授權的 JavaScript 來源」，暫時填進 `js/config.js` 的 `googleClientId`；不要把 localhost 加進正式的用戶端。試完改回來。

### 2.（要試管理後台時）接上本機的後端

1. 照 `router-backend` 的 README 把後端跑在本機，全心日記的設定裡 allowed origins 要包含 `http://localhost:8010`。
2. 暫時改 `js/config.js` 的 `apiBase` 成本機後端的網址加上 `/all-mo-diary`，`googleClientId` 改成上一步的測試用戶端（後端的 `ALL_MO_DIARY__GOOGLE_CLIENT_ID` 也要是同一個）。`index.html` 與 `admin.html` 最上面的 `Content-Security-Policy` 只准連正式的後端，`connect-src` 裡的後端網址也要一起換成本機的，例如 `http://localhost:5010`，不然瀏覽器會擋下。**試完全部改回正式的值，不要提交。**
3. 重新整理首頁 → 右上角用第一位管理員的帳號登入 → 出現「管理後台」。

按 `Control + C` 停止網頁伺服器。

---

## Part B. 部署到 GitHub Pages

1. repo 的 **Settings → Pages**。
2. **Build and deployment → Source** 選 **Deploy from a branch**。
3. **Branch** 選 `main`、資料夾選 `/ (root)` → **Save**。
4. 一兩分鐘後打開 `https://all-mo-diary.github.io/all-mo-diary-web/` 看得到首頁。之後每次推上 `main`，Pages 會自動更新。

---

## Part C. 設定值總覽（`js/config.js`）

這些值都不是秘密（用戶端 ID 本來就會出現在網頁裡）。

| 欄位 | 必填？ | 說明 |
|---|---|---|
| `apiBase` | **必填** | 後端網址加上全心日記的路徑，例如 `https://router-backend-3hl2.onrender.com/all-mo-diary`，**結尾不要斜線**。 |
| `googleClientId` | **必填**（要用 Google 登入時） | Google Cloud「網頁應用程式」用戶端 ID（和後端全心日記設定的 Google 用戶端 ID 是同一個）。空白時不顯示登入按鈕。 |
| `playUrl` | 選填 | 上架後填 Google Play 的網址；空白時首頁顯示「目前尚未在 Google Play 上架」。 |
| `apkVersion` | 選填 | 首頁下載按鈕連到 `all-mo-diary-app` 的 Release `v<版本號>` 上的 `all-mo-diary-<版本號>.apk`；空白時不顯示按鈕。 |

---

# English

## all-mo-diary — Website and Admin Console

The website (home page, Terms of Use, Privacy Policy, APK download) and admin console of all-mo-diary (全心日記), a diary app. Plain static pages, deployed on GitHub Pages. This document has two independent parts:

- **[Project Report](#project-report)**: what pages the site has, how the console signs in, and why it is designed this way.
- **[Setup Guide](#setup-guide)**: previewing locally, deploying to GitHub Pages, and the settings.

The two parts are deliberately separate; the report is background, the guide is a manual.

---

## Project Report

### What This Is

| Page | Content |
|---|---|
| `index.html` | Home page: about the app, "your diary stays with you", download, fonts (the fonts the app offers and where each comes from; a font whose licence requires naming its source is credited here in the licence's own wording). Tabs at the top switch to the Terms of Use and Privacy Policy on the same page (the address carries `?doc=terms` / `?doc=privacy`, so it can be shared). 「看我的日記」 leads to `cloud.html`. Google sign-in at the top right is for admins, who get the "管理後台" (admin console) link. |
| `legal.html?doc=terms` / `privacy` | Stand-alone pages for the terms and policy, the same text as the home page tabs. Google's consent screen links here, so it stays. |
| `cloud.html` | Reading one's own diaries: the user signs in with Google and the browser reads the backup the app keeps in their own Drive. Read-only, and not through the backend. |
| `admin.html` | Admin console with six tabs: Fonts (edit the font list, including each font's source and licence statement; upload font files, publish), App version (forced-update threshold, reason, announcement), Feedback, Admins, Audit log (who did what in the console and whether it went through; read-only), System (cache and database versions, reload cache, sign out everywhere). |
| `moods/` | The faces of the moods, named by the mood's code (`none.png` is no mood), drawn from Noto Color Emoji; the licence is in `moods/OFL.txt`. The same files as the app's `assets/moods/`. |
| `demo/`, `demo-en/` | Demo versions of the home page and console (Chinese, English) that never contact the backend; see [`demo/README.md`](demo/README.md). |

### System Architecture

```
all-mo-diary/                    ← meta repo, local development entry point, not deployed
├── all-mo-diary-app/            ← Flutter Android app
├── all-mo-diary-web/            ← this repo, deployed to GitHub Pages (static HTML/CSS/JS)
└── router-backend/              ← shared backend (Render); the all-mo-diary API lives under /all-mo-diary
```

No frontend framework and no build step: the `.html`, `.css` and `.js` files go to GitHub Pages as they are. The only external script is Google Identity Services (the sign-in button); the console reads and writes everything through the backend's `/api/admin/*`.

### The Frontend Lock Is a Convenience; Permissions Live in the Backend

The home page shows the console link only after an admin signs in, but that is a convenience, not a security measure: anyone can open `admin.html` directly (without a stored session it goes straight back to the home page; signing in happens only on the home page, and "Sign out" returns there too). The real check is in the backend: every `/api/admin/*` request must carry an admin session, and the backend confirms every time that the e-mail is still an admin. The backend's CORS also allows only this site's address.

### Reading One's Own Backup: The Browser Goes Straight to Drive

`cloud.html` needs no backend: Google Identity Services gives it a permission that lasts an hour, and it calls the Google Drive API itself, reading the app's hidden area (`amd_*`) and the folder one can see. It follows the app's own rules (of two files of the same name the later one counts, deleted ones are left out), so when the app changes the format of its files in the cloud, `js/cloud.js` changes with it.

- **It only reads.** Google has no read-only form of `drive.appdata` and `drive.file`: the permission would allow writing as well. So `get()` in `js/drive.js` is the only code on the site that talks to Drive, and it sends nothing but GET.
- **Signing in survives closing the page, for up to an hour.** That is how long Google's permission lasts for a page without a server, and nothing can renew it. The permission and the account are kept in `localStorage`; after the hour the page still knows who it was, and one click on 「繼續」 (carry on) is enough. The backend could renew it instead, but then the server would handle permissions that can read and write its users' Drives, so it doesn't.
- **Signing out doesn't revoke the permission at Google.** Revoking takes it away from the whole Google Cloud project, and the phone app's sync would stop.
- **What is read stays in memory** and is never stored in the browser. It goes into the page as text, never as HTML, and the page's security policy only allows connections to the site itself, Google sign-in and Drive, so even odd content can't send anything out.
- Every diary is a small file that takes about a second, so 16 are read at a time, the ones on screen and the latest first, and shown as they arrive.

### Sign-In: The Google Credential Is Used Once

Google's ID token expires after about an hour and cannot be the long-term credential, or the console would fail mid-task after an hour. So:

- When an admin signs in, the page sends the Google credential to the backend, which verifies it and issues our own session token; later requests carry that token (`js/api.js`).
- The session token is kept in this browser's `localStorage`, so closing the tab, reloading or restarting the browser keeps you signed in; it expires after 90 days without use (sliding), and 180 days after signing in however often it is used. It is cleared only when the backend answers 401, so the user signs in again.
- The home page's Google sign-in sends the credential to the backend only to check for an admin, and it is then discarded. A sign-in that fails leaves the stored session token alone: another tab may have just signed in.
- "Sign out" clears this browser's session token first and tells the backend after, waiting at most 10 seconds, so the browser doesn't stay signed in when the backend doesn't answer.

### Download: The APK Lives on the App Repo's GitHub Release

The app is not yet on Google Play, so the home page's download button links to a GitHub Release of `all-mo-diary-app`: `all-mo-diary-<version>.apk` on the tag `v<version>`. The address is built from `apkVersion` in `js/config.js`, so a new version changes one value; with `apkVersion` empty the button is hidden, so there is never a link to a missing file. Once listed, fill in `playUrl` and the home page offers Google Play instead.

### Terms and Policy Are the Same Text as the App's

`legal/*.md` is copied from the app's `assets/texts/` by the meta repo's `tools/sync_texts.sh`, so the site and the app never say different things. Don't edit the files here; edit the app's copy and copy it over. `js/md.js` turns the Markdown into HTML (only the syntax the documents use: headings, paragraphs, lists, tables, bold, links).

### A Slow Response Must Not Overwrite a Newer Screen

Every console load takes a number; a slow old response that arrives after a newer one is dropped instead of overwriting the newer screen. Font uploads in progress are tracked at module level (`uploading`), not on the page: any edit, publish or tab switch during an upload rebuilds the font list, and the rebuilt entry must still show the progress and not offer a second upload. Every way an upload request can end (success, network error, timeout, abort) releases the lock.

### Two People Editing at Once, or One Person Editing Quickly

- App version, and the status and note of a feedback report, send only the fields that were changed, along with what each held when the page was drawn (`was`). If someone else has changed that field to something else meanwhile, the backend answers 409 and saves nothing; what was typed stays on the page. Untouched fields aren't sent, so a page left open for a long time can't put old values back.
- Every font field saves itself when it is left, one request at a time and in order; "Publish" waits for the changes, additions and deletions just made and doesn't go ahead if one of them failed. Requests sent together can arrive in any order: without the queue an older text could replace a newer one, or a published list could miss the last edit.
- After each save, the font list is drawn again from the backend's data. A field being typed in is left alone until the cursor leaves it; changes still being saved, text that was refused and a new font not sent yet are put back after the redraw. Text that couldn't be saved gets a red outline until it is corrected; when the backend couldn't be reached, leaving that field once more tries again. A checkbox that couldn't be saved goes back to what is stored, because left as it was it would look saved.

### A Forced Update Needs a Reason

The forced-update screen on phones shows the reason written under "App version". When the minimum version is raised, or the reason that was there is cleared, and the reason would end up blank, the console asks once more before saving. It's a reminder only; the backend doesn't refuse it.

### When the Backend Is Asleep

Render's free plan sleeps after 15 idle minutes and takes about a minute to wake. So the first request gets 75 seconds and a failure says the backend may be waking up; if the console can't load, the session is kept and a reload retries, without signing the admin out.

### Console Layout: Every Control Is Named, and Narrow Screens Don't Scroll Sideways

- Feedback, Admins and Audit log are tables on a wide screen. At 880px and below (where the five-column audit log stops fitting) each row becomes a block: the most important cell on the first line, the others a line each. A table forced into a phone's width either scrolls sideways or squeezes every column to one character per line.
- The app version and the phone model of a feedback entry sit under its description instead of taking two columns: the description is the only long text, and every extra column makes it narrower.
- The font list is not a table: one block per font, each control under its name. A font has a name, an order, a licensed flag, a disabled flag, a source and licence statement, and a file; a table cell has no room for the name of a control or for a statement of several lines.
- A long string without spaces (a link in a feedback entry, a long e-mail address, the account in the header) wraps instead of widening the page.
- These styles apply only to `admin.html` (`<body class="console">`). The home and legal pages share the same `css/style.css` and keep their narrower reading column and bordered tables.

### File Layout

```
all-mo-diary-web/
├── index.html          home page (about / terms / policy tabs, download, admin sign-in)
├── legal.html          stand-alone terms and policy page
├── admin.html          admin console
├── cloud.html          reading one's own diaries
├── css/style.css       site styles (follow the system's light/dark mode)
├── css/cloud.css       styles of the backup page
├── js/config.js        settings (backend address, Google client ID, APK version, Google Play address)
├── js/api.js           backend calls, session token storage, file upload
├── js/home.js          home page: tabs, download button, admin sign-in
├── js/admin.js         admin console
├── js/md.js            Markdown → HTML
├── js/drive.js         signing in to and reading Drive (GET only)
├── js/cloud_view.js    the frame of the backup page, and its pictures and videos
├── js/delta.js         draws the text of the app's editor
├── js/month.js         the calendar
├── js/cloud.js         reading one's own diaries
├── legal/              terms and policy (copied from the app)
├── moods/              the faces of the moods
├── demo/, demo-en/     demo versions
└── favicon.png, apple-touch-icon.png, icon_256.png
```

### Known Limitations

- The downloaded APK does not come through Google Play, so the first install asks to allow the browser to "install unknown apps".
- GitHub Pages on the free plan works only for public repos.

---

# Setup Guide

## Part A. Preview Locally

### 1. Start a Local Web Server

```bash
cd all-mo-diary-web
python3 -m http.server 8010
```

Open `http://localhost:8010`. The home page, terms, policy and demos (`/demo/`, `/demo-en/`) need no backend.

To try Google sign-in locally, create a separate test OAuth client with `http://localhost:8010` among its "Authorized JavaScript origins" and put it in `googleClientId` in `js/config.js` for the test; don't add localhost to the production client. Change it back afterwards.

### 2. (To Try the Admin Console) Connect a Local Backend

1. Run the backend locally as described in the `router-backend` README, with `http://localhost:8010` among all-mo-diary's allowed origins.
2. Temporarily set `apiBase` in `js/config.js` to the local backend's address plus `/all-mo-diary`, and `googleClientId` to the test client from the previous step (the backend's `ALL_MO_DIARY__GOOGLE_CLIENT_ID` must be the same one). The `Content-Security-Policy` at the top of `index.html` and `admin.html` allows only the production backend: also change the backend's address in its `connect-src` to the local one, e.g. `http://localhost:5010`, or the browser blocks the calls. **Change everything back afterwards; never commit it.**
3. Reload the home page → sign in at the top right with the first admin's account → the console link appears.

Press `Control + C` to stop the web server.

---

## Part B. Deploy to GitHub Pages

1. The repo's **Settings → Pages**.
2. **Build and deployment → Source**: **Deploy from a branch**.
3. **Branch**: `main`, folder `/ (root)` → **Save**.
4. A minute or two later `https://all-mo-diary.github.io/all-mo-diary-web/` shows the home page. Every push to `main` updates it automatically.

---

## Part C. Settings Overview (`js/config.js`)

None of these are secret (the client ID appears in the page anyway).

| Field | Required? | Description |
|---|---|---|
| `apiBase` | **Required** | Backend address plus the all-mo-diary path, e.g. `https://router-backend-3hl2.onrender.com/all-mo-diary`, **no trailing slash**. |
| `googleClientId` | **Required** (for Google sign-in) | Google Cloud "Web application" client ID (the same as the backend all-mo-diary settings' Google client ID). Empty hides the sign-in button. |
| `playUrl` | Optional | Google Play address once listed; empty shows "not yet on Google Play". |
| `apkVersion` | Optional | The download button links to `all-mo-diary-<version>.apk` on the `all-mo-diary-app` Release `v<version>`; empty hides the button. |

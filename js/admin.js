// 全心日記 admin console.
// ★ The lock here is cosmetic: every admin API on the backend requires an admin session
//   (router-backend apps/all_mo_diary/admin_routes.py).
(function () {
  const api = window.amdApi;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  // Times in Taipei time: 2026-11-11 16:22 GMT+8. Anything unparseable is shown as is.
  const TIME_PARTS = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Taipei", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  });
  const fmtTime = (iso) => {
    if (!iso) return "-";
    const d = new Date(iso);
    if (isNaN(d)) return String(iso);
    const p = Object.fromEntries(TIME_PARTS.formatToParts(d).map((x) => [x.type, x.value]));
    return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute} GMT+8`;
  };
  const mb = (bytes) => (bytes / 1024 / 1024).toFixed(1) + " MB";
  // For what a phone sent (snapshot, log lines): JSON.stringify throws on nesting a few thousand deep,
  // and one such value must not keep the whole report from opening.
  const toJson = (value, indent) => {
    try { return JSON.stringify(value, null, indent); } catch { return "（內容巢狀太深，無法顯示）"; }
  };
  // A font's place in the list: a whole number of at most nine digits (the backend's rule too), else null.
  // parseInt would take "12abc" for 12.
  const SORT_RULE = "排序要是整數，最多 9 位數";
  const sortNumber = (text) => (/^[+-]?\d{1,9}$/.test(text) ? Number(text) : null);
  // Whether version a (x.y.z) is newer than b. Text in another form is neither: the backend refuses it.
  const newerVersion = (a, b) => {
    const [x, y] = [a, b].map((text) => (/^\d+\.\d+\.\d+$/.test(text) ? text.split(".").map(Number) : null));
    const at = x && y ? x.findIndex((n, i) => n !== y[i]) : -1;
    return at >= 0 && x[at] > y[at];
  };
  // A value the phone sent, as text. String() alone throws on an object whose toString isn't a function.
  const asText = (value) => (typeof value === "string" ? value : String(toJson(value)));
  // Every load takes a number; a slow old response that comes back after a newer one is dropped
  // instead of overwriting the newer screen.
  const gen = { fonts: 0, overview: 0, version: 0, feedback: 0, detail: 0, admins: 0, audit: 0, system: 0 };
  // Saved in the database, but the copy the app's daily check reads is still the old one.
  const CACHE_STALE = "。但快取沒有更新，App 還會拿到舊的：請到「系統」按「重新載入快取」";
  let feedbackFilters = { kind: "", status: "", app_version: "", device_model: "", page: 1 };
  // Font uploads in progress: font id → progress (0–1). Kept here, not on the page: the font list is
  // rebuilt by any edit, publish or tab switch during an upload, and the rebuilt entry must still
  // show the upload and not offer a second one.
  const uploading = new Map();

  function message(text, kind) {
    $("msg").innerHTML = text ? `<div class="banner ${kind === "warn" ? "warn" : ""}">${esc(text)}</div>` : "";
    if (text) setTimeout(() => { if ($("msg").textContent.includes(text)) $("msg").innerHTML = ""; }, 6000);
  }

  async function run(fn, okText) {
    try {
      await fn();
      if (okText) message(okText);
    } catch (e) {
      message(e.error || String(e), "warn");
      if (e.status === 401) showLogin();
    }
  }

  // Signing in happens on the home page (the console link appears there for admins).
  function showLogin() {
    location.replace("index.html");
  }

  async function start() {
    if (!api.token()) return showLogin();
    try {
      const me = await api.call("GET", "/api/admin/me");
      $("who").textContent = me.email;
      $("status").hidden = true;
      $("app").hidden = false;
      $("logout").hidden = false;
      await loadFonts(true);
    } catch (e) {
      if (e.status === 401 || e.status === 403) return showLogin();
      // Backend asleep or unreachable: the session is still stored; stay so a reload can retry.
      $("status-msg").textContent = e.error;
      $("status").hidden = false;
    }
  }

  // This browser is signed out first and the backend told after: its answer can take long or never come, and
  // whoever opens the site here meanwhile must not find the session. Without an answer the backend keeps it
  // until it expires.
  $("logout").onclick = async () => {
    const session = api.token();
    api.setToken(null);
    $("app").hidden = $("logout").hidden = true;
    $("status-msg").textContent = "登出中…";
    $("status").hidden = false;
    try { await api.call("POST", "/api/admin/logout", undefined, { timeoutMs: 10000, session }); } catch { /* signed out here all the same */ }
    showLogin();
  };

  const TABS = ["fonts", "version", "feedback", "admins", "audit", "system"];
  $("tabs").onclick = (ev) => {
    const tab = ev.target.dataset && ev.target.dataset.tab;
    if (!tab) return;
    for (const b of $("tabs").querySelectorAll("button")) b.classList.toggle("active", b.dataset.tab === tab);
    for (const t of TABS) $("tab-" + t).hidden = t !== tab;
    ({ fonts: () => loadFonts(true), version: loadVersion, feedback: loadFeedback, admins: loadAdmins, audit: loadAudit, system: loadSystem })[tab]();
  };

  // What was changed in a form since it was drawn and, as "was", what those fields held then. Fields that
  // weren't touched aren't sent, so a page that has been open for long can't put old values back; and the
  // backend doesn't save over a field that someone else has changed meanwhile.
  // `read` gives the fields as they are on the page, `loaded` is the backend's answer they were drawn from. A
  // field is compared with how it was drawn, not with `loaded`: an <input> drops line breaks.
  function changesIn(read, loaded) {
    const drawn = read();
    return () => {
      const now = read(), changes = { was: {} };
      for (const key of Object.keys(now)) {
        if (now[key] === drawn[key]) continue;
        changes[key] = now[key];
        changes.was[key] = loaded[key];
      }
      return changes;
    };
  }

  // ── Fonts ───────────────────────────────────────────────
  // Edits still on their way: changes, new fonts and deletions. Each waits for the ones before it, and a publish
  // waits for them all: requests sent together can arrive in any order, and an older text, or a publish without
  // the last edit, would win.
  // Uploads aren't in here: they take minutes, and nothing has to wait for them.
  const saving = new Set();
  function inTurn(save) {
    const turn = Promise.allSettled([...saving]).then(save);
    saving.add(turn);
    const done = () => saving.delete(turn);
    turn.then(done, done);
    return turn;
  }
  // 新增字體 has been pressed and not answered yet. Pressing it again must not add the font twice.
  let adding = false;

  // The overview (upload configured, cache consistent) only changes with a publish or a cache reload,
  // so editing a field refetches the font list alone and reuses the last overview. It is fetched again
  // on entering the tab and after a publish (withOverview).
  // Asked for but not stored yet: every load fetches it until one is, so a load that starts meanwhile (an
  // upload ending, a field saved) can't bring back the overview from before a publish. Kept by its own
  // number, so a fresh one is kept even when the font list it came with is dropped as stale.
  let fontsOverview = null;
  let overviewWanted = false;
  // The font list as last loaded.
  let fontsData = null;

  async function loadFonts(withOverview) {
    const mine = ++gen.fonts;
    if (withOverview === true) overviewWanted = true;
    await run(async () => {
      const fresh = overviewWanted || !fontsOverview;
      const ours = fresh ? ++gen.overview : null;
      const [data, o] = await Promise.all([api.call("GET", "/api/admin/fonts"),
        fresh ? api.call("GET", "/api/admin/overview") : fontsOverview]);
      if (fresh && ours === gen.overview) {
        fontsOverview = o;
        overviewWanted = false;
      }
      if (mine !== gen.fonts) return;
      fontsData = data;
      renderFonts();
    });
  }

  // The new-font form isn't saved until 新增字體 is pressed, and a redraw rebuilds its fields: what was
  // typed there is carried over, and cleared once the font has been added.
  const NEW_FONT_FIELDS = ["new-font-name", "new-font-sort", "new-font-attribution"];
  const isBox = (el) => el.matches("[type=checkbox]");
  const isText = (el) => el.matches("textarea, input:not([type=checkbox]):not([type=file])");
  // The same field after a redraw; "" for a file picker or a delete button.
  const fieldSelector = (el) => (el.id ? "#" + el.id
    : el.dataset.font ? `[data-font="${el.dataset.font}"][data-f="${el.dataset.f}"]` : "");
  // Changes to the list that aren't saved: still on their way, or text that was refused. By field, with what the
  // field shows. An earlier edit can finish saving, and everything is drawn again, before they are answered.
  const unsaved = new Map();
  let fontsRedrawWaiting = false;

  function renderFonts() {
    const data = fontsData, o = fontsOverview;
    // A redraw replaces every field. In the one being typed in, that would take away the cursor and a character
    // that is only half composed — an earlier save or an upload can finish while a statement is being written —
    // so the redraw waits until that field is left.
    const editing = $("tab-fonts").contains(document.activeElement) ? document.activeElement : null;
    const typing = !!editing && isText(editing);
    if (typing && editing.value !== editing.defaultValue) {
      if (!fontsRedrawWaiting) {
        fontsRedrawWaiting = true;
        editing.addEventListener("blur", () => { fontsRedrawWaiting = false; loadFonts(); }, { once: true });
      }
      return;
    }
    // Redrawing now: a field that was waited for is replaced along with the rest, and a replaced
    // field never reports being left.
    fontsRedrawWaiting = false;
    const draft = NEW_FONT_FIELDS.map((id) => ($(id) ? $(id).value : ""));
    const draftLicensed = !!$("new-font-licensed") && $("new-font-licensed").checked;
    const release = data.release;
    // The version is the time of publishing in UTC, so the Taipei time stands next to it.
    const current = release ? `${release.version}（${fmtTime(release.published_at)}）` : "沒有";
    const publishedIds = new Set(release ? release.content.fonts.map((f) => f.id) : []);
    const unpublished = data.fonts.some((f) => f.download_url && (!f.published ||
      JSON.stringify(pick(f)) !== JSON.stringify(pick(release.content.fonts.find((r) => r.id === f.id) || {}))));
    // One block per font, every control under its name: a table cell has no room for a name above
    // the control or for a statement of several lines, and on a phone no room at all.
    const items = data.fonts.map((f) => `<div class="font-item">
        <div class="row font-head"><strong>ID ${f.id}</strong>
          ${f.published || publishedIds.has(f.id) ? '<span class="muted">已發布</span>' : `<button data-del-font="${f.id}" class="danger push">刪除</button>`}</div>
        <div class="font-fields">
          <div class="font-main">
            <div class="row">
              <label class="field grow">名稱<input data-font="${f.id}" data-f="name" value="${esc(f.name)}"></label>
              <label class="field field-short">排序<input data-font="${f.id}" data-f="sort" value="${f.sort}" inputmode="numeric"></label>
            </div>
            <div class="row checks">
              <label><input type="checkbox" data-font="${f.id}" data-f="licensed" ${f.licensed ? "checked" : ""}> 有授權</label>
              <label><input type="checkbox" data-font="${f.id}" data-f="disabled" ${f.disabled ? "checked" : ""}> 停用</label>
            </div>
            <div class="field">檔案
              <div class="file-info">${f.download_url
                ? `<span title="${esc(f.file_name)}">安裝後 ${mb(f.font_bytes)}，下載 ${mb(f.download_bytes)}</span>`
                : '<span class="muted">還沒上傳</span>'}
                <input type="file" aria-label="檔案" accept=".gz,application/gzip" data-upload="${f.id}" ${o.fonts_upload_configured && !uploading.has(f.id) ? "" : "disabled"}>
                <progress data-progress="${f.id}" max="1" value="${uploading.get(f.id) || 0}" ${uploading.has(f.id) ? "" : "hidden"}></progress>
              </div>
            </div>
          </div>
          <label class="field">來源／授權說明<textarea data-font="${f.id}" data-f="attribution" rows="4" maxlength="500">${esc(f.attribution)}</textarea></label>
        </div>
      </div>`).join("");
    $("tab-fonts").innerHTML = `
      ${o.fonts_upload_configured ? "" : '<div class="banner warn">後端還沒設定字體的 GitHub repo（ALL_MO_DIARY__FONTS_REPO、ALL_MO_DIARY__GITHUB_TOKEN），目前不能上傳。</div>'}
      ${o.cache_consistent ? "" : '<div class="banner warn">快取版本和資料庫版本不一致，請到「系統」按「重新載入快取」。</div>'}
      <div class="card">
        <div class="row"><h3>字體清單</h3><span class="muted">目前發布：${esc(current)}</span>
          ${unpublished ? '<span class="pill warn">草稿有未發布的修改</span>' : '<span class="pill">和發布版本一樣</span>'}
          <button id="publish-fonts" class="primary push">發布</button></div>
        ${items || '<p class="muted">還沒有字體</p>'}
      </div>
      <div class="card">
        <h3>新增字體</h3>
        <div class="font-fields">
          <div class="font-main">
            <div class="row">
              <label class="field grow">名稱<input id="new-font-name" placeholder="App 上顯示的名稱"></label>
              <label class="field field-short">排序<input id="new-font-sort" inputmode="numeric"></label>
            </div>
            <div class="row checks"><label><input type="checkbox" id="new-font-licensed"> 有授權</label></div>
          </div>
          <label class="field">來源／授權說明（可以留空）<textarea id="new-font-attribution" rows="3" maxlength="500"></textarea></label>
        </div>
        <div class="row actions"><button id="add-font">新增字體</button></div>
      </div>
      <ul class="notes">
        <li>上傳的是<strong>字體瘦身工具</strong>產生的 <code>.otf.gz</code>（縮小過、用 gzip 壓縮的字體檔）。</li>
        <li>修改會先存成草稿，按「發布」才會讓 App 下載新的清單。ID 永遠不可改、不可重用；發布過的字體不能刪除，只能停用。</li>
        <li>「有授權」只是標示，不會擋上傳。內建的 Noto Sans TC 不在這個清單裡。</li>
        <li>「來源／授權說明」會照原樣顯示在 App 的字體設定頁與開放原始碼授權頁；授權條款要求標示來源的字體一定要填，不需要的可以留空。</li>
      </ul>`;
    NEW_FONT_FIELDS.forEach((id, i) => { $(id).value = draft[i]; });
    $("new-font-licensed").checked = draftLicensed;
    for (const [field, edit] of unsaved) {
      const el = $("tab-fonts").querySelector(field);
      if (!el) continue;  // the font has been deleted
      if (isBox(el)) el.checked = edit.shown; else el.value = edit.shown;
      if (edit.refused) el.setAttribute("aria-invalid", "true");
    }
    bindFonts();
    // The cursor stays in the field it was in (the field itself is a new element now).
    const same = editing && fieldSelector(editing) && $("tab-fonts").querySelector(fieldSelector(editing));
    if (same) {
      same.focus({ preventScroll: true });
      if (typing) same.setSelectionRange(editing.selectionStart, editing.selectionEnd);
    }
  }

  // What a publish would change. A list published without the attribution key counts as an empty
  // one, so it only shows as an unpublished change once a statement has been written.
  function pick(f) {
    return { name: f.name, sort: f.sort, disabled: f.disabled, licensed: f.licensed, attribution: f.attribution || "",
      file_name: f.file_name };
  }

  function bindFonts() {
    $("publish-fonts").onclick = () => {
      if (!confirm("發布後，App 下次檢查更新就會拿到新的字體清單。確定？")) return;
      run(async () => {
        const failed = (await Promise.allSettled([...saving])).find((edit) => edit.status === "rejected");
        if (failed) throw { ...failed.reason, error: `${failed.reason.error}。剛才的修改沒有存，所以也沒有發布` };
        const r = await api.call("POST", "/api/admin/fonts/publish");
        message(`已發布版本 ${r.version}（${r.count} 個字體）${r.cache_reloaded ? "" : CACHE_STALE}`, r.cache_reloaded ? "" : "warn");
        await loadFonts(true);
      });
    };
    $("add-font").onclick = async () => {
      if (adding) return;
      adding = true;
      const sent = NEW_FONT_FIELDS.map((id) => [id, $(id).value]);
      const licensed = $("new-font-licensed").checked;
      await run(async () => {
        const [name, order, attribution] = sent.map(([, text]) => text);
        const sort = sortNumber(order.trim() || "0");
        if (sort === null) throw { error: SORT_RULE };
        await inTurn(() => api.call("POST", "/api/admin/fonts", { name, sort, licensed, attribution }));
        // What was sent is a font of the list now. Anything typed after that stays.
        for (const [id, text] of sent) if ($(id).value === text) $(id).value = "";
        if ($("new-font-licensed").checked === licensed) $("new-font-licensed").checked = false;
        await loadFonts();
      }, "已新增，接著上傳字體檔");
      adding = false;
    };
    document.querySelectorAll("[data-font]").forEach((el) => {
      el.onchange = () => {
        const shown = isBox(el) ? el.checked : el.value;
        const value = el.dataset.f === "sort" ? sortNumber(shown.trim()) : shown;
        const field = fieldSelector(el);
        const edit = { shown, refused: false };
        unsaved.set(field, edit);
        el.removeAttribute("aria-invalid");
        // Unless the field has been changed again since: that edit has its own answer coming.
        const isLatest = () => unsaved.get(field) === edit;
        run(async () => {
          try {
            if (value === null) throw { error: SORT_RULE };
            await inTurn(() => api.call("PATCH", "/api/admin/fonts/" + el.dataset.font, { [el.dataset.f]: value }));
          } catch (e) {
            // Text that was refused stays, marked, to be corrected. A box goes back to what is saved: left as it
            // is, it would look saved.
            if (isLatest() && isText(el)) {
              edit.refused = true;
              const now = $("tab-fonts").querySelector(field);
              if (now && now.value === shown) now.setAttribute("aria-invalid", "true");
            } else if (isLatest()) {
              unsaved.delete(field);
              renderFonts();
            }
            throw e;
          }
          if (isLatest()) unsaved.delete(field);
          // Saved, so it no longer counts as text being typed. The cursor can still be in it (after Enter), and
          // the redraw would wait for a change that has been made already.
          if (isText(el)) el.defaultValue = shown;
          await loadFonts();
        }, "已存成草稿");
      };
      // Leaving a marked field as it is tries again: the text can be right and only the connection was missing, and
      // a change event comes for different text only.
      el.onblur = () => { if (el.getAttribute("aria-invalid") === "true") el.onchange(); };
    });
    document.querySelectorAll("[data-del-font]").forEach((b) => {
      b.onclick = () => {
        if (!confirm("確定刪除這個字體？")) return;
        run(async () => { await inTurn(() => api.call("DELETE", "/api/admin/fonts/" + b.dataset.delFont)); await loadFonts(); }, "已刪除");
      };
    });
    document.querySelectorAll("[data-upload]").forEach((input) => {
      input.onchange = () => {
        const file = input.files && input.files[0];
        if (!file) return;
        if (!file.name.endsWith(".gz")) { message("請上傳字體瘦身工具產生的 .otf.gz", "warn"); input.value = ""; return; }
        const id = Number(input.dataset.upload);
        if (uploading.has(id)) return;
        uploading.set(id, 0);
        input.disabled = true;
        // Looked up on every update: the list may have been rebuilt since the upload started.
        const showProgress = () => {
          const bar = document.querySelector(`[data-progress="${id}"]`);
          if (bar) { bar.hidden = false; bar.value = uploading.get(id) || 0; }
        };
        showProgress();
        run(async () => {
          try {
            await api.upload(`/api/admin/fonts/${id}/file`, file, (p) => { uploading.set(id, p); showProgress(); });
          } finally {
            // Success or failure, the entry is rebuilt from the server without the upload state.
            uploading.delete(id);
            await loadFonts();
          }
        }, "已上傳，記得按「發布」");
      };
    });
  }

  // ── App version and forced update ───────────────────────
  async function loadVersion() {
    const mine = ++gen.version;
    await run(async () => {
      const c = await api.call("GET", "/api/admin/app-config");
      if (mine !== gen.version) return;
      $("tab-version").innerHTML = `<div class="card">
        <p class="muted">強制更新只在重大問題或法律衝突時使用；只對有網路、而且有做每日檢查的手機生效。畫面上會顯示這裡寫的原因。</p>
        <div class="form">
          <label class="field">最低可用 App 版本（x.y.z）<input id="cfg-min" class="short" value="${esc(c.min_app_version)}"></label>
          <label class="field">強制更新的原因<textarea id="cfg-reason" maxlength="300">${esc(c.force_reason)}</textarea></label>
          <label class="field">更新連結（App 的網站或 GitHub Release，可以留空）<input id="cfg-url" value="${esc(c.update_url)}"></label>
          <label class="field">公告（App 每日檢查時顯示一次，留空就不顯示）<input id="cfg-ann" value="${esc(c.announcement)}" maxlength="300"></label>
        </div>
        <p class="muted">最後修改：${esc(fmtTime(c.updated_at))} ${esc(c.updated_by)}</p>
        <button id="cfg-save" class="primary">儲存</button></div>`;
      const read = () => ({
        min_app_version: $("cfg-min").value.trim(), force_reason: $("cfg-reason").value,
        update_url: $("cfg-url").value.trim(), announcement: $("cfg-ann").value,
      });
      const changes = changesIn(read, c);
      // A blank reason that this save brings about: more phones have to update, or the reason there was is gone.
      const leavesReasonBlank = () => {
        const now = read();
        return !now.force_reason.trim() && (!!c.force_reason.trim() || newerVersion(now.min_app_version, c.min_app_version));
      };
      $("cfg-save").onclick = () => {
        if (!confirm("儲存後立即生效。確定？")) return;
        if (leavesReasonBlank() && !confirm("沒有寫強制更新的原因，手機上的更新畫面會沒有說明。還是要儲存嗎？")) return;
        run(async () => {
          const r = await api.call("PUT", "/api/admin/app-config", changes());
          message("已儲存" + (r.cache_reloaded ? "" : CACHE_STALE), r.cache_reloaded ? "" : "warn");
          await loadVersion();
        });
      };
    });
  }

  // ── Feedback ────────────────────────────────────────────
  const STATUS = { new: "新的", in_progress: "處理中", done: "已處理", wont_fix: "不處理" };
  const KIND = { suggestion: "提供建議", problem: "遇到問題" };

  async function loadFeedback() {
    const mine = ++gen.feedback;
    await run(async () => {
      const q = new URLSearchParams(Object.entries(feedbackFilters).filter(([, v]) => v)).toString();
      const data = await api.call("GET", "/api/admin/feedback?" + q);
      if (mine !== gen.feedback) return;
      // A version or phone model that no report has any more (the last one was just deleted) isn't in its
      // list, which would read 全部 above an empty list. Back to all of them then.
      const gone = [["app_version", data.app_versions], ["device_model", data.device_models]]
        .filter(([key, values]) => feedbackFilters[key] && !values.includes(feedbackFilters[key]));
      if (gone.length) {
        for (const [key] of gone) feedbackFilters[key] = "";
        feedbackFilters.page = 1;
        return loadFeedback();
      }
      // Past the last page: the only report on it was just deleted. The last page there is now, then.
      if (!data.items.length && data.page > 1) {
        feedbackFilters.page = Math.max(Math.ceil(data.total / data.per_page), 1);
        return loadFeedback();
      }
      const opt = (values, labels, current) => '<option value="">全部</option>' +
        values.map((v) => `<option value="${esc(v)}" ${v === current ? "selected" : ""}>${esc(labels ? labels[v] : v)}</option>`).join("");
      // The version and the phone model go under the description: as columns of their own they
      // would leave the description, the one long text, the narrowest column.
      const pages = data.page > 1 || data.page * data.per_page < data.total;
      $("tab-feedback").innerHTML = `<div class="card">
          <div class="toolbar">
            <label class="field">類型<select id="f-kind">${opt(Object.keys(KIND), KIND, feedbackFilters.kind)}</select></label>
            <label class="field">狀態<select id="f-status">${opt(Object.keys(STATUS), STATUS, feedbackFilters.status)}</select></label>
            <label class="field">版本<select id="f-ver">${opt(data.app_versions, null, feedbackFilters.app_version)}</select></label>
            <label class="field">機型<select id="f-model">${opt(data.device_models, null, feedbackFilters.device_model)}</select></label>
            <span class="muted count">共 ${data.total} 則（最長保留 90 天）</span>
          </div>
          <div class="scroll-x"><table><thead><tr><th>時間</th><th>類型</th><th>狀態</th><th>描述</th></tr></thead><tbody>
          ${data.items.map((i) => `<tr data-fb="${i.id}">
            <td class="nowrap aside minor">${esc(fmtTime(i.received_at))}</td><td class="nowrap">${esc(KIND[i.kind])}</td><td class="nowrap">${esc(STATUS[i.status])}</td>
            <td class="line breakable">${esc(i.description)}<span class="muted sub">App ${esc(i.app_version)} · ${esc(i.device_model)}</span></td></tr>`).join("") ||
            '<tr><td colspan="4" class="muted">沒有意見回饋</td></tr>'}
          </tbody></table></div>
          ${pages ? `<div class="row actions">
            <button id="f-prev" ${data.page <= 1 ? "disabled" : ""}>上一頁</button>
            <span class="muted">第 ${data.page} 頁</span>
            <button id="f-next" ${data.page * data.per_page >= data.total ? "disabled" : ""}>下一頁</button>
          </div>` : ""}
        </div>
        <div id="fb-detail"></div>
        <div class="card"><h3>個資刪除請求</h3>
          <p class="muted">刪掉某個 Email 的所有意見回饋（隱私權政策第七條）。</p>
          <div class="toolbar"><label class="field field-wide">Email<input id="del-email" placeholder="email@example.com"></label><button id="del-email-btn" class="danger">全部刪除</button></div>
        </div>`;
      const set = (k) => (ev) => { feedbackFilters[k] = ev.target.value; feedbackFilters.page = 1; loadFeedback(); };
      $("f-kind").onchange = set("kind");
      $("f-status").onchange = set("status");
      $("f-ver").onchange = set("app_version");
      $("f-model").onchange = set("device_model");
      if (pages) {
        $("f-prev").onclick = () => { feedbackFilters.page -= 1; loadFeedback(); };
        $("f-next").onclick = () => { feedbackFilters.page += 1; loadFeedback(); };
      }
      document.querySelectorAll("[data-fb]").forEach((tr) => { tr.onclick = () => showFeedback(tr.dataset.fb); });
      $("del-email-btn").onclick = () => {
        const email = $("del-email").value.trim();
        if (!email || !confirm(`確定刪除 ${email} 的所有意見回饋？無法復原。`)) return;
        run(async () => {
          const r = await api.call("POST", "/api/admin/feedback/delete-by-email", { email });
          message(`已刪除 ${r.deleted} 則`);
          await loadFeedback();
        });
      };
    });
  }

  function renderLogs(report) {
    let logs = report.logs;
    if (!logs) {
      // The backend marks a report whose logs it had no room for.
      if (report.snapshot && report.snapshot.attachment_dropped) return '<p class="warn">意見回饋的資料量已滿，這一則的記錄檔沒有收。</p>';
      return `<p class="muted">沒有記錄檔${report.kind === "suggestion" ? "（「提供建議」不附記錄檔）" : ""}。</p>`;
    }
    // The attachment is whatever the phone sent. Reports stored before the backend checked its shape
    // can hold anything, and each must still open (its delete button is in this view): a list that
    // isn't one is skipped, and a line that isn't an object is shown as raw JSON.
    if (typeof logs !== "object" || Array.isArray(logs)) logs = { text: toJson(logs) };
    const lines = (Array.isArray(logs.logs) ? logs.logs : []).map((l) => {
      if (!l || typeof l !== "object" || Array.isArray(l)) return toJson(l);
      const { t, lv, c, ...rest } = l;
      return `${asText(t)} ${asText(lv).toUpperCase().padEnd(5)} ${asText(c)} ${Object.keys(rest).length ? toJson(rest) : ""}`;
    });
    return `<h4>記錄檔（${lines.length} 行）</h4><pre class="log">${esc(lines.join("\n"))}</pre>
      ${logs.exit_reasons && logs.exit_reasons.length ? `<h4>上次結束原因</h4><pre class="log">${esc(toJson(logs.exit_reasons, 1))}</pre>` : ""}
      ${logs.logs !== undefined && !Array.isArray(logs.logs) ? `<pre class="log">${esc(toJson(logs.logs))}</pre>` : ""}
      ${logs.native_crash ? `<h4>原生層當機</h4><pre class="log">${esc(asText(logs.native_crash))}</pre>` : ""}
      ${logs.logcat ? `<h4>logcat 摘錄</h4><pre class="log">${esc(asText(logs.logcat))}</pre>` : ""}
      ${logs.text ? `<pre class="log">${esc(asText(logs.text))}</pre>` : ""}`;
  }

  async function showFeedback(id) {
    const mine = ++gen.detail;
    await run(async () => {
      const f = await api.call("GET", "/api/admin/feedback/" + id);
      if (mine !== gen.detail) return;
      $("fb-detail").innerHTML = `<div class="card">
        <div class="row detail-head"><div><strong>${esc(KIND[f.kind])}</strong><span class="muted breakable">${esc(f.id)}</span></div>
          <button id="fb-close" class="push">關閉</button></div>
        <p>${esc(f.description).replace(/\n/g, "<br>")}</p>
        <p class="muted">Email：${esc(f.email)}｜收到：${esc(fmtTime(f.received_at))}｜手機時間：${esc(fmtTime(f.device_time))}<br>
        App ${esc(f.app_version)}（${esc(f.build_number)}）｜${esc(f.device_model)}｜${esc(f.os_version)}｜安裝 ID ${esc(f.install_id)}</p>
        <div class="toolbar">
          <label class="field">狀態<select id="fb-status">${Object.keys(STATUS).map((s) => `<option value="${s}" ${s === f.status ? "selected" : ""}>${STATUS[s]}</option>`).join("")}</select></label>
          <label class="field grow">處理備註<input id="fb-note" value="${esc(f.admin_note)}"></label>
          <button id="fb-save" class="primary">儲存</button>
          <button id="fb-delete" class="danger">刪除</button>
        </div>
        <h4>快照</h4><pre class="log">${esc(toJson(f.snapshot, 1))}</pre>
        ${renderLogs(f)}
      </div>`;
      $("fb-close").onclick = () => { $("fb-detail").innerHTML = ""; };
      const changes = changesIn(() => ({ status: $("fb-status").value, admin_note: $("fb-note").value }), f);
      $("fb-save").onclick = () => run(async () => {
        await api.call("PATCH", "/api/admin/feedback/" + id, changes());
        await loadFeedback();
      }, "已儲存");
      $("fb-delete").onclick = () => {
        if (!confirm("確定刪除這則意見回饋？")) return;
        run(async () => { await api.call("DELETE", "/api/admin/feedback/" + id); await loadFeedback(); }, "已刪除");
      };
      $("fb-detail").scrollIntoView({ behavior: "smooth" });
    });
  }

  // ── Admins ──────────────────────────────────────────────
  async function loadAdmins() {
    const mine = ++gen.admins;
    await run(async () => {
      const data = await api.call("GET", "/api/admin/admins");
      if (mine !== gen.admins) return;
      $("tab-admins").innerHTML = `<div class="card">
        <div class="scroll-x"><table><thead><tr><th>Email</th><th>備註</th><th></th></tr></thead><tbody>
        ${data.admins.map((a) => `<tr><td class="lead">${esc(a.email)}</td><td class="line minor breakable">${esc(a.note)}</td>
          <td class="nowrap aside">${a.fixed ? '<span class="muted">環境變數設定</span>' : `<button data-rm="${esc(a.email)}" class="danger">移除</button>`}</td></tr>`).join("")}
        </tbody></table></div>
        <div class="row add-row"><label class="field field-wide">Email<input id="adm-email"></label><label class="field field-wide">備註<input id="adm-note"></label><button id="adm-add" class="primary">新增管理員</button></div>
      </div>`;
      $("adm-add").onclick = () => run(async () => {
        await api.call("POST", "/api/admin/admins", { email: $("adm-email").value.trim(), note: $("adm-note").value.trim() });
        await loadAdmins();
      }, "已新增");
      document.querySelectorAll("[data-rm]").forEach((b) => {
        b.onclick = () => {
          if (!confirm(`確定移除 ${b.dataset.rm}？`)) return;
          run(async () => { await api.call("DELETE", "/api/admin/admins/" + encodeURIComponent(b.dataset.rm)); await loadAdmins(); }, "已移除");
        };
      });
    });
  }

  // ── Audit log ───────────────────────────────────────────
  // Read-only: who changed what in this console, newest first. The backend records every write, every
  // refused request and every opened feedback report (router-backend shared/audit_log.py) and keeps
  // 180 days.
  const AUDIT_ACTIONS = {
    login: "登入", logout: "登出", logout_all: "登出所有裝置", reload_cache: "重新載入快取",
    create_font: "新增字體", update_font: "修改字體", delete_font: "刪除字體", upload_font_file: "上傳字體檔", publish_fonts: "發布字體清單",
    put_app_config: "修改 App 版本設定",
    list_feedback: "查看意見回饋清單", get_feedback: "查看意見回饋", update_feedback: "修改意見回饋", delete_feedback: "刪除意見回饋", delete_feedback_by_email: "依 Email 刪除意見回饋",
    add_admin: "新增管理員", remove_admin: "移除管理員",
  };
  const AUDIT_RESULTS = { ok: "成功", denied: "被拒", failed: "失敗" };
  let auditRows = [];

  async function loadAudit(more) {
    const mine = ++gen.audit;
    await run(async () => {
      const before = more && auditRows.length ? "?before=" + auditRows[auditRows.length - 1].id : "";
      const data = await api.call("GET", "/api/admin/audit" + before);
      if (mine !== gen.audit) return;
      auditRows = more ? auditRows.concat(data.items) : data.items;
      const label = (a) => AUDIT_ACTIONS[String(a).split(".").pop()] || a;
      $("tab-audit").innerHTML = `<div class="card">
        <div class="scroll-x"><table><thead><tr><th>時間</th><th>帳號</th><th>動作</th><th>對象</th><th>結果</th></tr></thead><tbody>
        ${auditRows.map((r) => `<tr><td class="nowrap line minor last">${esc(fmtTime(r.at))}</td><td class="line">${esc(r.actor || "-")}</td><td class="lead">${esc(label(r.action))}</td>
          <td class="line minor breakable${r.target ? "" : " empty"}">${esc(r.target || "-")}</td><td class="nowrap aside${r.result === "ok" ? "" : " warn"}">${esc(AUDIT_RESULTS[r.result] || r.result)}</td></tr>`).join("")}
        </tbody></table></div>
        ${data.items.length === 50 ? '<div class="row actions"><button id="audit-more">載入更早的</button></div>' : ""}
        <p class="muted">只能看，不能改或刪；保留 180 天。</p>
      </div>`;
      const moreBtn = $("audit-more");
      if (moreBtn) moreBtn.onclick = () => loadAudit(true);
    });
  }

  // ── System ──────────────────────────────────────────────
  async function loadSystem() {
    const mine = ++gen.system;
    await run(async () => {
      const o = await api.call("GET", "/api/admin/overview");
      if (mine !== gen.system) return;
      const full = o.feedback_table_mb >= o.feedback_table_limit_mb;
      $("tab-system").innerHTML = `${full ? `<div class="banner warn">意見回饋的資料量已達上限（${o.feedback_table_limit_mb} MB），目前不收記錄檔。</div>` : ""}
      <div class="card">
        <p>快取的字體清單版本：${esc(o.cache.loaded ? (o.cache.fonts_version || "還沒發布") : "還沒載入")}<br>
        資料庫的字體清單版本：${esc(o.fonts_version || "還沒發布")}<br>
        快取的 App 版本設定：${esc(o.cache.loaded ? fmtTime(o.cache.app_config_updated_at) : "還沒載入")} 修改的版本<br>
        資料庫的 App 版本設定：${esc(fmtTime(o.app_config_updated_at))} 修改的版本<br>
        ${o.cache_consistent ? '<span class="ok">一致</span>' : '<span class="warn">不一致</span>'}
        <span class="muted">（快取載入時間 ${esc(fmtTime(o.cache.loaded_at))}）</span></p>
        <p>意見回饋資料量：${o.feedback_table_mb} MB（上限 ${o.feedback_table_limit_mb} MB）｜新的意見回饋 ${o.new_feedback} 則</p>
        <button id="reload-cache">重新載入快取</button>
        <p class="muted">萬一曾用 SQL 直接改了資料，按這個鈕或重啟後端即可。</p>
      </div>
      <div class="card"><h3>登入狀態</h3>
        <p class="muted">懷疑後台的登入狀態外流（例如在別人的電腦登入過）時，可以登出這個帳號在所有瀏覽器上的後台，包含這一台。</p>
        <button id="logout-all" class="danger">登出所有裝置</button>
      </div>`;
      $("reload-cache").onclick = () => run(async () => { await api.call("POST", "/api/admin/cache/reload"); await loadSystem(); }, "已重新載入");
      $("logout-all").onclick = () => {
        if (!confirm("確定登出這個帳號在所有瀏覽器上的後台？這一台也會登出。")) return;
        run(async () => {
          await api.call("POST", "/api/admin/logout-all");
          api.setToken(null);
          showLogin();
        });
      };
    });
  }

  start();
})();

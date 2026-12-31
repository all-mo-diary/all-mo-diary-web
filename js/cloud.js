// The diaries the app has backed up to the signed-in person's Drive, to read (cloud.html).
//
// The app keeps one JSON file for every diary in its hidden area, with its day and version in the file's properties
// (day; u: when it last changed; d: deleted), and the pictures and videos in a folder one can see. This page reads
// them by the app's own rules: of two files of the same name the later one counts, deleted ones don't.
(function () {
  const { $, h, momentText, startPage, tell, openMedia, openCalendar, dayLabel, today } = window.cloudView;
  const drive = window.openDrive({ clientId: window.AMD_CONFIG.googleClientId, storageKey: "amd_cloud" });
  const media = openMedia(drive);

  const DIARY = "amd_diary_";
  // Each has its face in moods/<code>.png (cloud.css).
  const MOODS = {
    calm: "平靜", happy: "開心", angry: "憤怒", gloomy: "憂鬱", upset: "難受", nervous: "緊張",
    joyful: "愉悅", funny: "好笑", blissful: "幸福", cute: "可愛", tired: "累累", touched: "感動",
  };

  let turn = 0; // Counts up whenever everything read is forgotten: what arrives for an earlier turn is dropped.
  let files, diaries, unreadable, last, reading;
  let drawn; // What the right side shows: the diary itself, so it is only drawn again when that changes.

  const calendar = openCalendar($("calendar"), { cell, moved: () => { hurry(); draw(); } });

  function clear() {
    turn++;
    if (reading) reading.stop();
    media.forget();
    files = reading = null;
    diaries = new Map();
    unreadable = 0;
    drawn = undefined;
    $("query").value = "";
    $("rows").replaceChildren();
    $("entry").replaceChildren();
    $("panes").classList.remove("empty");
  }

  // ── Reading ────────────────────────────────────────────────

  async function load() {
    clear();
    const mine = turn;
    tell({});
    let found;
    try {
      found = window.newestFiles(await drive.hidden(DIARY));
    } catch (e) {
      if (mine === turn && e.why !== "expired") tell({ problem: e.message, retry: load });
      return;
    }
    if (mine !== turn) return;
    // The listing alone tells the days: the calendar is there before any diary is read.
    files = [...found.values()]
      .filter((f) => f.name.endsWith(".json") && f.props.d !== "1" && /^\d{4}-\d{2}-\d{2}$/.test(f.props.day))
      .map((f) => ({ ...f, diary: f.name.slice(DIARY.length, -5), day: f.props.day }))
      // The latest day first; of two on one day (each written on another phone) the later one.
      .sort((a, b) => (a.day !== b.day ? (a.day < b.day ? 1 : -1) : a.created < b.created ? 1 : -1));
    last = Math.max(0, ...files.map((f) => Number(f.props.u) || 0));
    if (!files.length) {
      $("panes").classList.add("empty");
      $("found").replaceChildren(
        "這個帳號的雲端硬碟裡沒有日記的備份。在手機 App 的設定打開「日記與雲端同步」，就會開始備份。備份在別的 Google 帳號時，請登出後換那個帳號登入。");
      return;
    }
    // The month of the open diary, or else this month, or else the last one with a diary in it.
    const open = fileOf(opened()), now = today().slice(0, 7);
    const month = open ? open.day.slice(0, 7) : files.some((f) => f.day.startsWith(now)) ? now : files[0].day.slice(0, 7);
    calendar.show(month, files.map((f) => f.day));
    const soonest = (f) => (f === open ? 0 : f.day.startsWith(month) ? 1 : 2);
    reading = drive.readAll([...files].sort((a, b) => soonest(a) - soonest(b)), take, soon);
    draw();
  }

  function take(file, m) {
    if (!m || m.v !== 1 || typeof m.id !== "string" || typeof m.day !== "string") { unreadable++; return; }
    let ops = [];
    try { ops = JSON.parse(m.body); } catch (e) { /* opens empty, as in the app */ }
    const title = typeof m.title === "string" ? m.title : "", plain = window.deltaText(ops);
    diaries.set(file.diary, {
      title, ops, day: file.day, mood: Object.prototype.hasOwnProperty.call(MOODS, m.mood) ? m.mood : null,
      createdAt: m.created_at, updatedAt: m.updated_at,
      heading: title || plain.split("\n").map((l) => l.trim()).find(Boolean) || "（沒有標題）",
      search: `${title}\n${plain}`.toLowerCase(),
    });
  }

  function resume() {
    if (!files) return load();
    if (reading) reading.go();
    media.resume();
    draw();
  }

  // Somebody is looking at these: the open diary and the month on the page.
  function hurry() {
    if (reading) reading.first(new Set(files.filter((f) => f.diary === opened() || f.day.startsWith(calendar.month)).map((f) => f.id)));
  }

  // ── The calendar and the list ──────────────────────────────

  const mood = (d) => d && h("span", { class: `mood ${d.mood || ""}` }, d.mood ? MOODS[d.mood] : "");

  function cell(day) {
    const here = files ? files.filter((f) => f.day === day) : [];
    if (!here.length) return null;
    const first = here.at(-1), d = diaries.get(first.diary);
    return {
      href: "#diary/" + first.diary, open: here.some((f) => f.diary === opened()),
      label: `${dayLabel(day)}，有日記${d && d.mood ? `，心情${MOODS[d.mood]}` : ""}`,
      content: d ? mood(d) : h("span", { class: "mood" }),
    };
  }

  function drawRows() {
    const words = $("query").value.trim().toLowerCase();
    const found = words ? files.filter((f) => diaries.has(f.diary) && diaries.get(f.diary).search.includes(words))
      : files.filter((f) => f.day.startsWith(calendar.month)).reverse();
    $("calendar").hidden = !!words;
    $("count").textContent = words ? `找到 ${found.length} 篇${reading.busy ? "，還在讀取，可能還有" : ""}` : `${found.length} 篇日記`;
    const at = $("rows").contains(document.activeElement) && document.activeElement.getAttribute("href");
    $("rows").replaceChildren(...found.map((f) => {
      const d = diaries.get(f.diary);
      return h("li", null, h("a", { class: "item", href: "#diary/" + f.diary, "aria-current": f.diary === opened() ? "true" : null },
        h("span", { class: "item-head" }, d ? d.heading : "…"),
        h("span", { class: "item-foot" }, `${dayLabel(f.day)}　`, mood(d))));
    }));
    if (at) for (const a of $("rows").querySelectorAll("a")) if (a.getAttribute("href") === at) a.focus({ preventScroll: true });
  }

  // ── One diary ──────────────────────────────────────────────

  const opened = () => (/^#diary\/([A-Za-z0-9_-]{1,64})$/.exec(location.hash) || [])[1] || null;
  const fileOf = (id) => id && files.find((f) => f.diary === id);

  // What an embedded thing says about itself: JSON in a string.
  function describe(data, ...ids) {
    let m;
    try { m = JSON.parse(data); } catch (e) { return null; }
    return m && ids.every((k) => typeof m[k] === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(m[k])) && m.w > 0 && m.h > 0 ? m : null;
  }
  const EMBEDS = {
    diary_image(data) {
      const m = describe(data, "id");
      return m && media.picture({ name: `${m.id}.jpg`, width: m.w, height: m.h });
    },
    diary_video(data) {
      const m = describe(data, "id", "cover");
      return m && media.video({ name: `${m.id}.mp4`, cover: `${m.cover}.jpg`, width: m.w, height: m.h, ms: Number(m.ms) || 0 });
    },
  };

  function drawDiary() {
    const id = opened(), d = id && diaries.get(id);
    $("panes").classList.toggle("open", !!id);
    const now = d || (!id ? "選一天來看。"
      : !fileOf(id) ? "找不到這篇日記，可能已經刪除了。"
        : reading.busy ? "正在讀取這篇日記…" : "這篇日記沒有讀到，或是這一頁看不懂。");
    if (now === drawn) return;
    drawn = now;
    media.release();
    $("entry").replaceChildren(h("div", null,
      id && h("a", { class: "back", href: "#" }, "← 回月曆"),
      d ? [
        d.title && h("h1", null, d.title),
        h("p", null, dayLabel(d.day), d.mood && ["　", mood(d)]),
        h("p", { class: "muted" }, `建立 ${momentText(d.createdAt)}　修改 ${momentText(d.updatedAt)}`),
        window.renderDelta(d.ops, EMBEDS),
      ] : h("p", { class: "muted" }, now)));
  }

  // ── Keeping up ─────────────────────────────────────────────

  function draw() {
    if (!reading) return;
    calendar.draw();
    drawRows();
    drawDiary();
    tell({ what: "日記", unit: "篇", total: files.length, last, q: reading, unreadable });
  }
  // Many files arrive every second; the page is drawn a few times a second.
  let drawing = null;
  function soon() {
    drawing ||= setTimeout(() => { drawing = null; draw(); }, 200);
  }

  let scrolled = 0; // Where the list was, on a narrow screen that shows one of the two at a time.
  addEventListener("hashchange", () => {
    if (!$("panes").classList.contains("open")) scrolled = scrollY;
    hurry();
    draw();
    scrollTo(0, opened() ? 0 : scrolled);
  });
  $("query").oninput = draw;

  clear();
  startPage(drive, { load, resume, clear });
})();

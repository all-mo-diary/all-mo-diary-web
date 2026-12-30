// 由 demo/tools/build.py 從 js/home.js 產生,不要手改。
// Home page: Google sign-in for admins, who get the 管理後台 link. The credential goes to the backend once to
// check for an admin and is then discarded; the admin session that comes back is what the console uses.
// Everybody's own diaries are on cloud.html, which signs in by itself and has nothing to do with the backend.
(function () {
  const cfg = window.AMD_CONFIG;
  const api = window.amdApi;
  const $ = (id) => document.getElementById(id);

  if (cfg.playUrl) {
    $("play").innerHTML = "";
    const a = document.createElement("a");
    a.href = cfg.playUrl;
    a.className = "btn primary";
    a.textContent = "Get it on Google Play";
    $("play").appendChild(a);
  }

  // The APK is attached to a GitHub Release of all-mo-diary-app: tag v<version>, file
  // all-mo-diary-<version>.apk. Empty apkVersion hides the button.
  if (cfg.apkVersion) {
    const v = cfg.apkVersion;
    $("apk-link").href = `https://github.com/beethoreven/all-mo-diary-app/releases/download/v${v}/all-mo-diary-${v}.apk`;
    $("apk-version").textContent = `Version ${v}`;
    $("apk").hidden = false;
    $("apk-note").hidden = false;
  }

  // The introduction and the two documents are tabs on this page. ?doc=privacy opens that document
  // directly, and switching tabs updates the address so it can be copied. legal.html stays for the
  // link on Google's consent screen.
  const DOCS = { terms: "Terms of Use", privacy: "Privacy Policy" };
  const loaded = {};
  async function showTab(doc) {
    if (!Object.prototype.hasOwnProperty.call(DOCS, doc)) doc = "";
    for (const b of $("tabs").querySelectorAll("button")) b.classList.toggle("active", b.dataset.doc === doc);
    $("intro").hidden = !!doc;
    $("doc").hidden = !doc;
    document.title = doc ? DOCS[doc] + " - all-mo-diary" : "all-mo-diary";
    history.replaceState(null, "", doc ? "?doc=" + doc : location.pathname);
    if (!doc) return;
    // Only if that tab is still the one shown: a slow load, whether it succeeds or fails, must not cover
    // a tab picked meanwhile.
    const show = (html) => {
      if (!$("doc").hidden && document.querySelector("#tabs button.active").dataset.doc === doc) $("doc").innerHTML = html;
    };
    if (!loaded[doc]) {
      $("doc").innerHTML = '<p class="muted">Loading…</p>';
      try {
        const r = await fetch("legal/" + doc + ".md", { cache: "no-cache" });
        if (!r.ok) throw new Error();
        loaded[doc] = window.renderMarkdown(await r.text());
      } catch (e) {
        return show("<p>Couldn't load. Please refresh.</p>");
      }
    }
    show(loaded[doc]);
  }
  $("tabs").onclick = (ev) => {
    const b = ev.target.closest("button");
    if (b) showTab(b.dataset.doc);
  };
  showTab(new URLSearchParams(location.search).get("doc") || "");

  // With a stored session the console link shows at once: the backend can take a minute to wake up,
  // and during that minute the admin is still signed in. Only the backend saying no (401, 403) brings
  // the sign-in button back; the console itself checks again on every request.
  async function showAdmin() {
    $("admin-link").hidden = false;
    $("gsi").hidden = true;
    try {
      const me = await api.call("GET", "/api/admin/me");
      $("account").textContent = me.email;
    } catch (e) {
      if (e.status !== 401 && e.status !== 403) return;
      $("admin-link").hidden = true;
      $("gsi").hidden = false;
    }
  }

  async function onCredential(resp) {
    $("login-note").textContent = "Checking… (the backend may be waking up; up to about a minute)";
    try {
      // Without the stored session, and without touching it when this fails: another tab may have signed in
      // since this one was opened.
      const data = await api.call("POST", "/api/admin/login", { credential: resp.credential }, { session: null });
      api.setToken(data.token);
      $("login-note").textContent = "";
      await showAdmin();
    } catch (e) {
      $("login-note").textContent = e.status === 403 ? "Signed in. This account is not an admin." : e.error;
    }
  }

  function showSignIn() {
    if (!window.google) return;
    google.accounts.id.initialize({ client_id: cfg.googleClientId, callback: onCredential, auto_select: false });
    // A dark button in dark mode; the default outline button becomes a white ring on a dark page.
    const dark = matchMedia("(prefers-color-scheme: dark)").matches;
    google.accounts.id.renderButton($("gsi"), { type: "icon", shape: "circle", theme: dark ? "filled_black" : "outline", size: "large" });
  }

  // Load Google's sign-in script here rather than with inline onload/onerror attributes, so the
  // page's Content-Security-Policy can forbid inline script entirely.
  // Without a client ID there is nothing to sign in to: Google's script isn't loaded at all.
  if (cfg.googleClientId) {
    const gsi = document.createElement("script");
    gsi.src = "https://accounts.google.com/gsi/client?hl=en";
    gsi.async = true;
    gsi.addEventListener("load", showSignIn);
    gsi.addEventListener("error", () => {
      $("login-note").textContent = "Could not load Google sign-in (browsing the site is not affected).";
    });
    document.head.appendChild(gsi);
  }

  // A stored admin session survives reloads and new tabs (localStorage).
  if (api.token()) showAdmin();
})();

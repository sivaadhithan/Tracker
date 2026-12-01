/* =====================================================================
   Lab Tracker – glass motion helpers (preview, 1 Dec 2026)
   Adds a sliding tab highlight, counting-up numbers, an intro animation
   when a screen opens, and a light/dark switch. It only watches the page;
   it never changes data or how the app works. Load after the app script.
   ===================================================================== */
(function () {
  "use strict";
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var root = document.documentElement;

  /* ---------- light / dark switch (remembered in this browser only) ---------- */
  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
  var saved = store("lt-theme");
  if (saved === "light" || saved === "dark") root.setAttribute("data-theme", saved);
  function isDark() {
    var t = root.getAttribute("data-theme");
    if (t) return t === "dark";
    return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
  }
  function themeButton(extraClass) {
    var b = document.createElement("button");
    b.type = "button"; b.className = "theme-btn " + (extraClass || "");
    function paint() { b.textContent = isDark() ? "☀️" : "🌙"; b.setAttribute("aria-label", isDark() ? "Switch to light mode" : "Switch to dark mode"); b.title = b.getAttribute("aria-label"); }
    b.addEventListener("click", function () {
      var next = isDark() ? "light" : "dark";
      root.setAttribute("data-theme", next); store("lt-theme", next); paintAll();
    });
    b._paint = paint; paint(); return b;
  }
  var themeBtns = [];
  function paintAll() { themeBtns.forEach(function (b) { b._paint(); }); }
  var barIn = document.querySelector(".bar-in");
  if (barIn) { var tb = themeButton(); themeBtns.push(tb); var chip = barIn.querySelector(".userchip"); barIn.insertBefore(tb, chip); }
  var login = document.getElementById("view-login");
  if (login) { var tf = themeButton("theme-float"); themeBtns.push(tf); login.appendChild(tf); }

  /* ---------- sliding highlight behind the current tab ---------- */
  var tabs = document.getElementById("tabs") || document.querySelector(".tabs");
  var glider = document.createElement("span");
  glider.className = "tab-glider"; glider.setAttribute("aria-hidden", "true");
  var lastTab = null;
  function placeGlider() {
    if (!tabs) return;
    if (glider.parentNode !== tabs) tabs.insertBefore(glider, tabs.firstChild);
    var cur = tabs.querySelector('[aria-current="page"]');
    if (!cur || !cur.offsetWidth) { glider.style.opacity = "0"; return; }
    glider.style.opacity = "1";
    void glider.offsetWidth; // let the old position settle so the move animates
    glider.style.width = cur.offsetWidth + "px";
    glider.style.transform = "translateX(" + cur.offsetLeft + "px)";
    var name = cur.textContent;
    if (name !== lastTab) { lastTab = name; intro(); }
  }
  if (tabs) {
    new MutationObserver(function () { placeGlider(); }).observe(tabs, { childList: true, subtree: true, attributes: true, attributeFilter: ["aria-current"] });
    window.addEventListener("resize", placeGlider);
  }

  /* ---------- intro: bars grow, cards rise, numbers count up ---------- */
  var introTimer = null, counting = false;
  function intro() {
    if (reduce) return;
    document.body.classList.add("fx-intro"); counting = true;
    clearTimeout(introTimer);
    introTimer = setTimeout(function () { document.body.classList.remove("fx-intro"); counting = false; }, 1100);
    requestAnimationFrame(function () { countUpIn(document); });
  }
  var NUM = /^(\s*)(-?\d[\d,]*\.?\d*)(.*)$/;
  function countUp(node) {
    if (node._counted) return; node._counted = true;
    var t = node.firstChild;
    if (!t || t.nodeType !== 3) return;
    var m = NUM.exec(t.nodeValue); if (!m) return;
    var target = parseFloat(m[2].replace(/,/g, "")); if (!isFinite(target) || target === 0) return;
    var dp = (m[2].split(".")[1] || "").length, start = null, dur = 800;
    var fmt = function (v) { return v.toLocaleString(undefined, { minimumFractionDigits: dp, maximumFractionDigits: dp }); };
    function step(ts) {
      if (start === null) start = ts;
      var p = Math.min(1, (ts - start) / dur), e = 1 - Math.pow(1 - p, 3);
      if (t.parentNode !== node) return; // app re-rendered meanwhile
      t.nodeValue = m[1] + (p < 1 ? fmt(target * e) : m[2]) + m[3];
      if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }
  function countUpIn(scope) {
    if (!counting) return;
    var list = scope.querySelectorAll ? scope.querySelectorAll(".kpi .v, .bigp .pct") : [];
    for (var i = 0; i < list.length; i++) if (list[i].offsetParent !== null) countUp(list[i]);
  }
  var app = document.getElementById("app");
  if (app) new MutationObserver(function (muts) {
    if (!counting) return;
    for (var i = 0; i < muts.length; i++) for (var j = 0; j < muts[i].addedNodes.length; j++) {
      var n = muts[i].addedNodes[j]; if (n.nodeType === 1) countUpIn(n.parentNode || n);
    }
  }).observe(app, { childList: true, subtree: true });

  /* ---------- after sign-in, play the intro once the app appears ---------- */
  if (app) new MutationObserver(function () { if (!app.hidden) { lastTab = null; placeGlider(); } })
    .observe(app, { attributes: true, attributeFilter: ["hidden"] });

  placeGlider();
})();

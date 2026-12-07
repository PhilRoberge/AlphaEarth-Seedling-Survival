/* Rim Fire seedlings: embed messaging, survival map explorer, planting sites, scroll reveals. */
(function () {
  "use strict";
  var CFG = window.SEEDLINGS_CONFIG || {};
  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- Embedding in Squarespace: report height, ask parent to scroll for in-page links ---------- */
  var embedded = /[?&]embed=1\b/.test(location.search);
  try { embedded = embedded || window.self !== window.top; } catch (e) { embedded = true; }
  if (embedded) {
    document.documentElement.classList.add("embedded");
    var target = CFG.parentOrigin || "*", lastH = 0;
    var sendHeight = function () {
      var h = Math.ceil(document.documentElement.scrollHeight);
      if (Math.abs(h - lastH) > 1) { lastH = h; window.parent.postMessage({ type: "seedlings:height", height: h }, target); }
    };
    window.addEventListener("load", sendHeight);
    window.addEventListener("resize", sendHeight);
    if ("ResizeObserver" in window) new ResizeObserver(sendHeight).observe(document.body);
    setInterval(sendHeight, 1500);
    document.addEventListener("click", function (e) {
      var a = e.target.closest && e.target.closest('a[href^="#"]');
      if (!a) return;
      var el = document.querySelector(a.getAttribute("href"));
      if (!el) return;
      e.preventDefault();
      window.parent.postMessage({ type: "seedlings:scroll", top: el.getBoundingClientRect().top + window.scrollY }, target);
    });
  }

  /* ---------- Survival explorer ---------- */
  var NAMES = { PILA: "Sugar pine", PSME: "Douglas-fir", PIPO: "Ponderosa pine", CADE: "Incense cedar" };
  var COLORS = { PILA: ["#E9F1FF", "#4285F4", "#173B91"], PSME: ["#E8F6EB", "#34A853", "#075629"], PIPO: ["#FFF6D9", "#FBBC04", "#835400"], CADE: ["#FCECE7", "#EA4335", "#8C241B"] };
  var cur = "PILA";
  var swipe = document.getElementById("swipe");
  var range = document.getElementById("swipe-range");
  var spMap = document.getElementById("sp-map");
  var tagLeft = document.getElementById("tag-left");
  var ramp = document.getElementById("ramp");
  var tip = document.getElementById("tip");
  var box = document.getElementById("hover-box");

  function setRamp() {
    var c = COLORS[cur];
    ramp.style.background = "linear-gradient(90deg," + c[0] + "," + c[1] + " 53%," + c[2] + ")";
  }
  setRamp();
  // Preload the other species maps so switching is instant.
  Object.keys(NAMES).forEach(function (k) { var i = new Image(); i.src = "assets/img/map-" + k + ".webp"; });

  document.querySelectorAll(".sp-toggle button").forEach(function (b) {
    b.addEventListener("click", function () {
      cur = b.dataset.sp;
      document.querySelectorAll(".sp-toggle button").forEach(function (o) { var on = o === b; o.classList.toggle("on", on); o.setAttribute("aria-pressed", on); });
      spMap.src = "assets/img/map-" + cur + ".webp";
      spMap.alt = "Predicted year-3 survival of planted " + NAMES[cur].toLowerCase() + " seedlings across the Rim Fire.";
      tagLeft.textContent = "Predicted survival: " + NAMES[cur];
      setRamp();
      document.querySelectorAll(".sp-bar").forEach(function (r) { r.classList.toggle("cur", r.dataset.sp === cur); });
    });
  });
  document.querySelector('.sp-bar[data-sp="PILA"]').classList.add("cur");

  // Swipe divider
  function setPos(p) { p = Math.max(0, Math.min(100, p)); swipe.style.setProperty("--pos", p + "%"); range.value = p; }
  range.addEventListener("input", function () { setPos(+range.value); swipe.classList.add("touched"); });
  var handle = swipe.querySelector(".swipe-line span"), dragging = false;
  function dragTo(e) { var r = swipe.getBoundingClientRect(); setPos((e.clientX - r.left) / r.width * 100); }
  handle.addEventListener("pointerdown", function (e) { dragging = true; swipe.classList.add("touched"); handle.setPointerCapture(e.pointerId); e.preventDefault(); });
  handle.addEventListener("pointermove", function (e) { if (dragging) dragTo(e); });
  handle.addEventListener("pointerup", function () { dragging = false; });
  handle.addEventListener("keydown", function (e) {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") { setPos(+range.value + (e.key === "ArrowLeft" ? -4 : 4)); e.preventDefault(); }
  });
  handle.tabIndex = 0; handle.setAttribute("role", "slider"); handle.setAttribute("aria-label", "Divider between the survival map and the AlphaEarth embedding map");

  // Hover read-out from the 200 m grid
  var grid = null;
  fetch("data/grid.json").then(function (r) { return r.json(); }).then(function (g) {
    var bin = atob(g.data), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    g.bytes = bytes; grid = g;
  }).catch(function () { /* map still works without the read-out */ });

  var where = document.getElementById("cell-where"), big = document.getElementById("cell-big");
  function readCell(e) {
    if (!grid || dragging) return;
    var r = swipe.getBoundingClientRect();
    var fx = (e.clientX - r.left) / r.width, fy = (e.clientY - r.top) / r.height;
    var b = grid.bounds;
    var east = b[0] + fx * (b[2] - b[0]), north = b[3] - fy * (b[3] - b[1]);
    var col = Math.round((east - grid.x0) / grid.cell), row = Math.round((grid.y1 - north) / grid.cell);
    if (col < 0 || row < 0 || col >= grid.nx || row >= grid.ny) return clearCell();
    var n = grid.nx * grid.ny, idx = row * grid.nx + col, vals = {}, any = false;
    grid.species.forEach(function (k, s) { var v = grid.bytes[s * n + idx]; vals[k] = v; if (v !== 255) any = true; });
    if (!any) return clearCell("Outside model applicability");
    var best = grid.species.reduce(function (a, k) { return vals[k] > vals[a] ? k : a; }, grid.species[0]);
    document.querySelectorAll(".sp-bar").forEach(function (bar) {
      var v = vals[bar.dataset.sp];
      bar.style.setProperty("--p", v);
      bar.querySelector(".f").style.setProperty("--p", v);
      bar.querySelector(".v").textContent = v + "%";
      bar.classList.toggle("best", bar.dataset.sp === best);
    });
    where.textContent = "200 m square at " + (east / 1000).toFixed(1) + " km E, " + (north / 1000).toFixed(1) + " km N (UTM 10N)";
    big.innerHTML = "<b>" + NAMES[best] + "</b> is predicted to survive best here";
    // Hover square and tooltip
    var cx = (grid.x0 + col * grid.cell - b[0]) / (b[2] - b[0]), cy = (b[3] - (grid.y1 - row * grid.cell)) / (b[3] - b[1]);
    var cw = grid.cell / (b[2] - b[0]) * 100, ch = grid.cell / (b[3] - b[1]) * 100;
    box.hidden = false;
    box.style.left = (cx * 100 - cw / 2) + "%"; box.style.top = (cy * 100 - ch / 2) + "%";
    box.style.width = "max(" + cw + "%, 8px)"; box.style.height = "max(" + ch + "%, 8px)";
    tip.hidden = false;
    tip.innerHTML = NAMES[cur] + ": <b>" + vals[cur] + "%</b>";
    var tx = e.clientX - r.left, ty = e.clientY - r.top;
    tip.style.left = tx + "px"; tip.style.top = ty + "px";
    tip.style.transform = tx > r.width * 0.7 ? "translate(calc(-100% - 14px), -50%)" : "translate(14px, -50%)";
  }
  function clearCell(msg) {
    box.hidden = true; tip.hidden = true;
    where.textContent = msg || "Point at the map";
    big.textContent = msg ? "Unlike the training sites, so no prediction" : "Which species survives best here?";
    document.querySelectorAll(".sp-bar").forEach(function (bar) { bar.querySelector(".f").style.setProperty("--p", 0); bar.querySelector(".v").textContent = "–"; bar.classList.remove("best"); });
  }
  swipe.addEventListener("pointermove", readCell);
  swipe.addEventListener("pointerleave", function () { box.hidden = true; tip.hidden = true; });

  /* ---------- Planting sites ---------- */
  var svg = document.getElementById("sites-svg"), siteTip = document.getElementById("site-tip");
  fetch("data/sites.json").then(function (r) { return r.json(); }).then(function (sites) {
    var ns = "http://www.w3.org/2000/svg";
    sites.forEach(function (s) {
      var c = document.createElementNS(ns, "circle");
      c.setAttribute("cx", (s.x * 1000).toFixed(1)); c.setAttribute("cy", (s.y * 738).toFixed(1)); c.setAttribute("r", 7);
      c.setAttribute("fill", COLORS[s.sp][1]);
      var total = s.n.PIPO + s.n.CADE + s.n.PSME + s.n.PILA;
      c.addEventListener("pointerenter", function () {
        siteTip.hidden = false;
        siteTip.innerHTML = "<b>" + total.toLocaleString() + "</b> seedlings<br>" +
          Object.keys(NAMES).filter(function (k) { return s.n[k]; }).map(function (k) { return NAMES[k] + " " + s.n[k].toLocaleString(); }).join("<br>");
        siteTip.style.left = (s.x * 100) + "%"; siteTip.style.top = (s.y * 100) + "%";
        siteTip.style.transform = s.x > 0.65 ? "translate(calc(-100% - 14px), -50%)" : "translate(14px, -50%)";
      });
      c.addEventListener("pointerleave", function () { siteTip.hidden = true; });
      svg.appendChild(c);
    });
    // keep dots round although the SVG stretches with the map
    var fix = function () { var r = svg.getBoundingClientRect(); if (!r.width) return; svg.querySelectorAll("circle").forEach(function (c) { c.setAttribute("r", 6.5 * 1000 / r.width * (r.width > 500 ? 1 : 1.3)); }); };
    svg.setAttribute("preserveAspectRatio", "xMidYMid meet"); fix(); window.addEventListener("resize", fix);
  });

  /* ---------- Emails (assembled in the browser to keep them out of scrapers) ---------- */
  document.querySelectorAll("a.mail").forEach(function (a) {
    var addr = a.dataset.user + "@" + a.dataset.domain;
    a.href = "mailto:" + addr;
  });

  /* ---------- Scroll reveals ---------- */
  var reveal = document.querySelectorAll(".rv");
  if ("IntersectionObserver" in window && !reduceMotion && !embedded) {
    document.documentElement.classList.add("rv-on");
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); } });
    }, { rootMargin: "0px 0px -10% 0px" });
    reveal.forEach(function (el) { io.observe(el); });
  }
})();

/* VeriScribe site behaviour: navigation, search, theme, diagrams. No dependencies. */
(function () {
  "use strict";
  var root = document.documentElement.getAttribute("data-root") || "";
  var here = location.pathname.replace(/\/index\.html$/, "/");

  function abs(u) { return root + u; }
  function samePage(href) {
    try {
      var a = new URL(href, location.href);
      return a.pathname.replace(/\/index\.html$/, "/") === here;
    } catch (e) { return false; }
  }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  /* ---------------------------------------------------------------- navigation */
  function buildNav() {
    var nav = document.getElementById("nav");
    if (!nav || !window.VS_NAV) return;
    var groups = window.VS_NAV.g || [];
    var current = null;
    groups.forEach(function (g) {
      var d = el("details");
      var s = el("summary", null, g.t + " ");
      s.appendChild(el("span", "n", String(g.i.length)));
      d.appendChild(s);
      var ul = el("ul");
      var lastScope = null;
      var grouped = g.t === "Classes" && g.i.some(function (it) { return it[2]; });
      g.i.forEach(function (it) {
        if (grouped && it[2] !== lastScope) {
          lastScope = it[2];
          var h = el("li", "pkghead", it[2] || "$unit");
          h.setAttribute("aria-hidden", "true");
          ul.appendChild(h);
        }
        var li = el("li");
        var a = el("a", null, it[0]);
        a.href = abs(it[1]);
        if (samePage(a.href)) { a.setAttribute("aria-current", "page"); current = a; d.open = true; }
        li.appendChild(a);
        ul.appendChild(li);
      });
      d.appendChild(ul);
      if (g.i.length <= 60) d.open = true;
      nav.appendChild(d);
    });
    if (current) {
      var sb = document.getElementById("sidebar");
      var r = current.getBoundingClientRect();
      if (sb && r.top > window.innerHeight * 0.6) sb.scrollTop = r.top - 160;
    }
    var f = document.getElementById("navfilter");
    if (f) f.addEventListener("input", function () {
      var q = f.value.trim().toLowerCase();
      nav.querySelectorAll("details").forEach(function (d) {
        var any = false;
        d.querySelectorAll("li").forEach(function (li) {
          if (li.classList.contains("pkghead")) { li.hidden = !!q; return; }
          var hit = !q || li.textContent.toLowerCase().indexOf(q) >= 0;
          li.hidden = !hit; any = any || hit;
        });
        d.hidden = !any;
        if (q && any) d.open = true;
      });
    });
    var t = document.getElementById("navtoggle");
    if (t) t.addEventListener("click", function () {
      var open = document.body.classList.toggle("nav-open");
      t.setAttribute("aria-expanded", open ? "true" : "false");
    });
  }

  /* ---------------------------------------------------------------- search */
  // kinds that name a page of their own (design units, types, UVM roles) rank above members
  var ENTITY = {};
  ("module interface program package class enum struct union typedef driver monitor sequencer agent env test " +
   "scoreboard subscriber sequence|sequence item|transaction|object|component|callback|memory|tlm fifo|" +
   "register|register block|register file|register field|register adapter|register predictor|report catcher")
    .split("|").forEach(function (chunk, i) {
      (i === 0 ? chunk.split(" ") : [chunk]).forEach(function (k) { ENTITY[k] = 1; });
    });
  function score(q, row) {
    var n = row[0].toLowerCase(), full = (row[2] ? row[2] + "::" : "") + row[0];
    var s = 0;
    if (q.indexOf("::") >= 0 || q.indexOf(".") >= 0) {
      var f = full.toLowerCase().replace(/\./g, "::"), qq = q.replace(/\./g, "::");
      var at = f.indexOf(qq);
      if (f === qq) s = 100;
      else if (at === 0) s = 80 - (f.length - qq.length) * 0.2;  // shortest qualified name first
      else if (at > 0) s = 60 - at * 0.3 - (f.length - qq.length) * 0.05;
    } else if (n === q) s = 100;
    else if (n.indexOf(q) === 0) s = 82 - (n.length - q.length) * 0.15;
    else {
      var i = n.indexOf(q);
      if (i >= 0) s = 62 - i * 0.4 - (n.length - q.length) * 0.05;
      else {
        var j = 0, gaps = 0, last = -1;
        for (var k = 0; k < n.length && j < q.length; k++) {
          if (n[k] === q[j]) { if (last >= 0 && k - last > 1) gaps++; last = k; j++; }
        }
        if (j === q.length) s = 34 - gaps * 2 - (n.length - q.length) * 0.05;
      }
    }
    if (s > 0 && ENTITY[row[1]]) s += 9;
    return s;
  }
  function setupSearch() {
    var q = document.getElementById("q"), out = document.getElementById("results");
    if (!q || !out) return;
    var hits = [], sel = -1;
    function close() { out.hidden = true; q.setAttribute("aria-expanded", "false"); sel = -1; }
    function render() {
      out.innerHTML = "";
      if (!hits.length) {
        var e = el("li", "r-empty", q.value.trim() ? "No matches. Try part of a name, or pkg::name." : "");
        if (q.value.trim()) out.appendChild(e);
      }
      hits.forEach(function (r, i) {
        var li = el("li");
        li.id = "res-" + i;
        li.setAttribute("role", "option");
        li.setAttribute("aria-selected", i === sel ? "true" : "false");
        var nm = el("span", "r-name");
        if (r[2]) { nm.appendChild(el("span", "r-qual", r[2] + "::")); }
        nm.appendChild(document.createTextNode(r[0]));
        li.appendChild(nm);
        li.appendChild(el("span", "r-kind", r[1]));
        if (r[4]) li.appendChild(el("span", "r-brief", r[4]));
        li.addEventListener("mousedown", function (ev) { ev.preventDefault(); go(i); });
        out.appendChild(li);
      });
      out.hidden = !q.value.trim();
      q.setAttribute("aria-expanded", out.hidden ? "false" : "true");
      q.setAttribute("aria-activedescendant", sel >= 0 ? "res-" + sel : "");
    }
    function go(i) { if (hits[i]) location.href = abs(hits[i][3]); }
    function run() {
      var data = window.VS_SEARCH || [];
      var s = q.value.trim().toLowerCase();
      if (!s) { hits = []; close(); return; }
      var scored = [];
      for (var i = 0; i < data.length; i++) {
        var v = score(s, data[i]);
        if (v > 0) scored.push([v, i]);
      }
      scored.sort(function (a, b) { return b[0] - a[0] || data[a[1]][0].length - data[b[1]][0].length; });
      hits = scored.slice(0, 30).map(function (x) { return data[x[1]]; });
      sel = hits.length ? 0 : -1;
      render();
    }
    q.addEventListener("input", run);
    q.addEventListener("focus", function () { if (q.value.trim()) run(); });
    q.addEventListener("blur", function () { setTimeout(close, 120); });
    q.addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown") { e.preventDefault(); if (hits.length) { sel = (sel + 1) % hits.length; render(); scrollSel(); } }
      else if (e.key === "ArrowUp") { e.preventDefault(); if (hits.length) { sel = (sel - 1 + hits.length) % hits.length; render(); scrollSel(); } }
      else if (e.key === "Enter") { e.preventDefault(); go(sel < 0 ? 0 : sel); }
      else if (e.key === "Escape") { q.value = ""; close(); q.blur(); }
    });
    function scrollSel() { var n = document.getElementById("res-" + sel); if (n && n.scrollIntoView) n.scrollIntoView({ block: "nearest" }); }
    document.addEventListener("keydown", function (e) {
      var t = e.target;
      var typing = t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable);
      if (e.key === "/" && !typing) { e.preventDefault(); q.focus(); q.select(); }
    });
  }

  /* ---------------------------------------------------------------- theme */
  function setupTheme() {
    var b = document.getElementById("theme");
    if (!b) return;
    b.addEventListener("click", function () {
      var cur = document.documentElement.dataset.theme ||
        (window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
      var next = cur === "dark" ? "light" : "dark";
      document.documentElement.dataset.theme = next;
      try { localStorage.setItem("vs-theme", next); } catch (e) { /* storage unavailable */ }
    });
  }

  /* ---------------------------------------------------------------- diagrams */
  function diagrams() {
    if (window.WaveDrom && document.querySelector('script[type="WaveDrom"]')) {
      try { window.WaveDrom.ProcessAll(); } catch (e) { /* leave the source visible */ }
    }
    if (window.mermaid && document.querySelector("pre.mermaid")) {
      var dark = (document.documentElement.dataset.theme || "") === "dark" ||
        (!document.documentElement.dataset.theme && window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches);
      try { window.mermaid.initialize({ startOnLoad: false, theme: dark ? "dark" : "neutral" }); window.mermaid.run(); } catch (e) { /* keep source */ }
    }
  }

  buildNav();
  setupSearch();
  setupTheme();
  if (document.readyState === "complete") diagrams();
  else window.addEventListener("load", diagrams);
})();

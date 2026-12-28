/* Page wiring for the road hazmat TREM pack. Rules in rules.js, logic in hazmat.js. No network. */
(function () {
  "use strict";
  var H = window.Hazmat, R = window.HazRules, KEY = "omsme-hazmat-trem-pack";
  var $ = function (id) { return document.getElementById(id); };
  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k];
      if (v == null || v === false) return;
      if (k === "text") e.textContent = v; else if (k === "cls") e.className = v; else e.setAttribute(k, v === true ? "" : v);
    });
    (kids || []).forEach(function (c) { if (c != null) e.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return e;
  }
  function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); return n; }
  function td(label, kids, cls) { return el("td", { "data-label": label, cls: cls }, kids); }
  function opt(value, text, sel) { var o = el("option", { value: value, text: text }); if (sel) o.selected = true; return o; }

  // ---- load: never write over data we could not read ----
  var state, broken = false, saveErr = "", raw = null;
  try { raw = localStorage.getItem(KEY); } catch (e) { raw = null; }
  if (raw === null) state = H.defaults();
  else {
    var got = H.parseState(raw);
    if (got.ok) state = got.state;
    else { broken = true; state = H.defaults(); $("broken-why").textContent = got.error; $("broken").hidden = false; }
  }
  function save() {
    if (broken) { saveErr = "Not saved: the stored data could not be read, so nothing is written over it until you restore a backup or start again."; return false; }
    try { localStorage.setItem(KEY, JSON.stringify(state)); saveErr = ""; return true; }
    catch (e) { saveErr = "Could not save in this browser (" + e.name + "). Download a backup now, or your changes will be lost."; return false; }
  }
  $("broken-reset").addEventListener("click", function () {
    if (!window.confirm("Erase the unreadable data in this browser and start with empty tables?")) return;
    broken = false; state = H.defaults(); $("broken").hidden = true; save(); cur = ""; renderAll();
  });
  function nextId(p) { state.seq += 1; return p + state.seq; }
  function today() { return H.localDate(new Date()); } // taken each time it is needed

  // ---- tabs ----
  var tabs = Array.prototype.slice.call(document.querySelectorAll("[role=tab]"));
  function show(name) {
    tabs.forEach(function (t) { var on = t.dataset.tab === name; t.setAttribute("aria-selected", on); t.tabIndex = on ? 0 : -1; $("panel-" + t.dataset.tab).hidden = !on; });
    renderAll();
  }
  tabs.forEach(function (t, i) {
    t.addEventListener("click", function () { show(t.dataset.tab); });
    t.addEventListener("keydown", function (e) {
      var step = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!step) return;
      var n = tabs[(i + step + tabs.length) % tabs.length]; n.focus(); show(n.dataset.tab); e.preventDefault();
    });
  });

  // ---- status ----
  var note = "";
  function renderStatus() {
    var issued = state.trips.filter(function (t) { return t.status === "issued"; }).length;
    var due = state.drivers.filter(function (d) { var w = H.worst(H.driverAsOf(d, today(), state.settings.warnDays)).state; return w !== "ok" && w !== "none"; }).length;
    var s = state.goods.length + " dangerous-goods rows · " + state.drivers.length + " drivers (" + due + " need attention) · " +
      state.trips.length + " trips (" + issued + " issued). Saved in this browser only.";
    $("status").textContent = (saveErr ? saveErr + " " : "") + (note ? note + " " : "") + s;
    $("status").className = "status noprint" + (saveErr ? " bad" : "");
  }

  // ================= 1. Trip =================
  var cur = state.trips.length ? state.trips[state.trips.length - 1].id : "";
  function trip() { for (var i = 0; i < state.trips.length; i++) if (state.trips[i].id === cur) return state.trips[i]; return null; }
  function tripName(t) { return (t.ref || "Trip " + t.id.replace(/\D/g, "")) + (t.status === "issued" ? " · issued" : " · draft") + (H.isDateTime(t.depart) ? " · " + H.fmtDate(t.depart.slice(0, 10)) : ""); }

  function renderTripPick() {
    var p = clear($("trip-pick"));
    if (!state.trips.length) p.appendChild(opt("", "— no trips yet —"));
    state.trips.slice().reverse().forEach(function (t) { p.appendChild(opt(t.id, tripName(t), t.id === cur)); });
    p.disabled = !state.trips.length;
  }
  $("trip-pick").addEventListener("change", function () { cur = this.value; renderTrip(); });
  $("trip-new").addEventListener("click", function () {
    var t = H.blankTrip(nextId("t")); t.createdAt = new Date().toISOString();
    state.trips.push(t); cur = t.id; save(); renderTripPick(); renderTrip(); $("t-ref").focus();
  });

  Array.prototype.forEach.call(document.querySelectorAll("[data-t]"), function (inp) {
    inp.addEventListener("input", function () { var t = trip(); if (!t || t.status === "issued") return; t[inp.dataset.t] = inp.value; save(); refreshPack(); });
  });
  $("t-driver").addEventListener("change", function () { var t = trip(); if (!t || t.status === "issued") return; t.driverId = this.value; save(); refreshPack(); });
  $("line-add").addEventListener("click", function () { var t = trip(); if (!t) return; t.lines.push(H.blankLine()); save(); renderLines(); refreshPack(); });

  function renderTrip() {
    var t = trip();
    $("trip-none").hidden = !!t; $("trip-form").hidden = !t; $("trip-actions").hidden = !t;
    if (!t) { clear($("verdict")); clear($("pack")); return; }
    Array.prototype.forEach.call(document.querySelectorAll("[data-t]"), function (inp) { inp.value = t[inp.dataset.t] || ""; });
    var dsel = clear($("t-driver"));
    dsel.appendChild(opt("", "— choose a driver —", !t.driverId));
    state.drivers.forEach(function (d) { dsel.appendChild(opt(d.id, d.name + " · " + d.dl, d.id === t.driverId)); });
    if (t.driverId && !state.drivers.some(function (d) { return d.id === t.driverId; })) dsel.appendChild(opt(t.driverId, "(driver no longer in the register)", true));
    renderLines(); renderChecks();
    $("trip-fields").disabled = t.status === "issued";
    refreshPack();
  }

  function renderLines() {
    var t = trip(), box = clear($("lines"));
    if (!t) return;
    t.lines.forEach(function (l, i) {
      var n = i + 1, info = el("p", { cls: "fine lineinfo", id: "li-" + i, role: "status" });
      var un = el("input", { type: "text", id: "l-un-" + i, inputmode: "text", placeholder: "e.g. 1203" }); un.value = l.un;
      var pick = el("select", { id: "l-pick-" + i });
      var qty = el("input", { type: "text", id: "l-qty-" + i, inputmode: "decimal", placeholder: "e.g. 12,000" }); qty.value = l.qty;
      var unit = el("select", { id: "l-unit-" + i }, [opt("", "— unit —", !l.unit)].concat(Object.keys(H.UNITS).map(function (k) { return opt(k, H.UNITS[k], l.unit === k); })));
      var pk = el("input", { type: "text", id: "l-pk-" + i, inputmode: "numeric", placeholder: "optional" }); pk.value = l.packages;
      var rm = el("button", { type: "button", cls: "btn ghost small danger", text: "Remove line " + n });
      box.appendChild(el("fieldset", { cls: "line" }, [el("legend", { text: "Line " + n }),
        el("div", { cls: "row2" }, [
          el("div", { cls: "field" }, [el("label", { for: un.id, text: "UN number" }), un]),
          el("div", { cls: "field" }, [el("label", { for: pick.id, text: "Row in the table" }), pick])]),
        info,
        el("div", { cls: "row3" }, [
          el("div", { cls: "field" }, [el("label", { for: qty.id, text: "Quantity" }), qty]),
          el("div", { cls: "field" }, [el("label", { for: unit.id, text: "Unit" }), unit]),
          el("div", { cls: "field" }, [el("label", { for: pk.id, text: "Packages" }), pk])]),
        rm]));
      function upd() { lineInfo(l, pick, info); }
      un.addEventListener("input", function () { l.un = un.value; l.goodsId = ""; save(); upd(); refreshPack(); }); // a new UN number clears the old choice
      pick.addEventListener("change", function () { l.goodsId = pick.value; save(); upd(); refreshPack(); });
      qty.addEventListener("input", function () { l.qty = qty.value; save(); refreshPack(); });
      unit.addEventListener("change", function () { l.unit = unit.value; save(); refreshPack(); });
      pk.addEventListener("input", function () { l.packages = pk.value; save(); refreshPack(); });
      rm.addEventListener("click", function () { t.lines.splice(i, 1); save(); renderLines(); refreshPack(); });
      upd();
    });
  }
  function lineInfo(l, pick, info) {
    clear(pick); info.className = "fine lineinfo";
    var u = H.normUN(l.un);
    if (!u.ok) { pick.appendChild(opt("", "—")); pick.disabled = true; info.textContent = l.un ? u.error : ""; if (l.un) info.className += " bad"; return; }
    var f = H.findGoods(state.goods, u.un);
    if (!f.length) { pick.appendChild(opt("", "—")); pick.disabled = true; info.textContent = "UN " + u.un + " is not in this tool's data. Add it on the Dangerous goods tab."; info.className += " bad"; return; }
    pick.disabled = false;
    if (f.length > 1) pick.appendChild(opt("", "— choose one of " + f.length + " rows —", !l.goodsId));
    f.forEach(function (g) { pick.appendChild(opt(g.id, g.name.slice(0, 60) + (g.pg ? " · PG " + g.pg : ""), g.id === l.goodsId || (f.length === 1))); });
    var g = f.length === 1 ? f[0] : f.filter(function (x) { return x.id === l.goodsId; })[0];
    info.textContent = g ? "UN " + g.un + " · class " + g.cls + (g.sub.length ? " (subsidiary " + g.sub.join(", ") + ")" : "") + (g.pg ? " · PG " + g.pg : "") + (H.cardMissing(g).length ? " · TREM card incomplete" : "") : "";
  }

  function renderChecks() {
    var t = trip(), box = clear($("checks"));
    R.CHECKS.forEach(function (c) {
      var s = el("select", { id: "c-" + c.key }, [opt("", "— not checked —", !t.checks[c.key]), opt("yes", "Yes, checked", t.checks[c.key] === "yes"), c.na ? opt("na", "Not applicable to this trip", t.checks[c.key] === "na") : null]);
      s.addEventListener("change", function () { t.checks[c.key] = s.value; save(); refreshPack(); });
      box.appendChild(el("div", { cls: "field check" + (c.unverified ? " unverified" : "") }, [
        el("label", { for: s.id }, [c.text, el("span", { cls: "hint", text: " · rule " + c.rule + (c.unverified ? " · unverified" : "") })]), s]));
    });
  }

  function currentPack() {
    var t = trip();
    if (!t) return null;
    return t.status === "issued" ? t.snapshot : H.buildPack(t, state);
  }
  function refreshPack() {
    var t = trip(), v = clear($("verdict")), p = currentPack();
    if (!t) return;
    if (t.status === "issued") {
      v.appendChild(el("div", { cls: "okbox" }, [el("strong", { text: "Issued " + H.localStamp(t.issuedAt) + ". " }), "This pack is frozen: later edits to the tables do not change it. To change anything, copy it to a new trip."]));
    } else {
      if (p.blockers.length) v.appendChild(el("div", { cls: "errors" }, [el("strong", { text: p.blockers.length + " thing(s) to fix before this pack can be issued" }), el("ul", { cls: "plain" }, p.blockers.map(function (b) { return el("li", { text: b }); }))]));
      if (p.drafts.length) v.appendChild(el("div", { cls: "draft" }, [el("strong", { text: "DRAFT: " + p.drafts.length + " figure(s) or choice(s) not confirmed on the Rules tab" }), el("ul", { cls: "plain" }, p.drafts.map(function (b) { return el("li", { text: b }); }))]));
      if (p.canIssue) v.appendChild(el("div", { cls: "okbox" }, [el("strong", { text: "Ready to issue. " }), "Every field the tool checks is filled in. It cannot check what is physically on the vehicle."]));
    }
    $("trip-issue").disabled = t.status === "issued" || !p.canIssue;
    $("trip-delete").hidden = t.status === "issued";
    renderPack(p, t);
    renderStatus();
  }
  $("trip-issue").addEventListener("click", function () {
    var t = trip(); if (!t || t.status === "issued") return;
    var p = H.buildPack(t, state);
    if (!p.canIssue) { refreshPack(); return; }
    if (!window.confirm("Issue this pack? It is frozen from now on.")) return;
    var i = state.trips.indexOf(t);
    state.trips[i] = H.issue(t, p, new Date().toISOString());
    if (!save()) { state.trips[i] = t; note = "Not issued: the pack could not be saved."; }
    else note = "Pack issued and frozen.";
    renderTripPick(); renderTrip();
  });
  $("trip-print").addEventListener("click", function () { window.print(); });
  $("trip-copy").addEventListener("click", function () {
    var t = trip(); if (!t) return;
    var n = H.blankTrip(nextId("t"));
    ["vehicle", "consignor", "consignorPhone", "expertName", "expertPhone", "consignee", "from", "to", "route", "emergencyName", "emergencyPhone", "driverId"].forEach(function (k) { n[k] = t[k]; });
    n.lines = t.lines.map(function (l) { return { un: l.un, goodsId: l.goodsId, qty: l.qty, unit: l.unit, packages: l.packages }; });
    n.ref = t.ref ? t.ref + " (copy)" : ""; n.createdAt = new Date().toISOString();
    state.trips.push(n); cur = n.id; save();
    note = "Copied. Timetable and checks are blank: answer them again for this trip.";
    renderTripPick(); renderTrip();
  });
  $("trip-delete").addEventListener("click", function () {
    var t = trip(); if (!t || t.status === "issued") return;
    if (!window.confirm("Delete this draft trip?")) return;
    state.trips.splice(state.trips.indexOf(t), 1); cur = state.trips.length ? state.trips[state.trips.length - 1].id : ""; save();
    renderTripPick(); renderTrip();
  });

  // ---- the printable pack ----
  function facts(rows) {
    return el("dl", { cls: "facts" }, rows.map(function (r) { return el("div", null, [el("dt", { text: r[0] }), el("dd", { text: r[1] || "—" })]); }));
  }
  function tbl(heads, rows) {
    return el("table", { cls: "tbl" }, [el("thead", null, [el("tr", null, heads.map(function (h) { return el("th", { text: h }); }))]),
      el("tbody", null, rows.map(function (r) { return el("tr", null, r.map(function (c, i) { return td(heads[i], [c == null ? "—" : String(c)]); })); }))]);
  }
  function renderPack(p, t) {
    var box = clear($("pack")), tr = p.trip, issued = t.status === "issued";
    var stamp = issued ? "ISSUED " + H.localStamp(t.issuedAt) : p.blockers.length ? "NOT READY: " + p.blockers.length + " problem(s). Do not hand to the driver." : p.drafts.length ? "DRAFT: figures not confirmed" : "Ready to issue (not yet issued)";
    box.appendChild(el("div", { cls: "stamp " + (issued ? "ok" : p.blockers.length ? "no" : "dr") }, [stamp]));
    box.appendChild(el("h2", { text: "Dangerous goods trip pack" + (tr.ref ? ": " + tr.ref : "") }));
    var emerg = (tr.emergencyName || "—") + " · " + (tr.emergencyPhone || "—");
    var expert = tr.expertName || tr.expertPhone ? (tr.expertName || "—") + " · " + (tr.expertPhone || "—") : "";
    box.appendChild(facts([["Vehicle", tr.vehicle], ["Consignor", (tr.consignor || "—") + " · " + (tr.consignorPhone || "—")], ["Expert", expert],
      ["Emergency services", emerg], ["Consignee", tr.consignee], ["From → to", (tr.from || "—") + " → " + (tr.to || "—")], ["Route laid down (rule 132(4))", tr.route],
      ["Timetable (rule 132(4))", "Depart " + (H.fmtDateTime(tr.depart) || "—") + " · arrive " + (H.fmtDateTime(tr.arrive) || "—") + " · back " + (H.fmtDateTime(tr.back) || "—")]]));

    box.appendChild(el("h3", { text: "Driver (rules 9, 132(5))" }));
    if (p.driver) {
      box.appendChild(facts([["Name", p.driver.name], ["Licence number", p.driver.dl], ["Training", (p.driver.trainingCert || "—") + (p.driver.trainingInstitute ? " · " + p.driver.trainingInstitute : "")]]));
      if (p.creds.length) box.appendChild(tbl(["Credential", "Result", "Detail"], p.creds.map(function (c) { return [c.what, c.ok ? "OK" : "FAILS", c.msg]; })));
    } else box.appendChild(el("p", { cls: "bad", text: "No driver chosen." }));

    box.appendChild(el("h3", { text: "Goods" }));
    box.appendChild(tbl(["UN", "Proper shipping name", "Class", "Subsidiary", "PG", "Quantity", "Packages"], p.lines.map(function (l) {
      return l.goods ? ["UN " + l.goods.un, l.goods.name, l.goods.cls, l.goods.sub.join(", ") || "none", l.goods.pg || "none", H.fmtQty(l.qty) + " " + (H.UNITS[l.unit] || ""), l.packages || "—"]
        : [l.un || "—", "NOT IN THIS TOOL'S DATA", "—", "—", "—", l.qty, l.packages || "—"];
    })));

    box.appendChild(el("h3", { text: "Class labels (rules 129, 130, 137)" }));
    box.appendChild(el("p", { cls: "fine", text: "On the vehicle, in the places shown in rule 134, and on every package. A package whose goods present two hazards shows both labels (rule 129(1)(iii))." }));
    box.appendChild(tbl(["Class", "Why", "For", "CMVR Table I entry", "Label as described in Table I"], p.labels.map(function (L) {
      var c = L.info && L.info.cmvr;
      return [L.cls + " · " + (L.info ? L.info.unName : ""), L.roles.join(" and "), L.un.map(function (u) { return "UN " + u; }).join(", "),
        c ? c.no + " " + c.name : "no entry in Table I", c ? (c.label || "a picture in the copy read: see rule 137 Table I") : "—"];
    })));

    box.appendChild(el("h3", { text: "Emergency information panel (rule 134)" }));
    var fig = {}; p.figures.forEach(function (f) { fig[f.key] = f; });
    box.appendChild(el("p", { cls: "fine", text: "One on each side and one at the rear, kept clean and unobstructed, plus a sticker for the goods carried on this trip (rule 134(2)). Minimum sizes: technical name and emergency names and numbers " +
      fig.nameMm.value + " mm, class number " + fig.classMm.value + " mm, class label " + fig.labelMm.value + " mm square" + (p.figures.every(function (f) { return f.confirmed; }) ? "." : " (NOT CONFIRMED: check current rules).") + " Preview only, not to scale." }));
    p.panels.forEach(function (pn) {
      box.appendChild(el("div", { cls: "epanel" }, [
        el("div", { cls: "ep-name", text: pn.name }),
        el("div", { cls: "ep-row" }, [el("div", { cls: "ep-class", text: pn.classShown || "?" }), el("div", { cls: "ep-label", text: "label: " + pn.labelName + (pn.sub.length ? " + subsidiary " + pn.sub.join(", ") : "") })]),
        el("div", { cls: "ep-contact", text: "Emergency: " + emerg }),
        el("div", { cls: "ep-contact", text: "Consignor / expert: " + (expert || (tr.consignor || "—") + " · " + (tr.consignorPhone || "—")) }),
        pn.classNote ? el("p", { cls: "fine warnt", text: pn.classNote }) : null]));
    });

    p.goods.forEach(function (g) {
      var card = el("section", { cls: "trem" }, [el("h3", { text: "TRANSPORT EMERGENCY CARD (ROAD) · UN " + g.un }),
        el("p", { cls: "fine", text: "Class " + g.cls + (g.sub.length ? ", subsidiary " + g.sub.join(", ") : "") + (g.pg ? ", packing group " + g.pg : "") + " · from: " + (g.sds || "NO SAFETY DATA SHEET RECORDED") }) ]);
      var rows = R.ANNEX_V.map(function (f) {
        var v = f.key === "cargo" ? g.name + " (UN " + g.un + ")" : [f.fixed || "", (g.card[f.key] || "").trim()].filter(Boolean).join(". ");
        var missing = R.CARD_REQUIRED.indexOf(f.key) >= 0 && !(g.card[f.key] || "").trim();
        return el("tr", null, [el("th", { scope: "row", text: f.head }), el("td", { cls: missing ? "bad" : "", text: missing ? "MISSING: fill in from the safety data sheet" : (v || "—") })]);
      });
      card.appendChild(el("table", { cls: "tremtbl" }, [el("tbody", null, rows)]));
      card.appendChild(el("p", { cls: "fine", text: "Emergency: " + emerg + " · Consignor: " + (tr.consignor || "—") + " · " + (tr.consignorPhone || "—") }));
      box.appendChild(card);
    });

    box.appendChild(el("h3", { text: "Checks before loading" }));
    box.appendChild(tbl(["Rule", "Check", "Answer"], p.checks.map(function (c) { return [c.rule, c.text, c.value === "yes" ? "Yes" : c.value === "na" ? "Not applicable (operator's call)" : "NOT CHECKED"]; })));

    var probs = p.blockers.concat(p.drafts);
    if (probs.length || p.warnings.length) {
      box.appendChild(el("h3", { text: "Open points" }));
      box.appendChild(el("ul", { cls: "plain" }, probs.map(function (b) { return el("li", { cls: "bad", text: b }); }).concat(p.warnings.map(function (w) { return el("li", { text: w }); }))));
    }
    box.appendChild(el("p", { cls: "fine", text: "Class numbers on the panel: " + (p.numbering === "un" ? "UN Model Regulations numbering" : p.numbering === "cmvr" ? "CMVR rule 137 Table I numbering as printed" : "NOT CHOSEN") + ". " +
      "The layout of this pack and of the TREM card is this tool's own working layout. It follows the Annexure V headings and rules 129 to 137 of an older consolidated text of the Central Motor Vehicles Rules, 1989, read on " + H.fmtDate(R.READ_ON) +
      ". It is not a reproduction of a prescribed form: check it against the current rules. Made with the Open MSME road hazmat TREM pack, from data entered by the operator." }));
  }

  // ================= 2. Goods =================
  var gEdit = null; // id being edited, "" = new
  function usedBy(gid) { return state.trips.filter(function (t) { return t.status !== "issued" && t.lines.some(function (l) { return l.goodsId === gid || (!l.goodsId && H.normUN(l.un).un === (state.goods.filter(function (g) { return g.id === gid; })[0] || {}).un); }); }); }
  function renderGoods() {
    var q = $("g-find").value.trim(), u = H.normUN(q), k = H.key(q), msg = "";
    var rows = state.goods.filter(function (g) { return !q || (u.ok ? g.un === u.un : (H.key(g.name).indexOf(k) >= 0 || g.un.indexOf(q) >= 0)); });
    if (q && !rows.length) msg = u.ok ? "UN " + u.un + " is not in this tool's data. Add it from the consignor's safety data sheet." : "No row matches \"" + q + "\".";
    $("g-findmsg").textContent = msg; $("g-findmsg").className = "fine" + (msg ? " bad" : "");
    var tb = clear($("g-table").tBodies[0]);
    rows.forEach(function (g) {
      var miss = H.cardMissing(g), b = el("button", { type: "button", cls: "btn ghost small", text: "Edit UN " + g.un + (g.pg ? " PG " + g.pg : "") });
      b.addEventListener("click", function () { openGoods(g.id); });
      tb.appendChild(el("tr", null, [td("UN", [g.un]), td("Name", [g.name, el("span", { cls: "sub", text: g.builtIn ? "built-in · " + g.source : "own row · " + g.source })]),
        td("Class", [g.cls + (g.sub.length ? " (" + g.sub.join(", ") + ")" : "")]), td("PG", [g.pg || "none"]),
        td("TREM card", [miss.length ? el("span", { cls: "bad", text: "incomplete: " + miss.length + " missing" }) : el("span", { cls: "okt", text: "complete" })]), td("Action", [b])]));
    });
  }
  $("g-find").addEventListener("input", renderGoods);
  var gCls = $("g-cls"); gCls.appendChild(opt("", "— choose —"));
  R.UN_CLASSES.forEach(function (c) { gCls.appendChild(opt(c.cls, c.cls + " " + c.name)); });
  R.UN_CLASSES.forEach(function (c) {
    if (c.cls.charAt(0) === "1") return; // an explosive is never a subsidiary risk in this tool
    $("g-sub").appendChild(el("label", { cls: "tick" }, [el("input", { type: "checkbox", value: c.cls, id: "gs-" + c.cls.replace(".", "-") }), el("span", { text: c.cls + " " + c.name })]));
  });
  R.ANNEX_V.forEach(function (f) {
    if (f.key === "cargo") return;
    var ta = el("textarea", { id: "gc-" + f.key, rows: "2" });
    $("g-card").appendChild(el("div", { cls: "field" }, [el("label", { for: ta.id }, [f.head, el("span", { cls: "hint", text: " · " + (f.fixed ? "printed first: \"" + f.fixed + "\". " : "") + f.hint })]), ta]));
  });
  function openGoods(id) {
    gEdit = id; var g = state.goods.filter(function (x) { return x.id === id; })[0] || { un: "", name: "", cls: "", sub: [], pg: "", source: "", sds: "", card: H.blankCard(), builtIn: false };
    $("g-form").hidden = false; $("g-errors").hidden = true;
    $("g-title").textContent = id ? "UN " + g.un + (g.pg ? " PG " + g.pg : "") : "New row";
    $("g-builtin").hidden = !g.builtIn;
    $("g-un").value = g.un; $("g-name").value = g.name; $("g-cls").value = g.cls; $("g-pg").value = g.pg; $("g-source").value = g.source; $("g-sds").value = g.sds;
    ["g-un", "g-name", "g-cls", "g-pg", "g-source"].forEach(function (i) { $(i).disabled = !!g.builtIn; });
    Array.prototype.forEach.call($("g-sub").querySelectorAll("input"), function (c) { c.checked = g.sub.indexOf(c.value) >= 0; c.disabled = !!g.builtIn; });
    R.ANNEX_V.forEach(function (f) { if (f.key !== "cargo") $("gc-" + f.key).value = g.card[f.key] || ""; });
    $("g-delete").hidden = !id || !!g.builtIn;
    $("g-un").disabled ? $("g-sds").focus() : $("g-un").focus();
  }
  $("g-add").addEventListener("click", function () { openGoods(""); });
  $("g-cancel").addEventListener("click", function () { $("g-form").hidden = true; gEdit = null; });
  $("g-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var old = state.goods.filter(function (x) { return x.id === gEdit; })[0], errs = [];
    var card = {}; R.ANNEX_V.forEach(function (f) { if (f.key !== "cargo") card[f.key] = $("gc-" + f.key).value; });
    var row;
    if (old && old.builtIn) row = old;
    else {
      var v = H.validateGoods({ un: $("g-un").value, name: $("g-name").value, cls: $("g-cls").value, pg: $("g-pg").value, source: $("g-source").value,
        sub: Array.prototype.filter.call($("g-sub").querySelectorAll("input"), function (c) { return c.checked; }).map(function (c) { return c.value; }) }, state.goods, gEdit);
      errs = v.errors;
      if (!errs.length) row = Object.assign(old || { id: nextId("g"), builtIn: false }, v.entry);
    }
    if (errs.length) { var b = clear($("g-errors")); b.hidden = false; b.appendChild(el("ul", { cls: "plain" }, errs.map(function (x) { return el("li", { text: x }); }))); return; }
    row.sds = $("g-sds").value.trim(); row.card = card;
    if (!old) state.goods.push(row);
    var n = usedBy(row.id).length;
    note = save() ? "Row UN " + row.un + " saved." + (n ? " " + n + " draft trip(s) use it and now show the new text; issued packs keep what they had." : "") : "";
    $("g-form").hidden = true; gEdit = null; renderAll();
  });
  $("g-delete").addEventListener("click", function () {
    var g = state.goods.filter(function (x) { return x.id === gEdit; })[0]; if (!g || g.builtIn) return;
    var u = usedBy(g.id);
    if (u.length) { var b = clear($("g-errors")); b.hidden = false; b.textContent = "Used by draft trip(s): " + u.map(tripName).join("; ") + ". Remove it from them first."; return; }
    if (!window.confirm("Delete this row?")) return;
    state.goods.splice(state.goods.indexOf(g), 1); save(); $("g-form").hidden = true; gEdit = null; renderAll();
  });

  // ================= 3. Drivers =================
  var dEdit = null, dWarned = "";
  var DF = ["name", "dl", "dlValidUntil", "endorsedOn", "endorsedBy", "trainingCert", "trainingInstitute", "trainingOn", "trainingValidUntil"];
  function renderDrivers() {
    var t = today();
    $("d-asof").textContent = "Status as of today, " + H.fmtDate(t) + ". Warning " + state.settings.warnDays + " days ahead. A blank date shows as not recorded, never as valid.";
    var tb = clear($("d-table").tBodies[0]);
    if (!state.drivers.length) tb.appendChild(el("tr", null, [el("td", { colspan: "5", text: "No drivers yet." })]));
    state.drivers.forEach(function (d) {
      var s = H.driverAsOf(d, t, state.settings.warnDays), b = el("button", { type: "button", cls: "btn ghost small", text: "Edit " + d.name });
      b.addEventListener("click", function () { openDriver(d.id); });
      function cell(x) { return el("span", { cls: "st-" + x.state, text: x.text }); }
      tb.appendChild(el("tr", null, [td("Driver", [d.name]), td("Licence", [d.dl, el("span", { cls: "sub" }, [cell(s[0])])]), td("Endorsement", [cell(s[1])]), td("Training", [cell(s[2])]), td("Action", [b])]));
    });
  }
  function openDriver(id) {
    dEdit = id; dWarned = ""; var d = state.drivers.filter(function (x) { return x.id === id; })[0] || {};
    $("d-form").hidden = false; $("d-errors").hidden = true; clear($("d-warns")); $("d-save").textContent = "Save driver";
    $("d-title").textContent = id ? "Edit " + d.name : "New driver";
    DF.forEach(function (k) { $("d-" + k).value = d[k] || ""; });
    $("d-endorsed").checked = !!d.endorsed; $("d-trainingNoExpiry").checked = !!d.trainingNoExpiry;
    $("d-name").focus();
  }
  $("d-add").addEventListener("click", function () { openDriver(""); });
  $("d-cancel").addEventListener("click", function () { $("d-form").hidden = true; dEdit = null; });
  $("d-form").addEventListener("input", function () { dWarned = ""; $("d-save").textContent = "Save driver"; });
  $("d-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var raw = {}; DF.forEach(function (k) { raw[k] = $("d-" + k).value.trim(); });
    raw.endorsed = $("d-endorsed").checked; raw.trainingNoExpiry = $("d-trainingNoExpiry").checked;
    var v = H.validateDriver(raw, state.drivers, dEdit), w = clear($("d-warns"));
    if (v.errors.length) { var b = clear($("d-errors")); b.hidden = false; b.appendChild(el("ul", { cls: "plain" }, v.errors.map(function (x) { return el("li", { text: x }); }))); return; }
    $("d-errors").hidden = true;
    var sig = JSON.stringify(v.warnings);
    if (v.warnings.length && dWarned !== sig) { v.warnings.forEach(function (x) { w.appendChild(el("li", { text: x })); }); dWarned = sig; $("d-save").textContent = "Save anyway"; return; }
    var d = state.drivers.filter(function (x) { return x.id === dEdit; })[0];
    if (!d) { d = { id: nextId("d") }; state.drivers.push(d); }
    Object.assign(d, raw);
    note = save() ? "Driver " + d.name + " saved." : "";
    $("d-form").hidden = true; dEdit = null; renderAll();
  });

  // ================= 4. Rules =================
  $("r-numbering").addEventListener("change", function () { state.settings.numbering = this.value; save(); renderAll(); });
  $("r-fignote").textContent = R.FIGURE_NOTE;
  (function () {
    var tb = $("r-classes").tBodies[0];
    R.UN_CLASSES.forEach(function (c) {
      var ci = H.classInfo(c.cls), m = ci.cmvr;
      tb.appendChild(el("tr", { cls: ci.mismatch ? "diff" : "" }, [td("UN class", [c.cls]), td("UN name", [c.name]),
        td("CMVR Table I", [m ? m.no + " " + m.name : "no entry", ci.mismatch ? el("span", { cls: "sub warnt", text: m ? "numbered differently" : "not in Table I" }) : null]),
        td("Label", [m ? (m.label || "a picture in the copy read") : "—"])]));
    });
  })();
  function renderRules() {
    $("r-numbering").value = state.settings.numbering;
    $("r-warn").value = String(state.settings.warnDays);
    var box = clear($("r-figures"));
    R.FIGURES.forEach(function (f) {
      var inp = el("input", { type: "text", id: "rf-" + f.key, inputmode: "numeric" }); inp.value = String(state.settings.figures[f.key]);
      var cb = el("input", { type: "checkbox", id: "rc-" + f.key }); cb.checked = !!state.settings.confirmed[f.key];
      var msg = el("p", { cls: "fine", role: "status" });
      inp.addEventListener("change", function () {
        if (!/^\d{1,4}$/.test(inp.value.trim()) || +inp.value === 0) { msg.textContent = "\"" + inp.value + "\" is not a whole number of millimetres; kept " + state.settings.figures[f.key] + " mm."; msg.className = "fine bad"; inp.value = String(state.settings.figures[f.key]); return; }
        state.settings.figures[f.key] = +inp.value; state.settings.confirmed[f.key] = false; // a changed figure must be confirmed again
        save(); renderAll();
      });
      cb.addEventListener("change", function () { state.settings.confirmed[f.key] = cb.checked; save(); renderAll(); });
      box.appendChild(el("div", { cls: "rule" }, [
        el("div", { cls: "field" }, [el("label", { for: inp.id }, [f.label + " (mm)", el("span", { cls: "hint", text: " · rule " + f.rule + " · as read: " + f.value + " mm" + (state.settings.figures[f.key] !== f.value ? " · CHANGED" : "") })]), inp]),
        el("label", { cls: "tick" }, [cb, el("span", { text: "I have checked " + state.settings.figures[f.key] + " mm against a current copy of the rules" })]), msg]));
    });
  }
  $("r-warn").addEventListener("change", function () {
    var v = this.value.trim();
    if (!/^\d{1,3}$/.test(v)) { this.value = String(state.settings.warnDays); return; }
    state.settings.warnDays = +v; save(); renderAll();
  });
  $("b-export").addEventListener("click", function () {
    var blob = new Blob([JSON.stringify(state, null, 1)], { type: "application/json" });
    var a = el("a", { href: URL.createObjectURL(blob), download: "hazmat-pack-backup-" + today() + ".json" });
    document.body.appendChild(a); a.click(); a.remove();
    $("b-msg").textContent = "Backup downloaded.";
  });
  $("b-import").addEventListener("change", function () {
    var f = this.files && this.files[0], inp = this; if (!f) return;
    var rd = new FileReader();
    rd.onerror = function () { $("b-msg").textContent = "Could not read the file."; $("b-msg").className = "fine bad"; };
    rd.onload = function () {
      var got = H.parseState(String(rd.result)); inp.value = "";
      if (!got.ok) { $("b-msg").textContent = got.error + " Nothing was changed."; $("b-msg").className = "fine bad"; return; }
      if (!window.confirm("Replace everything in this browser with the backup (" + got.state.trips.length + " trips, " + got.state.drivers.length + " drivers)?")) return;
      var keep = state, wasBroken = broken; state = got.state; broken = false;
      if (!save()) { state = keep; broken = wasBroken; $("b-msg").textContent = "Not restored: could not save. " + saveErr; $("b-msg").className = "fine bad"; return; }
      $("broken").hidden = true; cur = state.trips.length ? state.trips[state.trips.length - 1].id : "";
      $("b-msg").textContent = "Backup restored."; $("b-msg").className = "fine"; renderAll();
    };
    rd.readAsText(f);
  });

  function renderAll() { renderTripPick(); renderTrip(); renderGoods(); renderDrivers(); renderRules(); renderStatus(); }
  document.addEventListener("visibilitychange", function () { if (!document.hidden) renderAll(); }); // "today" moves on overnight
  show("trip");
})();

/* Road hazmat TREM card & compliance pack: pure logic, no DOM, no network.
   Browser global (window.Hazmat) or CommonJS for node --test. Rule text and figures come from rules.js.
   Dates are "YYYY-MM-DD" strings compared as text (same format, so text order = calendar order);
   trip times are "YYYY-MM-DDTHH:MM" from <input type=datetime-local>. No money is handled here. */
(function (root) {
  "use strict";
  var R = (typeof module === "object" && module.exports) ? require("./rules.js") : root.HazRules;
  var MAXLEN = 2000;

  // ---------- parsing ----------
  function str(v) { return String(v == null ? "" : v).trim(); }

  // "1203", "UN1203", "UN 1203", "un-1203" -> "1203". Anything else is refused, never guessed.
  function normUN(text) {
    var t = str(text);
    if (!t) return { ok: false, error: "No UN number typed." };
    var m = /^(?:UN[\s-]?)?(\d{4})$/i.exec(t);
    if (!m) return { ok: false, error: "\"" + t + "\" is not a UN number: type four digits, for example 1203 or UN 1203." };
    if (m[1] === "0000") return { ok: false, error: "UN 0000 is not a UN number." };
    return { ok: true, un: m[1] };
  }

  // A positive quantity. A comma is accepted only as a well-formed thousands separator,
  // Indian (1,00,000) or international (100,000) grouping; a decimal comma is refused.
  function parseQty(text) {
    var t = str(text);
    if (!t) return { ok: false, error: "No quantity typed." };
    var intl = /^\d{1,3}(,\d{3})+(\.\d+)?$/, ind = /^\d{1,2}(,\d{2})*,\d{3}(\.\d+)?$/, plain = /^(\d+(\.\d+)?|\.\d+)$/;
    if (t.indexOf(",") >= 0 && !intl.test(t) && !ind.test(t))
      return { ok: false, error: "\"" + t + "\" is not a quantity this tool can read: use a point for decimals (1.5) and commas only between groups of digits (1,500 or 1,00,000)." };
    var plainText = t.replace(/,/g, "");
    if (!plain.test(plainText)) return { ok: false, error: "\"" + t + "\" is not a number." };
    if (Number(plainText) <= 0) return { ok: false, error: "The quantity must be more than zero." };
    return { ok: true, value: plainText.replace(/^\./, "0.") };
  }

  function isDate(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str(s));
    if (!m) return false;
    var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
  }
  function isDateTime(s) { var m = /^(\d{4}-\d{2}-\d{2})T([01]\d|2[0-3]):[0-5]\d$/.exec(str(s)); return !!m && isDate(m[1]); }
  function daysBetween(a, b) { // b - a in whole days
    return Math.round((Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10)) - Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10))) / 86400000);
  }
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function fmtDate(d) { return isDate(d) ? (+d.slice(8, 10)) + " " + MONTHS[+d.slice(5, 7) - 1] + " " + d.slice(0, 4) : ""; }
  function fmtDateTime(dt) { return isDateTime(dt) ? fmtDate(dt.slice(0, 10)) + ", " + dt.slice(11, 16) : ""; }
  // Local calendar date of a Date, taken when asked (a page left open overnight asks again).
  // "1234567.5" -> "12,34,567.5" (Indian grouping), on the text: no float rounding.
  function fmtQty(v) {
    var m = /^(\d+)(\.\d+)?$/.exec(str(v));
    if (!m) return str(v);
    var i = m[1], last = i.slice(-3), rest = i.slice(0, -3);
    return (rest ? rest.replace(/\B(?=(\d{2})+$)/g, ",") + "," : "") + last + (m[2] || "");
  }
  function localStamp(iso) { var d = new Date(iso); return isNaN(d) ? "" : fmtDate(localDate(d)) + ", " + String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); }
  function localDate(d) { var z = function (n) { return (n < 10 ? "0" : "") + n; }; return d.getFullYear() + "-" + z(d.getMonth() + 1) + "-" + z(d.getDate()); }

  function key(s) { return str(s).toLowerCase().replace(/[^a-z0-9]/g, ""); } // "A. Rao" ~ "a rao" ~ "ARao"
  function dlKey(s) { return str(s).toUpperCase().replace(/[^A-Z0-9]/g, ""); }
  function phoneOk(s) { var t = str(s); return /^[+\d][\d\s-]*$/.test(t) && t.replace(/\D/g, "").length >= 3; }

  // ---------- classes ----------
  function unClass(cls) { for (var i = 0; i < R.UN_CLASSES.length; i++) if (R.UN_CLASSES[i].cls === cls) return R.UN_CLASSES[i]; return null; }
  function cmvrEntry(no) { for (var i = 0; i < R.CMVR_TABLE_I.length; i++) if (R.CMVR_TABLE_I[i].no === no) return R.CMVR_TABLE_I[i]; return null; }
  // The UN class, the CMVR Table I entry matched to it by name, and whether their numbers differ.
  function classInfo(cls) {
    var u = unClass(cls);
    if (!u) return null;
    var c = u.cmvr ? cmvrEntry(u.cmvr) : null;
    var note = "";
    if (!c) note = "CMVR rule 137 Table I (copy read) has no entry for UN class " + cls + ".";
    else if (c.no !== cls) note = "UN class " + cls + " (" + u.name + ") is numbered " + c.no + " (" + c.name + ") in CMVR rule 137 Table I as printed.";
    return { cls: cls, unName: u.name, cmvr: c, mismatch: !c || c.no !== cls, note: note };
  }
  // The class number to print on the panel, by the numbering the operator chose. "" = not chosen yet.
  function panelClass(cls, numbering) {
    var ci = classInfo(cls);
    if (!ci) return { shown: "", note: "Unknown class " + cls };
    if (numbering === "cmvr" && ci.cmvr) return { shown: ci.cmvr.no, note: ci.mismatch ? "UN numbering: " + cls : "" };
    if (numbering === "cmvr") return { shown: cls, note: ci.note + " UN number shown." };
    if (numbering === "un") return { shown: cls, note: ci.mismatch ? (ci.cmvr ? "CMVR Table I numbering: " + ci.cmvr.no : ci.note) : "" };
    return { shown: "", note: "Choose the class numbering on the Rules tab." };
  }

  // ---------- dangerous goods table ----------
  function seedGoods() {
    return R.SEED.map(function (s, i) {
      return { id: "b" + (i + 1), builtIn: true, un: s.un, name: s.name, cls: s.cls, sub: s.sub.slice(), pg: s.pg,
        source: R.UNED, sds: "", card: blankCard() };
    });
  }
  function blankCard() { var c = {}; R.ANNEX_V.forEach(function (f) { c[f.key] = ""; }); delete c.cargo; return c; }
  function findGoods(goods, un) { return goods.filter(function (g) { return g.un === un; }); }

  function validateGoods(raw, goods, editingId) {
    var e = [], un = normUN(raw.un), cls = str(raw.cls), pg = str(raw.pg);
    var sub = (raw.sub || []).map(str).filter(Boolean);
    if (!un.ok) e.push(un.error);
    if (!str(raw.name)) e.push("Type the proper shipping name.");
    if (!unClass(cls)) e.push("Pick the class or division.");
    sub.forEach(function (s) { if (!unClass(s)) e.push("Unknown subsidiary risk " + s + "."); else if (s === cls) e.push("A subsidiary risk cannot be the same as the class."); });
    if (["", "I", "II", "III"].indexOf(pg) < 0) e.push("Packing group must be I, II, III or none.");
    if (!str(raw.source)) e.push("Say where this row comes from (for example the consignor's SDS, its section 14 and revision date).");
    ["name", "source", "sds"].forEach(function (k) { if (str(raw[k]).length > MAXLEN) e.push(k + " is too long."); });
    if (un.ok) goods.forEach(function (g) {
      if (g.id !== editingId && g.un === un.un && g.pg === pg && key(g.name) === key(raw.name))
        e.push("UN " + un.un + " " + (pg ? "PG " + pg + " " : "") + "with this name is already in the table: add the emergency text to that row.");
    });
    return { errors: e, entry: e.length ? null : { un: un.ok ? un.un : "", name: str(raw.name), cls: cls, sub: sub.filter(function (s, i) { return sub.indexOf(s) === i; }), pg: pg, source: str(raw.source) } };
  }
  // What a TREM card still lacks. A card with anything missing must not be handed to a driver.
  function cardMissing(g) {
    var m = [];
    if (!str(g.sds)) m.push("Safety data sheet reference");
    R.ANNEX_V.forEach(function (f) { if (R.CARD_REQUIRED.indexOf(f.key) >= 0 && !str(g.card && g.card[f.key])) m.push(f.head); });
    return m;
  }

  // ---------- drivers ----------
  function validateDriver(raw, drivers, editingId) {
    var e = [], w = [];
    if (!str(raw.name)) e.push("Type the driver's name.");
    if (!dlKey(raw.dl)) e.push("Type the driving licence number.");
    if (!isDate(raw.dlValidUntil)) e.push("Type the date the licence (transport) is valid until.");
    if (raw.endorsed && !isDate(raw.endorsedOn)) e.push("Type the date of the hazardous-goods endorsement, or untick it.");
    if (str(raw.trainingOn) && !isDate(raw.trainingOn)) e.push("The training date is not a date.");
    if (str(raw.trainingValidUntil) && !isDate(raw.trainingValidUntil)) e.push("The training valid-until date is not a date.");
    if (str(raw.trainingValidUntil) && raw.trainingNoExpiry) e.push("Either type the training valid-until date or tick that the certificate shows none, not both.");
    drivers.forEach(function (d) {
      if (d.id === editingId) return;
      if (dlKey(d.dl) && dlKey(d.dl) === dlKey(raw.dl)) e.push("Licence " + str(raw.dl) + " is already in the register as " + d.name + ": edit that driver instead.");
      else if (key(d.name) && key(d.name) === key(raw.name)) w.push("Another driver is already named \"" + d.name + "\" (licence " + d.dl + "). Make sure this is a different person.");
    });
    return { errors: e, warnings: w };
  }

  // One credential against a window [from, to] (dates, inclusive). Blank never counts as valid.
  function judge(what, until, from, to, missing) {
    if (!isDate(until)) return { what: what, ok: false, msg: missing };
    if (until < from) return { what: what, ok: false, msg: "expired on " + fmtDate(until) + ", before the trip starts" };
    if (until < to) return { what: what, ok: false, msg: "valid until " + fmtDate(until) + ": expires during the trip, which returns " + fmtDate(to) };
    return { what: what, ok: true, msg: "valid until " + fmtDate(until) + ", past the return on " + fmtDate(to) };
  }
  function credentialCheck(d, from, to) {
    var out = [judge("Driving licence (transport vehicle)", d.dlValidUntil, from, to, "valid-until date not recorded")];
    if (!d.endorsed) out.push({ what: "Hazardous-goods endorsement (rule 9(3))", ok: false, msg: "not recorded in the register" });
    else if (!isDate(d.endorsedOn) || d.endorsedOn > from) out.push({ what: "Hazardous-goods endorsement (rule 9(3))", ok: false, msg: isDate(d.endorsedOn) ? "dated " + fmtDate(d.endorsedOn) + ", after the trip starts" : "date not recorded" });
    else out.push({ what: "Hazardous-goods endorsement (rule 9(3))", ok: true, msg: "endorsed " + fmtDate(d.endorsedOn) + (str(d.endorsedBy) ? " by " + str(d.endorsedBy) : "") + " (no separate expiry is tracked: check the licence)" });
    var tw = "Hazardous-goods training certificate (rule 9(1))";
    if (!str(d.trainingCert)) out.push({ what: tw, ok: false, msg: "certificate not recorded" });
    else if (isDate(d.trainingOn) && d.trainingOn > from) out.push({ what: tw, ok: false, msg: "training dated " + fmtDate(d.trainingOn) + ", after the trip starts" });
    else if (d.trainingNoExpiry) out.push({ what: tw, ok: true, msg: "certificate " + str(d.trainingCert) + "; the register says it shows no expiry date. Check whether a refresher is now required" });
    else out.push(judge(tw, d.trainingValidUntil, from, to, "valid-until date not recorded (tick \"shows no expiry date\" only if that is true)"));
    return out;
  }
  // Each credential as of today, for the register: expired, due within warnDays, fine, or not recorded.
  function driverAsOf(d, today, warnDays) {
    function one(what, until, none) {
      if (!isDate(until)) return { what: what, state: none ? "none" : "missing", text: none ? "no expiry date on certificate" : "not recorded" };
      var n = daysBetween(today, until);
      if (n < 0) return { what: what, state: "expired", days: n, text: "expired " + fmtDate(until) + " (" + (-n) + " day" + (n === -1 ? "" : "s") + " ago)" };
      if (n <= warnDays) return { what: what, state: "soon", days: n, text: "expires " + fmtDate(until) + " (" + (n === 0 ? "today is the last day" : "in " + n + " day" + (n === 1 ? "" : "s")) + ")" };
      return { what: what, state: "ok", days: n, text: "valid until " + fmtDate(until) };
    }
    return [one("Licence", d.dlValidUntil, false),
      d.endorsed ? { what: "Hazardous-goods endorsement", state: "ok", text: "endorsed " + fmtDate(d.endorsedOn) } : { what: "Hazardous-goods endorsement", state: "missing", text: "not recorded" },
      str(d.trainingCert) ? one("Training", d.trainingValidUntil, !!d.trainingNoExpiry) : { what: "Training", state: "missing", text: "certificate not recorded" }];
  }
  var RANK = { expired: 0, missing: 1, soon: 2, none: 3, ok: 4 };
  function worst(items) { return items.reduce(function (a, b) { return RANK[b.state] < RANK[a.state] ? b : a; }); }

  // ---------- labels ----------
  // One entry per distinct class: primary for any line, plus each subsidiary risk (rule 129(1)(iii)).
  function labelsFor(goodsList) {
    var map = {}, order = [];
    goodsList.forEach(function (g) {
      [[g.cls, "primary"]].concat(g.sub.map(function (s) { return [s, "subsidiary"]; })).forEach(function (p) {
        if (!map[p[0]]) { map[p[0]] = { cls: p[0], roles: [], un: [] }; order.push(p[0]); }
        var L = map[p[0]];
        if (L.roles.indexOf(p[1]) < 0) L.roles.push(p[1]);
        if (L.un.indexOf(g.un) < 0) L.un.push(g.un);
      });
    });
    return order.map(function (c) { var L = map[c], ci = classInfo(c); L.info = ci; return L; });
  }

  // ---------- the pack ----------
  function blankTrip(id) {
    var checks = {}; R.CHECKS.forEach(function (c) { checks[c.key] = ""; });
    return { id: id, status: "draft", ref: "", vehicle: "", consignor: "", consignorPhone: "", expertName: "", expertPhone: "",
      consignee: "", from: "", to: "", route: "", depart: "", arrive: "", back: "", emergencyName: "", emergencyPhone: "",
      driverId: "", lines: [blankLine()], checks: checks, createdAt: "", issuedAt: "", snapshot: null };
  }
  function blankLine() { return { un: "", goodsId: "", qty: "", unit: "", packages: "" }; }
  var UNITS = { kg: "kg", L: "litres", m3: "m³", items: "items" };

  // Everything printed on the pack, worked out from the trip and the current tables.
  // blockers: the pack must not be issued. drafts: unconfirmed figures, so the pack is stamped DRAFT.
  function buildPack(trip, st) {
    var B = [], D = [], W = [], s = st.settings;
    function need(v, msg) { if (!str(v)) B.push(msg); }
    need(trip.vehicle, "Vehicle registration number is blank.");
    need(trip.consignor, "Consignor is blank.");
    need(trip.from, "Loading point is blank.");
    need(trip.to, "Destination is blank.");
    need(trip.route, "Route is blank: rule 132(4) requires a route laid down for each trip.");
    if (!phoneOk(trip.consignorPhone) && !phoneOk(trip.expertPhone)) B.push("No telephone number for the consignor or an expert: rule 134(1)(iv) puts one on the panel.");
    if (!str(trip.emergencyName) || !phoneOk(trip.emergencyPhone)) B.push("Emergency services name and telephone number are needed for the panel (rule 134(1)(iv)).");
    var tt = [["depart", "departure"], ["arrive", "arrival at destination"], ["back", "return"]];
    var ttOk = true;
    tt.forEach(function (p) { if (!isDateTime(trip[p[0]])) { ttOk = false; B.push("Timetable: " + p[1] + " time is blank or not a date and time (rule 132(4): to the destination and back)."); } });
    if (ttOk && !(trip.depart < trip.arrive && trip.arrive < trip.back)) { ttOk = false; B.push("Timetable is out of order: departure must come before arrival, and arrival before return."); }

    // driver
    var driver = null, creds = [];
    st.drivers.forEach(function (d) { if (d.id === trip.driverId) driver = d; });
    if (!driver) B.push(trip.driverId ? "The chosen driver is no longer in the register." : "No driver chosen: rule 132(5) requires a licence under rule 9.");
    else if (ttOk) {
      creds = credentialCheck(driver, trip.depart.slice(0, 10), trip.back.slice(0, 10));
      creds.forEach(function (c) { if (!c.ok) B.push("Driver " + driver.name + ": " + c.what + " " + c.msg + "."); });
      st.drivers.forEach(function (o) { if (o.id !== driver.id && key(o.name) === key(driver.name)) W.push("Another driver in the register is also named \"" + o.name + "\" (licence " + o.dl + "): make sure the right one is chosen."); });
    } else B.push("The driver's licence and training cannot be checked until the timetable is complete.");

    // lines
    var lines = [], used = [];
    if (!trip.lines.length) B.push("No goods on this trip.");
    trip.lines.forEach(function (l, i) {
      var n = "Line " + (i + 1) + ": ", u = normUN(l.un), q = parseQty(l.qty), g = null;
      if (!u.ok) { B.push(n + u.error); lines.push({ un: str(l.un), goods: null, qty: l.qty, unit: l.unit, packages: l.packages }); return; }
      var found = findGoods(st.goods, u.un);
      if (!found.length) B.push(n + "UN " + u.un + " is not in this tool's data. Add it on the Dangerous goods tab from the consignor's safety data sheet.");
      else if (l.goodsId) {
        found.forEach(function (f) { if (f.id === l.goodsId) g = f; });
        if (!g) B.push(n + "the row chosen for UN " + u.un + " is no longer in the table, or belongs to another UN number: choose again.");
      } else if (found.length === 1) g = found[0];
      else B.push(n + "UN " + u.un + " has " + found.length + " rows in the table (different packing groups or names): choose one.");
      if (!q.ok) B.push(n + q.error);
      if (!Object.prototype.hasOwnProperty.call(UNITS, l.unit)) B.push(n + "choose the unit of the quantity.");
      if (str(l.packages) && !/^\d+$/.test(str(l.packages))) B.push(n + "number of packages must be a whole number.");
      if (g) {
        var miss = cardMissing(g);
        if (miss.length) B.push(n + "the TREM card for UN " + g.un + " is incomplete: " + miss.join(", ") + ". Fill it in on the Dangerous goods tab.");
        if (used.indexOf(g.id) >= 0) W.push(n + "UN " + g.un + " appears on more than one line.");
        used.push(g.id);
      }
      lines.push({ un: u.un, goods: g ? JSON.parse(JSON.stringify(g)) : null, qty: q.ok ? q.value : str(l.qty), unit: l.unit, packages: str(l.packages) });
    });
    var goodsOn = lines.filter(function (l) { return l.goods; }).map(function (l) { return l.goods; });
    var uniq = goodsOn.filter(function (g, i) { return goodsOn.map(function (x) { return x.id; }).indexOf(g.id) === i; });

    // class numbering and figures
    var labels = labelsFor(uniq);
    if (s.numbering !== "un" && s.numbering !== "cmvr") D.push("Class numbering for the panel not chosen (UN Model Regulations, or CMVR Table I as printed): see the Rules tab.");
    labels.forEach(function (L) { if (L.info && L.info.mismatch) W.push("Class " + L.cls + ": " + L.info.note); });
    var figures = R.FIGURES.map(function (f) {
      var v = s.figures[f.key], conf = !!s.confirmed[f.key];
      if (!conf) D.push("Figure not confirmed against a current copy of the rules: " + f.label + " " + v + " " + f.unit + " (rule " + f.rule + ").");
      return { key: f.key, label: f.label, value: v, unit: f.unit, rule: f.rule, confirmed: conf, changed: v !== f.value };
    });
    var panels = uniq.map(function (g) {
      var pc = panelClass(g.cls, s.numbering);
      var ci = classInfo(g.cls);
      return { un: g.un, name: g.name, classShown: pc.shown, classNote: pc.note, cls: g.cls, sub: g.sub,
        labelName: ci && ci.cmvr ? ci.cmvr.name + " (Table I " + ci.cmvr.no + ", UN " + g.cls + ")" : "UN class " + g.cls + " (no Table I entry)" };
    });

    // checks
    var checks = R.CHECKS.map(function (c) {
      var v = trip.checks[c.key] || "";
      if (v === "na" && !c.na) B.push("Not applicable is not an answer here: rule " + c.rule + " applies to every goods carriage carrying dangerous goods. " + c.text + ".");
      else if (v !== "yes" && v !== "na") B.push("Check not answered: " + c.text + " (rule " + c.rule + ").");
      if (v === "na" && c.na) W.push("Marked not applicable by the operator: " + c.text + ".");
      return { key: c.key, rule: c.rule, text: c.text, value: v, unverified: !!c.unverified };
    });

    return { blockers: B, drafts: D, warnings: W, trip: JSON.parse(JSON.stringify(trip, function (k, v) { return k === "snapshot" ? undefined : v; })),
      driver: driver ? JSON.parse(JSON.stringify(driver)) : null, creds: creds, lines: lines, goods: uniq, labels: labels,
      panels: panels, figures: figures, numbering: s.numbering, checks: checks, canIssue: !B.length && !D.length };
  }

  // Freeze the pack: an issued trip shows this snapshot forever, whatever later happens to the tables.
  function issue(trip, pack, nowIso) {
    if (!pack.canIssue) throw new Error("This pack cannot be issued: " + pack.blockers.concat(pack.drafts).length + " thing(s) to fix.");
    var t = JSON.parse(JSON.stringify(trip));
    t.status = "issued"; t.issuedAt = nowIso; t.snapshot = JSON.parse(JSON.stringify(pack));
    return t;
  }

  // ---------- state ----------
  function defaults() {
    var figs = {}, conf = {};
    R.FIGURES.forEach(function (f) { figs[f.key] = f.value; conf[f.key] = false; });
    return { v: 1, seq: 1, settings: { warnDays: 30, numbering: "", figures: figs, confirmed: conf }, goods: seedGoods(), drivers: [], trips: [] };
  }
  function isObj(o) { return !!o && typeof o === "object" && !Array.isArray(o); }
  // Refuse anything that is not a whole state written by this tool: a cut-off or empty file never opens as "no data".
  function checkState(s) {
    if (!isObj(s) || s.v !== 1) return "this is not a backup from this tool (format tag missing)";
    if (typeof s.seq !== "number" || !isObj(s.settings) || !Array.isArray(s.goods) || !Array.isArray(s.drivers) || !Array.isArray(s.trips)) return "parts of the data are missing";
    if (!isObj(s.settings.figures) || !isObj(s.settings.confirmed) || ["", "un", "cmvr"].indexOf(s.settings.numbering) < 0 || typeof s.settings.warnDays !== "number" ||
      R.FIGURES.some(function (f) { var v = s.settings.figures[f.key]; return !(Number.isInteger(v) && v > 0) || typeof s.settings.confirmed[f.key] !== "boolean"; })) return "the settings are damaged";
    var bad = s.goods.some(function (g) { return !isObj(g) || !/^\d{4}$/.test(g.un) || typeof g.name !== "string" || !unClass(g.cls) || !Array.isArray(g.sub) || !g.sub.every(unClass) || !isObj(g.card) || typeof g.id !== "string"; }) ||
      s.drivers.some(function (d) { return !isObj(d) || typeof d.id !== "string" || typeof d.name !== "string"; }) ||
      s.trips.some(function (t) { return !isObj(t) || typeof t.id !== "string" || !Array.isArray(t.lines) || !t.lines.every(isObj) || !isObj(t.checks) ||
        (t.status === "issued" && !(isObj(t.snapshot) && isObj(t.snapshot.trip) && ["blockers", "drafts", "warnings", "creds", "lines", "goods", "labels", "panels", "figures", "checks"].every(function (k) { return Array.isArray(t.snapshot[k]); }))); });
    return bad ? "a row in the data is damaged" : "";
  }
  function parseState(text) {
    if (!str(text)) return { ok: false, error: "The file is empty." };
    var s;
    try { s = JSON.parse(text); } catch (e) { return { ok: false, error: "The file is cut off or is not JSON (" + e.message + ")." }; }
    var why = checkState(s);
    return why ? { ok: false, error: "The file was refused: " + why + "." } : { ok: true, state: s };
  }

  var api = {
    normUN: normUN, parseQty: parseQty, isDate: isDate, isDateTime: isDateTime, daysBetween: daysBetween,
    fmtDate: fmtDate, fmtDateTime: fmtDateTime, fmtQty: fmtQty, localStamp: localStamp, localDate: localDate, key: key, dlKey: dlKey, phoneOk: phoneOk,
    unClass: unClass, classInfo: classInfo, panelClass: panelClass,
    seedGoods: seedGoods, blankCard: blankCard, findGoods: findGoods, validateGoods: validateGoods, cardMissing: cardMissing,
    validateDriver: validateDriver, credentialCheck: credentialCheck, driverAsOf: driverAsOf, worst: worst,
    labelsFor: labelsFor, blankTrip: blankTrip, blankLine: blankLine, UNITS: UNITS, buildPack: buildPack, issue: issue,
    defaults: defaults, checkState: checkState, parseState: parseState
  };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Hazmat = api;
})(typeof window !== "undefined" ? window : this);

"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const H = require("../assets/hazmat.js");
const R = require("../assets/rules.js");

// A complete, made-up case: every field filled, every figure confirmed.
function fullCard() { return { hazard: "x", protective: "x", emergency: "", spillage: "x", fire: "x", firstAid: "x", additional: "" }; }
function state(over) {
  const s = H.defaults();
  s.settings.numbering = "un";
  R.FIGURES.forEach((f) => { s.settings.confirmed[f.key] = true; });
  s.goods.forEach((g) => { g.sds = "Consignor SDS rev 3, 2026-01-10"; g.card = fullCard(); });
  s.drivers.push({ id: "d1", name: "Ravi Kumar", dl: "KA01 20190001234", dlValidUntil: "2027-06-30", endorsed: true, endorsedOn: "2024-02-01",
    endorsedBy: "RTO", trainingCert: "TC-77", trainingInstitute: "Inst", trainingOn: "2024-01-10", trainingValidUntil: "2027-01-09", trainingNoExpiry: false });
  return Object.assign(s, over || {});
}
function trip(over) {
  const t = H.blankTrip("t1");
  Object.assign(t, { vehicle: "KA01AB1234", consignor: "Acme Chem", consignorPhone: "080 1234 5678", from: "Bengaluru", to: "Hosur",
    route: "NH 44 via Electronic City", depart: "2027-01-05T06:00", arrive: "2027-01-05T10:00", back: "2027-01-06T18:00",
    emergencyName: "Emergency response", emergencyPhone: "112", driverId: "d1", lines: [{ un: "UN 1203", goodsId: "", qty: "12,000", unit: "L", packages: "" }] });
  R.CHECKS.forEach((c) => { t.checks[c.key] = "yes"; });
  return Object.assign(t, over || {});
}
const has = (list, re) => list.some((x) => re.test(x));

test("a complete case can be issued", () => {
  const p = H.buildPack(trip(), state());
  assert.deepEqual(p.blockers, []);
  assert.deepEqual(p.drafts, []);
  assert.equal(p.canIssue, true);
  assert.equal(p.lines[0].qty, "12000");
  assert.equal(p.panels[0].classShown, "3");
});

// Mislead 1: the class number on the panel. CMVR Table I numbers gases the other way round from UN.
test("gas classes: the CMVR Table I numbering differs from UN and is never hidden", () => {
  const lpg = H.classInfo("2.1");
  assert.equal(lpg.cmvr.no, "2.2");
  assert.equal(lpg.cmvr.name, "Inflammable gases");
  assert.equal(lpg.mismatch, true);
  assert.equal(H.classInfo("2.2").cmvr.no, "2.1");
  assert.equal(H.classInfo("2.3").mismatch, false);
  assert.equal(H.classInfo("6.2").cmvr.no, "6.3");
  assert.equal(H.classInfo("9").cmvr, null);
  assert.equal(H.classInfo("9").mismatch, true);
  assert.equal(H.classInfo("3").mismatch, false);
  assert.equal(H.classInfo("2.4"), null);
  assert.equal(H.panelClass("2.1", "cmvr").shown, "2.2");
  assert.equal(H.panelClass("2.1", "un").shown, "2.1");
  assert.match(H.panelClass("2.1", "un").note, /2\.2/);
  assert.equal(H.panelClass("9", "cmvr").shown, "9");
  assert.equal(H.panelClass("2.1", "").shown, "");
});

test("unchosen numbering and unconfirmed figures make the pack a DRAFT that cannot be issued", () => {
  const s = state();
  s.settings.numbering = "";
  s.settings.confirmed.labelMm = false;
  const p = H.buildPack(trip({ lines: [{ un: "1075", goodsId: "", qty: "5000", unit: "kg", packages: "" }] }), s);
  assert.deepEqual(p.blockers, []);
  assert.equal(p.drafts.length, 2);
  assert.equal(p.canIssue, false);
  assert.equal(p.panels[0].classShown, "");
  assert.throws(() => H.issue(trip(), p, "2027-01-01T00:00:00Z"), /cannot be issued/);
  s.settings.numbering = "un"; s.settings.confirmed.labelMm = true;
  const q = H.buildPack(trip({ lines: [{ un: "1075", goodsId: "", qty: "5000", unit: "kg", packages: "" }] }), s);
  assert.ok(has(q.warnings, /numbered 2\.2/), "LPG warns of the Table I numbering even when issued");
});

// Mislead 2: a UN number that is not in the data, or is mistyped, must never produce a card.
test("UN numbers are parsed strictly and a miss is loud", () => {
  assert.equal(H.normUN("UN1203").un, "1203");
  assert.equal(H.normUN(" un 1203 ").un, "1203");
  assert.equal(H.normUN("UN-1203").un, "1203");
  ["12O3", "203", "12034", "1203a", "UN", "0000", "1,203"].forEach((t) => assert.equal(H.normUN(t).ok, false, t));
  const p = H.buildPack(trip({ lines: [{ un: "1230", goodsId: "", qty: "1", unit: "L", packages: "" }] }), state());
  assert.ok(has(p.blockers, /UN 1230 is not in this tool's data/));
  assert.equal(p.goods.length, 0);
  assert.equal(p.canIssue, false);
});

test("a UN number with several rows needs an explicit choice, and a stale choice is refused", () => {
  const s = state();
  const p = H.buildPack(trip({ lines: [{ un: "1263", goodsId: "", qty: "200", unit: "L", packages: "10" }] }), s);
  assert.ok(has(p.blockers, /has 3 rows/));
  const pg3 = s.goods.find((g) => g.un === "1263" && g.pg === "III");
  assert.deepEqual(H.buildPack(trip({ lines: [{ un: "1263", goodsId: pg3.id, qty: "200", unit: "L", packages: "10" }] }), s).blockers, []);
  const lpg = s.goods.find((g) => g.un === "1075");
  const stale = H.buildPack(trip({ lines: [{ un: "1263", goodsId: lpg.id, qty: "200", unit: "L", packages: "10" }] }), s);
  assert.ok(has(stale.blockers, /choose again/));
});

// Mislead 3: an incomplete TREM card that looks finished.
test("seed rows carry no emergency text, so their card blocks until it is filled", () => {
  const s = H.defaults();
  const g = s.goods[0];
  assert.deepEqual(H.cardMissing(g), ["Safety data sheet reference", "Nature of hazard", "Protective devices", "Spillage", "Fire", "First-aid"]);
  s.goods.forEach((x) => R.ANNEX_V.forEach((f) => { if (f.key !== "cargo") assert.equal(x.card[f.key], ""); }));
  const st = state(); st.goods.find((x) => x.un === "1203").card.fire = "  ";
  assert.ok(has(H.buildPack(trip(), st).blockers, /TREM card for UN 1203 is incomplete: Fire/));
});

test("route, timetable and emergency contacts are mandatory", () => {
  const p = H.buildPack(trip({ route: "", back: "", emergencyPhone: "", consignorPhone: "", expertPhone: "" }), state());
  assert.ok(has(p.blockers, /Route is blank/));
  assert.ok(has(p.blockers, /return time is blank/));
  assert.ok(has(p.blockers, /Emergency services/));
  assert.ok(has(p.blockers, /consignor or an expert/));
  const o = H.buildPack(trip({ arrive: "2027-01-07T10:00" }), state());
  assert.ok(has(o.blockers, /out of order/));
});

// Mislead 4: a driver's credential that is expired, expires mid-trip, or was never recorded.
test("credentials are judged against the return date, inclusive, and blank is not valid", () => {
  const d = state().drivers[0];
  const ok = H.credentialCheck(d, "2027-01-05", "2027-01-09");
  assert.ok(ok.every((c) => c.ok), JSON.stringify(ok));
  const mid = H.credentialCheck(d, "2027-01-05", "2027-01-10");
  assert.match(mid[2].msg, /expires during the trip/);
  const before = H.credentialCheck(Object.assign({}, d, { dlValidUntil: "2027-01-04" }), "2027-01-05", "2027-01-06");
  assert.match(before[0].msg, /before the trip starts/);
  const blank = H.credentialCheck(Object.assign({}, d, { trainingValidUntil: "" }), "2027-01-05", "2027-01-06");
  assert.equal(blank[2].ok, false);
  const none = H.credentialCheck(Object.assign({}, d, { trainingValidUntil: "", trainingNoExpiry: true }), "2027-01-05", "2027-01-06");
  assert.equal(none[2].ok, true);
  assert.match(none[2].msg, /no expiry date/);
  const noEnd = H.credentialCheck(Object.assign({}, d, { endorsed: false }), "2027-01-05", "2027-01-06");
  assert.equal(noEnd[1].ok, false);
  const late = H.credentialCheck(Object.assign({}, d, { endorsedOn: "2027-01-06" }), "2027-01-05", "2027-01-06");
  assert.match(late[1].msg, /after the trip starts/);
  // the pack: trip returns 10 Jan, training ends 9 Jan
  const p = H.buildPack(trip({ back: "2027-01-10T08:00" }), state());
  assert.ok(has(p.blockers, /training certificate .* expires during the trip/));
});

test("driver register: duplicate licence refused, look-alike name warned, status as of today", () => {
  const s = state();
  const dup = H.validateDriver({ name: "R. Kumar", dl: "ka01-2019 0001234", dlValidUntil: "2030-01-01" }, s.drivers);
  assert.ok(has(dup.errors, /already in the register/));
  const look = H.validateDriver({ name: "ravi  kumar", dl: "KA02X", dlValidUntil: "2030-01-01" }, s.drivers);
  assert.deepEqual(look.errors, []);
  assert.ok(has(look.warnings, /already named/));
  assert.ok(has(H.validateDriver({ name: "A", dl: "B", dlValidUntil: "2030-02-30" }, []).errors, /valid until/));
  const d = s.drivers[0];
  assert.equal(H.driverAsOf(d, "2026-12-09", 30)[2].state, "ok"); // 31 days before 9 Jan
  assert.equal(H.driverAsOf(d, "2026-12-10", 30)[2].state, "soon"); // 30 days before
  assert.equal(H.driverAsOf(d, "2026-12-29", 30)[2].text, "expires 9 Jan 2027 (in 11 days)");
  assert.equal(H.driverAsOf(d, "2027-01-09", 30)[2].text, "expires 9 Jan 2027 (today is the last day)");
  assert.equal(H.driverAsOf(d, "2027-01-10", 30)[2].state, "expired");
  assert.equal(H.worst(H.driverAsOf(d, "2027-01-10", 30)).state, "expired");
  assert.equal(H.driverAsOf(Object.assign({}, d, { dlValidUntil: "" }), "2026-12-29", 30)[0].state, "missing");
});

// Mislead 5: the label list must carry subsidiary risks and every class of a mixed load.
test("labels: every primary class and each subsidiary risk, once", () => {
  const s = state();
  const L = H.labelsFor(["1005", "1203", "1202"].map((u) => s.goods.find((g) => g.un === u)));
  assert.deepEqual(L.map((x) => x.cls), ["2.3", "8", "3"]);
  assert.deepEqual(L[1].roles, ["subsidiary"]);
  assert.deepEqual(L[2].un, ["1203", "1202"]);
  const p = H.buildPack(trip({ lines: [{ un: "1005", goodsId: "", qty: "1,00,000", unit: "kg", packages: "" }, { un: "1830", goodsId: "", qty: "2000", unit: "kg", packages: "" }] }), s);
  assert.deepEqual(p.labels.map((x) => x.cls + ":" + x.roles.join("+")), ["2.3:primary", "8:subsidiary+primary"]);
  assert.equal(p.panels.length, 2);
  assert.equal(p.panels[0].labelName, "Poison (toxic) gases (Table I 2.3, UN 2.3)");
  const lpg = H.buildPack(trip({ lines: [{ un: "1075", goodsId: "", qty: "8000", unit: "kg", packages: "" }] }), Object.assign(s, { settings: Object.assign({}, s.settings, { numbering: "cmvr" }) }));
  assert.equal(lpg.panels[0].classShown, "2.2");
  assert.equal(lpg.panels[0].labelName, "Inflammable gases (Table I 2.2, UN 2.1)");
});

// Mislead 6: an issued pack is frozen; later edits to the tables do not change what the driver was given.
test("issue freezes a snapshot", () => {
  const s = state(), t = trip();
  const issued = H.issue(t, H.buildPack(t, s), "2027-01-04T09:00:00Z");
  s.goods.find((g) => g.un === "1203").card.fire = "CHANGED LATER";
  s.drivers[0].dlValidUntil = "2020-01-01";
  assert.equal(issued.status, "issued");
  assert.equal(issued.snapshot.goods[0].card.fire, "x");
  assert.equal(issued.snapshot.driver.dlValidUntil, "2027-06-30");
  assert.equal(issued.snapshot.trip.snapshot, undefined);
  assert.equal(t.status, "draft");
});

test("quantities: commas only as thousands separators (Indian or international)", () => {
  assert.equal(H.parseQty("1,00,000").value, "100000");
  assert.equal(H.parseQty("100,000").value, "100000");
  assert.equal(H.parseQty("12,34,567.5").value, "1234567.5");
  assert.equal(H.parseQty("1500").value, "1500");
  assert.equal(H.parseQty(".5").value, "0.5");
  ["1,5", "1,00,00", "80,50", "1,0000", "", "-3", "0", "1e3", "abc", "1.2.3"].forEach((t) => assert.equal(H.parseQty(t).ok, false, t));
  assert.match(H.parseQty("80,50").error, /"80,50"/);
  assert.equal(H.fmtQty("1234567.5"), "12,34,567.5");
  assert.equal(H.fmtQty("12000"), "12,000");
  assert.equal(H.fmtQty("999"), "999");
  assert.equal(H.fmtQty("100000"), "1,00,000");
});

test("dangerous goods rows: validated, duplicates refused, source required", () => {
  const s = state();
  const ok = H.validateGoods({ un: "UN 1090", name: "ACETONE", cls: "3", sub: [], pg: "II", source: "SDS rev 1" }, s.goods);
  assert.deepEqual(ok.errors, []);
  assert.equal(ok.entry.un, "1090");
  const dup = H.validateGoods({ un: "1203", name: "motor spirit or gasoline or petrol", cls: "3", sub: [], pg: "II", source: "x" }, s.goods);
  assert.ok(has(dup.errors, /already in the table/));
  const bad = H.validateGoods({ un: "12", name: "", cls: "2.4", sub: ["2.4"], pg: "IV", source: "" }, s.goods);
  assert.equal(bad.errors.length, 6);
  assert.ok(has(H.validateGoods({ un: "1005", name: "X", cls: "8", sub: ["8"], pg: "", source: "s" }, []).errors, /same as the class/));
});

test("seed rows match the UN Rev. 21 rows they were copied from", () => {
  const by = (u, pg) => R.SEED.find((r) => r.un === u && (pg === undefined || r.pg === pg));
  assert.deepEqual([by("1005").cls, by("1005").sub], ["2.3", ["8"]]);
  assert.equal(by("1075").cls, "2.1");
  assert.equal(by("1202").pg, "III");
  assert.equal(by("1203").pg, "II");
  assert.equal(by("1830").cls, "8");
  assert.ok(by("1263", "III"));
  assert.ok(by("1263", "I"), "Rev. 21 lists UN 1263 in PG I, II and III: offering only II and III misprints a PG I paint");
  R.SEED.forEach((r) => assert.ok(H.unClass(r.cls), r.un));
});

test("a damaged, empty or foreign data file is refused, never opened as empty", () => {
  assert.equal(H.parseState("").ok, false);
  assert.match(H.parseState('{"v":1,"seq":1,"settings":{').error, /cut off/);
  assert.equal(H.parseState("{}").ok, false);
  assert.equal(H.parseState("null").ok, false);
  const s = H.defaults();
  assert.equal(H.parseState(JSON.stringify(s)).ok, true);
  s.goods[0].un = "12";
  assert.match(H.parseState(JSON.stringify(s)).error, /damaged/);
  const t = H.defaults(); t.trips.push(Object.assign(H.blankTrip("t1"), { status: "issued", snapshot: null }));
  assert.equal(H.parseState(JSON.stringify(t)).ok, false);
});

test("dates: calendar-valid only, and day counts across a year end", () => {
  assert.equal(H.isDate("2027-02-29"), false);
  assert.equal(H.isDate("2028-02-29"), true);
  assert.equal(H.isDateTime("2027-01-05T24:00"), false);
  assert.equal(H.daysBetween("2026-12-29", "2027-01-09"), 11);
  assert.equal(H.fmtDate("2027-01-09"), "9 Jan 2027");
});

// Review 29 Dec 2026: a check answered with anything but "yes" (or "na" where the rule allows it) is not answered.
test("checks: an unknown answer, or 'not applicable' on a rule for every vehicle, blocks the pack", () => {
  const t = trip(); t.checks.spark = "no";
  let p = H.buildPack(t, state());
  assert.equal(p.canIssue, false);
  assert.ok(has(p.blockers, /Check not answered: A spark arrester/));
  t.checks.spark = "na";
  p = H.buildPack(t, state());
  assert.equal(p.canIssue, false);
  assert.ok(has(p.blockers, /Not applicable is not an answer here: rule 129A/));
  const bulk = trip(); bulk.checks.pkgLabel = "na"; bulk.checks.vlt = "na";
  p = H.buildPack(bulk, state());
  assert.equal(p.canIssue, true, "a bulk load may mark package labels not applicable");
  assert.ok(has(p.warnings, /Marked not applicable/));
  assert.deepEqual(R.CHECKS.filter((c) => c.na).map((c) => c.key), ["pkgLabel", "vlt"]);
});

test("unknown unit or numbering sent straight to the logic is refused", () => {
  const p = H.buildPack(trip({ lines: [{ un: "1203", goodsId: "", qty: "100", unit: "constructor", packages: "" }] }), state());
  assert.ok(has(p.blockers, /choose the unit/));
  const s = state(); s.settings.numbering = "xyz";
  assert.equal(H.buildPack(trip(), s).canIssue, false);
});

test("a hand-damaged backup is refused instead of crashing the page or printing 'undefined mm'", () => {
  const bad = [
    (s) => { s.trips.push(Object.assign(H.blankTrip("t1"), { lines: [null] })); },
    (s) => { s.settings.figures.labelMm = "abc"; },
    (s) => { delete s.settings.figures.classMm; },
    (s) => { s.settings.confirmed.nameMm = "no"; },
    (s) => { s.goods[0].name = 5; },
    (s) => { s.goods[0].sub = ["zz"]; },
    (s) => { s.trips.push(Object.assign(H.blankTrip("t1"), { status: "issued", snapshot: {} })); }
  ];
  bad.forEach((f, i) => { const s = H.defaults(); f(s); assert.equal(H.parseState(JSON.stringify(s)).ok, false, "case " + i); });
  const st = state(), t = trip();
  const good = H.defaults(); good.trips.push(H.issue(t, H.buildPack(t, st), "2027-01-04T09:00:00Z"));
  assert.equal(H.parseState(JSON.stringify(good)).ok, true, "a real issued pack still loads");
});

test("the vehicle-tracking amendment is cited and stays unverified", () => {
  const v = R.CHECKS.find((c) => c.key === "vlt");
  assert.equal(v.unverified, true);
  assert.match(v.rule, /129\(1\)\(v\)/);
  assert.match(v.text, /G\.S\.R\. 617\(E\)/);
});

test("on paper, table cells break only between words (no UN number split mid-digit)", () => {
  const css = require("node:fs").readFileSync(require("node:path").join(__dirname, "../assets/tool.css"), "utf8");
  const print = css.slice(css.indexOf("@media print"));
  assert.match(print, /\.tbl th, \.tbl td \{ overflow-wrap:break-word; \}/);
});

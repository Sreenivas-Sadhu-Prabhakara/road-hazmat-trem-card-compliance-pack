/* Road hazmat TREM card & compliance pack: the ONE file of rule text, figures, the card layout and the seed table.
   No DOM, no network. Browser global (window.HazRules) or CommonJS for node --test.

   CMVR = Central Motor Vehicles Rules, 1989, rules 9, 129 to 137 and Annexure V, as read on 29 Dec 2026 from the
   older consolidated text at https://cgtransport.gov.in/Notification/CMVR_1989.pdf . That copy predates at least one
   amendment: G.S.R. 617(E) of 3 Aug 2022 inserted rule 129(1)(v) (tracking device), see CHECKS. Others may exist:
   check a current copy.
   UN = UN Recommendations on the Transport of Dangerous Goods, Model Regulations, Volume I, 21st revised edition
   (2019), read from https://digitallibrary.un.org/record/3830095/files/ST-SG-AC10-1r21e_Vol1_WEB.pdf . The
   current edition is the 24th (2025), which could not be downloaded: check seed rows against it. */
(function (root) {
  "use strict";
  var CMVR = "https://cgtransport.gov.in/Notification/CMVR_1989.pdf";
  var UNSRC = "https://digitallibrary.un.org/record/3830095/files/ST-SG-AC10-1r21e_Vol1_WEB.pdf";
  var UNED = "UN Model Regulations, Rev. 21 (2019), chapter 3.2 Dangerous Goods List";

  // Figures a reviewer must be able to change: each is DRAFT on the pack until the operator confirms it.
  var FIGURES = [
    { key: "nameMm", value: 50, unit: "mm", rule: "134(1)(i), (iv)", src: CMVR,
      label: "Panel: technical name, and emergency names and numbers, letters at least" },
    { key: "classMm", value: 100, unit: "mm", rule: "134(1)(ii)", src: CMVR,
      label: "Panel: UN class number, numerals at least" },
    { key: "labelMm", value: 250, unit: "mm", rule: "134(1)(iii)", src: CMVR,
      label: "Panel: class label, at least (square)" }
  ];
  var FIGURE_NOTE = "Rule 130(1) in the same copy says a class label on a vehicle must be \"not less than twenty-five " +
    "millimetres square\". That conflicts with the 250 mm of rule 134(1)(iii) and may be an error in the copy; this tool " +
    "uses the panel figures above. Check both against a current copy.";

  // CMVR rule 137 Table I, as printed. Symbol/background text only where the copy prints it as text;
  // the other labels are pictures in the copy and are not transcribed here.
  var CMVR_TABLE_I = [
    { no: "1", name: "Explosives", label: "Symbol (exploding bomb): Black. Background: Orange" },
    { no: "2.1", name: "Non-flammable gases", label: "Symbol (gas cylinder): Black or White. Background: Green" },
    { no: "2.2", name: "Inflammable gases", label: "Symbol (flame): Black or White. Background: Red" },
    { no: "2.3", name: "Poison (toxic) gases", label: "Symbol (skull and crossbones): Black. Background: White" },
    { no: "3", name: "Inflammable liquids", label: "Symbol (flame): Black or White. Background: Red" },
    { no: "4.1", name: "Inflammable solids", label: null },
    { no: "4.2", name: "Substances liable to spontaneous combustion", label: "Symbol (flame): Black. Background: Upper half white (rest not legible in the copy read)" },
    { no: "4.3", name: "Substances which, on contact with water, emit inflammable gases", label: "Symbol (flame): Black or White. Background: Blue" },
    { no: "5.1", name: "Oxidizing substances", label: "Symbol (flame over circle): Black. Background: Yellow" },
    { no: "5.2", name: "Organic peroxides", label: null },
    { no: "6.1", name: "Poisonous (toxic) substances", label: null },
    { no: "6.2", name: "Harmful substances", label: null },
    { no: "6.3", name: "Infectious substances", label: null },
    { no: "7", name: "Radioactive substances", label: null },
    { no: "8", name: "Corrosives", label: null }
  ];

  // UN classes and divisions (UN Rev. 21, 2.0.1.1), and the CMVR Table I entry this tool matches each to BY NAME.
  // Where the numbers differ, the pack says so and the operator must choose which numbering the panel shows.
  var UN_CLASSES = [
    { cls: "1.1", name: "Explosives: mass explosion hazard", cmvr: "1" },
    { cls: "1.2", name: "Explosives: projection hazard", cmvr: "1" },
    { cls: "1.3", name: "Explosives: fire hazard, minor blast or projection hazard", cmvr: "1" },
    { cls: "1.4", name: "Explosives: no significant hazard", cmvr: "1" },
    { cls: "1.5", name: "Very insensitive substances with a mass explosion hazard", cmvr: "1" },
    { cls: "1.6", name: "Extremely insensitive articles", cmvr: "1" },
    { cls: "2.1", name: "Flammable gases", cmvr: "2.2" },
    { cls: "2.2", name: "Non-flammable, non-toxic gases", cmvr: "2.1" },
    { cls: "2.3", name: "Toxic gases", cmvr: "2.3" },
    { cls: "3", name: "Flammable liquids", cmvr: "3" },
    { cls: "4.1", name: "Flammable solids, self-reactive and polymerizing substances, solid desensitized explosives", cmvr: "4.1" },
    { cls: "4.2", name: "Substances liable to spontaneous combustion", cmvr: "4.2" },
    { cls: "4.3", name: "Substances which in contact with water emit flammable gases", cmvr: "4.3" },
    { cls: "5.1", name: "Oxidizing substances", cmvr: "5.1" },
    { cls: "5.2", name: "Organic peroxides", cmvr: "5.2" },
    { cls: "6.1", name: "Toxic substances", cmvr: "6.1" },
    { cls: "6.2", name: "Infectious substances", cmvr: "6.3" },
    { cls: "7", name: "Radioactive material", cmvr: "7" },
    { cls: "8", name: "Corrosive substances", cmvr: "8" },
    { cls: "9", name: "Miscellaneous dangerous substances and articles", cmvr: null }
  ];

  // The TREM card: this tool's working layout, following the Annexure V headings in the copy read.
  // It is not a reproduction of a currently prescribed form. `fixed` text is printed as Annexure V prints it.
  var ANNEX_V = [
    { key: "cargo", head: "Cargo", hint: "Chemical identity of the dangerous and hazardous goods" },
    { key: "hazard", head: "Nature of hazard", hint: "From the consignor's safety data sheet" },
    { key: "protective", head: "Protective devices", hint: "PPE and equipment the driver must carry and use" },
    { key: "emergency", head: "Emergency action", fixed: "Notify police and fire brigade immediately", hint: "Anything to add after the fixed line" },
    { key: "spillage", head: "Spillage", hint: "What to do on a leak or spill" },
    { key: "fire", head: "Fire", hint: "Extinguishing media and what not to use" },
    { key: "firstAid", head: "First-aid", hint: "By exposure route" },
    { key: "additional", head: "Additional information provided by the manufacturer or sender", hint: "Optional" }
  ];
  var CARD_REQUIRED = ["hazard", "protective", "spillage", "fire", "firstAid"]; // "cargo" is the entry's name; "emergency" has fixed text

  // Per-trip checks. Route, timetable and the driver's licence are not here: they are fields the pack refuses without.
  // `na`: the only checks a trip may answer "not applicable" (bulk carriage has no packages; the tracking rule is
  // unread). Every other one is a rule for every goods carriage carrying dangerous goods, so only "yes" counts.
  var CHECKS = [
    { key: "vehLabel", rule: "129(1)(i), 130(4)", text: "The vehicle shows the class label of the goods, in the places shown in rule 134" },
    { key: "pkgLabel", rule: "129(1)(ii), (iii)", na: true, text: "Every package shows its class label, and both labels where the goods present two hazards (the label list below)" },
    { key: "safetyEq", rule: "129(1)(iv)", text: "Safety equipment for preventing fire, explosion or escape of the goods is on board" },
    { key: "firstAid", rule: "131(1)(b), 132(1)(b)", text: "First-aid, safety equipment, tool box and antidotes needed to contain an accident are on board" },
    { key: "regn", rule: "131(1)(a), 132(1)(a)", text: "The vehicle has a valid registration to carry these goods and is safe for them" },
    { key: "tacho", rule: "129(2)", text: "A tachograph (\"techograph\" in the rule) is fitted" },
    { key: "spark", rule: "129A", text: "A spark arrester is fitted" },
    { key: "consignorInfo", rule: "131(2), 132(2)", text: "The consignor's information was checked and matches the classification in rule 137" },
    { key: "tremInCab", rule: "132(3), 133(1)", text: "The TREM card in this pack was handed to the driver in writing and will stay in the cab" },
    { key: "panels", rule: "134(1), (3)", text: "Emergency information panels on both sides and the rear, clean and unobstructed" },
    { key: "sticker", rule: "134(2)", text: "A sticker for the goods carried on this trip is displayed" },
    { key: "instructed", rule: "135", text: "The driver has been instructed on these goods, their risks, precautions and emergency action" },
    { key: "report", rule: "136", text: "The driver knows to report an accident to the nearest police station at once and to inform the owner" },
    { key: "vlt", rule: "129(1)(v), as reported", unverified: true, na: true,
      text: "Vehicle tracking: G.S.R. 617(E) of 3 August 2022 (CMVR Eleventh Amendment Rules, 2022) is reported to insert rule 129(1)(v): an N2 or N3 vehicle carrying dangerous goods must have a vehicle tracking device to AIS 140 (new models made from 1 Sep 2022, existing models from 1 Jan 2023). The gazette text could not be opened here: check it" }
  ];

  // Seed rows: identity only, copied from UN Rev. 21 (2019). No emergency text is seeded: Annexure V content
  // must come from the consignor's safety data sheet (rule 131(2), (3) puts its accuracy on the consignor).
  var PAINT_NAME = "PAINT (including paint, lacquer, enamel, stain, shellac, varnish, polish, liquid filler and liquid lacquer base) or " +
    "PAINT RELATED MATERIAL (including paint thinning or reducing compound)";
  var SEED = [
    { un: "1005", name: "AMMONIA, ANHYDROUS", cls: "2.3", sub: ["8"], pg: "" },
    { un: "1075", name: "PETROLEUM GASES, LIQUEFIED", cls: "2.1", sub: [], pg: "" },
    { un: "1978", name: "PROPANE", cls: "2.1", sub: [], pg: "" },
    { un: "1202", name: "GAS OIL or DIESEL FUEL or HEATING OIL, LIGHT", cls: "3", sub: [], pg: "III" },
    { un: "1203", name: "MOTOR SPIRIT or GASOLINE or PETROL", cls: "3", sub: [], pg: "II" },
    { un: "1263", name: PAINT_NAME, cls: "3", sub: [], pg: "II" },
    { un: "1263", name: PAINT_NAME, cls: "3", sub: [], pg: "III" },
    { un: "1830", name: "SULPHURIC ACID with more than 51 % acid", cls: "8", sub: [], pg: "II" },
    { un: "1263", name: PAINT_NAME, cls: "3", sub: [], pg: "I" } // last, so the ids of the rows above do not move
  ];

  var api = { CMVR: CMVR, UNSRC: UNSRC, UNED: UNED, FIGURES: FIGURES, FIGURE_NOTE: FIGURE_NOTE,
    CMVR_TABLE_I: CMVR_TABLE_I, UN_CLASSES: UN_CLASSES, ANNEX_V: ANNEX_V, CARD_REQUIRED: CARD_REQUIRED,
    CHECKS: CHECKS, SEED: SEED, READ_ON: "2026-12-29" };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.HazRules = api;
})(typeof window !== "undefined" ? window : this);

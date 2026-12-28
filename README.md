# Road hazmat TREM card & compliance pack

For a goods carriage carrying dangerous or hazardous goods by road in India, this tool builds the per-trip
document pack. The pack holds the **TREM card** (transport emergency card) under the Annexure V headings, the
**class-label list**, the **emergency information panel** contents, and the **driver's licence, hazardous-goods
endorsement and training check**. It is checked against the Central Motor Vehicles Rules, 1989, rules 9 and 129 to 137.
It also keeps a register of each driver's endorsement and training expiry. Part of **Open MSME**, free open-source tools for micro and
small businesses in India and the Philippines.

## What it does

1. **Dangerous goods table.** Each row holds a UN number, proper shipping name, class or division, subsidiary
   risks and packing group, the safety data sheet it comes from, and the TREM card text. Nine built-in rows (UN 1005, 1075, 1978,
   1202, 1203, 1263 PG I, II and III, 1830) carry **identity only**, copied from the UN Model Regulations, Rev. 21.
   Their identity fields are locked to that source. **No emergency text is shipped**: the hazard, protective devices,
   spillage, fire and first-aid text must come from the consignor's safety data sheet. Rule 131(2) and (3) put its
   accuracy on the consignor. A card with any of those blank blocks the pack. Add your own rows with a stated source.
2. **Driver register.** Records the licence number and valid-until date, the rule 9(3) hazardous-goods endorsement
   (date, authority) and the rule 9(1) training certificate (number, institute, date, valid-until). It shows each
   credential as of today, with a warning a number of days ahead that you set. A blank date shows as **not recorded**,
   never as valid. A duplicate licence number is refused, and a look-alike name ("R. Kumar" / "r kumar") is warned before saving.
3. **Trip pack.** You enter the vehicle, consignor, expert and emergency contacts, route and timetable (to the destination and back),
   driver and goods lines. The tool works out:
   - the **driver check**: each credential is judged against the **return** date (dates inclusive). A licence or
     certificate that runs out mid-trip fails, and so does an endorsement or training dated after departure;
   - the **class labels**: each primary class on board and each subsidiary risk, once, with the UN numbers it covers;
   - the **emergency panel** for each substance: technical name, class number, class label, emergency services and
     consignor or expert, with the minimum sizes;
   - the **TREM card** for each substance;
   - **checks before loading**, each with its rule. Each must be answered "yes". "Not applicable" is offered only where
     it can be true (package labels on a bulk load, and the unread tracking rule); every other check is a rule for every
     goods carriage carrying dangerous goods.
   Anything missing is listed, and the pack cannot be issued until the list is empty.
4. **Issue** freezes the pack as a snapshot: later edits to the goods table, drivers or figures do not change a pack
   already handed over. To change anything, copy the trip to a new one. **Print / Save PDF** uses the browser's print
   dialog and prints only the pack.

## Who it's for

Transporters, tanker operators and consignors moving chemicals, LPG, fuels, paints and other dangerous goods by
road in India, who need the same pack right on every trip.

## The rules it implements

Rule text was read on **29 December 2026** from an older consolidated text of the CMVR, 1989:
<https://cgtransport.gov.in/Notification/CMVR_1989.pdf> (the source named in this catalog's law check of 22 Dec 2026).
That copy predates at least one amendment: G.S.R. 617(E) of 3 August 2022 inserted rule 129(1)(v) on vehicle tracking
(below). Others may exist, since not every notification could be opened: **check current rules**.
Figures and the card layout are kept in one file, `assets/rules.js`.

| Rule | What the tool does with it | Source (read 29 Dec 2026) |
|---|---|---|
| CMVR rule 9(1), (3) | Driver must hold a transport licence, a certificate of the hazardous-goods course (3 days, at an institute recognised by the State Government), and the licensing authority's endorsement. All three are checked against the trip window. No validity period is assumed: you enter the dates on the documents. | CMVR 1989 consolidated, rule 9 — cgtransport.gov.in link above |
| 129(1)(i)–(iv), 129(2), 129A | Class label on the vehicle and packages; both labels for two hazards; safety equipment; tachograph; spark arrester: checks and the label list | same, rules 129, 129A |
| 130 | Label display: checks. Note: the copy reads "not less than twenty-five millimetres square" in 130(1), against 250 mm in 134(1)(iii). The tool flags the conflict and uses the panel figures. | same, rule 130 |
| 131, 132(1)–(3) | Consignor's information, registration to carry the goods, first-aid and antidotes, TREM card handed to the driver in writing (Annexure V): checks and the card | same, rules 131, 132 |
| 132(4) | Route and timetable to destination and back are **mandatory** fields, and the timetable order is checked | same, rule 132(4) |
| 132(5) | Driver licence under rule 9 is **mandatory** per trip | same, rule 132(5) |
| 133(1), 135, 136 | Card kept in the cab; driver instructed; accident reported to the nearest police station: checks | same |
| 134(1)–(3) | Panel in three places (both sides, rear) with technical name **≥ 50 mm**, UN class number **≥ 100 mm**, class label **≥ 250 mm square**, emergency services and consignor or expert; per-trip sticker. The three sizes are editable and must each be **confirmed** before a pack can be issued; until then it is stamped DRAFT. | same, rule 134 |
| 137 Table I | Class label table, quoted as printed. The copy numbers **non-flammable gases 2.1 and inflammable gases 2.2** (reverse of UN), calls 6.2 "Harmful substances" and 6.3 "Infectious substances", and has no class 9. The operator must choose which numbering the panel shows; until then every pack is DRAFT. | same, rule 137 Table I |
| Annexure V | TREM card headings: Cargo, Nature of hazard, Protective devices, Emergency action ("Notify police and fire brigade immediately"), Spillage, Fire, First-aid, Additional information. The pack layout is **this tool's own working layout** following these headings, not a reproduction of a prescribed form. | same, Annexure V |
| UN classes and seed rows | Class and division names (2.0.1.1) and the identity of the 9 seed rows (chapter 3.2) | UN Recommendations on the Transport of Dangerous Goods, Model Regulations, Vol. I, **Rev. 21 (2019)** — <https://digitallibrary.un.org/record/3830095/files/ST-SG-AC10-1r21e_Vol1_WEB.pdf>. The current edition is Rev. 24 (2025), which could not be downloaded: check against it. |
| Rule 129(1)(v), inserted by G.S.R. 617(E), 3 Aug 2022 (CMVR Eleventh Amendment Rules, 2022) | Reported to require a vehicle tracking device to AIS 140 on N2 and N3 vehicles carrying dangerous goods (new models made from 1 Sep 2022, existing models from 1 Jan 2023). The gazette PDF **could not be opened** (MoRTH returns a web page): shown as an unverified check only. | Gazette, not read: <https://morth.gov.in/sites/default/files/notifications_document/6GSR%20617(E)%203rd%20august%202022%20VLT%20for%20dangerous%20hazardous%20goods%20vehicle.pdf>. Reported by <https://indiaenvironmentportal.org.in/reports-and-documents/central-motor-vehicles-eleventh-amendment-rules-2022> (read 29 Dec 2026) |

No penalty or fine amounts are printed. The Jan Vishwas Bill, 2026 changes Motor Vehicles Act penalties, and start
dates were not checked.

## Install and run

A static page, with no build step, dependencies or network calls. Serve the folder and open it:

```sh
python3 -m http.server 8650
```

Then visit <http://localhost:8650/>. Run the tests with `node --test` (Node 18 or later).

## Scope and accuracy

- **It does not make a trip compliant.** It checks that the pack's fields are filled in and consistent with the rule
  text it was built from. It cannot see the vehicle, the labels, the equipment or the driver.
- **Rule text is from one older consolidated copy.** Have the panel sizes, Table I numbering and Annexure V headings
  checked against a current copy before relying on the pack.
- **No emergency or safety data is supplied.** The TREM card text is yours, from the consignor's safety data sheet. The
  eight seed rows give identity only, from an edition (Rev. 21) older than the current one. A UN number not in the table
  is reported as "not in this tool's data", never guessed.
- **Data stays in this browser** (localStorage) on this device. It does not sync to other devices or browsers. Anyone
  who can use this browser profile can read it, including drivers' names and licence numbers. Keep a backup with
  "Download backup" (the file name holds only the date). A damaged or foreign backup is refused, not opened as empty.
- **Not covered:** Hazchem / emergency action codes, tank-specific construction rules, the tanker colour scheme for
  national permits (rule 90), segregation of incompatible goods on one vehicle, explosives (Explosives Rules), and
  quantities or exemptions under other laws.
- Other Open MSME tools for the same trip: [Fleet Document Expiry Vault](https://sreenivas-sadhu-prabhakara.github.io/fleet-doc-expiry-vault/)
  for vehicle papers, and [Digital Consignment Note](https://sreenivas-sadhu-prabhakara.github.io/digital-consignment-note-bilty-lr/) for the LR.

MIT licensed.

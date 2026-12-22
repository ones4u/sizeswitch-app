/* SizeSwitch — unit tests. Run: node tests/size-core.test.js  (no dependencies) */
"use strict";
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const core = require(path.join(__dirname, "..", "www", "js", "size-core.js"));
const data = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "www", "data", "sizes.json"), "utf8"));

let passed = 0;
function test(name, fn) { fn(); passed++; console.log("  ok - " + name); }
function near(actual, expected, eps, label) {
  eps = eps === undefined ? 1e-6 : eps;
  assert.ok(Math.abs(actual - expected) <= eps, (label || "value") + ": expected " + expected + ", got " + actual);
}

/* ---------- 1. Exact standard constants ---------- */
test("inch ↔ cm is exact (2.54)", () => {
  assert.equal(core.C.INCH_CM, 2.54);
  assert.equal(core.inToCm(1), 2.54);
  assert.equal(core.cmToIn(2.54), 1);
  near(core.cmToIn(core.inToCm(13.7)), 13.7, 1e-12);
  assert.equal(core.C.FOOT_CM, 30.48);
});
test("ounces and pounds are exact avoirdupois", () => {
  assert.equal(core.C.OZ_G, 28.349523125);
  assert.equal(core.C.LB_G, 453.59237);
  near(core.convertWeight(1, "lb", "g"), 453.59237, 1e-9);
  near(core.convertWeight(16, "oz", "lb"), 1, 1e-12);
  near(core.convertWeight(1, "kg", "lb"), 2.2046226218487757, 1e-12);
});

/* ---------- 2. Cooking volume ---------- */
test("US cup is 236.588 mL, nutrition cup 240 mL, metric cup 250 mL", () => {
  near(core.C.US_CUP_ML, 236.5882365, 1e-9);
  assert.equal(core.C.US_NUTRITION_CUP_ML, 240);
  assert.equal(core.C.METRIC_CUP_ML, 250);
});
test("US cup ↔ tbsp ↔ tsp cross-check exactly (1 cup = 16 tbsp = 48 tsp)", () => {
  near(core.convertVolume(1, "usCup", "usTbsp"), 16, 1e-12);
  near(core.convertVolume(1, "usCup", "usTsp"), 48, 1e-12);
  near(core.convertVolume(1, "usTbsp", "usTsp"), 3, 1e-12);
  near(core.convertVolume(1, "usTbsp", "ml"), 14.78676478125, 1e-9);
  near(core.convertVolume(1, "usTsp", "ml"), 4.92892159375, 1e-9);
});
test("regional tablespoons differ: UK 15 mL, AU 20 mL", () => {
  assert.equal(core.convertVolume(1, "ukTbsp", "ml"), 15);
  assert.equal(core.convertVolume(1, "auTbsp", "ml"), 20);
  near(core.convertVolume(1, "auTbsp", "usTbsp"), 20 / 14.78676478125, 1e-12);
  near(core.convertVolume(1, "metricCup", "usCup"), 250 / 236.5882365, 1e-12);
});
test("US fl oz / pint definitions", () => {
  near(core.convertVolume(8, "usFlOz", "usCup"), 8 * 29.5735295625 / 236.5882365, 1e-12);
  near(core.convertVolume(1, "usPint", "usCup"), 2, 1e-12);
  near(core.convertVolume(1, "ukPint", "ml"), 568.26125, 1e-9);
});
test("unknown volume unit throws", () => {
  assert.throws(() => core.convertVolume(1, "bucket", "ml"));
});

/* ---------- 3. Temperature & oven ---------- */
test("°C ↔ °F round-trip (0/100/180/200/350°F)", () => {
  assert.equal(core.cToF(0), 32);
  assert.equal(core.cToF(100), 212);
  near(core.cToF(180), 356, 1e-9);
  near(core.fToC(350), 176.66666666666666, 1e-9);
  near(core.fToC(core.cToF(173.5)), 173.5, 1e-9);
});
test("gas mark table matches conventional UK chart", () => {
  const g4 = core.gasToC("4");
  assert.equal(g4.c, 180);
  assert.equal(g4.f, 350);
  assert.equal(core.gasToC("1/2").c, 120);
  assert.equal(core.gasToC("¼").c, 110);
  assert.equal(core.gasToC("9").c, 240);
  assert.equal(core.gasToC("10"), null);
  assert.equal(core.cToGas(180).gas, "4");
  assert.equal(core.cToGas(200).gas, "6");
  assert.equal(core.cToGas(172).gas, null);
  assert.equal(core.cToGas(172).match, false);
  assert.equal(core.cToGas(172).nearest.gas, "4");
  assert.equal(core.cToGas(177).gas, "4"); // within 7 °C tolerance
});
test("fan oven is ~20 °C lower than conventional", () => {
  assert.equal(core.conventionalToConvection(200), 180);
  assert.equal(core.convectionToConventional(160), 180);
});

/* ---------- 4. Ingredient density ranges ---------- */
test("flour 1 US cup is a 120–130 g range, butter 1 cup ≈ 227 g", () => {
  const flour = core.findDensity(data, "flour");
  assert.equal(flour.low, 120);
  assert.equal(flour.high, 130);
  const g = core.cupsToGramsRange(1, flour.low, flour.high, "usCup");
  assert.equal(g.low, 120);
  assert.equal(g.high, 130);
  const butter = core.findDensity(data, "butter");
  assert.ok(butter.low <= 227 && 227 <= butter.high);
  const c = core.gramsToCupsRange(120, flour.low, flour.high);
  near(c.lowCups, 120 / 130, 1e-12);
  near(c.highCups, 120 / 120, 1e-12);
  // metric cup is 250/236.588 larger than US cup
  const m = core.cupsToGramsRange(1, 120, 130, "metricCup");
  near(m.low, 120 * 250 / 236.5882365, 1e-9);
});
test("every density entry has a low ≤ high range and a note", () => {
  for (const d of data.cookingDensities) {
    assert.ok(d.low > 0 && d.high >= d.low, d.ingredient);
    assert.ok(d.note && d.note.length > 0, d.ingredient);
    assert.ok(d.ko, d.ingredient);
  }
});

/* ---------- 5. Shoe charts ---------- */
test("shoe charts are sorted ascending on US size and JP cm", () => {
  for (const g of ["men", "women", "kids"]) {
    const rows = data.charts.shoes[g].rows;
    for (let i = 1; i < rows.length; i++) {
      if (g !== "kids") assert.ok(rows[i].us > rows[i - 1].us, g + " US sorted");
      assert.ok(rows[i].jpCm >= rows[i - 1].jpCm, g + " JP sorted");
      assert.equal(rows[i].krMm, Math.round(rows[i].jpCm * 10), g + " KR mm = JP cm × 10");
    }
  }
});
test("men EU 42 → US 8.5, UK 7.5, JP 26.5, KR 265", () => {
  const r = core.convertShoe(data, "men", "eu", 42);
  assert.equal(r.out.us, 8.5);
  assert.equal(r.out.uk, 7.5);
  assert.equal(r.out.jpCm, 26.5);
  assert.equal(r.out.krMm, 265);
  assert.equal(r.out.cnMm, 265);
  assert.equal(r.exact, true);
});
test("men US 9 → EU 42.5 / KR 270 (aliases match same row)", () => {
  const a = core.convertShoe(data, "men", "us", 9);
  const b = core.convertShoe(data, "men", "kr", 270);
  const c = core.convertShoe(data, "men", "jp", 27);
  assert.equal(a.matchedRow, b.matchedRow);
  assert.equal(b.matchedRow, c.matchedRow);
  assert.equal(a.out.eu, 42.5);
});
test("shoe interpolation: men EU 43.25 sits halfway between EU 43 and EU 44", () => {
  const r = core.convertShoe(data, "men", "eu", 43.25);
  assert.equal(r.exact, false);
  assert.equal(r.out.us, 9.5); // halfway US 9 and US 10 rounds to nearest 0.5 → 9.5
  assert.equal(r.out.jpCm, 27.5);
});
test("shoe out-of-range input is clamped and flagged (EU 60)", () => {
  const r = core.convertShoe(data, "men", "eu", 60);
  assert.equal(r.outOfRange, true);
  assert.equal(r.out.eu, 49.5);
});
test("women US 7 → EU 37.5 / JP 24 / KR 240; kids US 12 → EU 29", () => {
  const w = core.convertShoe(data, "women", "us", 7);
  assert.equal(w.out.eu, 37.5);
  assert.equal(w.out.jpCm, 24);
  const k = core.convertShoe(data, "kids", "us", 12);
  assert.equal(k.out.eu, 29);
  assert.equal(k.out.uk, 11.5);
});
test("invalid shoe group/region throws", () => {
  assert.throws(() => core.convertShoe(data, "toddler", "eu", 20));
  assert.throws(() => core.convertShoe(data, "men", "mars", 42));
});

/* ---------- 6. Apparel ---------- */
test("women tops: EU 38 → US 6 / UK 10 / JP 9 / KR 55, letter S", () => {
  const r = core.convertApparel(data, "womenTops", "eu", 38);
  assert.equal(r.found, true);
  assert.equal(r.row.us, 6);
  assert.equal(r.row.uk, 10);
  assert.equal(r.row.jp, 9);
  assert.equal(r.row.kr, 55);
  assert.equal(r.row.letter, "S");
});
test("women tops: US 8 → letter M, EU 40; letter lookup 'm' works", () => {
  const r = core.convertApparel(data, "womenTops", "us", 8);
  assert.equal(r.row.letter, "M");
  assert.equal(r.row.eu, 40);
  const l = core.convertApparel(data, "womenTops", "letter", "m");
  assert.equal(l.found, true);
  assert.equal(l.row.eu, 40); // first row with letter M (US 8 = EU 40)
});
test("men tops: EU 48 → US 38 / UK 38 / KR 95; out-of-range US 99 not found", () => {
  const r = core.convertApparel(data, "menTops", "eu", 48);
  assert.equal(r.row.us, 38);
  assert.equal(r.row.kr, 95);
  const bad = core.convertApparel(data, "menTops", "eu", 99);
  assert.equal(bad.found, false);
});
test("men bottoms: US 32 → EU 48 / KR 81; women bottoms US 6 → EU 38 / KR 55", () => {
  assert.equal(core.convertApparel(data, "menBottoms", "us", 32).row.eu, 48);
  assert.equal(core.convertApparel(data, "menBottoms", "us", 32).row.kr, 81);
  assert.equal(core.convertApparel(data, "womenBottoms", "us", 6).row.eu, 38);
  assert.equal(core.convertApparel(data, "womenBottoms", "us", 6).row.kr, 55);
});
test("bra bands: US 34 → EU 75 / FR 90 / JP 75 / AU 12", () => {
  const r = core.convertBraBand(data, "us", 34);
  assert.equal(r.found, true);
  assert.equal(r.row.eu, 75);
  assert.equal(r.row.fr, 90);
  assert.equal(r.row.jp, 75);
  assert.equal(r.row.au, 12);
});
test("all apparel rows carry letter and ascending numeric sizes", () => {
  for (const g of core.APPAREL_GROUPS) {
    const rows = data.charts.apparel[g].rows;
    for (let i = 1; i < rows.length; i++) {
      assert.ok(parseFloat(rows[i].eu) >= parseFloat(rows[i - 1].eu), g + " EU sorted");
    }
    for (const r of rows) assert.ok(r.letter, g + " letter present");
  }
});

/* ---------- 7. Rings ---------- */
test("ring US 7 → UK N½, EU 54, inner 54.4 mm, diameter 17.32 mm, JP/KR 14", () => {
  const r = core.convertRing(data, "us", 7);
  assert.equal(r.found, true);
  assert.equal(r.row.uk, "N½");
  assert.equal(r.row.eu, 54);
  assert.equal(r.row.innerMm, 54.4);
  assert.equal(r.row.diameterMm, 17.32);
  assert.equal(r.row.jp, 14);
  assert.equal(r.row.kr, 14);
});
test("ring circumference and diameter stay consistent (diameter = inner / π)", () => {
  for (const row of data.charts.rings.rows) {
    near(row.diameterMm, row.innerMm / Math.PI, 0.01, "row US " + row.us);
    assert.ok(row.innerMm > 0 && row.us > 0);
    assert.ok(typeof row.uk === "string" && /^[A-Z]/.test(row.uk));
  }
});
test("ring lookup by inner circumference 54.4 mm gives US 7; by diameter 17.32 gives US 7", () => {
  assert.equal(core.convertRing(data, "innerMm", 54.4).row.us, 7);
  assert.equal(core.convertRing(data, "diameterMm", 17.32).row.us, 7);
});
test("ring interpolation by circumference (52.5 mm sits between US 6 and 6.5)", () => {
  const r = core.convertRing(data, "innerMm", 52.5);
  assert.equal(r.found, true);
  assert.equal(r.exact, false);
  assert.ok(r.row.us >= 6 && r.row.us <= 6.5);
  assert.ok(r.row.innerMm === 52.5);
});
test("ring lookup by JP size 14 returns the US 7 row", () => {
  const r = core.convertRing(data, "jp", 14);
  assert.equal(r.row.us, 7);
  assert.equal(r.row.uk, "N½");
});
test("ring rows are sorted ascending by US size", () => {
  const rows = data.charts.rings.rows;
  for (let i = 1; i < rows.length; i++) assert.ok(rows[i].us > rows[i - 1].us);
});

/* ---------- 8. Paper ---------- */
test("ISO 216 A4 is 210 × 297 mm (8.27 × 11.69 in); A0 is 841 × 1189 mm", () => {
  const a4 = core.findPaper(data, "A4");
  assert.deepEqual(a4.mm, [210, 297]);
  near(a4.inch[0], 8.27, 0.005);
  near(a4.inch[1], 11.69, 0.005);
  const a0 = core.findPaper(data, "A0");
  assert.deepEqual(a0.mm, [841, 1189]);
});
test("US Letter is 8.5 × 11 in (216 × 279 mm) and Legal is 8.5 × 14 in", () => {
  const letter = core.findPaper(data, "Letter");
  assert.deepEqual(letter.inch, [8.5, 11]);
  assert.deepEqual(letter.mm, [216, 279]);
  assert.deepEqual(core.findPaper(data, "Legal").inch, [8.5, 14]);
});
test("paper rows: width ≤ height and inch/mm conversion is consistent", () => {
  for (const p of data.charts.paper.rows) {
    assert.ok(p.mm[0] <= p.mm[1], p.name);
    assert.ok(p.inch[0] <= p.inch[1], p.name);
    near(p.mm[0], p.inch[0] * 25.4, 2.2, p.name + " width");
    near(p.mm[1], p.inch[1] * 25.4, 2.2, p.name + " height");
  }
});

/* ---------- 9. Data provenance ---------- */
test("data file is checked 2026-12-22 and every chart carries source/note", () => {
  assert.equal(data.checked, "2026-12-22");
  assert.equal(data.schemaVersion, 1);
  assert.ok(data.sources.length >= 4);
  for (const g of ["men", "women", "kids"]) {
    assert.ok(data.charts.shoes[g].source && data.charts.shoes[g].note);
  }
  assert.ok(data.charts.rings.source && data.charts.rings.note);
  assert.ok(data.charts.paper.source && data.charts.paper.note);
  assert.ok(data.charts.bra.bands.note);
});
test("profile highlight helper resolves a saved shoe + ring profile", () => {
  const t = core.highlightTargets({ shoe: { group: "men", region: "eu", value: "42" }, ring: { by: "us", value: "7" } }, data);
  assert.equal(t.shoe.row.eu, 42);
  assert.equal(t.ring.us, 7);
  assert.deepEqual(core.highlightTargets(null, data), {});
});

console.log("\nSizeSwitch core: " + passed + " tests passed");

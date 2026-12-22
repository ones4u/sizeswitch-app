/* SizeSwitch — core conversion engine (no dependencies, works in browser + Node)
 * All standard constants are exact definitions; charts come from data/sizes.json
 * (common international conversion tables, checked 2026-12-22).
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.SizeSwitchCore = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  /* ------------------------------------------------------------------ *
   * 1. Exact standard constants
   * ------------------------------------------------------------------ */
  var C = {
    INCH_CM: 2.54,                 // exact (international inch)
    FOOT_CM: 30.48,                // exact
    OZ_G: 28.349523125,            // exact (avoirdupois ounce)
    LB_G: 453.59237,               // exact (avoirdupois pound)
    US_CUP_ML: 236.5882365,        // US customary cup
    US_NUTRITION_CUP_ML: 240,      // US FDA nutrition labelling cup
    METRIC_CUP_ML: 250,            // metric cup (UK/AU/CA cooking)
    US_TBSP_ML: 14.78676478125,    // = US cup / 16
    US_TSP_ML: 4.92892159375,      // = US tbsp / 3
    UK_TBSP_ML: 15,
    AU_TBSP_ML: 20,
    US_FL_OZ_ML: 29.5735295625,
    UK_FL_OZ_ML: 28.4130625,
    US_PINT_ML: 473.176473,
    UK_PINT_ML: 568.26125,
    GAS_MARKS: [
      { gas: "¼", c: 110, f: 225 }, { gas: "½", c: 120, f: 250 }, { gas: "1", c: 140, f: 275 },
      { gas: "2", c: 150, f: 300 }, { gas: "3", c: 160, f: 325 }, { gas: "4", c: 180, f: 350 },
      { gas: "5", c: 190, f: 375 }, { gas: "6", c: 200, f: 400 }, { gas: "7", c: 220, f: 425 },
      { gas: "8", c: 230, f: 450 }, { gas: "9", c: 240, f: 475 }
    ]
  };

  /* ------------------------------------------------------------------ *
   * 2. Length / weight / temperature
   * ------------------------------------------------------------------ */
  function cmToIn(cm) { return cm / C.INCH_CM; }
  function inToCm(inches) { return inches * C.INCH_CM; }

  var WEIGHT_TO_G = { g: 1, kg: 1000, oz: C.OZ_G, lb: C.LB_G };
  function convertWeight(value, from, to) {
    if (!(from in WEIGHT_TO_G) || !(to in WEIGHT_TO_G)) throw new Error("unknown weight unit: " + from + "/" + to);
    return value * WEIGHT_TO_G[from] / WEIGHT_TO_G[to];
  }

  function cToF(c) { return c * 9 / 5 + 32; }
  function fToC(f) { return (f - 32) * 5 / 9; }

  /* Closest oven gas mark for a Celsius temperature (tolerance 7 °C) */
  function cToGas(c) {
    var best = null, bestDiff = Infinity;
    for (var i = 0; i < C.GAS_MARKS.length; i++) {
      var d = Math.abs(C.GAS_MARKS[i].c - c);
      if (d < bestDiff) { bestDiff = d; best = C.GAS_MARKS[i]; }
    }
    if (bestDiff > 7) return { gas: null, nearest: best, match: false };
    return { gas: best.gas, nearest: best, match: true };
  }
  function gasToC(gas) {
    var key = String(gas).trim().replace("1/4", "¼").replace("1/2", "½");
    for (var i = 0; i < C.GAS_MARKS.length; i++) {
      if (C.GAS_MARKS[i].gas === key) return { c: C.GAS_MARKS[i].c, f: C.GAS_MARKS[i].f };
    }
    return null;
  }
  /* Fan (convection) ovens usually run ~20 °C lower than a conventional recipe temperature */
  function convectionToConventional(fanC) { return fanC + 20; }
  function conventionalToConvection(c) { return c - 20; }

  /* ------------------------------------------------------------------ *
   * 3. Cooking volume
   * ------------------------------------------------------------------ */
  var VOLUME_TO_ML = {
    usCup: C.US_CUP_ML,
    usNutritionCup: C.US_NUTRITION_CUP_ML,
    metricCup: C.METRIC_CUP_ML,
    usTbsp: C.US_TBSP_ML,
    ukTbsp: C.UK_TBSP_ML,
    auTbsp: C.AU_TBSP_ML,
    usTsp: C.US_TSP_ML,
    usFlOz: C.US_FL_OZ_ML,
    ukFlOz: C.UK_FL_OZ_ML,
    usPint: C.US_PINT_ML,
    ukPint: C.UK_PINT_ML,
    ml: 1,
    l: 1000
  };
  function convertVolume(value, from, to) {
    if (!(from in VOLUME_TO_ML) || !(to in VOLUME_TO_ML)) throw new Error("unknown volume unit: " + from + "/" + to);
    return value * VOLUME_TO_ML[from] / VOLUME_TO_ML[to];
  }
  /* Convert a weight (g) to the equivalent volume in mL of an ingredient with a density range (g per US cup) */
  function gramsToCupsRange(grams, lowPerUsCup, highPerUsCup) {
    return { lowCups: grams / highPerUsCup, highCups: grams / lowPerUsCup };
  }
  function cupsToGramsRange(cups, lowPerUsCup, highPerUsCup, cupUnit) {
    var mlPerCup = VOLUME_TO_ML[cupUnit || "usCup"];
    var factor = mlPerCup / C.US_CUP_ML;
    return { low: cups * factor * lowPerUsCup, high: cups * factor * highPerUsCup };
  }

  /* ------------------------------------------------------------------ *
   * 4. Generic nearest / interpolate helpers
   * ------------------------------------------------------------------ */
  function roundTo(value, step) {
    if (!step) return value;
    return Math.round(value / step) * step;
  }
  function cleanFloat(v) { return Math.round(v * 1000) / 1000; }

  /* Linear interpolation over a sorted numeric axis. Returns {index, exact, before, after, t} */
  function locate(axis, value) {
    if (!axis.length) return null;
    if (value <= axis[0]) return { i: 0, exact: value === axis[0], clamped: value < axis[0] };
    var last = axis.length - 1;
    if (value >= axis[last]) return { i: last, exact: value === axis[last], clamped: value > axis[last] };
    for (var i = 0; i < last; i++) {
      var a = axis[i], b = axis[i + 1];
      if (value === a) return { i: i, exact: true };
      if (value > a && value < b) {
        return { i: i, exact: false, before: a, after: b, t: (value - a) / (b - a) };
      }
    }
    return { i: last, exact: false, clamped: false };
  }

  /* ------------------------------------------------------------------ *
   * 5. Shoe sizes
   * ------------------------------------------------------------------ */
  var SHOE_REGIONS = ["us", "uk", "eu", "jp", "kr", "cn"];
  function shoeAxisValue(row, region) {
    switch (region) {
      case "us": return row.us;
      case "uk": return row.uk;
      case "eu": return row.eu;
      case "jp": return row.jpCm;
      case "kr": return row.krMm / 10;  // cm for interpolation with jpCm scale
      case "cn": return row.cnMm / 10;
      default: throw new Error("unknown shoe region: " + region);
    }
  }
  /**
   * Convert a shoe size from one region to every region.
   * @param data  full sizes.json object
   * @param gender "men" | "women" | "kids"
   * @param region "us"|"uk"|"eu"|"jp"|"kr"|"cn"  (jp in cm, kr/cn in mm, others numeric)
   */
  function convertShoe(data, gender, region, value) {
    var chart = data.charts.shoes[gender];
    if (!chart) throw new Error("unknown shoe group: " + gender);
    if (SHOE_REGIONS.indexOf(region) < 0) throw new Error("unknown region: " + region);
    var rows = chart.rows;
    // kids' US/UK sizes wrap around after 13 (1Y, 2Y …): map them onto a continuous axis
    var wrapKids = gender === "kids" && (region === "us" || region === "uk");
    var axis = rows.map(function (r) {
      var v = shoeAxisValue(r, region);
      return (wrapKids && v <= 7) ? v + 13 : v;
    });
    // jp/kr/cn inputs are in cm/mm: axis is in cm for those, so normalise the incoming value
    var v = (region === "kr" || region === "cn") ? value / 10 : value;
    if (wrapKids && v <= 7) v += 13;
    var pos = locate(axis, v);
    var a = rows[pos.i];
    var row = { us: a.us, uk: a.uk, eu: a.eu, jpCm: a.jpCm, krMm: a.krMm, cnMm: a.cnMm };
    var exact = pos.exact;
    if (!pos.exact && pos.t !== undefined) {
      var b = rows[pos.i + 1];
      row.us = cleanFloat(a.us + (b.us - a.us) * pos.t);
      row.uk = cleanFloat(a.uk + (b.uk - a.uk) * pos.t);
      row.eu = cleanFloat(a.eu + (b.eu - a.eu) * pos.t);
      row.jpCm = (a.jpCm + (b.jpCm - a.jpCm) * pos.t);
      row.krMm = Math.round(row.jpCm * 10);
      row.cnMm = row.krMm;
      exact = false;
    }
    // display rounding
    var out = {
      us: roundTo(row.us, 0.5),
      uk: roundTo(row.uk, 0.5),
      eu: roundTo(row.eu, 0.5),
      jpCm: roundTo(row.jpCm, 0.5),
      krMm: Math.round(row.krMm / 5) * 5,
      cnMm: Math.round(row.cnMm / 5) * 5
    };
    return {
      group: gender, region: region, input: value, exact: exact, clamped: !!pos.clamped,
      outOfRange: !!pos.clamped, matchedRow: a, out: out
    };
  }

  /* ------------------------------------------------------------------ *
   * 6. Apparel sizes (nearest row)
   * ------------------------------------------------------------------ */
  var APPAREL_GROUPS = ["womenTops", "menTops", "womenBottoms", "menBottoms", "kids"];
  function convertApparel(data, group, region, value) {
    if (APPAREL_GROUPS.indexOf(group) < 0) throw new Error("unknown apparel group: " + group);
    var rows = data.charts.apparel[group].rows;
    var target = String(value).trim().toUpperCase();
    var idx = -1;
    // 1) letter match (XS, S, M, L, XL, XXL, 2Y ...)
    for (var i = 0; i < rows.length && idx < 0; i++) {
      if (String(rows[i].letter).toUpperCase() === target) idx = i;
    }
    // 2) numeric match on the chosen region
    if (idx < 0 && region && region !== "letter") {
      var num = parseFloat(value);
      if (!isNaN(num)) {
        var bestDiff = Infinity;
        for (var j = 0; j < rows.length; j++) {
          var rv = parseFloat(rows[j][region]);
          if (isNaN(rv)) continue;
          var diff = Math.abs(rv - num);
          if (diff < bestDiff) { bestDiff = diff; idx = j; }
        }
        // numeric sizes span a wide scale (EU 44–56, US 34–44): reject clearly out-of-range values
        var maxSpan = region === "kr" ? 8 : (region === "jp" ? 4 : 3);
        if (bestDiff > maxSpan) idx = -1;
      }
    }
    if (idx < 0) return { group: group, region: region, input: value, found: false, row: null };
    return { group: group, region: region, input: value, found: true, exact: String(rows[idx][region]).toUpperCase() === target, row: rows[idx] };
  }

  function convertBraBand(data, region, value) {
    var rows = data.charts.bra.bands.rows;
    var num = parseFloat(value);
    if (isNaN(num)) return { found: false, row: null };
    var best = null, bestDiff = Infinity;
    for (var i = 0; i < rows.length; i++) {
      var d = Math.abs(parseFloat(rows[i][region]) - num);
      if (d < bestDiff) { bestDiff = d; best = rows[i]; }
    }
    if (!best || bestDiff > 3) return { found: false, row: null };
    return { found: true, row: best };
  }

  /* ------------------------------------------------------------------ *
   * 7. Ring sizes
   * ------------------------------------------------------------------ */
  var RING_KEYS = ["us", "innerMm", "diameterMm", "eu", "jp", "kr"];
  function convertRing(data, by, value) {
    if (RING_KEYS.indexOf(by) < 0) throw new Error("unknown ring measure: " + by);
    var rows = data.charts.rings.rows;
    if (by === "us" || by === "innerMm" || by === "diameterMm") {
      var axis = rows.map(function (r) { return r[by]; });
      var pos = locate(axis, value);
      if (pos.exact || pos.t === undefined) {
        return { found: true, exact: pos.exact, clamped: !!pos.clamped, row: rows[pos.i] };
      }
      // interpolate between two rows on a continuous axis (US, mm)
      var a = rows[pos.i], b = rows[pos.i + 1];
      var lerp = function (k) { return cleanFloat(a[k] + (b[k] - a[k]) * pos.t); };
      return {
        found: true, exact: false, clamped: false, interpolated: true,
        row: {
          us: roundTo(lerp("us"), 0.25), uk: lerp("innerMm") > a.innerMm ? b.uk : a.uk,
          eu: Math.round(lerp("innerMm")), innerMm: +lerp("innerMm").toFixed(1),
          diameterMm: +lerp("diameterMm").toFixed(2), jp: Math.round(lerp("jp")),
          kr: Math.round(lerp("kr")), cn: Math.round(lerp("cn"))
        }
      };
    }
    // discrete scales: nearest row
    var best = null, bestDiff = Infinity;
    for (var i = 0; i < rows.length; i++) {
      var d = Math.abs(rows[i][by] - value);
      if (d < bestDiff) { bestDiff = d; best = rows[i]; }
    }
    return { found: true, exact: bestDiff === 0, clamped: false, row: best };
  }

  /* ------------------------------------------------------------------ *
   * 8. Cooking helpers
   * ------------------------------------------------------------------ */
  function findDensity(data, indexOrName) {
    var list = data.cookingDensities;
    if (typeof indexOrName === "number") return list[indexOrName] || null;
    var q = String(indexOrName).toLowerCase();
    for (var i = 0; i < list.length; i++) {
      if (list[i].ingredient.toLowerCase().indexOf(q) >= 0 || (list[i].ko && list[i].ko.indexOf(q) >= 0)) return list[i];
    }
    return null;
  }

  /* ------------------------------------------------------------------ *
   * 9. Paper
   * ------------------------------------------------------------------ */
  function findPaper(data, name) {
    var rows = data.charts.paper.rows;
    for (var i = 0; i < rows.length; i++) if (rows[i].name === name) return rows[i];
    return null;
  }

  /* ------------------------------------------------------------------ *
   * 10. Profile highlight helper
   * ------------------------------------------------------------------ */
  /* Given a saved profile and the loaded data, return identifiers of rows to highlight */
  function highlightTargets(profile, data) {
    var t = {};
    if (!profile) return t;
    if (profile.shoe && profile.shoe.value) {
      try {
        var s = convertShoe(data, profile.shoe.group || "men", profile.shoe.region || "eu", parseFloat(profile.shoe.value));
        t.shoe = { group: profile.shoe.group || "men", row: s.matchedRow };
      } catch (e) { /* ignore invalid stored values */ }
    }
    if (profile.ring && profile.ring.value) {
      try { t.ring = convertRing(data, profile.ring.by || "innerMm", parseFloat(profile.ring.value)).row; } catch (e) { /* ignore */ }
    }
    return t;
  }

  return {
    C: C,
    cmToIn: cmToIn, inToCm: inToCm,
    WEIGHT_TO_G: WEIGHT_TO_G, convertWeight: convertWeight,
    cToF: cToF, fToC: fToC, cToGas: cToGas, gasToC: gasToC,
    convectionToConventional: convectionToConventional, conventionalToConvection: conventionalToConvection,
    VOLUME_TO_ML: VOLUME_TO_ML, convertVolume: convertVolume,
    gramsToCupsRange: gramsToCupsRange, cupsToGramsRange: cupsToGramsRange,
    roundTo: roundTo, locate: locate,
    convertShoe: convertShoe, convertApparel: convertApparel, convertBraBand: convertBraBand,
    convertRing: convertRing, findDensity: findDensity, findPaper: findPaper,
    highlightTargets: highlightTargets,
    SHOE_REGIONS: SHOE_REGIONS, APPAREL_GROUPS: APPAREL_GROUPS
  };
});

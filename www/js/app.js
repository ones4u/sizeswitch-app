/* SizeSwitch — UI controller (vanilla JS, offline PWA). */
(function () {
  "use strict";
  var core = window.SizeSwitchCore;
  var DATA = null;

  /* ---------------- storage ---------------- */
  function lsGet(k, fb) { try { var v = localStorage.getItem(k); return v === null ? fb : JSON.parse(v); } catch (e) { return fb; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode / quota */ } }

  var state = {
    tab: "convert",
    lang: lsGet("ss_lang", (navigator.language || "").toLowerCase().indexOf("ko") === 0 ? "ko" : "en"),
    theme: lsGet("ss_theme", "system"),
    unit: lsGet("ss_unit", "cm"),
    conv: {
      cat: "shoes",
      shoe: { gender: "men", from: "eu", to: "us", value: "42" },
      clothes: { gender: "women", kind: "tops", from: "eu", to: "us", value: "" },
      ring: { by: "innerMm", value: "" },
      paper: { name: "A4" },
      temp: { value: "180", unit: "c" },
      body: { cm: "", kg: "" }
    },
    charts: { seg: "shoes", shoeGender: "men", apparelGroup: "womenTops", hl: null },
    cook: {
      seg: "volume",
      volume: { value: "1", from: "usCup" },
      weight: { value: "1", from: "kg" },
      oven: { value: "180", unit: "c" },
      cups: { ing: "0", value: "1", cupUnit: "usCup", dir: "cups2g" }
    },
    my: { editing: null, view: null },
    profiles: lsGet("ss_profiles", []),
    recents: lsGet("ss_recents", [])
  };
  if (!Array.isArray(state.profiles)) state.profiles = [];
  if (!Array.isArray(state.recents)) state.recents = [];

  /* ---------------- helpers ---------------- */
  function L(en, ko) { return state.lang === "ko" ? ko : en; }
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]; }); }
  function num(v, d) { if (!isFinite(v)) return "–"; var f = Math.pow(10, d == null ? 2 : d); return String(Math.round(v * f) / f); }
  function f2(v) { return num(v, 2); }
  function pct(v) { return Math.round(v * 100) + "%"; }
  function toast(msg) { var el = $("toast"); if (!el) return; el.textContent = msg; el.classList.add("show"); clearTimeout(toast._t); toast._t = setTimeout(function () { el.classList.remove("show"); }, 1700); }
  function setPath(path, val) {
    var parts = path.split("."), o = state;
    for (var i = 0; i < parts.length - 1; i++) o = o[parts[i]];
    o[parts[parts.length - 1]] = val;
  }
  function getPath(path) {
    var parts = path.split("."), o = state;
    for (var i = 0; i < parts.length; i++) { if (o == null) return undefined; o = o[parts[i]]; }
    return o;
  }
  function uid() { return "p" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

  /* ---------------- theme ---------------- */
  var mql = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
  function applyTheme() {
    var effective = state.theme;
    if (state.theme === "system") effective = (mql && mql.matches) ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", effective);
    var btn = $("themeBtn");
    if (btn) btn.textContent = state.theme === "system" ? (effective === "dark" ? "◐" : "☼") : (state.theme === "dark" ? "☾" : "☀");
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", effective === "dark" ? "#0d1422" : "#1f6feb");
  }
  if (mql) { var onScheme = function () { if (state.theme === "system") applyTheme(); }; if (mql.addEventListener) mql.addEventListener("change", onScheme); else if (mql.addListener) mql.addListener(onScheme); }

  /* ---------------- region / unit labels ---------------- */
  var REGION = { us: "US", uk: "UK", eu: "EU", jp: L("JP", "JP") , kr: "KR", cn: "CN" };
  function regionLabel(r) {
    return ({ us: "US", uk: "UK", eu: "EU", jp: L("JP (cm)", "JP (cm)"), kr: "KR (mm)", cn: "CN (mm)" })[r] || r;
  }
  function shoeVal(r, out) {
    if (r === "jp") return num(out.jpCm, 1) + " cm";
    if (r === "kr") return out.krMm + " mm";
    if (r === "cn") return out.cnMm + " mm";
    return num(out[r], 1);
  }
  function groupUnit(unit) {
    return ({
      usCup: L("US cup", "US 컵"), usNutritionCup: L("US nutrition cup (240 mL)", "US 영양표시 컵 (240 mL)"), metricCup: L("Metric cup (250 mL)", "미터컵 (250 mL)"),
      usTbsp: L("US tbsp", "US tbsp"), ukTbsp: L("UK tbsp", "UK tbsp"), auTbsp: L("AU tbsp", "호주 tbsp"),
      usTsp: L("US tsp", "US tsp"), usFlOz: L("US fl oz", "US fl oz"), ukFlOz: L("UK fl oz", "UK fl oz"),
      usPint: L("US pint", "US 파인트"), ukPint: L("UK pint", "UK 파인트"), ml: "mL", l: "L"
    })[unit] || unit;
  }
  var VOLUME_UNITS = ["usCup", "metricCup", "usNutritionCup", "usTbsp", "ukTbsp", "auTbsp", "usTsp", "usFlOz", "ukFlOz", "usPint", "ukPint", "ml"];
  var WEIGHT_UNITS = ["g", "kg", "oz", "lb"];

  /* ---------------- shell ---------------- */
  function renderShell() {
    document.documentElement.lang = state.lang;
    $("appSubtitle").textContent = L("Shoe · Clothes · Ring · Cooking", "신발 · 의류 · 반지 · 요리 변환");
    $("langBtn").textContent = state.lang === "ko" ? "EN" : "한";
    $("unitBtn").textContent = state.unit === "cm" ? "cm" : "in";
    $("adTitle").textContent = L("Banner ad placement (test)", "배너 광고 자리 (테스트)");
    $("adSub").textContent = L("Fixed at the bottom · never covers results · no real ad requests", "하단 고정 · 결과를 가리지 않음 · 실제 광고 요청 없음");
    applyTheme();
    var tabs = [["convert", "⇄", L("Convert", "변환")], ["charts", "▤", L("Charts", "사이즈표")], ["cooking", "◐", L("Cooking", "요리")], ["my", "☺", L("My Sizes", "내 사이즈")]];
    $("bottomnav").innerHTML = tabs.map(function (t) {
      return '<button type="button" data-set="tab=' + t[0] + '" ' + (state.tab === t[0] ? 'aria-current="page"' : "") + '><span class="ico" aria-hidden="true">' + t[1] + '</span>' + t[2] + "</button>";
    }).join("");
  }

  /* ================================================================== *
   * CONVERT TAB
   * ================================================================== */
  var CONV_CATS = [["shoes", "👟", "Shoes", "신발"], ["clothes", "👕", "Clothes", "의류"], ["ring", "💍", "Ring", "반지"], ["paper", "📄", "Paper", "종이"], ["temp", "🌡", "Temperature", "온도"], ["body", "📏", "Height & weight", "키·몸무게"]];
  function catChips() {
    return '<div class="chips" role="tablist">' + CONV_CATS.map(function (c) {
      return '<button type="button" class="chip" data-set="conv.cat=' + c[0] + '" aria-pressed="' + (state.conv.cat === c[0]) + '">' + c[1] + " " + L(c[2], c[3]) + "</button>";
    }).join("") + "</div>";
  }
  function segBar(items, path, current) {
    return '<div class="seg">' + items.map(function (it) {
      return '<button type="button" data-set="' + path + "=" + it[0] + '" aria-pressed="' + (String(current) === String(it[0])) + '">' + it[1] + "</button>";
    }).join("") + "</div>";
  }
  function regionSelect(path, value, withLetter) {
    var opts = [["us", "US"], ["uk", "UK"], ["eu", "EU"], ["jp", L("JP (cm)", "JP (cm)")], ["kr", "KR (mm)"], ["cn", "CN (mm)"]];
    if (withLetter) opts.unshift(["letter", L("Letter (XS–XXL)", "레터 (XS–XXL)")]);
    return '<select data-bind="' + path + '" data-rerender="0">' + opts.map(function (o) {
      return '<option value="' + o[0] + '"' + (value === o[0] ? " selected" : "") + ">" + o[1] + "</option>";
    }).join("") + "</select>";
  }
  function optList(list, value) {
    return list.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (String(value) === String(o[0]) ? " selected" : "") + ">" + esc(o[1]) + "</option>"; }).join("");
  }

  function convertControls() {
    var c = state.conv, h = "";
    if (c.cat === "shoes") {
      var s = c.shoe;
      h += segBar([["men", L("Men", "남성")], ["women", L("Women", "여성")], ["kids", L("Kids", "키즈")]], "conv.shoe.gender", s.gender);
      h += '<div class="grid2"><div class="field"><label>' + L("From", "변환 전") + '</label>' + regionSelect("conv.shoe.from", s.from) + "</div>" +
           '<div class="field"><label>' + L("Highlight", "강조") + '</label>' + regionSelect("conv.shoe.to", s.to) + "</div></div>";
      h += '<div class="field"><label>' + L("Shoe size", "신발 사이즈") + ' (' + esc(regionLabel(s.from)) + ')</label><input type="text" inputmode="decimal" data-bind="conv.shoe.value" data-recent="shoes" value="' + esc(s.value) + '" placeholder="' + L("e.g. 42", "예: 42") + '"></div>';
    } else if (c.cat === "clothes") {
      var a = c.clothes;
      h += segBar([["women", L("Women", "여성")], ["men", L("Men", "남성")]], "conv.clothes.gender", a.gender);
      h += segBar([["tops", L("Tops", "상의")], ["bottoms", L("Bottoms", "하의")]], "conv.clothes.kind", a.kind);
      h += '<div class="grid2"><div class="field"><label>' + L("From", "변환 전") + '</label>' + regionSelect("conv.clothes.from", a.from, true) + "</div>" +
           '<div class="field"><label>' + L("Highlight", "강조") + '</label>' + regionSelect("conv.clothes.to", a.to, false) + "</div></div>";
      h += '<div class="field"><label>' + L("Clothing size (number or letter)", "의류 사이즈 (숫자 또는 레터)") + '</label><input type="text" data-bind="conv.clothes.value" data-recent="clothes" value="' + esc(a.value) + '" placeholder="' + L("e.g. 38, or M", "예: 38, 또는 M") + '"></div>';
    } else if (c.cat === "ring") {
      var r = c.ring;
      h += '<div class="field"><label>' + L("You know your size by", "알고 있는 기준") + '</label><select data-bind="conv.ring.by">' + optList([["innerMm", L("Inner circumference (mm)", "안쪽 둘레 (mm)")], ["diameterMm", L("Inner diameter (mm)", "안쪽 지름 (mm)")], ["us", L("US size", "US 호수")], ["eu", "EU / ISO"], ["jp", L("JP size", "JP 호수")], ["kr", L("KR size", "KR 호수")]], r.by) + "</select></div>";
      h += '<div class="field"><label>' + L("Value", "값") + '</label><input type="text" inputmode="decimal" data-bind="conv.ring.value" data-recent="ring" value="' + esc(r.value) + '" placeholder="' + L("e.g. 54.4 or 7", "예: 54.4 또는 7") + '"></div>';
    } else if (c.cat === "paper") {
      var names = DATA.charts.paper.rows.map(function (p) { return [p.name, p.name + "  (" + p.series + ")"]; });
      h += '<div class="field"><label>' + L("Paper size", "종이 규격") + '</label><select data-bind="conv.paper.name" data-rerender="1">' + optList(names, c.paper.name) + "</select></div>";
    } else if (c.cat === "temp") {
      var t = c.temp;
      h += segBar([["c", "°C"], ["f", "°F"]], "conv.temp.unit", t.unit);
      h += '<div class="field"><label>' + L("Temperature", "온도") + ' (°' + t.unit.toUpperCase() + ')</label><input type="text" inputmode="decimal" data-bind="conv.temp.value" data-recent="temp" value="' + esc(t.value) + '"></div>';
    } else if (c.cat === "body") {
      var b = c.body;
      h += '<div class="grid2"><div class="field"><label>' + L("Height (cm)", "키 (cm)") + '</label><input type="text" inputmode="decimal" data-bind="conv.body.cm" data-recent="body" value="' + esc(b.cm) + '" placeholder="170"></div>' +
           '<div class="field"><label>' + L("Weight (kg)", "몸무게 (kg)") + '</label><input type="text" inputmode="decimal" data-bind="conv.body.kg" data-recent="body" value="' + esc(b.kg) + '" placeholder="65"></div></div>';
    }
    return h;
  }

  function emptyResult() { return '<p class="muted" style="margin:10px 2px">' + L("Type a value to see the conversion instantly.", "값을 입력하면 바로 변환됩니다.") + "</p>"; }

  function shoesResultHtml() {
    var s = state.conv.shoe, v = parseFloat(s.value);
    if (isNaN(v)) return emptyResult();
    var r = core.convertShoe(DATA, s.gender, s.from, v), o = r.out;
    var cells = ["us", "uk", "eu", "jp", "kr", "cn"].map(function (k) {
      var val = shoeVal(k, o);
      return '<div class="result-cell' + (k === s.to ? " primary" : "") + '"><div class="k">' + esc(REGION[k]) + '</div><div class="v">' + esc(val) + "</div></div>";
    }).join("");
    var badges = "";
    if (r.outOfRange) badges += '<span class="badge warn">' + L("Outside chart range — nearest shown", "차트 범위 밖 — 가장 가까운 값") + "</span> ";
    else if (!r.exact) badges += '<span class="badge info">' + L("Interpolated between sizes", "사이즈 사이 보간값") + "</span> ";
    return '<div class="result-hero"><span class="from">' + esc(regionLabel(s.from) + " " + s.value) + '</span><span class="to">' + esc(shoeVal(s.to, o)) + '</span></div>' +
      '<div class="result-grid">' + cells + "</div>" +
      (badges ? '<div style="margin-top:8px">' + badges + "</div>" : "") +
      '<p class="note">' + esc(L(DATA.charts.shoes[s.gender].note, "브랜드·모델에 따라 실측이 다릅니다. 구매 전 브랜드 사이즈표를 확인하세요.")) + "</p>";
  }

  function apparelGroup() {
    var c = state.conv.clothes;
    if (c.gender === "men") return c.kind === "tops" ? "menTops" : "menBottoms";
    return c.kind === "tops" ? "womenTops" : "womenBottoms";
  }
  function clothesResultHtml() {
    var c = state.conv.clothes, raw = String(c.value || "").trim();
    if (!raw) return emptyResult();
    var g = apparelGroup(), region = c.from;
    var r = (isNaN(parseFloat(raw)) || region === "letter") ? core.convertApparel(DATA, g, "letter", raw) : core.convertApparel(DATA, g, region, parseFloat(raw));
    if (!r.found) return '<p class="badge bad">' + L("No match in this chart — check the size or switch From.", "차트에서 찾을 수 없음 — 사이즈나 변환 전 기준을 확인하세요.") + "</p>";
    var row = r.row;
    var cols = [["letter", L("Letter", "레터")], ["us", "US"], ["uk", "UK"], ["eu", "EU"], ["jp", "JP"], ["kr", "KR"]];
    if (c.kind === "bottoms") cols.push(["waistCm", L("Waist (cm)", "허리 (cm)")]);
    var cells = cols.map(function (k) {
      return '<div class="result-cell' + (k[0] === c.to ? " primary" : "") + '"><div class="k">' + esc(k[1]) + '</div><div class="v">' + esc(row[k[0]]) + "</div></div>";
    }).join("");
    var heroVal = c.to === "letter" ? row.letter : (row[c.to] != null ? row[c.to] : "–");
    return '<div class="result-hero"><span class="from">' + esc(regionLabel(c.from) + " " + raw) + '</span><span class="to">' + esc(heroVal) + '</span></div>' +
      '<div class="result-grid">' + cells + "</div>" +
      '<p class="note">' + esc(L("Common conversion table — cut and fit vary by brand. KR 44/55/66/77/88 are Korean nominal sizes.", "널리 쓰이는 변환표 기준 — 브랜드별 실측·핏이 다릅니다. KR 44/55/66/77/88은 국내 호칭입니다.")) + "</p>";
  }
  function ringResultHtml() {
    var r0 = state.conv.ring, v = parseFloat(r0.value);
    if (isNaN(v)) return emptyResult();
    var r = core.convertRing(DATA, r0.by, v), row = r.row;
    var cells = [["us", "US"], ["uk", "UK"], ["eu", "EU / ISO"], ["innerMm", L("Inner mm", "안쪽 둘레 mm")], ["diameterMm", L("Diameter mm", "지름 mm")], ["jp", "JP"], ["kr", "KR"], ["cn", "CN"]].map(function (k) {
      var val = typeof row[k[0]] === "number" ? num(row[k[0]], k[0] === "diameterMm" ? 2 : 1) : row[k[0]];
      return '<div class="result-cell' + ((r0.by === k[0] || (r0.by === "innerMm" && k[0] === "innerMm")) ? " primary" : "") + '"><div class="k">' + esc(k[1]) + '</div><div class="v">' + esc(val) + "</div></div>";
    }).join("");
    var hero = (r0.by === "innerMm" || r0.by === "diameterMm") ? row.innerMm + " mm" : "US " + row.us;
    return '<div class="result-hero"><span class="from">' + L("Ring size", "반지 사이즈") + '</span><span class="to">' + esc(hero) + '</span></div>' +
      '<div class="result-grid" style="grid-template-columns:repeat(4,1fr)">' + cells + "</div>" +
      '<p class="note">' + esc(L("Match by inner circumference (mm) whenever a shop gives it. UK letters are approximate; brands vary ±1 size.", "가능하면 안쪽 둘레(mm)로 맞추세요. UK 레터는 근사치이며 브랜드별로 ±1호 차이가 있습니다.")) + "</p>";
  }
  function paperResultHtml() {
    var p = core.findPaper(DATA, state.conv.paper.name);
    if (!p) return emptyResult();
    var cells = [
      [L("Width (mm)", "가로 (mm)"), num(p.mm[0], 1)], [L("Height (mm)", "세로 (mm)"), num(p.mm[1], 1)],
      [L("Width (in)", "가로 (in)"), num(p.inch[0], 2)], [L("Height (in)", "세로 (in)"), num(p.inch[1], 2)]
    ].map(function (c) { return '<div class="result-cell' + (c[0].indexOf("in") > -1 && state.unit === "in" ? " primary" : "") + '"><div class="k">' + c[0] + '</div><div class="v">' + c[1] + "</div></div>"; }).join("");
    return '<div class="result-hero"><span class="from">' + esc(p.name) + ' · ' + esc(p.series) + '</span><span class="to">' + p.mm[0] + " × " + p.mm[1] + ' <small>mm</small></span></div>' +
      '<div class="result-grid" style="grid-template-columns:repeat(4,1fr)">' + cells + "</div>" +
      '<p class="note">' + L("1 inch = 2.54 cm (exact). ISO 216 A/B and ISO 269 C series; US sizes are nominal.", "1인치 = 2.54 cm(정확). ISO 216 A/B, ISO 269 C 규격, US 규격은 공칭 치수입니다.") + "</p>";
  }
  function tempResultHtml() {
    var t = state.conv.temp, v = parseFloat(t.value);
    if (isNaN(v)) return emptyResult();
    var c = t.unit === "c" ? v : core.fToC(v), f = core.cToF(c), g = core.cToGas(c);
    var cells = [
      ["°C", num(c, 1) + " °C"], ["°F", num(f, 1) + " °F"],
      [L("Gas mark", "가스 마크"), g.match ? g.gas : (g.nearest ? "≈ " + g.nearest.gas : "–")],
      [L("Fan oven", "컨벡션 오븐"), num(core.conventionalToConvection(c), 0) + " °C"]
    ].map(function (x) { return '<div class="result-cell"><div class="k">' + x[0] + '</div><div class="v" style="font-size:17px">' + esc(x[1]) + "</div></div>"; }).join("");
    return '<div class="result-hero"><span class="from">' + num(c, 1) + ' °C</span><span class="to">' + num(f, 0) + ' <small>°F</small></span></div>' +
      '<div class="result-grid" style="grid-template-columns:repeat(4,1fr)">' + cells + "</div>" +
      '<p class="note">' + (g.match ? L("Gas mark " + g.gas + " is the closest conventional oven mark.", "가장 가까운 가스 마크는 " + g.gas + "입니다.") : L("No gas mark within ±7 °C — nearest is " + (g.nearest ? g.nearest.gas : "–") + ".", "±7 °C 안에 가스 마크가 없음 — 가장 가까운 값은 " + (g.nearest ? g.nearest.gas : "–") + ".")) +
      " " + L("Fan (convection) ovens usually run 20 °C lower. Gas mark tables vary ±10 °C by source.", "컨벡션(팬) 오븐은 보통 20 °C 낮춥니다. 가스 마크 표는 출처에 따라 ±10 °C 차이가 있습니다.") + "</p>";
  }
  function bodyResultHtml() {
    var b = state.conv.body, cm = parseFloat(b.cm), kg = parseFloat(b.kg), out = "";
    if (!isNaN(cm)) {
      var inches = core.cmToIn(cm), ft = Math.floor(inches / 12), inch = inches - ft * 12;
      out += '<div class="result-hero"><span class="from">' + num(cm, 1) + ' cm</span><span class="to">' + ft + "′ " + num(inch, 1) + '″</span></div>' +
        '<div class="result-grid" style="grid-template-columns:repeat(3,1fr)"><div class="result-cell primary"><div class="k">' + L("Inches", "인치") + '</div><div class="v">' + num(inches, 1) + '</div></div><div class="result-cell"><div class="k">' + L("Feet + inches", "피트+인치") + '</div><div class="v" style="font-size:16px">' + ft + "′ " + num(inch, 1) + '″</div></div><div class="result-cell"><div class="k">Feet</div><div class="v">' + num(inches / 12, 2) + "</div></div></div>";
    }
    if (!isNaN(kg)) {
      var lb = core.convertWeight(kg, "kg", "lb"), oz = core.convertWeight(kg, "kg", "oz"), st = lb / 14;
      out += '<div class="result-hero" style="margin-top:10px"><span class="from">' + num(kg, 1) + ' kg</span><span class="to">' + num(lb, 1) + ' <small>lb</small></span></div>' +
        '<div class="result-grid" style="grid-template-columns:repeat(3,1fr)"><div class="result-cell primary"><div class="k">oz</div><div class="v">' + num(oz, 1) + '</div></div><div class="result-cell"><div class="k">lb</div><div class="v">' + num(lb, 1) + '</div></div><div class="result-cell"><div class="k">' + L("Stone", "스톤") + '</div><div class="v">' + num(st, 1) + "</div></div></div>";
    }
    out += '<p class="note">' + L("1 in = 2.54 cm, 1 lb = 0.45359237 kg (exact definitions).", "1 in = 2.54 cm, 1 lb = 0.45359237 kg (정확한 정의).") + "</p>";
    return out || emptyResult();
  }
  function convertResultHtml() {
    switch (state.conv.cat) {
      case "shoes": return shoesResultHtml();
      case "clothes": return clothesResultHtml();
      case "ring": return ringResultHtml();
      case "paper": return paperResultHtml();
      case "temp": return tempResultHtml();
      case "body": return bodyResultHtml();
    }
    return "";
  }
  function updateConvertResult() { var el = $("convResult"); if (el) el.innerHTML = convertResultHtml(); }

  function recentLabel(rec) {
    if (rec.cat === "shoes") return "👟 " + rec.gender + " " + regionLabel(rec.from) + " " + rec.value;
    if (rec.cat === "clothes") return "👕 " + regionLabel(rec.from) + " " + rec.value;
    if (rec.cat === "ring") return "💍 " + rec.by + " " + rec.value;
    if (rec.cat === "temp") return "🌡 " + rec.value + "°" + rec.unit.toUpperCase();
    if (rec.cat === "body") return "📏 " + (rec.cm ? rec.cm + "cm " : "") + (rec.kg ? rec.kg + "kg" : "");
    return rec.cat;
  }
  function pushRecent(cat) {
    var rec = { cat: cat };
    if (cat === "shoes") rec = Object.assign(rec, state.conv.shoe);
    else if (cat === "clothes") rec = Object.assign(rec, state.conv.clothes);
    else if (cat === "ring") rec = Object.assign(rec, state.conv.ring);
    else if (cat === "temp") rec = Object.assign(rec, state.conv.temp);
    else if (cat === "body") rec = Object.assign(rec, state.conv.body);
    if (!rec.value && !rec.cm && !rec.kg) return;
    state.recents = state.recents.filter(function (r) { return recentLabel(r) !== recentLabel(rec); });
    state.recents.unshift(rec);
    state.recents = state.recents.slice(0, 5);
    lsSet("ss_recents", state.recents);
    renderRecents();
  }
  function renderRecents() {
    var el = $("recentBox"); if (!el) return;
    if (!state.recents.length) { el.style.display = "none"; el.innerHTML = ""; return; }
    el.style.display = "";
    el.innerHTML = '<div class="row" style="margin-top:4px"><span class="small muted" style="font-weight:700">' + L("Recent", "최근 변환") + '</span>' +
      state.recents.map(function (r, i) { return '<button type="button" class="chip small" data-act="recent:' + i + '">' + esc(recentLabel(r)) + "</button>"; }).join("") +
      '<button type="button" class="chip small" data-act="recent:clear">' + L("Clear", "지우기") + "</button></div>";
  }

  function renderConvert() {
    var v = $("view");
    v.innerHTML = catChips() +
      '<section class="card"><h2>' + esc(L("Instant conversion", "즉시 변환")) + '</h2>' + convertControls() + '<div id="convResult">' + convertResultHtml() + "</div></section>" +
      '<div id="recentBox" class="card" style="padding:10px 12px"></div>' +
      '<p class="note" style="padding:0 4px">' + esc(L(DATA.disclaimer.en, DATA.disclaimer.ko)) + "</p>";
    renderRecents();
  }

  /* ================================================================== *
   * CHARTS TAB
   * ================================================================== */
  function activeHighlightProfile() {
    if (!state.profiles.length) return null;
    var id = state.charts.hl || state.profiles[0].id;
    for (var i = 0; i < state.profiles.length; i++) if (state.profiles[i].id === id) return state.profiles[i];
    return state.profiles[0];
  }
  function hlBanner() {
    if (!state.profiles.length) return '<p class="note" style="margin:0 0 10px">' + L("Tip: save your sizes in My Sizes to highlight your row here.", "팁: ‘내 사이즈’에 사이즈를 저장하면 여기서 내 행이 강조됩니다.") + "</p>";
    return '<div class="field" style="margin-bottom:8px"><label>' + L("Highlight row for", "강조할 프로필") + '</label><select data-bind="charts.hl" data-rerender="1">' +
      state.profiles.map(function (p) { return '<option value="' + p.id + '"' + (activeHighlightProfile().id === p.id ? " selected" : "") + ">" + esc(p.name) + "</option>"; }).join("") + "</select></div>";
  }
  function table(headers, rows, hlIndex) {
    return '<div class="table-wrap"><table><thead><tr>' + headers.map(function (h) { return "<th>" + esc(h) + "</th>"; }).join("") + "</tr></thead><tbody>" +
      rows.map(function (r, i) { return '<tr' + (i === hlIndex ? ' class="hl"' : "") + ">" + r.map(function (c) { return "<td>" + esc(c) + "</td>"; }).join("") + "</tr>"; }).join("") + "</tbody></table></div>";
  }
  function chartsHtml() {
    var ch = state.charts, h = "";
    h += segBar([["shoes", L("Shoes", "신발")], ["apparel", L("Clothes", "의류")], ["bra", "Bra"], ["rings", L("Rings", "반지")], ["paper", L("Paper", "종이")]], "charts.seg", ch.seg);
    var prof = activeHighlightProfile(), hl = prof ? core.highlightTargets(prof, DATA) : {};
    if (ch.seg === "shoes") {
      h += hlBanner();
      h += segBar([["men", L("Men", "남성")], ["women", L("Women", "여성")], ["kids", L("Kids", "키즈")]], "charts.shoeGender", ch.shoeGender);
      var chart = DATA.charts.shoes[ch.shoeGender];
      var hlIdx = -1;
      if (hl.shoe && hl.shoe.group === ch.shoeGender) { hlIdx = chart.rows.indexOf(hl.shoe.row); }
      h += table(["US", "UK", "EU", "JP (cm)", "KR (mm)", "CN (mm)"], chart.rows.map(function (r) { return [num(r.us, 1), num(r.uk, 1), num(r.eu, 1), num(r.jpCm, 1), r.krMm, r.cnMm]; }), hlIdx);
      h += '<p class="note">' + esc(chart.source) + "<br>" + esc(L(chart.note, "브랜드·모델에 따라 실측이 다릅니다. 스포츠 브랜드는 EU 대비 반 사이즈 작게 나오기도 하니 구매 전 브랜드 사이즈표를 확인하세요.")) + "</p>";
    } else if (ch.seg === "apparel") {
      h += segBar([["womenTops", L("Women tops", "여성 상의")], ["womenBottoms", L("Women bottoms", "여성 하의")], ["menTops", L("Men tops", "남성 상의")], ["menBottoms", L("Men bottoms", "남성 하의")], ["kids", L("Kids", "키즈")]], "charts.apparelGroup", ch.apparelGroup);
      var g = DATA.charts.apparel[ch.apparelGroup];
      var rows = g.rows.map(function (r) { var line = [r.letter, r.us, r.uk, r.eu, r.jp, r.kr]; if (ch.apparelGroup === "womenBottoms" || ch.apparelGroup === "menBottoms") line.push(r.waistCm); return line; });
      var heads = [L("Size", "사이즈"), "US", "UK", "EU", "JP", "KR"]; if (ch.apparelGroup === "womenBottoms" || ch.apparelGroup === "menBottoms") heads.push(L("Waist cm", "허리 cm"));
      h += table(heads, rows, -1);
      h += '<p class="note">' + esc(g.source) + "<br>" + esc(L(g.note, "널리 쓰이는 국제 변환표 기준이며 브랜드별 실측·핏이 다릅니다.")) + "</p>";
    } else if (ch.seg === "bra") {
      var b = DATA.charts.bra.bands;
      h += table(["US", "UK", "EU", "FR", "JP", "AU"], b.rows.map(function (r) { return [r.us, r.uk, r.eu, r.fr, r.jp, r.au]; }), -1);
      h += '<p class="note">' + esc(L("Cup letters (AA–H) are the same across these systems; the band converts as above. Example: US 34B = UK 34B = EU 75B = FR 90B = JP 75B.", "컵 레터(AA–H)는 같은 체계이고 밴드만 위 표로 변환합니다. 예: US 34B = UK 34B = EU 75B = FR 90B = JP 75B.")) + "</p>";
    } else if (ch.seg === "rings") {
      h += table(["US", "UK", "EU / ISO", L("Inner mm", "안쪽 둘레 mm"), L("Diameter mm", "지름 mm"), "JP", "KR", "CN"], DATA.charts.rings.rows.map(function (r) { return [num(r.us, 2), r.uk, r.eu, num(r.innerMm, 1), num(r.diameterMm, 2), r.jp, r.kr, r.cn]; }), -1);
      h += '<p class="note">' + esc(L("EU/ISO size = inner circumference in mm. Measure a ring that fits (inside edge to inside edge) for the most accurate result.", "EU/ISO 호수 = 안쪽 둘레(mm). 맞는 반지의 안쪽을 재는 것이 가장 정확합니다.")) + "</p>";
    } else if (ch.seg === "paper") {
      h += table([L("Name", "규격"), "Series", L("mm", "mm"), L("inch", "inch")], DATA.charts.paper.rows.map(function (p) { return [p.name, p.series, p.mm[0] + " × " + p.mm[1], num(p.inch[0], 2) + " × " + num(p.inch[1], 2)]; }), -1);
      h += '<p class="note">' + esc(L("ISO 216 A/B, ISO 269 C, US customary. Photo sizes are nominal print sizes.", "ISO 216 A/B, ISO 269 C, US 규격. 사진 인화는 공칭 크기입니다.")) + "</p>";
    }
    return '<section class="card"><h2>' + L("Size charts", "사이즈 차트") + "</h2>" + h + "</section>" +
      '<p class="note" style="padding:0 4px">' + esc(L(DATA.disclaimer.en, DATA.disclaimer.ko)) + " · " + L("Checked", "확인일") + " " + DATA.checked + "</p>";
  }

  /* ================================================================== *
   * COOKING TAB
   * ================================================================== */
  function cookResultHtml() {
    var ck = state.cook;
    if (ck.seg === "volume") {
      var v = parseFloat(ck.volume.value); if (isNaN(v)) return emptyResult();
      var from = ck.volume.from;
      var ml = core.convertVolume(v, from, "ml");
      var units = VOLUME_UNITS.map(function (u) {
        var val = core.convertVolume(v, from, u);
        return '<div class="result-cell' + (u === from ? " primary" : "") + '"><div class="k">' + esc(groupUnit(u)) + '</div><div class="v" style="font-size:18px">' + esc(num(val, val < 10 ? 2 : 1)) + "</div></div>";
      }).join("");
      return '<div class="result-hero"><span class="from">' + esc(num(v, 2) + " " + groupUnit(from)) + '</span><span class="to">' + esc(num(ml, 1)) + ' <small>mL</small></span></div>' +
        '<div class="result-grid" style="grid-template-columns:repeat(3,1fr)">' + units + "</div>" +
        '<p class="note"><span class="badge warn">' + L("Regional units differ", "지역 단위 차이") + "</span> " + L("US cup 236.588 mL · US nutrition cup 240 mL · Metric cup 250 mL · US tbsp 14.79 mL · UK tbsp 15 mL · AU tbsp 20 mL · US tsp 4.93 mL.", "US 컵 236.588 mL · 영양표시 컵 240 mL · 미터컵 250 mL · US tbsp 14.79 mL · UK tbsp 15 mL · 호주 tbsp 20 mL · US tsp 4.93 mL.") + "</p>";
    }
    if (ck.seg === "weight") {
      var w = parseFloat(ck.weight.value); if (isNaN(w)) return emptyResult();
      var fromW = ck.weight.from;
      var cells = WEIGHT_UNITS.map(function (u) {
        return '<div class="result-cell' + (u === fromW ? " primary" : "") + '"><div class="k">' + u + '</div><div class="v" style="font-size:18px">' + esc(num(core.convertWeight(w, fromW, u), 3)) + "</div></div>";
      }).join("");
      return '<div class="result-hero"><span class="from">' + esc(num(w, 2) + " " + fromW) + '</span><span class="to">' + esc(num(core.convertWeight(w, fromW, fromW === "g" ? "oz" : "g"), 2)) + ' <small>' + (fromW === "g" ? "oz" : "g") + "</small></span></div>" +
        '<div class="result-grid" style="grid-template-columns:repeat(4,1fr)">' + cells + "</div>" +
        '<p class="note">' + L("1 oz = 28.349523125 g · 1 lb = 453.59237 g (exact).", "1 oz = 28.349523125 g · 1 lb = 453.59237 g (정확).") + "</p>";
    }
    if (ck.seg === "oven") {
      var ov = parseFloat(ck.oven.value); if (isNaN(ov)) return emptyResult();
      var c = ck.oven.unit === "c" ? ov : core.fToC(ov), f = core.cToF(c), g = core.cToGas(c), fan = core.conventionalToConvection(c);
      var cells = [
        [L("Gas mark", "가스 마크"), g.match ? g.gas : (g.nearest ? "≈ " + g.nearest.gas : "–")],
        [L("Fan oven", "컨벡션 오븐"), num(fan, 0) + " °C / " + num(core.cToF(fan), 0) + " °F"],
        [L("Fan → conventional", "컨벡션 → 일반"), num(core.convectionToConventional(ov), 0) + " °C"]
      ].map(function (x) { return '<div class="result-cell"><div class="k">' + x[0] + '</div><div class="v" style="font-size:15px">' + esc(x[1]) + "</div></div>"; }).join("");
      return '<div class="result-hero"><span class="from">' + num(c, 1) + ' °C</span><span class="to">' + num(f, 0) + ' <small>°F</small></span></div>' +
        '<div class="result-grid" style="grid-template-columns:repeat(3,1fr)">' + cells + "</div>" +
        '<div class="table-wrap" style="margin-top:10px"><table><thead><tr><th>Gas</th><th>°C</th><th>°F</th></tr></thead><tbody>' + DATA.ovenGasMarks.map(function (m) { return "<tr><td>" + m.gas + "</td><td>" + m.c + "</td><td>" + m.f + "</td></tr>"; }).join("") + "</tbody></table></div>" +
        '<p class="note">' + L("Gas mark tables vary ±10 °C by source. Fan (convection) ovens usually run 20 °C lower than the conventional temperature in a recipe.", "가스 마크 표는 출처에 따라 ±10 °C 차이가 있습니다. 컨벡션(팬) 오븐은 레시피의 일반 오븐 온도보다 보통 20 °C 낮춥니다.") + "</p>";
    }
    if (ck.seg === "cups") {
      var d = DATA.cookingDensities[parseInt(ck.cups.ing, 10)] || DATA.cookingDensities[0];
      var amt = parseFloat(ck.cups.value); if (isNaN(amt)) return emptyResult();
      if (ck.cups.dir === "cups2g") {
        var range = core.cupsToGramsRange(amt, d.low, d.high, ck.cups.cupUnit);
        return '<div class="result-hero"><span class="from">' + esc(num(amt, 2) + " " + groupUnit(ck.cups.cupUnit) + " " + L("of", "·")) + " " + esc(L(d.ingredient, d.ko)) + '</span><span class="to">' + Math.round(range.low) + "–" + Math.round(range.high) + ' <small>g</small></span></div>' +
          '<div class="result-grid" style="grid-template-columns:repeat(3,1fr)"><div class="result-cell primary"><div class="k">' + L("Range", "참고 범위") + '</div><div class="v" style="font-size:17px">' + Math.round(range.low) + "–" + Math.round(range.high) + ' g</div></div><div class="result-cell"><div class="k">' + L("Midpoint", "중간값") + '</div><div class="v" style="font-size:17px">' + Math.round((range.low + range.high) / 2) + ' g</div></div><div class="result-cell"><div class="k">' + L("Per US cup", "US 컵당") + '</div><div class="v" style="font-size:17px">' + d.low + "–" + d.high + " g</div></div></div>" +
          '<p class="note"><span class="badge info">' + L("Reference range", "참고치") + "</span> " + esc(L(d.note, d.note)) + " — " + L("scoop, sift and brand change the weight. Not a single exact value.", "계량법·체침·브랜드에 따라 무게가 달라집니다. 단일 확정값이 아닙니다.") + "</p>";
      }
      var gr = core.gramsToCupsRange(amt, d.low, d.high);
      var cu = ck.cups.cupUnit;
      return '<div class="result-hero"><span class="from">' + esc(num(amt, 1) + " g " + L("of", "·")) + " " + esc(L(d.ingredient, d.ko)) + '</span><span class="to">' + num(core.convertVolume(gr.lowCups, "usCup", cu), 2) + "–" + num(core.convertVolume(gr.highCups, "usCup", cu), 2) + ' <small>' + esc(groupUnit(cu)) + "</small></span></div>" +
        '<div class="result-grid" style="grid-template-columns:repeat(3,1fr)"><div class="result-cell primary"><div class="k">' + L("Range (US cup)", "범위 (US 컵)") + '</div><div class="v" style="font-size:17px">' + num(gr.lowCups, 2) + "–" + num(gr.highCups, 2) + ' c</div></div><div class="result-cell"><div class="k">mL (US cup)</div><div class="v" style="font-size:17px">' + num(gr.lowCups * core.C.US_CUP_ML, 0) + "–" + num(gr.highCups * core.C.US_CUP_ML, 0) + ' mL</div></div><div class="result-cell"><div class="k">' + L("Per US cup", "US 컵당") + '</div><div class="v" style="font-size:17px">' + d.low + "–" + d.high + " g</div></div></div>" +
        '<p class="note"><span class="badge info">' + L("Reference range", "참고치") + "</span> " + esc(d.note) + "</p>";
    }
    return "";
  }
  function updateCookResult() { var el = $("cookResult"); if (el) el.innerHTML = cookResultHtml(); }

  function renderCooking() {
    var ck = state.cook, h = "";
    h += segBar([["volume", L("Volume", "부피")], ["weight", L("Weight", "무게")], ["oven", L("Oven & gas mark", "오븐·가스마크")], ["cups", L("Cups → grams", "컵 → 그램")]], "cook.seg", ck.seg);
    if (ck.seg === "volume") {
      h += '<div class="grid2"><div class="field"><label>' + L("Value", "값") + '</label><input type="text" inputmode="decimal" data-bind="cook.volume.value" value="' + esc(ck.volume.value) + '"></div>' +
        '<div class="field"><label>' + L("Unit", "단위") + '</label><select data-bind="cook.volume.from">' + optList(VOLUME_UNITS.map(function (u) { return [u, groupUnit(u)]; }), ck.volume.from) + "</select></div></div>";
    } else if (ck.seg === "weight") {
      h += '<div class="grid2"><div class="field"><label>' + L("Value", "값") + '</label><input type="text" inputmode="decimal" data-bind="cook.weight.value" value="' + esc(ck.weight.value) + '"></div>' +
        '<div class="field"><label>' + L("Unit", "단위") + '</label><select data-bind="cook.weight.from">' + optList(WEIGHT_UNITS.map(function (u) { return [u, u]; }), ck.weight.from) + "</select></div></div>";
    } else if (ck.seg === "oven") {
      h += segBar([["c", "°C"], ["f", "°F"]], "cook.oven.unit", ck.oven.unit);
      h += '<div class="field"><label>' + L("Recipe temperature", "레시피 온도") + ' (°' + ck.oven.unit.toUpperCase() + ')</label><input type="text" inputmode="decimal" data-bind="cook.oven.value" value="' + esc(ck.oven.value) + '"></div>';
    } else if (ck.seg === "cups") {
      h += '<div class="seg">' + [["cups2g", L("Cups → grams", "컵 → 그램")], ["g2cups", L("Grams → cups", "그램 → 컵")]].map(function (it) { return '<button type="button" data-set="cook.cups.dir=' + it[0] + '" aria-pressed="' + (ck.cups.dir === it[0]) + '">' + it[1] + "</button>"; }).join("") + "</div>";
      h += '<div class="field"><label>' + L("Ingredient", "재료") + '</label><select data-bind="cook.cups.ing">' + DATA.cookingDensities.map(function (d, i) { return '<option value="' + i + '"' + (String(i) === String(ck.cups.ing) ? " selected" : "") + ">" + esc(L(d.ingredient, d.ko)) + " (" + d.low + "–" + d.high + " g/US cup)</option>"; }).join("") + "</select></div>";
      h += '<div class="grid2"><div class="field"><label>' + L(ck.cups.dir === "cups2g" ? "Amount" : "Grams", ck.cups.dir === "cups2g" ? "양" : "그램") + '</label><input type="text" inputmode="decimal" data-bind="cook.cups.value" value="' + esc(ck.cups.value) + '"></div>';
      if (ck.cups.dir === "cups2g") h += '<div class="field"><label>' + L("Cup unit", "컵 단위") + '</label><select data-bind="cook.cups.cupUnit">' + optList([["usCup", groupUnit("usCup")], ["metricCup", groupUnit("metricCup")], ["usNutritionCup", groupUnit("usNutritionCup")]], ck.cups.cupUnit) + "</select></div>";
      h += "</div>";
      h += '<p class="note">' + L("Butter: 1 US stick = ½ cup = 4 oz ≈ 113 g. 1 US cup = 16 tbsp = 48 tsp.", "버터: US 스틱 1개 = ½컵 = 4 oz ≈ 113 g. US 컵 1개 = 16 tbsp = 48 tsp.") + "</p>";
    }
    h += '<div id="cookResult">' + cookResultHtml() + "</div>";
    $("view").innerHTML = '<section class="card"><h2>' + L("Cooking converter", "요리 변환") + "</h2>" + h + "</section>" +
      '<p class="note" style="padding:0 4px">' + L("Standard definitions: 1 in = 2.54 cm, 1 lb = 453.59237 g, 1 US cup = 236.588 mL.", "표준 정의: 1 in = 2.54 cm, 1 lb = 453.59237 g, 1 US cup = 236.588 mL.") + " · " + L("Checked", "확인일") + " " + DATA.checked + "</p>";
  }

  /* ================================================================== *
   * MY SIZES TAB
   * ================================================================== */
  var LETTERS = ["", "XS", "S", "M", "L", "XL", "XXL"];
  function profileSummary(p) {
    var bits = [];
    if (p.shoe && p.shoe.value) bits.push("👟 " + regionLabel(p.shoe.region) + " " + p.shoe.value);
    if (p.top) bits.push("👕 " + p.top);
    if (p.bottom) bits.push("👖 " + p.bottom);
    if (p.ring && p.ring.value) bits.push("💍 " + p.ring.value);
    return bits.join(" · ") || L("No sizes yet — tap Edit", "저장된 사이즈 없음 — 편집을 누르세요");
  }
  function profileFormHtml(p) {
    p = p || { id: uid(), name: "", group: "men", shoe: { region: "eu", value: "" }, top: "", bottom: "", heightCm: "", weightKg: "", ring: { by: "innerMm", value: "" } };
    var isNew = !state.profiles.some(function (x) { return x.id === p.id; });
    return '<section class="card"><h2>' + (isNew ? L("New profile", "새 프로필") : L("Edit profile", "프로필 편집")) + '</h2>' +
      '<div class="field"><label>' + L("Name", "이름") + '</label><input id="pfName" type="text" maxlength="24" value="' + esc(p.name) + '" placeholder="' + L("Me, Mum, Kid…", "나, 엄마, 아이…") + '"></div>' +
      '<div class="field"><label>' + L("Group (for shoe sizes)", "신발 기준") + '</label><select id="pfGroup">' + optList([["men", L("Men", "남성")], ["women", L("Women", "여성")], ["kids", L("Kids", "키즈")]], p.group) + "</select></div>" +
      '<div class="grid2"><div class="field"><label>' + L("Shoe region", "신발 지역") + '</label><select id="pfShoeRegion">' + optList([["eu", "EU"], ["us", "US"], ["uk", "UK"], ["jp", "JP (cm)"], ["kr", "KR (mm)"]], p.shoe.region) + "</select></div>" +
      '<div class="field"><label>' + L("Shoe size", "신발 사이즈") + '</label><input id="pfShoeValue" type="text" inputmode="decimal" value="' + esc(p.shoe.value) + '" placeholder="42"></div></div>' +
      '<div class="grid2"><div class="field"><label>' + L("Top size", "상의") + '</label><select id="pfTop">' + optList(LETTERS.map(function (l) { return [l, l || "—"]; }), p.top) + "</select></div>" +
      '<div class="field"><label>' + L("Bottom size", "하의") + '</label><select id="pfBottom">' + optList(LETTERS.map(function (l) { return [l, l || "—"]; }), p.bottom) + "</select></div></div>" +
      '<div class="grid2"><div class="field"><label>' + L("Height (cm)", "키 (cm)") + '</label><input id="pfHeight" type="text" inputmode="decimal" value="' + esc(p.heightCm) + '"></div>' +
      '<div class="field"><label>' + L("Weight (kg)", "몸무게 (kg)") + '</label><input id="pfWeight" type="text" inputmode="decimal" value="' + esc(p.weightKg) + '"></div></div>' +
      '<div class="grid2"><div class="field"><label>' + L("Ring measured by", "반지 기준") + '</label><select id="pfRingBy">' + optList([["innerMm", L("Inner circumference (mm)", "안쪽 둘레 (mm)")], ["diameterMm", L("Inner diameter (mm)", "안쪽 지름 (mm)")], ["us", "US size"], ["jp", "JP size"]], p.ring.by) + "</select></div>" +
      '<div class="field"><label>' + L("Ring size", "반지 사이즈") + '</label><input id="pfRingValue" type="text" inputmode="decimal" value="' + esc(p.ring.value) + '"></div></div>' +
      '<p class="note">' + L("Saved only in this browser on this device (localStorage). Nothing is uploaded.", "이 기기 브라우저(localStorage)에만 저장되며 어디로도 전송하지 않습니다.") + "</p>" +
      '<div class="row"><button type="button" class="btn primary grow" data-act="profile:save">' + L("Save profile", "프로필 저장") + '</button><button type="button" class="btn" data-act="profile:cancel">' + L("Cancel", "취소") + "</button></div></section>";
  }
  function profileDetailHtml(p) {
    var t = core.highlightTargets(p, DATA), h = "";
    h += '<button type="button" class="btn small" data-act="profile:back">← ' + L("All profiles", "프로필 목록") + "</button>";
    h += '<h2 style="margin-top:12px">' + esc(p.name) + '</h2>';
    if (t.shoe) {
      var sg = p.shoe.group || "men";
      var r = core.convertShoe(DATA, sg, p.shoe.region, parseFloat(p.shoe.value));
      h += '<div class="section-title">' + L("Shoe", "신발") + " (" + esc(regionLabel(p.shoe.region) + " " + p.shoe.value) + ")</div>";
      h += '<div class="result-grid">' + ["us", "uk", "eu", "jp", "kr", "cn"].map(function (k) { return '<div class="result-cell' + (k === p.shoe.region ? " primary" : "") + '"><div class="k">' + esc(REGION[k]) + '</div><div class="v">' + esc(shoeVal(k, r.out)) + "</div></div>"; }).join("") + "</div>";
    }
    var topsGroup = p.group === "men" ? "menTops" : (p.group === "women" ? "womenTops" : "kids");
    var groupKey = p.group === "men" ? "menTops" : (p.group === "women" ? "womenBottoms" : "kids");
    if (p.top) {
      var tr = core.convertApparel(DATA, topsGroup, "letter", p.top);
      if (tr.found) h += '<div class="section-title">' + L("Top", "상의") + "</div>" + rowGrid([["Size", tr.row.letter], ["US", tr.row.us], ["UK", tr.row.uk], ["EU", tr.row.eu], ["JP", tr.row.jp], ["KR", tr.row.kr]], p.top, "letter", tr.row);
    }
    if (p.bottom) {
      var br = core.convertApparel(DATA, groupKey, "letter", p.bottom);
      if (br.found) h += '<div class="section-title">' + L("Bottom", "하의") + "</div>" + rowGrid([["Size", br.row.letter], ["US", br.row.us], ["UK", br.row.uk], ["EU", br.row.eu], ["JP", br.row.jp], ["KR", br.row.kr]], p.bottom, "letter", br.row);
    }
    if (p.ring && p.ring.value) {
      var rr = core.convertRing(DATA, p.ring.by || "innerMm", parseFloat(p.ring.value));
      if (rr.found) h += '<div class="section-title">' + L("Ring", "반지") + "</div>" + rowGrid([["US", num(rr.row.us, 2)], ["UK", rr.row.uk], ["EU", rr.row.eu], ["Inner mm", num(rr.row.innerMm, 1)], ["JP", rr.row.jp], ["KR", rr.row.kr]], "us", "us", rr.row) + '<p class="note">' + L("Inner circumference " + num(rr.row.innerMm, 1) + " mm · diameter " + num(rr.row.diameterMm, 2) + " mm", "안쪽 둘레 " + num(rr.row.innerMm, 1) + " mm · 지름 " + num(rr.row.diameterMm, 2) + " mm") + "</p>";
    }
    if (p.heightCm) h += '<div class="section-title">' + L("Height", "키") + "</div>" + '<div class="result-hero"><span class="from">' + esc(p.heightCm) + ' cm</span><span class="to">' + Math.floor(core.cmToIn(parseFloat(p.heightCm)) / 12) + "′ " + num(core.cmToIn(parseFloat(p.heightCm)) % 12, 1) + "″</span></div>";
    if (p.weightKg) h += '<div class="section-title">' + L("Weight", "몸무게") + "</div>" + '<div class="result-hero"><span class="from">' + esc(p.weightKg) + ' kg</span><span class="to">' + num(core.convertWeight(parseFloat(p.weightKg), "kg", "lb"), 1) + ' <small>lb</small></span></div>';
    h += '<div class="row" style="margin-top:14px"><button type="button" class="btn primary grow" data-act="profile:edit:' + p.id + '">' + L("Edit", "편집") + '</button><button type="button" class="btn danger" data-act="profile:del:' + p.id + '">' + L("Delete", "삭제") + "</button></div>";
    return h;
  }
  function rowGrid(pairs, hlCol, hlKey, row) {
    return '<div class="result-grid" style="grid-template-columns:repeat(3,1fr)">' + pairs.map(function (pr, i) {
      return '<div class="result-cell' + (i === 0 ? " primary" : "") + '"><div class="k">' + esc(pr[0]) + '</div><div class="v" style="font-size:18px">' + esc(pr[1]) + "</div></div>";
    }).join("") + "</div>";
  }

  function renderMy() {
    var m = state.my, h = "";
    if (m.view) {
      var p = state.profiles.filter(function (x) { return x.id === m.view; })[0];
      if (p) { $("view").innerHTML = '<section class="card">' + profileDetailHtml(p) + "</section>"; return; }
      m.view = null;
    }
    if (m.editing) {
      var ep = m.editing === "new" ? null : state.profiles.filter(function (x) { return x.id === m.editing; })[0];
      $("view").innerHTML = profileFormHtml(ep ? JSON.parse(JSON.stringify(ep)) : null);
      return;
    }
    h += '<section class="card"><h2>' + L("My sizes (saved on this device)", "내 사이즈 (이 기기에 저장)") + "</h2>";
    if (!state.profiles.length) h += '<p class="muted">' + L("Save your own or your family's sizes (up to 6) and see every regional conversion at once.", "내·가족 사이즈를 최대 6명까지 저장하고 지역별 변환을 한눈에 보세요.") + "</p>";
    h += state.profiles.map(function (p) {
      return '<div class="profile-card"><div class="avatar" aria-hidden="true">' + esc((p.name || "?").slice(0, 1)) + '</div><div class="meta" data-act="profile:view:' + p.id + '" role="button" tabindex="0"><strong>' + esc(p.name) + "</strong><span>" + esc(profileSummary(p)) + '</span></div><button type="button" class="btn small" data-act="profile:view:' + p.id + '">' + L("View", "보기") + '</button><button type="button" class="btn small" data-act="profile:edit:' + p.id + '">' + L("Edit", "편집") + "</button></div>";
    }).join("");
    h += '<button type="button" class="btn primary block" data-act="profile:add"' + (state.profiles.length >= 6 ? " disabled" : "") + ">" + (state.profiles.length >= 6 ? L("Maximum 6 profiles reached", "프로필 최대 6명") : "＋ " + L("Add profile", "프로필 추가")) + "</button></section>";

    h += '<section class="card"><h2>' + L("About & privacy", "정보·개인정보") + "</h2>" +
      '<p class="small">' + L("All your profiles and recent conversions are stored only in this browser (localStorage). No account, no server, no analytics. The web test edition shows an ad placement preview only — the Android app will use Google AdMob, which may process a device advertising ID as described in the privacy policy.", "프로필과 최근 변환은 이 브라우저(localStorage)에만 저장됩니다. 계정·서버·분석 도구 없음. 이 웹 테스트판은 광고 자리 미리보기만 있으며, Android 앱에서는 Google AdMob이 기기 광고 ID를 처리할 수 있습니다(개인정보처리방침 참고).") + "</p>" +
      '<div class="link-row"><a class="link-btn" href="privacy.html">' + L("Privacy policy", "개인정보처리방침") + '</a><a class="link-btn" href="https://ones4u.github.io/bagfit-app/">BagFit — ' + L("baggage checker", "수하물 체커") + '</a><a class="link-btn" href="https://ones4u.github.io/global-calc-pro/">Global Calc Pro</a><a class="link-btn" href="mailto:frise4u@gmail.com?subject=SizeSwitch%20data%20correction">' + L("Report a size error", "사이즈 오류 신고") + "</a></div>" +
      '<p class="note">' + esc(L(DATA.disclaimer.en, DATA.disclaimer.ko)) + "</p>" +
      '<p class="note">' + L("Sources", "출처") + ": " + DATA.sources.map(function (s) { return '<a href="' + esc(s.url) + '" target="_blank" rel="noopener">' + esc(s.label.split("—")[0].trim()) + "</a>"; }).join(" · ") + " · " + L("Checked", "확인일") + " " + DATA.checked + "</p>" +
      '<div class="row"><button type="button" class="btn danger small" data-act="reset:all">' + L("Reset saved data", "저장 데이터 초기화") + "</button><span class=\"tiny muted\">SizeSwitch web test v1.0.0</span></div></section>";
    $("view").innerHTML = h;
  }

  /* ---------------- render ---------------- */
  function render() {
    renderShell();
    if (state.tab === "convert") renderConvert();
    else if (state.tab === "charts") $("view").innerHTML = chartsHtml();
    else if (state.tab === "cooking") renderCooking();
    else renderMy();
    window.scrollTo(0, 0);
  }

  /* ---------------- events ---------------- */
  document.addEventListener("click", function (ev) {
    var el = ev.target.closest("[data-act],[data-set]");
    if (!el) return;
    var act = el.getAttribute("data-act");
    if (act) {
      if (act === "recent:clear") { state.recents = []; lsSet("ss_recents", state.recents); renderRecents(); return; }
      if (act.indexOf("recent:") === 0) {
        var rec = state.recents[parseInt(act.split(":")[1], 10)];
        if (!rec) return;
        state.tab = "convert"; state.conv.cat = rec.cat;
        if (rec.cat === "shoes") state.conv.shoe = Object.assign({}, state.conv.shoe, rec);
        if (rec.cat === "clothes") state.conv.clothes = Object.assign({}, state.conv.clothes, rec);
        if (rec.cat === "ring") state.conv.ring = Object.assign({}, state.conv.ring, rec);
        if (rec.cat === "temp") state.conv.temp = Object.assign({}, state.conv.temp, rec);
        if (rec.cat === "body") state.conv.body = Object.assign({}, state.conv.body, rec);
        render(); return;
      }
      if (act === "profile:add") { state.my = { editing: "new", view: null }; render(); return; }
      if (act === "profile:cancel") { state.my = { editing: null, view: null }; render(); return; }
      if (act.indexOf("profile:view:") === 0) { state.my = { editing: null, view: act.split(":")[2] }; render(); return; }
      if (act.indexOf("profile:edit:") === 0) { state.my = { editing: act.split(":")[2], view: null }; render(); return; }
      if (act.indexOf("profile:del:") === 0) {
        var id = act.split(":")[2];
        state.profiles = state.profiles.filter(function (p) { return p.id !== id; });
        lsSet("ss_profiles", state.profiles);
        state.my = { editing: null, view: null };
        toast(L("Profile deleted", "프로필을 삭제했습니다")); render(); return;
      }
      if (act === "profile:back") { state.my = { editing: null, view: null }; render(); return; }
      if (act === "profile:save") {
        var name = ($("pfName").value || "").trim() || L("Me", "나");
        var editing = state.my.editing;
        var existing = editing !== "new" ? state.profiles.filter(function (p) { return p.id === editing; })[0] : null;
        if (!existing && state.profiles.length >= 6) { toast(L("Maximum 6 profiles", "프로필은 최대 6명입니다")); return; }
        var pf = existing || { id: uid() };
        pf.name = name; pf.group = $("pfGroup").value;
        pf.shoe = { region: $("pfShoeRegion").value, value: $("pfShoeValue").value.trim() };
        pf.top = $("pfTop").value; pf.bottom = $("pfBottom").value;
        pf.heightCm = $("pfHeight").value.trim(); pf.weightKg = $("pfWeight").value.trim();
        pf.ring = { by: $("pfRingBy").value, value: $("pfRingValue").value.trim() };
        if (!existing) state.profiles.push(pf);
        lsSet("ss_profiles", state.profiles);
        state.my = { editing: null, view: pf.id };
        toast(L("Profile saved on this device", "이 기기에 프로필을 저장했습니다")); render(); return;
      }
      if (act === "reset:all") {
        if (window.confirm(L("Delete all saved profiles and recents from this device?", "이 기기에서 저장된 프로필과 최근 기록을 모두 삭제할까요?"))) {
          state.profiles = []; state.recents = []; lsSet("ss_profiles", []); lsSet("ss_recents", []);
          state.my = { editing: null, view: null }; toast(L("Saved data cleared", "저장 데이터를 지웠습니다")); render();
        }
        return;
      }
    }
    var set = el.getAttribute("data-set");
    if (set) {
      var kv = set.split("="), key = kv[0], val = kv.slice(1).join("=");
      if (key === "tab") state.tab = val;
      else if (key === "conv.cat") state.conv.cat = val;
      else if (key === "charts.seg") state.charts.seg = val;
      else if (key === "cook.seg") state.cook.seg = val;
      else if (key === "cook.cups.dir") { state.cook.cups.dir = val; state.cook.cups.value = val === "cups2g" ? "1" : "120"; }
      else setPath(key, val);
      render();
    }
  });

  document.addEventListener("input", function (ev) {
    var el = ev.target;
    var path = el.getAttribute && el.getAttribute("data-bind");
    if (!path) return;
    setPath(path, el.value);
    if (path.indexOf("conv.") === 0) updateConvertResult();
    else if (path.indexOf("cook.") === 0) updateCookResult();
  });
  document.addEventListener("change", function (ev) {
    var el = ev.target;
    var path = el.getAttribute && el.getAttribute("data-bind");
    if (path && el.getAttribute("data-rerender") === "1") { render(); return; }
    if (path === "conv.shoe.to" || path === "conv.clothes.to") { updateConvertResult(); return; }
    var rec = el.getAttribute && el.getAttribute("data-recent");
    if (rec) {
      if (rec === "body") { if (state.conv.body.cm || state.conv.body.kg) pushRecent("body"); }
      else pushRecent(rec);
    }
  });
  document.addEventListener("keydown", function (ev) {
    if (ev.key === "Enter" && ev.target && ev.target.id === "pfName") { ev.preventDefault(); }
  });

  /* header buttons */
  $("langBtn").addEventListener("click", function () { state.lang = state.lang === "ko" ? "en" : "ko"; lsSet("ss_lang", state.lang); render(); });
  $("unitBtn").addEventListener("click", function () { state.unit = state.unit === "cm" ? "in" : "cm"; lsSet("ss_unit", state.unit); render(); });
  $("themeBtn").addEventListener("click", function () {
    state.theme = state.theme === "system" ? "light" : (state.theme === "light" ? "dark" : "system");
    lsSet("ss_theme", state.theme); applyTheme(); toast(L("Theme: " + state.theme, "테마: " + ({ system: "시스템", light: "밝게", dark: "어둡게" })[state.theme]));
  });

  /* ---------------- boot ---------------- */
  function boot(data) {
    DATA = data;
    window.__sizeSwitchReady = true;
    render();
  }
  function loadData() {
    if (window.__SIZES_DATA__) { boot(window.__SIZES_DATA__); return; }
    fetch("data/sizes.json").then(function (r) { return r.json(); }).then(boot).catch(function () {
      $("view").innerHTML = '<section class="card"><h2>SizeSwitch</h2><p class="muted">' + L("Could not load the bundled size data.", "번들 사이즈 데이터를 불러오지 못했습니다.") + "</p></section>";
    });
  }
  if ("serviceWorker" in navigator && location.protocol === "https:") {
    window.addEventListener("load", function () { navigator.serviceWorker.register("sw.js").catch(function () { /* offline cache optional */ }); });
  }
  loadData();
})();

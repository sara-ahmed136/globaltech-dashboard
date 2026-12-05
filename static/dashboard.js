/* dashboard.js - all charts are drawn with amCharts 5; data comes from the Flask API. */

var BRANCH_COLORS = ["#0F766E", "#C2410C", "#1D4ED8", "#A21CAF", "#CA8A04", "#BE123C", "#475569", "#16A34A"];
var CATEGORY_COLORS = ["#1D4ED8", "#0F766E", "#CA8A04", "#C2410C", "#A21CAF"];

function newRoot(id) {
  var root = am5.Root.new(id);
  root.setThemes([am5themes_Animated.new(root)]);
  root.numberFormatter.set("numberFormat", "#.#a");          // 12700000 -> 12.7M
  return root;
}
function newXY(root) {
  return root.container.children.push(am5xy.XYChart.new(root, {
        panX: false, panY: false, wheelX: "none", wheelY: "none", layout: root.verticalLayout }));
}
function axisTitle(axis, root, text, vertical) {
  var label = am5.Label.new(root, vertical
    ? { text: text, rotation: -90, y: am5.p50, centerX: am5.p50 }
    : { text: text, x: am5.p50, centerX: am5.p50 });
  if (vertical) { axis.children.unshift(label); } else { axis.children.push(label); }
}
function tiltLabels(axis) {
  axis.get("renderer").labels.template.setAll({ rotation: -35, centerY: am5.p50, centerX: am5.p100, paddingRight: 4 });
}
function money(n) { return "$" + Math.round(n).toLocaleString(); }

/* ---------- Chart 1: revenue by branch (column chart) ---------- */
var root1 = newRoot("chart1");
var chart1 = newXY(root1);
var x1 = chart1.xAxes.push(am5xy.CategoryAxis.new(root1, {
  categoryField: "branch", renderer: am5xy.AxisRendererX.new(root1, { minGridDistance: 20 }) }));
var y1 = chart1.yAxes.push(am5xy.ValueAxis.new(root1, { min: 0, renderer: am5xy.AxisRendererY.new(root1, {}) }));
axisTitle(x1, root1, "Branch", false);
tiltLabels(x1);
axisTitle(y1, root1, "Revenue (USD)", true);
var series1 = chart1.series.push(am5xy.ColumnSeries.new(root1, {
  name: "Revenue", xAxis: x1, yAxis: y1, valueYField: "revenue", categoryXField: "branch",
  tooltip: am5.Tooltip.new(root1, { labelText: "{categoryX}: ${valueY}" }) }));
series1.columns.template.setAll({ fill: am5.color(0x0F766E), strokeOpacity: 0, cornerRadiusTL: 3, cornerRadiusTR: 3 });

/* ---------- Chart 2: monthly revenue lines, one per branch (checkboxes show/hide) ---------- */
var root2 = newRoot("chart2");
var chart2 = newXY(root2);
var x2 = chart2.xAxes.push(am5xy.DateAxis.new(root2, {
  baseInterval: { timeUnit: "month", count: 1 }, renderer: am5xy.AxisRendererX.new(root2, { minGridDistance: 70 }) }));
var y2 = chart2.yAxes.push(am5xy.ValueAxis.new(root2, { min: 0, renderer: am5xy.AxisRendererY.new(root2, {}) }));
axisTitle(x2, root2, "Month", false);
axisTitle(y2, root2, "Revenue (USD)", true);
chart2.set("cursor", am5xy.XYCursor.new(root2, { behavior: "none" }));
var lineSeries = {};                                          // branch name -> series

/* ---------- Chart 3: stacked columns, category revenue per branch ---------- */
var root3 = newRoot("chart3");
var chart3 = newXY(root3);
var x3 = chart3.xAxes.push(am5xy.CategoryAxis.new(root3, {
  categoryField: "branch", renderer: am5xy.AxisRendererX.new(root3, { minGridDistance: 20 }) }));
var y3 = chart3.yAxes.push(am5xy.ValueAxis.new(root3, { min: 0, renderer: am5xy.AxisRendererY.new(root3, {}) }));
axisTitle(x3, root3, "Branch", false);
tiltLabels(x3);
axisTitle(y3, root3, "Revenue (USD)", true);
var stackSeries = [];

/* ---------- Build the series once we know branch / category names ---------- */
function buildFromMeta(meta) {
  var box = document.getElementById("branchChecks");

  meta.branches.forEach(function (b, i) {
    var color = BRANCH_COLORS[i % BRANCH_COLORS.length];
    var s = chart2.series.push(am5xy.LineSeries.new(root2, {
      name: b, xAxis: x2, yAxis: y2, valueYField: b, valueXField: "ts",
      stroke: am5.color(color), fill: am5.color(color),
      tooltip: am5.Tooltip.new(root2, { labelText: "{name}: ${valueY}" }) }));
    s.strokes.template.set("strokeWidth", 2);
    lineSeries[b] = s;

    var label = document.createElement("label");
    label.innerHTML = '<input type="checkbox" checked value="' + b + '">' +
      '<span class="swatch" style="background:' + color + '"></span>' + b;
    label.querySelector("input").addEventListener("change", function (e) {
      if (e.target.checked) { s.show(); } else { s.hide(); }
    });
    box.appendChild(label);
  });

  meta.categories.forEach(function (c, i) {
    var color = CATEGORY_COLORS[i % CATEGORY_COLORS.length];
    var s = chart3.series.push(am5xy.ColumnSeries.new(root3, {
      name: c, stacked: true, xAxis: x3, yAxis: y3, valueYField: c, categoryXField: "branch",
      fill: am5.color(color), stroke: am5.color(color),
      tooltip: am5.Tooltip.new(root3, { labelText: "{name} - {categoryX}: ${valueY}" }) }));
    s.columns.template.setAll({ strokeOpacity: 0 });
    stackSeries.push(s);
  });
  var legend = chart3.children.push(am5.Legend.new(root3, { centerX: am5.p50, x: am5.p50 }));
  legend.data.setAll(chart3.series.values);
}

/* ---------- Data loading ---------- */
function getJSON(url) { return fetch(url).then(function (r) { return r.json(); }); }

function loadDashboard(year) {
  getJSON("/api/kpis?year=" + year).then(function (k) {
    document.getElementById("kpiRevenue").textContent = money(k.revenue);
    document.getElementById("kpiProfit").textContent = money(k.profit);
    document.getElementById("kpiUnits").textContent = Math.round(k.units).toLocaleString();
    document.getElementById("kpiMargin").textContent = k.margin_pct + "%";
  });
  getJSON("/api/branch_summary?year=" + year).then(function (rows) {
    x1.data.setAll(rows); series1.data.setAll(rows);
  });
  getJSON("/api/monthly_sales?year=" + year).then(function (rows) {
    rows.forEach(function (r) { r.ts = new Date(r.date).getTime(); });
    for (var b in lineSeries) { lineSeries[b].data.setAll(rows); }
  });
  getJSON("/api/category_by_branch?year=" + year).then(function (rows) {
    x3.data.setAll(rows);
    stackSeries.forEach(function (s) { s.data.setAll(rows); });
  });
}

var select = document.getElementById("yearSelect");
Promise.all([getJSON("/api/meta"), getJSON("/api/years")]).then(function (res) {
  buildFromMeta(res[0]);
  select.add(new Option("All years", "all"));
  res[1].forEach(function (y) { select.add(new Option(y, y)); });
  loadDashboard("all");
});
select.addEventListener("change", function () { loadDashboard(select.value); });

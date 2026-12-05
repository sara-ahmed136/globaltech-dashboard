
/* GlobalTech Sales Dashboard */

const $ = id => document.getElementById(id);

const branchColors = [
    "#0F766E", "#C2410C", "#1D4ED8", "#A21CAF",
    "#CA8A04", "#BE123C", "#475569", "#16A34A"
];

const categoryColors = [
    "#1D4ED8", "#0F766E", "#CA8A04",
    "#C2410C", "#A21CAF"
];

const locations = {
    "Cairo": [30.04, 31.24],
    "Dubai": [25.20, 55.27],
    "London": [51.51, -0.13],
    "Berlin": [52.52, 13.40],
    "New York": [40.71, -74.01],
    "Toronto": [43.65, -79.38],
    "Tokyo": [35.68, 139.69],
    "Sydney": [-33.87, 151.21]
};

let roots = {};
let charts = {};
let meta;
let kpis;
let savedData = {};
let loadId = 0;

// General functions

function money(n) {
    return n == null ? "N/A" :
        "$" + Math.round(n).toLocaleString("en-US");
}

function number(n) {
    return n == null ? "N/A" :
        Math.round(n).toLocaleString("en-US");
}

async function getJSON(url) {
    const response = await fetch(url);

    if (!response.ok) {
        throw new Error("Could not load " + url);
    }

    return response.json();
}

function status(id, message) {
    let p = $(id + "Status");

    if (!p) {
        p = document.createElement("p");
        p.id = id + "Status";
        p.setAttribute("role", "status");

        $(id).before(p);
    }

    p.textContent = message;
}

function newRoot(id) {
    if (roots[id]) roots[id].dispose();

    const root = am5.Root.new(id);
    const themes = [am5themes_Animated.new(root)];

    if (document.body.classList.contains("dark")) {
        themes.push(am5themes_Dark.new(root));
    }

    root.setThemes(themes);
    root.numberFormatter.set("numberFormat", "#.#a");

    roots[id] = root;

    return root;
}

function newXY(root) {
    return root.container.children.push(
        am5xy.XYChart.new(root, {
            panX: false,
            panY: false,
            wheelX: "none",
            wheelY: "none",
            layout: root.verticalLayout
        })
    );
}

function axisTitle(axis, root, text, vertical = false) {
    const label = am5.Label.new(root, vertical ? {
        text: text,
        rotation: -90,
        y: am5.p50,
        centerX: am5.p50
    } : {
        text: text,
        x: am5.p50,
        centerX: am5.p50
    });

    if (vertical) {
        axis.children.unshift(label);
    } else {
        axis.children.push(label);
    }

    return label;
}

function tiltLabels(axis) {
    axis.get("renderer").labels.template.setAll({
        rotation: -35,
        centerY: am5.p50,
        centerX: am5.p100,
        paddingRight: 4
    });
}

function addLegend(chart, root) {
    const legend = chart.children.push(
        am5.Legend.new(root, {
            centerX: am5.p50,
            x: am5.p50,
            width: am5.p100
        })
    );

    legend.labels.template.set("fontSize", 11);
    legend.data.setAll(chart.series.values);
}

// Chart 1: Revenue by branch

function branchChart() {
    const root = newRoot("chart1");
    const chart = newXY(root);

    const x = chart.xAxes.push(
        am5xy.CategoryAxis.new(root, {
            categoryField: "branch",
            renderer: am5xy.AxisRendererX.new(root, {
                minGridDistance: 20
            })
        })
    );

    const y = chart.yAxes.push(
        am5xy.ValueAxis.new(root, {
            min: 0,
            renderer: am5xy.AxisRendererY.new(root, {})
        })
    );

    axisTitle(x, root, "Branch");
    axisTitle(y, root, "Revenue (USD)", true);
    tiltLabels(x);

    const series = chart.series.push(
        am5xy.ColumnSeries.new(root, {
            name: "Revenue",
            xAxis: x,
            yAxis: y,
            categoryXField: "branch",
            valueYField: "revenue",
            tooltip: am5.Tooltip.new(root, {
                labelText: "{categoryX}: ${valueY}"
            })
        })
    );

    series.columns.template.setAll({
        fill: am5.color("#0F766E"),
        strokeOpacity: 0,
        cornerRadiusTL: 4,
        cornerRadiusTR: 4
    });

    return rows => {
        x.data.setAll(rows);
        series.data.setAll(rows);
    };
}

// Chart 2: Monthly sales by branch

function monthlyChart() {
    const root = newRoot("chart2");
    const chart = newXY(root);

    const x = chart.xAxes.push(
        am5xy.DateAxis.new(root, {
            baseInterval: {
                timeUnit: "month",
                count: 1
            },
            renderer: am5xy.AxisRendererX.new(root, {
                minGridDistance: 70
            })
        })
    );

    const y = chart.yAxes.push(
        am5xy.ValueAxis.new(root, {
            renderer: am5xy.AxisRendererY.new(root, {})
        })
    );

    axisTitle(x, root, "Month");

    const yTitle = axisTitle(
        y, root, "Revenue (USD)", true
    );

    chart.set("cursor",
        am5xy.XYCursor.new(root, {
            behavior: "none"
        })
    );

    const seriesList = [];
    const box = $("branchChecks");

    box.innerHTML = "";

    meta.branches.forEach((branch, i) => {
        const color = branchColors[i % branchColors.length];

        const series = chart.series.push(
            am5xy.LineSeries.new(root, {
                name: branch,
                xAxis: x,
                yAxis: y,
                valueXField: "ts",
                valueYField: branch,
                stroke: am5.color(color),
                fill: am5.color(color),
                tooltip: am5.Tooltip.new(root, {
                    labelText: "{name}: {valueY}"
                })
            })
        );

        series.strokes.template.set("strokeWidth", 2);
        seriesList.push(series);

        const label = document.createElement("label");
        const input = document.createElement("input");
        const swatch = document.createElement("span");

        input.type = "checkbox";
        input.checked = true;
        input.value = branch;

        swatch.className = "swatch";
        swatch.style.background = color;

        label.append(
            input,
            swatch,
            document.createTextNode(branch)
        );

        input.onchange = () => {
            if (input.checked) {
                series.show();
            } else {
                series.hide();
            }
        };

        box.appendChild(label);
    });

    return rows => {
        const metric = $("metricSelect").value;

        const title = {
            revenue: "Revenue (USD)",
            profit: "Profit (USD)",
            quantity: "Units Sold"
        }[metric];

        yTitle.set("text", title);

        const section = $("chart2").closest(".panel");

        section.querySelector("h2").textContent =
            "Monthly " + title + " by Branch";

        section.querySelector("p").textContent =
            "Select a metric and use the checkboxes to compare branches.";

        const data = rows.map(row => ({
            ...row,
            ts: new Date(row.date).getTime()
        }));

        data.sort((a, b) => a.ts - b.ts);

        seriesList.forEach(series => {
            series.data.setAll(data);

            series.get("tooltip").set(
                "labelText",
                metric === "quantity"
                    ? "{name}: {valueY} units"
                    : "{name}: ${valueY}"
            );
        });
    };
}

// Chart 3: Revenue by category in each branch

function categoryChart() {
    const root = newRoot("chart3");
    const chart = newXY(root);

    const x = chart.xAxes.push(
        am5xy.CategoryAxis.new(root, {
            categoryField: "branch",
            renderer: am5xy.AxisRendererX.new(root, {
                minGridDistance: 20
            })
        })
    );

    const y = chart.yAxes.push(
        am5xy.ValueAxis.new(root, {
            min: 0,
            renderer: am5xy.AxisRendererY.new(root, {})
        })
    );

    axisTitle(x, root, "Branch");
    axisTitle(y, root, "Revenue (USD)", true);
    tiltLabels(x);

    const seriesList = [];

    meta.categories.forEach((category, i) => {
        const color = categoryColors[i % categoryColors.length];

        const series = chart.series.push(
            am5xy.ColumnSeries.new(root, {
                name: category,
                stacked: true,
                xAxis: x,
                yAxis: y,
                valueYField: category,
                categoryXField: "branch",
                fill: am5.color(color),
                stroke: am5.color(color),
                tooltip: am5.Tooltip.new(root, {
                    labelText: "{name}: ${valueY}"
                })
            })
        );

        series.columns.template.set("strokeOpacity", 0);
        seriesList.push(series);
    });

    addLegend(chart, root);

    return rows => {
        x.data.setAll(rows);

        seriesList.forEach(series => {
            series.data.setAll(rows);
        });
    };
}

// Chart 4: Top products

function productsChart() {
    const root = newRoot("chart4");
    const chart = newXY(root);

    const y = chart.yAxes.push(
        am5xy.CategoryAxis.new(root, {
            categoryField: "product",
            renderer: am5xy.AxisRendererY.new(root, {
                inversed: true,
                minGridDistance: 25
            })
        })
    );

    const x = chart.xAxes.push(
        am5xy.ValueAxis.new(root, {
            renderer: am5xy.AxisRendererX.new(root, {})
        })
    );

    y.get("renderer").labels.template.set("fontSize", 11);

    const xTitle = axisTitle(x, root, "Revenue (USD)");

    const series = chart.series.push(
        am5xy.ColumnSeries.new(root, {
            name: "Top Products",
            xAxis: x,
            yAxis: y,
            valueXField: "value",
            categoryYField: "product",
            tooltip: am5.Tooltip.new(root, {
                labelText: "{categoryY}: {valueX}"
            })
        })
    );

    series.columns.template.setAll({
        fill: am5.color("#0F766E"),
        strokeOpacity: 0,
        cornerRadiusTR: 4,
        cornerRadiusBR: 4
    });

    return rows => {
        const metric = $("metricSelect").value;

        const title = {
            revenue: "Revenue (USD)",
            profit: "Profit (USD)",
            quantity: "Units Sold"
        }[metric];

        xTitle.set("text", title);

        const section = $("chart4").closest(".panel");

        section.querySelector("h2").textContent =
            "Top Products by " + title;

        section.querySelector("p").textContent =
            "Compare the eight leading products using the selected metric.";

        series.get("tooltip").set(
            "labelText",
            metric === "quantity"
                ? "{categoryY}: {valueX} units"
                : "{categoryY}: ${valueX}"
        );

        y.data.setAll(rows);
        series.data.setAll(rows);
    };
}

// Chart 5: Employees vs profit

function employeesChart() {
    const root = newRoot("chart5");
    const chart = newXY(root);

    const x = chart.xAxes.push(
        am5xy.ValueAxis.new(root, {
            min: 0,
            renderer: am5xy.AxisRendererX.new(root, {})
        })
    );

    const y = chart.yAxes.push(
        am5xy.ValueAxis.new(root, {
            renderer: am5xy.AxisRendererY.new(root, {})
        })
    );

    axisTitle(x, root, "Number of Employees");
    axisTitle(y, root, "Profit (USD)", true);

    const series = chart.series.push(
        am5xy.LineSeries.new(root, {
            xAxis: x,
            yAxis: y,
            valueXField: "num_employees",
            valueYField: "profit"
        })
    );

    // Hide lines to display only scatter points
    series.strokes.template.set("strokeOpacity", 0);

    series.bullets.push(() => {
        return am5.Bullet.new(root, {
            sprite: am5.Circle.new(root, {
                radius: 7,
                fill: am5.color("#1D4ED8"),
                stroke: am5.color("#FFFFFF"),
                strokeWidth: 2,
                tooltipText:
                    "{branch}\nEmployees: {valueX}\nProfit: ${valueY}"
            })
        });
    });

    return rows => {
        series.data.setAll(rows);
    };
}

// Chart 6: Actual revenue vs target

function targetsChart() {
    const root = newRoot("chart6");
    const chart = newXY(root);

    const x = chart.xAxes.push(
        am5xy.CategoryAxis.new(root, {
            categoryField: "branch",
            renderer: am5xy.AxisRendererX.new(root, {
                minGridDistance: 25
            })
        })
    );

    const y = chart.yAxes.push(
        am5xy.ValueAxis.new(root, {
            min: 0,
            renderer: am5xy.AxisRendererY.new(root, {})
        })
    );

    axisTitle(x, root, "Branch");
    axisTitle(y, root, "Revenue (USD)", true);
    tiltLabels(x);

    function addSeries(name, field, color) {
        const series = chart.series.push(
            am5xy.ColumnSeries.new(root, {
                name: name,
                xAxis: x,
                yAxis: y,
                valueYField: field,
                categoryXField: "branch",
                fill: am5.color(color),
                stroke: am5.color(color),
                tooltip: am5.Tooltip.new(root, {
                    labelText:
                        "{name}: ${valueY}\nAchievement: {achievement_pct}%"
                })
            })
        );

        series.columns.template.set("strokeOpacity", 0);

        return series;
    }

    const actual = addSeries(
        "Actual Revenue", "actual", "#0F766E"
    );

    const target = addSeries(
        "Target Revenue", "target", "#94A3B8"
    );

    addLegend(chart, root);

    return rows => {
        x.data.setAll(rows);
        actual.data.setAll(rows);
        target.data.setAll(rows);
    };
}

// Interactive world map

function worldMap() {
    const root = newRoot("mapChart");

    const map = root.container.children.push(
        am5map.MapChart.new(root, {
            projection: am5map.geoNaturalEarth1(),
            panX: "translateX",
            panY: "translateY"
        })
    );

    const countries = map.series.push(
        am5map.MapPolygonSeries.new(root, {
            geoJSON: am5geodata_worldLow,
            exclude: ["AQ"]
        })
    );

    const dark = document.body.classList.contains("dark");

    countries.mapPolygons.template.setAll({
        fill: am5.color(dark ? "#334155" : "#D5E0E7"),
        stroke: am5.color(dark ? "#64748B" : "#FFFFFF")
    });

    const points = map.series.push(
        am5map.MapPointSeries.new(root, {
            latitudeField: "lat",
            longitudeField: "lon"
        })
    );

    points.bullets.push((root, series, item) => {
        const row = item.dataContext;

        const circle = am5.Circle.new(root, {
            radius: row.radius,
            fill: am5.color("#0F766E"),
            fillOpacity: 0.85,
            stroke: am5.color("#FFFFFF"),
            strokeWidth: 2,
            tooltipText:
                "{branch}\nRevenue: {revenueLabel}\nProfit: {profitLabel}",
            cursorOverStyle: "pointer",
            interactive: true
        });

        circle.events.on("click", () => {
            status(
                "mapChart",
                row.branch + " | Revenue: " +
                row.revenueLabel + " | Profit: " +
                row.profitLabel
            );
        });

        return am5.Bullet.new(root, {
            sprite: circle
        });
    });

    map.set(
        "zoomControl",
        am5map.ZoomControl.new(root, {})
    );

    return rows => {
        const maxRevenue = Math.max(
            1,
            ...rows.map(row => row.revenue)
        );

        const data = rows
            .filter(row => locations[row.branch])
            .map(row => ({
                branch: row.branch,
                lat: locations[row.branch][0],
                lon: locations[row.branch][1],
                revenueLabel: money(row.revenue),
                profitLabel: money(row.profit),
                radius: 6 + 12 * Math.sqrt(
                    Math.max(0, row.revenue) / maxRevenue
                )
            }));

        points.data.setAll(data);
    };
}

// KPI cards

function updateKpis(data) {
    kpis = data;

    $("kpiRevenue").textContent = money(data.revenue);
    $("kpiProfit").textContent = money(data.profit);
    $("kpiUnits").textContent = number(data.units);

    $("kpiMargin").textContent =
        data.margin_pct == null
            ? "N/A"
            : data.margin_pct + "%";

    simulate();
}

// Business insights

function showInsights(rows) {
    const box = $("insightsContainer");

    box.innerHTML = "";

    function add(title, text) {
        const card = document.createElement("div");
        const heading = document.createElement("strong");
        const p = document.createElement("p");

        card.className = "insight";
        heading.textContent = title;
        p.textContent = text;

        card.append(heading, p);
        box.appendChild(card);
    }

    if (!rows.length) {
        add("No data", "No branch data available.");
        return;
    }

    const sorted = [...rows].sort(
        (a, b) => b.revenue - a.revenue
    );

    const best = sorted[0];
    const lowest = sorted[sorted.length - 1];

    const bestProfit = [...rows].sort(
        (a, b) => b.profit - a.profit
    )[0];

    const total = rows.reduce(
        (sum, row) => sum + row.revenue, 0
    );

    const share = total > 0
        ? (best.revenue / total * 100).toFixed(1)
        : "0";

    add(
        "Highest Revenue",
        best.branch + " generated " +
        money(best.revenue) + ", representing " +
        share + "% of the selected revenue."
    );

    add(
        "Highest Profit",
        bestProfit.branch + " recorded " +
        money(bestProfit.profit) + " in profit."
    );

    add(
        "Lowest Revenue",
        lowest.branch + " generated " +
        money(lowest.revenue) + " in the selected period."
    );
}

// What-if analysis

function simulate() {
    const price = Number($("priceSlider").value);
    const cost = Number($("costSlider").value);
    const volume = Number($("volumeSlider").value);

    $("priceValue").textContent = price + "%";
    $("costValue").textContent = cost + "%";
    $("volumeValue").textContent = volume + "%";

    if (!kpis || kpis.revenue == null ||
        kpis.profit == null) {

        ["simRevenue", "simCost", "simProfit", "simChange"]
            .forEach(id => $(id).textContent = "N/A");

        return;
    }

    const originalRevenue = kpis.revenue;
    const originalProfit = kpis.profit;
    const originalCost = originalRevenue - originalProfit;

    const revenue = originalRevenue *
        (1 + price / 100) * (1 + volume / 100);

    const totalCost = originalCost *
        (1 + cost / 100) * (1 + volume / 100);

    const profit = revenue - totalCost;

    const change = originalProfit !== 0
        ? (profit - originalProfit) /
          Math.abs(originalProfit) * 100
        : null;

    $("simRevenue").textContent = money(revenue);
    $("simCost").textContent = money(totalCost);
    $("simProfit").textContent = money(profit);

    $("simChange").textContent = change == null
        ? "N/A"
        : change.toFixed(1) + "%";

    $("simChange").style.color =
        profit >= originalProfit ? "#16A34A" : "#DC2626";
}

function resetSimulation() {
    $("priceSlider").value = 0;
    $("costSlider").value = 0;
    $("volumeSlider").value = 0;

    simulate();
}

// Add the region and metric filters

function createFilter(id, label, options) {
    const box = document.createElement("div");

    const title = document.createElement("label");
    title.htmlFor = id;
    title.textContent = label;

    const select = document.createElement("select");
    select.id = id;

    options.forEach(option => {
        select.add(new Option(option[0], option[1]));
    });

    box.append(title, select);

    $("resetFilters").before(box);

    select.onchange = loadDashboard;

    return select;
}

// Create charts

function buildCharts() {
    charts = {
        chart1: branchChart(),
        chart2: monthlyChart(),
        chart3: categoryChart(),
        chart4: productsChart(),
        chart5: employeesChart(),
        chart6: targetsChart(),
        mapChart: worldMap()
    };
}

// Load data from Flask

async function loadDashboard() {
    const id = ++loadId;

    const year = $("yearSelect").value;
    const region = $("regionSelect").value;
    const metric = $("metricSelect").value;

    const filters = new URLSearchParams({
        year: year,
        region: region
    });

    const url = "?" + filters.toString();
    const metricUrl = url +
        "&metric=" + encodeURIComponent(metric);

    savedData = {};
    kpis = null;

    Object.keys(charts).forEach(name => {
        charts[name]([]);
        status(name, "Loading data...");
    });

    updateKpis({});
    showInsights([]);

    $("insightsContainer").textContent =
        "Loading business insights...";

    const requests = {
        chart1: "/api/branch_summary" + url,
        chart2: "/api/monthly_sales" + metricUrl,
        chart3: "/api/category_by_branch" + url,
        chart4: "/api/top_products" + metricUrl + "&limit=8",
        chart5: "/api/employees_vs_profit" + url,
        chart6: "/api/targets_vs_actual" + url
    };

    const tasks = Object.entries(requests).map(
        async ([name, endpoint]) => {
            try {
                const rows = await getJSON(endpoint);

                if (id !== loadId) return;

                charts[name](rows);
                savedData[name] = rows;

                status(
                    name,
                    rows.length ? "" : "No data available."
                );

                if (name === "chart1") {
                    charts.mapChart(rows);
                    savedData.mapChart = rows;

                    status(
                        "mapChart",
                        rows.length ? "" : "No branch data."
                    );

                    showInsights(rows);
                }

            } catch (error) {
                if (id !== loadId) return;

                status(name, "Could not load data.");

                if (name === "chart1") {
                    status("mapChart", "Could not load branch data.");
                    showInsights([]);
                }

                console.error(error);
            }
        }
    );

    const kpiTask = getJSON("/api/kpis" + url)
        .then(data => {
            if (id === loadId) updateKpis(data);
        })
        .catch(error => {
            if (id === loadId) updateKpis({});
            console.error(error);
        });

    await Promise.allSettled([...tasks, kpiTask]);
}

// Dark and light mode

function setTheme(dark) {
    document.body.classList.toggle("dark", dark);

    $("themeToggle").textContent =
        dark ? "Light Mode" : "Dark Mode";

    try {
        localStorage.setItem(
            "globaltech-theme",
            dark ? "dark" : "light"
        );
    } catch (error) {
        console.log("Theme preference not saved");
    }
}

$("themeToggle").onclick = () => {
    const dark = !document.body.classList.contains("dark");

    setTheme(dark);

    if (!meta) return;

    const hidden = [
        ...$("branchChecks").querySelectorAll("input")
    ].filter(input => !input.checked)
     .map(input => input.value);

    buildCharts();

    Object.keys(savedData).forEach(name => {
        charts[name](savedData[name]);
    });

    $("branchChecks").querySelectorAll("input")
        .forEach(input => {
            if (hidden.includes(input.value)) {
                input.checked = false;
                input.dispatchEvent(new Event("change"));
            }
        });
};

// Page setup

am5.ready(async function () {
    try {
        let theme = "light";

        try {
            theme = localStorage.getItem("globaltech-theme");
        } catch (error) {
            console.log("Theme preference unavailable");
        }

        setTheme(theme === "dark");

        const data = await Promise.all([
            getJSON("/api/meta"),
            getJSON("/api/years"),
            getJSON("/api/regions")
        ]);

        meta = data[0];

        const yearSelect = $("yearSelect");

        yearSelect.add(new Option("All Years", "all"));

        data[1].forEach(year => {
            yearSelect.add(new Option(year, year));
        });

        createFilter("regionSelect", "Region", [
            ["All Regions", "all"],
            ...data[2].map(region => [region, region])
        ]);

        createFilter("metricSelect", "Sales Metric", [
            ["Revenue", "revenue"],
            ["Profit", "profit"],
            ["Units Sold", "quantity"]
        ]);

        buildCharts();

        yearSelect.onchange = loadDashboard;

        $("resetFilters").onclick = () => {
            yearSelect.value = "all";
            $("regionSelect").value = "all";
            $("metricSelect").value = "revenue";

            $("branchChecks").querySelectorAll("input")
                .forEach(input => {
                    input.checked = true;
                    input.dispatchEvent(new Event("change"));
                });

            resetSimulation();
            loadDashboard();
        };

        ["priceSlider", "costSlider", "volumeSlider"]
            .forEach(id => {
                $(id).oninput = simulate;
            });

        $("resetSimulation").onclick = resetSimulation;

        await loadDashboard();

    } catch (error) {
        status("chart2",
            "Dashboard could not start. Check the Flask server."
        );

        console.error(error);
    }
});


/* GlobalTech Electronics Dashboard
   Frontend and interactive visualizations using amCharts 5.
   Data is retrieved from the Flask backend.
*/

const BRANCH_COLORS = [
    "#0F766E", "#C2410C", "#1D4ED8", "#A21CAF",
    "#CA8A04", "#BE123C", "#475569", "#16A34A"
];

const CATEGORY_COLORS = [
    "#1D4ED8", "#0F766E", "#CA8A04",
    "#C2410C", "#A21CAF"
];

// Branch coordinates from the project dataset
const LOCATIONS = {
    "Cairo": [30.04, 31.24],
    "Dubai": [25.20, 55.27],
    "London": [51.51, -0.13],
    "Berlin": [52.52, 13.40],
    "New York": [40.71, -74.01],
    "Toronto": [43.65, -79.38],
    "Tokyo": [35.68, 139.69],
    "Sydney": [-33.87, 151.21]
};

const $ = id => document.getElementById(id);

let roots = {};
let charts = {};
let metadata = null;
let dashboardData = {};
let currentKpis = null;
let requestVersion = 0;

// ---------------- General functions ----------------

function money(value) {
    if (value == null || !Number.isFinite(Number(value))) {
        return "N/A";
    }

    return Number(value).toLocaleString("en-US", {
        style: "currency",
        currency: "USD",
        maximumFractionDigits: 0
    });
}

function number(value) {
    if (value == null || !Number.isFinite(Number(value))) {
        return "N/A";
    }

    return Math.round(Number(value)).toLocaleString();
}

async function getJSON(url) {
    const response = await fetch(url);

    if (!response.ok) {
        throw new Error("Request failed: " + url);
    }

    return response.json();
}

// Display API errors without generating fake data

function showStatus(id, message) {
    const container = $(id);

    if (!container) return;

    let status = $(id + "Status");

    if (!status) {
        status = document.createElement("p");
        status.id = id + "Status";
        status.setAttribute("role", "status");

        container.parentNode.insertBefore(status, container);
    }

    status.textContent = message;
}

function clearStatus(id) {
    const status = $(id + "Status");

    if (status) status.textContent = "";
}

// ---------------- amCharts setup ----------------

function newRoot(id) {
    if (roots[id]) {
        roots[id].dispose();
    }

    const root = am5.Root.new(id);

    const themes = [
        am5themes_Animated.new(root)
    ];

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

function axisTitle(axis, root, text, vertical) {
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
}

function tiltLabels(axis) {
    axis.get("renderer").labels.template.setAll({
        rotation: -35,
        centerY: am5.p50,
        centerX: am5.p100,
        paddingRight: 4
    });
}

function createLegend(chart, root) {
    const legend = chart.children.push(
        am5.Legend.new(root, {
            centerX: am5.p50,
            x: am5.p50,
            width: am5.p100
        })
    );

    legend.labels.template.setAll({
        fontSize: 12
    });

    legend.data.setAll(chart.series.values);

    return legend;
}

// ---------------- Reusable column chart ----------------

function createColumnChart(
    id,
    categoryField,
    valueField,
    xTitle,
    yTitle,
    color
) {
    const root = newRoot(id);
    const chart = newXY(root);

    const xAxis = chart.xAxes.push(
        am5xy.CategoryAxis.new(root, {
            categoryField: categoryField,
            renderer: am5xy.AxisRendererX.new(root, {
                minGridDistance: 20
            })
        })
    );

    const yAxis = chart.yAxes.push(
        am5xy.ValueAxis.new(root, {
            min: 0,
            renderer: am5xy.AxisRendererY.new(root, {})
        })
    );

    axisTitle(xAxis, root, xTitle, false);
    axisTitle(yAxis, root, yTitle, true);
    tiltLabels(xAxis);

    const series = chart.series.push(
        am5xy.ColumnSeries.new(root, {
            name: yTitle,
            xAxis: xAxis,
            yAxis: yAxis,
            valueYField: valueField,
            categoryXField: categoryField,
            tooltip: am5.Tooltip.new(root, {
                labelText: "{categoryX}: ${valueY}"
            })
        })
    );

    series.columns.template.setAll({
        fill: am5.color(color),
        strokeOpacity: 0,
        cornerRadiusTL: 5,
        cornerRadiusTR: 5
    });

    return {
        setData(rows) {
            xAxis.data.setAll(rows);
            series.data.setAll(rows);
        }
    };
}

// ---------------- Chart 1: Revenue by branch ----------------

function createBranchChart() {
    return createColumnChart(
        "chart1",
        "branch",
        "revenue",
        "Branch",
        "Revenue (USD)",
        "#0F766E"
    );
}

// ---------------- Chart 2: Monthly revenue ----------------

function createMonthlyChart(meta) {
    const root = newRoot("chart2");
    const chart = newXY(root);

    const xAxis = chart.xAxes.push(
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

    const yAxis = chart.yAxes.push(
        am5xy.ValueAxis.new(root, {
            min: 0,
            renderer: am5xy.AxisRendererY.new(root, {})
        })
    );

    axisTitle(xAxis, root, "Month", false);
    axisTitle(yAxis, root, "Revenue (USD)", true);

    chart.set("cursor", am5xy.XYCursor.new(root, {
        behavior: "none"
    }));

    const seriesList = {};
    const box = $("branchChecks");

    box.replaceChildren();

    meta.branches.forEach((branch, index) => {
        const color =
            BRANCH_COLORS[index % BRANCH_COLORS.length];

        const series = chart.series.push(
            am5xy.LineSeries.new(root, {
                name: branch,
                xAxis: xAxis,
                yAxis: yAxis,
                valueYField: branch,
                valueXField: "ts",
                stroke: am5.color(color),
                fill: am5.color(color),
                tooltip: am5.Tooltip.new(root, {
                    labelText: "{name}: ${valueY}"
                })
            })
        );

        series.strokes.template.setAll({
            strokeWidth: 2.5
        });

        seriesList[branch] = series;

        // Branch visibility checkboxes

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

        input.addEventListener("change", () => {
            if (input.checked) {
                series.show();
            } else {
                series.hide();
            }
        });

        box.appendChild(label);
    });

    return {
        setData(rows) {
            const formatted = rows.map(row => ({
                ...row,
                ts: new Date(row.date).getTime()
            }))
            .filter(row => Number.isFinite(row.ts))
            .sort((a, b) => a.ts - b.ts);

            Object.values(seriesList).forEach(series => {
                series.data.setAll(formatted);
            });
        }
    };
}

// ---------------- Chart 3: Stacked categories ----------------

function createCategoryChart(meta) {
    const root = newRoot("chart3");
    const chart = newXY(root);

    const xAxis = chart.xAxes.push(
        am5xy.CategoryAxis.new(root, {
            categoryField: "branch",
            renderer: am5xy.AxisRendererX.new(root, {
                minGridDistance: 20
            })
        })
    );

    const yAxis = chart.yAxes.push(
        am5xy.ValueAxis.new(root, {
            min: 0,
            renderer: am5xy.AxisRendererY.new(root, {})
        })
    );

    axisTitle(xAxis, root, "Branch", false);
    axisTitle(yAxis, root, "Revenue (USD)", true);

    tiltLabels(xAxis);

    const seriesList = [];

    meta.categories.forEach((category, index) => {
        const color =
            CATEGORY_COLORS[index % CATEGORY_COLORS.length];

        const series = chart.series.push(
            am5xy.ColumnSeries.new(root, {
                name: category,
                stacked: true,
                xAxis: xAxis,
                yAxis: yAxis,
                valueYField: category,
                categoryXField: "branch",
                fill: am5.color(color),
                stroke: am5.color(color),
                tooltip: am5.Tooltip.new(root, {
                    labelText:
                        "{name} - {categoryX}: ${valueY}"
                })
            })
        );

        series.columns.template.setAll({
            strokeOpacity: 0
        });

        seriesList.push(series);
    });

    createLegend(chart, root);

    return {
        setData(rows) {
            xAxis.data.setAll(rows);

            seriesList.forEach(series => {
                series.data.setAll(rows);
            });
        }
    };
}

// ---------------- Chart 4: Top products ----------------

function createProductsChart() {
    const root = newRoot("chart4");
    const chart = newXY(root);

    const yAxis = chart.yAxes.push(
        am5xy.CategoryAxis.new(root, {
            categoryField: "product",
            renderer: am5xy.AxisRendererY.new(root, {
                inversed: true,
                minGridDistance: 25
            })
        })
    );

    const xAxis = chart.xAxes.push(
        am5xy.ValueAxis.new(root, {
            min: 0,
            renderer: am5xy.AxisRendererX.new(root, {})
        })
    );

    yAxis.get("renderer").labels.template.setAll({
        fontSize: 11
    });

    axisTitle(xAxis, root, "Revenue (USD)", false);

    const series = chart.series.push(
        am5xy.ColumnSeries.new(root, {
            name: "Revenue",
            xAxis: xAxis,
            yAxis: yAxis,
            valueXField: "revenue",
            categoryYField: "product",
            tooltip: am5.Tooltip.new(root, {
                labelText: "{categoryY}: ${valueX}"
            })
        })
    );

    series.columns.template.setAll({
        fill: am5.color("#0F766E"),
        strokeOpacity: 0,
        cornerRadiusTR: 4,
        cornerRadiusBR: 4
    });

    return {
        setData(rows) {
            const top = rows
                .map(row => ({
                    product: row.product ||
                             row.product_name ||
                             row.name,
                    revenue: Number(row.revenue)
                }))
                .filter(row =>
                    row.product &&
                    Number.isFinite(row.revenue)
                )
                .sort((a, b) => b.revenue - a.revenue)
                .slice(0, 8);

            if (rows.length && !top.length) {
                throw new Error("Unexpected product data format");
            }

            yAxis.data.setAll(top);
            series.data.setAll(top);
        }
    };
}

// ---------------- Chart 5: Employees vs profit ----------------

function createEmployeesChart() {
    const root = newRoot("chart5");
    const chart = newXY(root);

    const xAxis = chart.xAxes.push(
        am5xy.ValueAxis.new(root, {
            min: 0,
            renderer: am5xy.AxisRendererX.new(root, {})
        })
    );

    const yAxis = chart.yAxes.push(
        am5xy.ValueAxis.new(root, {
            renderer: am5xy.AxisRendererY.new(root, {})
        })
    );

    axisTitle(xAxis, root, "Number of Employees", false);
    axisTitle(yAxis, root, "Profit (USD)", true);

    const series = chart.series.push(
        am5xy.LineSeries.new(root, {
            name: "Branch",
            xAxis: xAxis,
            yAxis: yAxis,
            valueXField: "employees",
            valueYField: "profit"
        })
    );

    series.strokes.template.setAll({
        strokeOpacity: 0
    });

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

    return {
        setData(rows) {
            const formatted = rows.map(row => ({
                branch: row.branch || row.name,
                employees: Number(
                    row.num_employees ??
                    row.employees ??
                    row.employee_count ??
                    row.headcount
                ),
                profit: Number(row.profit)
            })).filter(row =>
                row.branch &&
                Number.isFinite(row.employees) &&
                Number.isFinite(row.profit)
            );

            if (rows.length && !formatted.length) {
                throw new Error("Unexpected employee data format");
            }

            series.data.setAll(formatted);
        }
    };
}

// ---------------- Chart 6: Actual vs target ----------------

function createTargetChart() {
    const root = newRoot("chart6");
    const chart = newXY(root);

    const xAxis = chart.xAxes.push(
        am5xy.CategoryAxis.new(root, {
            categoryField: "branch",
            renderer: am5xy.AxisRendererX.new(root, {
                minGridDistance: 25
            })
        })
    );

    const yAxis = chart.yAxes.push(
        am5xy.ValueAxis.new(root, {
            min: 0,
            renderer: am5xy.AxisRendererY.new(root, {})
        })
    );

    axisTitle(xAxis, root, "Branch", false);
    axisTitle(yAxis, root, "Revenue (USD)", true);

    tiltLabels(xAxis);

    function addSeries(name, field, color) {
        const series = chart.series.push(
            am5xy.ColumnSeries.new(root, {
                name: name,
                xAxis: xAxis,
                yAxis: yAxis,
                valueYField: field,
                categoryXField: "branch",
                fill: am5.color(color),
                stroke: am5.color(color),
                tooltip: am5.Tooltip.new(root, {
                    labelText: "{name}: ${valueY}"
                })
            })
        );

        series.columns.template.setAll({
            strokeOpacity: 0,
            cornerRadiusTL: 3,
            cornerRadiusTR: 3
        });

        return series;
    }

    const actual = addSeries(
        "Actual Revenue", "actual", "#0F766E"
    );

    const target = addSeries(
        "Target Revenue", "target", "#94A3B8"
    );

    createLegend(chart, root);

    return {
        setData(rows) {
            const formatted = rows.map(row => ({
                branch: row.branch || row.name,
                actual: Number(
                    row.actual_revenue ??
                    row.actual ??
                    row.revenue
                ),
                target: Number(
                    row.target_revenue ??
                    row.target
                )
            })).filter(row =>
                row.branch &&
                Number.isFinite(row.actual) &&
                Number.isFinite(row.target)
            );

            if (rows.length && !formatted.length) {
                throw new Error("Unexpected target data format");
            }

            // Combine branch totals if API returns several years
            const grouped = {};

            formatted.forEach(row => {
                if (!grouped[row.branch]) {
                    grouped[row.branch] = {
                        branch: row.branch,
                        actual: 0,
                        target: 0
                    };
                }

                grouped[row.branch].actual += row.actual;
                grouped[row.branch].target += row.target;
            });

            const data = Object.values(grouped);

            xAxis.data.setAll(data);
            actual.data.setAll(data);
            target.data.setAll(data);
        }
    };
}

// ---------------- Bonus: Interactive world map ----------------

function createWorldMap() {
    const root = newRoot("mapChart");

    const map = root.container.children.push(
        am5map.MapChart.new(root, {
            projection: am5map.geoNaturalEarth1(),
            panX: "translateX",
            panY: "translateY"
        })
    );

    const polygons = map.series.push(
        am5map.MapPolygonSeries.new(root, {
            geoJSON: am5geodata_worldLow,
            exclude: ["AQ"]
        })
    );

    const dark =
        document.body.classList.contains("dark");

    polygons.mapPolygons.template.setAll({
        fill: am5.color(
            dark ? "#334155" : "#D5E0E7"
        ),
        stroke: am5.color(
            dark ? "#64748B" : "#FFFFFF"
        ),
        strokeWidth: 0.5
    });

    const points = map.series.push(
        am5map.MapPointSeries.new(root, {
            latitudeField: "lat",
            longitudeField: "lon"
        })
    );

    points.bullets.push((root, series, dataItem) => {
        const row = dataItem.dataContext;

        const circle = am5.Circle.new(root, {
            radius: row.radius || 8,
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
            showStatus(
                "mapChart",
                row.branch +
                " | Revenue: " + row.revenueLabel +
                " | Profit: " + row.profitLabel
            );
        });

        return am5.Bullet.new(root, {
            sprite: circle
        });
    });

    map.set("zoomControl", am5map.ZoomControl.new(root, {}));

    return {
        setData(rows) {
            const maxRevenue = Math.max(
                1,
                ...rows.map(row => Number(row.revenue) || 0)
            );

            const data = rows
                .filter(row => LOCATIONS[row.branch])
                .map(row => ({
                    branch: row.branch,
                    lat: LOCATIONS[row.branch][0],
                    lon: LOCATIONS[row.branch][1],
                    revenueLabel: money(row.revenue),
                    profitLabel: money(row.profit),
                    radius: 6 + 12 * Math.sqrt(
                        Math.max(0, Number(row.revenue) || 0) /
                        maxRevenue
                    )
                }));

            points.data.setAll(data);
        }
    };
}

// ---------------- KPI cards ----------------

function updateKpis(kpis) {
    currentKpis = kpis;

    $("kpiRevenue").textContent = money(kpis.revenue);
    $("kpiProfit").textContent = money(kpis.profit);
    $("kpiUnits").textContent = number(kpis.units);

    $("kpiMargin").textContent =
        kpis.margin_pct == null
            ? "N/A"
            : kpis.margin_pct + "%";

    updateSimulation();
}

// ---------------- Bonus: Smart insights ----------------

function updateInsights(rows) {
    const container = $("insightsContainer");

    container.replaceChildren();

    function addInsight(title, description) {
        const card = document.createElement("div");
        const heading = document.createElement("strong");
        const paragraph = document.createElement("p");

        card.className = "insight";
        heading.textContent = title;
        paragraph.textContent = description;

        card.append(heading, paragraph);
        container.appendChild(card);
    }

    if (!rows.length) {
        addInsight(
            "No data available",
            "Select a period containing sales records."
        );

        return;
    }

    const ranked = [...rows].sort(
        (a, b) => Number(b.revenue) - Number(a.revenue)
    );

    const best = ranked[0];

    const lowest = ranked[ranked.length - 1];

    const mostProfitable = [...rows].sort(
        (a, b) => Number(b.profit) - Number(a.profit)
    )[0];

    const total = rows.reduce(
        (sum, row) => sum + Number(row.revenue || 0),
        0
    );

    const share = total > 0
        ? (Number(best.revenue) / total * 100).toFixed(1)
        : "0.0";

    addInsight(
        "Highest Revenue Branch",
        best.branch + " generated " +
        money(best.revenue) + ", representing " +
        share + "% of total revenue."
    );

    addInsight(
        "Most Profitable Branch",
        mostProfitable.branch +
        " recorded the highest profit of " +
        money(mostProfitable.profit) + "."
    );

    addInsight(
        "Growth Opportunity",
        lowest.branch +
        " has the lowest revenue in the selected period. " +
        "Further analysis may identify improvement opportunities."
    );
}

// ---------------- Bonus: What-if simulator ----------------

function updateSimulation() {
    const price = Number($("priceSlider").value);
    const cost = Number($("costSlider").value);
    const volume = Number($("volumeSlider").value);

    function percentage(value) {
        return (value > 0 ? "+" : "") + value + "%";
    }

    $("priceValue").textContent = percentage(price);
    $("costValue").textContent = percentage(cost);
    $("volumeValue").textContent = percentage(volume);

    if (
        !currentKpis ||
        currentKpis.revenue == null ||
        currentKpis.profit == null
    ) {
        ["simRevenue", "simCost", "simProfit", "simChange"]
            .forEach(id => $(id).textContent = "N/A");

        return;
    }

    const baseRevenue = Number(currentKpis.revenue);
    const baseProfit = Number(currentKpis.profit);

    const baseCost = baseRevenue - baseProfit;

    // Hypothetical scenario with constant product mix

    const projectedRevenue =
        baseRevenue *
        (1 + price / 100) *
        (1 + volume / 100);

    const projectedCost =
        baseCost *
        (1 + cost / 100) *
        (1 + volume / 100);

    const projectedProfit =
        projectedRevenue - projectedCost;

    const profitChange = baseProfit !== 0
        ? (projectedProfit - baseProfit) /
          Math.abs(baseProfit) * 100
        : null;

    $("simRevenue").textContent = money(projectedRevenue);
    $("simCost").textContent = money(projectedCost);
    $("simProfit").textContent = money(projectedProfit);

    $("simChange").textContent = profitChange == null
        ? "N/A"
        : percentage(Number(profitChange.toFixed(1)));

    $("simChange").style.color =
        projectedProfit >= baseProfit
            ? "#16A34A"
            : "#DC2626";
}

function resetSimulation() {
    $("priceSlider").value = 0;
    $("costSlider").value = 0;
    $("volumeSlider").value = 0;

    updateSimulation();
}

// ---------------- Create all charts ----------------

function buildCharts() {
    charts.chart1 = createBranchChart();
    charts.chart2 = createMonthlyChart(metadata);
    charts.chart3 = createCategoryChart(metadata);
    charts.chart4 = createProductsChart();
    charts.chart5 = createEmployeesChart();
    charts.chart6 = createTargetChart();

    charts.mapChart = createWorldMap();
}

// ---------------- API integration ----------------

async function fetchFirstAvailable(paths, year) {
    let lastError;

    for (const path of paths) {
        try {
            const data = await getJSON(
                path + "?year=" + encodeURIComponent(year)
            );

            if (!Array.isArray(data)) {
                throw new Error("Expected an array");
            }

            return data;
        } catch (error) {
            lastError = error;
        }
    }

    throw lastError;
}

async function loadDashboard(year) {
    const version = ++requestVersion;

    dashboardData = {};
    currentKpis = null;

    Object.keys(charts).forEach(id => {
        charts[id].setData([]);
        showStatus(id, "Loading data...");
    });

    ["kpiRevenue", "kpiProfit", "kpiUnits", "kpiMargin"]
        .forEach(id => $(id).textContent = "...");

    updateSimulation();
    updateInsights([]);

    // Update the KPI cards

    const kpiTask = getJSON(
        "/api/kpis?year=" + encodeURIComponent(year)
    ).then(kpis => {
        if (version !== requestVersion) return;

        dashboardData.kpis = kpis;
        updateKpis(kpis);
    }).catch(error => {
        if (version !== requestVersion) return;

        ["kpiRevenue", "kpiProfit", "kpiUnits", "kpiMargin"]
            .forEach(id => $(id).textContent = "N/A");

        console.error(error);
    });

    // Existing and proposed API endpoints

    const requests = {
        chart1: ["/api/branch_summary"],
        chart2: ["/api/monthly_sales"],
        chart3: ["/api/category_by_branch"],
        chart4: [
            "/api/top_products",
            "/api/product_summary"
        ],
        chart5: [
            "/api/employees_vs_profit",
            "/api/employees_profit",
            "/api/employees"
        ],
        chart6: [
            "/api/targets",
            "/api/target_comparison"
        ]
    };

    const tasks = Object.entries(requests).map(
        async ([id, paths]) => {
            try {
                const rows =
                    await fetchFirstAvailable(paths, year);

                if (version !== requestVersion) return;

                charts[id].setData(rows);

                dashboardData[id] = rows;

                if (rows.length) {
                    clearStatus(id);
                } else {
                    showStatus(id, "No data for this period.");
                }

                // Reuse branch data for map and insights

                if (id === "chart1") {
                    charts.mapChart.setData(rows);

                    dashboardData.mapChart = rows;

                    if (rows.length) {
                        clearStatus("mapChart");
                    } else {
                        showStatus(
                            "mapChart",
                            "No branch data available."
                        );
                    }

                    updateInsights(rows);
                }

            } catch (error) {
                if (version !== requestVersion) return;

                showStatus(
                    id,
                    "Data unavailable. Check the backend API."
                );

                if (id === "chart1") {
                    showStatus(
                        "mapChart",
                        "Branch data unavailable."
                    );
                }

                console.error(id, error);
            }
        }
    );

    await Promise.allSettled([kpiTask, ...tasks]);
}

// ---------------- Dark / Light mode ----------------

function applyTheme(dark) {
    document.body.classList.toggle("dark", dark);

    $("themeToggle").textContent =
        dark ? "Light Mode" : "Dark Mode";

    try {
        localStorage.setItem(
            "globaltech-theme",
            dark ? "dark" : "light"
        );
    } catch (error) {
        console.warn("Theme preference could not be saved");
    }
}

$("themeToggle").addEventListener("click", () => {
    const dark =
        !document.body.classList.contains("dark");

    applyTheme(dark);

    if (metadata) {
        // Preserve selected branch checkboxes

        const previousSelections = {};

        $("branchChecks")
            .querySelectorAll("input")
            .forEach(input => {
                previousSelections[input.value] = input.checked;
            });

        buildCharts();

        Object.keys(charts).forEach(id => {
            if (dashboardData[id]) {
                charts[id].setData(dashboardData[id]);
            }
        });

        $("branchChecks")
            .querySelectorAll("input")
            .forEach(input => {
                if (previousSelections[input.value] === false) {
                    input.checked = false;
                    input.dispatchEvent(new Event("change"));
                }
            });
    }
});

// ---------------- User interaction ----------------

$("yearSelect").addEventListener("change", () => {
    loadDashboard($("yearSelect").value);
});

$("resetFilters").addEventListener("click", () => {
    $("yearSelect").value = "all";

    $("branchChecks")
        .querySelectorAll("input")
        .forEach(input => {
            input.checked = true;
            input.dispatchEvent(new Event("change"));
        });

    resetSimulation();
    loadDashboard("all");
});

["priceSlider", "costSlider", "volumeSlider"].forEach(id => {
    $(id).addEventListener("input", updateSimulation);
});

$("resetSimulation").addEventListener(
    "click",
    resetSimulation
);

// ---------------- Initialize dashboard ----------------

async function initialize() {
    try {
        let savedTheme = "light";

        try {
            savedTheme =
                localStorage.getItem("globaltech-theme");
        } catch (error) {
            console.warn("Theme storage unavailable");
        }

        applyTheme(savedTheme === "dark");

        const [meta, years] = await Promise.all([
            getJSON("/api/meta"),
            getJSON("/api/years")
        ]);

        metadata = meta;

        const select = $("yearSelect");

        select.replaceChildren();

        select.add(new Option("All years", "all"));

        years.forEach(year => {
            select.add(new Option(year, year));
        });

        buildCharts();

        await loadDashboard("all");

    } catch (error) {
        console.error("Dashboard initialization failed", error);

        showStatus(
            "chart2",
            "Unable to initialize dashboard. Check the Flask server and API endpoints."
        );
    }
}

am5.ready(initialize);
